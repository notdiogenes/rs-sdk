import { VisibleProgress, sinceEarning } from './leg7/observations';
import { History } from './leg5/history';
import { InterfaceRequests } from './leg4/interface';
import { audited } from './leg3/audit';
import { Pending } from './leg3/pending';
import { runScript } from '../../../sdk/runner';
import { readFileSync, writeFileSync } from 'node:fs';
import { Actor, execute, fresh, count, choices } from './policy';

const { DIR, MODE, BUDGET, SEED, INPUT, GATEWAY_URL, RS_BENCH_ACK } = process.env;
if (
    !DIR ||
    !RS_BENCH_ACK ||
    !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !['train', 'frozen', 'script'].includes(MODE ?? '')
)
    throw Error('Disposable lockstep only');
const result = await runScript(
    async (ctx) => {
        const { sdk } = ctx;
        await sdk.waitForReady();
        const state = () => sdk.getState()!;
        const frame = () => ({
            tick: state().tick,
            xp: sdk.getSkill('Thieving')!.experience,
            hp: state().player!.hp,
            life: state().player!.lifeId,
            coins: count(state().inventory, 995),
        });
        const start = frame();
        const model = INPUT ? JSON.parse(readFileSync(INPUT, 'utf8')) : fresh();
        const actor = new Actor(model, Number(SEED));
        const next = model.extra ? await import('./leg2/actor') : undefined;
        const agent = next ? new next.Agent(model, MODE === 'train') : undefined;
        const draw = next?.rng(Number(SEED));
        const scan = agent ? (await sdk.scanNearbyLocs(40)).filter((t) => /^bank booth$/i.test(t.name)) : [];
        const pending = model.memory ? new Pending() : undefined;
        const interfaces = model.ui ? new InterfaceRequests() : undefined;
        const clock = model.clock ? new VisibleProgress() : undefined;
        const recent = model.history ? new History() : undefined;
        const log: string[] = [];
        const actions: Record<string, number> = {};
        let wins = 0,
            stuns = 0,
            high = 0,
            cycles = 0,
            lastWin = -1,
            lastStun = -1,
            awaitReturn = false;
        let failures = 0;
        const off = sdk.onStateUpdate((s) => {
            if (s.bank.isOpen) {
                const balance = count(s.bank.items, 995);
                if (balance > high) {
                    high = balance;
                    awaitReturn = true;
                }
            }

            for (const m of s.gameMessages) {
                if (m.type !== 0 || m.sender || m.tick < start.tick) continue;
                if (m.tick > lastWin && m.text.startsWith('You pick the ')) {
                    lastWin = m.tick;
                    wins++;
                    if (awaitReturn) {
                        cycles++;
                        awaitReturn = false;
                    }
                }
                if (m.tick > lastStun && m.text.startsWith('You fail to pick')) {
                    lastStun = m.tick;
                    stuns++;
                }
            }
        });
        const done = () => state().tick - start.tick >= Number(BUDGET);
        if (MODE === 'script') {
            const { adventure } = await import('../../tasks/adventure');
            const stop = Symbol();
            try {
                await adventure(ctx, async () => {
                    if (done()) throw stop;
                }).pickpocket('knights', true);
            } catch (e) {
                if (e !== stop) throw e;
            }
        } else {
            let credited = 0;
            while (!done()) {
                const before = frame(),
                    prior = wins;
                const s = state();
                if (!s.player || s.player.isDead) {
                    await sdk.waitForTicks(1);
                    continue;
                }
                const options = agent
                    ? choices({
                          ...s,
                          player: s.player,
                          nearbyLocs: [
                              ...scan,
                              ...s.nearbyLocs.filter(
                                  (t) => !scan.some((b) => t.id === b.id && t.x === b.x && t.z === b.z),
                              ),
                          ],
                      })
                    : [];
                const outstanding = pending?.observe(s.tick, count(s.inventory, 385), before.coins);
                const ui = interfaces?.observe(s.tick, s.bank.isOpen);
                const history = recent?.observe(count(s.inventory, 385), before.coins);
                const elapsed =
                    clock && process.env.RS_KNIGHTS_CLOCK !== 'snapshot'
                        ? sinceEarning(s.tick, start.tick, lastWin)
                        : clock?.observe(s.tick, before.coins, s.bank.isOpen ? count(s.bank.items, 995) : undefined);
                const order = agent
                    ? audited(
                          agent,
                          {
                              x: s.player.worldX,
                              z: s.player.worldZ,
                              hp: s.player.hp,
                              food: count(s.inventory, 385),
                              gp: before.coins,
                              pending: outstanding,
                              ui,
                              history,
                              elapsed,
                              bank: s.bank.isOpen,
                              stun: s.gameMessages.some(
                                  (m) => m.type === 0 && m.tick >= s.tick - 4 && /stunned|fail to pick/i.test(m.text),
                              ),
                          },
                          options,
                          draw!,
                      )
                    : undefined;
                const a = order?.a ?? actor.act({ ...s, player: s.player });
                if (order)
                    log.push(
                        JSON.stringify([
                            s.tick,
                            s.player.worldX,
                            s.player.worldZ,
                            s.player.hp,
                            before.coins,
                            count(s.inventory, 385),
                            s.bank.isOpen,
                            order.span,
                            a,
                            ...(pending ? [outstanding ?? null, order.hidden ?? null] : []),
                            ...(interfaces ? [ui ?? null, order.withoutUI ?? null] : []),
                            ...(recent ? [history ?? null, order.withoutHistory ?? null] : []),
                            ...(model.spatial ? [order.withoutSpatial ?? null, order.withoutQuantity ?? null] : []),
                            ...(clock
                                ? [elapsed, order.withoutDestinations ?? null, order.withoutClock ?? null]
                                : []),
                        ]),
                    );
                actions[a.kind] = (actions[a.kind] ?? 0) + 1;
                recent?.sent(a);
                const r = await execute(sdk, a);
                if (r && !r.success) failures++;
                else {
                    pending?.sent(a, s.tick);
                    interfaces?.sent(a, s.tick);
                }
                const wait =
                    Math.min(order?.span ?? 1, start.tick + Number(BUDGET) - before.tick) -
                    (state().tick - before.tick);
                if (wait > 0) await sdk.waitForTicks(wait);
                const after = frame();
                const confirmed = Math.min(wins, Math.max(0, high - start.coins) / 50);
                const reward =
                    0.2 * (wins - prior) +
                    0.8 * (confirmed - credited) -
                    0.002 * (after.tick - before.tick) -
                    10 * +(before.life !== after.life);
                credited = confirmed;
                if (MODE === 'train')
                    (agent ?? actor).learn(Math.max(-10, Math.min(10, reward)), after.tick - before.tick);
            }
        }
        const end = frame();
        if (agent) writeFileSync(DIR + '/orders.jsonl', log.join('\n'));
        // Stop all orders, charge a fixed drain for outstanding interactions, then tear down.
        await sdk.waitForTicks(48);
        const settled = frame();
        off();
        if (state().bank.isOpen || state().modalInterface !== -1 || state().dialog?.isOpen) {
            await sdk.sendCloseModal();
            await sdk.waitForTicks(3);
        }
        writeFileSync(
            DIR + '/play.json',
            JSON.stringify({
                start,
                end,
                settled,
                wins,
                stuns,
                high,
                cycles,
                actions,
                failures,
                updates: model.updates,
                deaths: state().player!.respawnCount,
            }),
        );
        if (MODE === 'train') writeFileSync(DIR + '/model.json', JSON.stringify(model));
    },
    { printState: false },
);
if (!result.success) process.exitCode = 1;
