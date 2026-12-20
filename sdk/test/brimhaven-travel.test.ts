import { executionContext } from '../execution-context';
import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { BotSDK } from '../index';
import { allTransports, planMultiLevel, type Coord, type Leg, type Portal } from '../navgrid/levels';
import { solveToolkitRoute } from '../navgrid/planner-engine';
import { coinsBeforeTransport, coinsForTransportRoute, transportCoinCharge } from '../navgrid/requirements';
import { executeToolkitRoute } from '../navgrid/travel-executor';
import type { BotWorldState } from '../types';

const transport = (id: string) => allTransports().find(p => p.id === id)!;
const ferry = () => transport('ship-ardougne-brimhaven');
const cave = () => transport('brimhaven-dungeon-enter');
const closed = { isOpen: false, isWaiting: false, options: [] };
const ack = { success: true, message: 'Dispatched' };
const leg = (p: Portal): Leg => ({ waypoints: [{ x: p.x, z: p.z }], portal: p });

function fixture(at: Coord, coins: number) {
    let state = {
        inGame: true, tick: 100, revision: 100, gameMessages: [], recentDialogs: [],
        inventory: coins ? [{ id: 995, name: 'Coins', slot: 0, count: coins }] : [],
        equipment: [], skills: [], nearbyNpcs: [], nearbyLocs: [], dialog: closed,
        interface: { isOpen: false, interfaceId: 0, options: [] },
        player: { worldX: at.x, worldZ: at.z, level: at.level, lifeId: 1, isDead: false },
    } as unknown as BotWorldState;
    const sdk = new BotSDK({ botUsername: 'brimhaven-replay' });
    const update = (patch: Partial<BotWorldState>) => { state = { ...state, tick: state.tick + 1, revision: state.revision! + 1, ...patch }; };
    const move = (to: Coord) => update({ player: { ...state.player!, worldX: to.x, worldZ: to.z, level: to.level } });
    const page = (id: string, text: string, options = [{ index: 1, text: 'Click here to continue' }]) => update({
        dialog: { isOpen: true, isWaiting: false, pageId: id, options,
            allComponents: [{ id: 1, type: 4, buttonType: 0, option: '', text }] },
    });
    const spend = (amount: number, text: string) => update({
        inventory: state.inventory.map(i => ({ ...i, count: i.count - amount })).filter(i => i.count),
        gameMessages: [...state.gameMessages, { type: 0, text, sender: '', fromSelf: false, tick: state.tick + 1, observationId: state.revision! + 1 }],
    });
    Object.assign(sdk, {
        getState: () => state, getInventory: () => state.inventory,
        onStateUpdate: () => () => {},
        async waitForCondition(ready: (s: BotWorldState) => boolean) {
            if (!ready(state)) throw new Error('waitForCondition timed out');
            return state;
        },
    });
    const walk = async (to: Coord) => { move(to); return ack; };
    return { sdk, get state() { return state; }, page, update, spend, move, walk };
}

test('real planner reserves both ferry and dungeon fares, reporting a proven underfunded route', () => {
    const start = ferry(), end = cave().dest;
    const opts = { graph: 'v3' as const, maxPortals: 6, maxMs: 30_000, travel: false };
    const funded = () => planMultiLevel(start, end, { ...opts, transports: { coins: 905 } });
    const route = funded()!;
    assert.deepEqual(route.flatMap(l => l.portal?.id ?? []),
        ['ship-ardougne-brimhaven', 'plank-brimhaven-off', 'brimhaven-dungeon-enter']);
    assert.equal(coinsForTransportRoute(route), 905);
    const denied = solveToolkitRoute({ id: 1, from: start, to: end, opts: { ...opts, transports: { coins: 875 } } });
    assert.equal(denied.plan, null);
    assert.equal(denied.reason, 'insufficient_transport_funds');
    assert.match(denied.error!, /905 gp.*875 gp/);
    assert.ok(funded(), 'the funded route remains cacheable after the underfunded query');
    const nearby = planMultiLevel({ x: 2745, z: 3152, level: 0 }, end, { ...opts, transports: { coins: 0 } });
    assert.ok(nearby?.some(l => l.portal?.id === cave().id));
}, 90_000);

test('variable cart fare reservation is exact at the minimum, percentage and maximum boundaries', () => {
    const cart = transport('cart-brimhaven-shilo');
    for (const need of [0, 10, 200, 875, 4000, 99999]) {
        const coins = coinsBeforeTransport(cart, need);
        assert.ok(coins - transportCoinCharge(cart, coins) >= need);
        assert.ok(coins - 1 - transportCoinCharge(cart, coins - 1) < need);
    }
});

for (const mode of ['ordinary', 'crandor', 'unmatched'] as const) {
    test('Barnaby chooses the intended destination: ' + mode, async () => {
        const p = ferry(), f = fixture(p, 30), clicked: string[] = [];
        f.update({ nearbyNpcs: [{ id: 381, index: 42, x: 2679, z: 3275, distance: 4, optionsWithIndex: [{ opIndex: 1, text: 'Talk-to' }] }] as BotWorldState['nearbyNpcs'] });
        Object.assign(f.sdk, {
            async sendInteractNpc() {
                const labels = mode === 'crandor' ? ["I'd rather go to Crandor Isle.", 'Yes please.', 'No, thank you.']
                    : mode === 'unmatched' ? ['Unknown destination', 'No, thank you.'] : ['Yes please.', 'No, thank you.'];
                f.page('options', '', labels.map((text, i) => ({ index: i + 1, text })));
                return ack;
            },
            async sendClickDialog(index: number) {
                const option = f.state.dialog.options.find(o => o.index === index)!;
                clicked.push(option.text);
                assert.equal(option.text, 'Yes please.');
                f.spend(30, 'You pay the 30 coins...');
                f.move(p.dest);
                return ack;
            },
        });
        const logs: string[] = [];
        const result = await executeToolkitRoute(f.sdk, f.state.player!, [leg(p)], p.dest, 0, f.walk, message => logs.push(message));
        assert.equal(result.success, mode !== 'unmatched');
        assert.deepEqual(clicked, mode === 'unmatched' ? [] : ['Yes please.']);
        if (mode === 'unmatched') {
            assert.equal(result.reason, 'transport_dialogue_unconfirmed');
            assert.ok(logs.some(m => m.includes('Toolkit leg 1/1') && m.includes('failed during transition execution or landing confirmation')));
        }
    }, 30_000);
}

for (const [paid, coins] of [[true, 0], [true, 875], [false, 875], [false, 5]] as const) {
    test('Saniboch admission: paid=' + paid + ', coins=' + coins, async () => {
        const p = cave(), f = fixture(p, coins);
        let admitted = paid, treeOps = 0, payOps = 0;
        f.update({ nearbyNpcs: [{ id: 1595, index: 42, x: 2745, z: 3152, distance: 2, optionsWithIndex: [{ opIndex: 3, text: 'Pay' }] }] as BotWorldState['nearbyNpcs'] });
        Object.assign(f.sdk, {
            async scanNearbyLocs() {
                return [{ id: p.locId, level: p.level, x: p.x, z: p.z, reachable: true, optionsWithIndex: [{ opIndex: 1, text: 'Enter' }] }];
            },
            async sendInteractLoc() {
                treeOps++;
                if (admitted) { admitted = false; f.move(p.dest); f.update({ dialog: closed }); }
                else f.page('refusal', "You can't go in there without paying!");
                return ack;
            },
            async sendInteractNpc() {
                payOps++;
                assert.ok(!admitted && coins >= 875);
                f.spend(875, 'You pay Saniboch 875 coins.');
                admitted = true;
                f.page('payment-box', 'You give Saniboch 875 coins.');
                return ack;
            },
        });
        const result = await executeToolkitRoute(f.sdk, f.state.player!, [leg(p)], p.dest, 0, f.walk);
        assert.equal(result.success, paid || coins >= 875);
        assert.equal(payOps, !paid && coins >= 875 ? 1 : 0);
        assert.equal(treeOps, payOps ? 2 : 1);
        assert.equal(f.state.inventory.reduce((n, i) => n + i.count, 0), coins - 875 * payOps);
        if (!result.success) assert.equal(result.reason, 'insufficient_transport_funds');
    });
}

test('a stale underfunded multi-edge plan cannot spend the first ferry fare', async () => {
    const p = ferry(), f = fixture(p, 875);
    Object.assign(f.sdk, { async sendInteractNpc() { assert.fail('must not board'); } });
    const result = await executeToolkitRoute(f.sdk, f.state.player!, [leg(p), leg(transport('plank-brimhaven-off')), leg(cave())], cave().dest, 0, f.walk);
    assert.equal(result.reason, 'insufficient_transport_funds');
    assert.equal(f.state.inventory[0]!.count, 875);
});

test('Fishing Guild to the Brimhaven dragon chamber needs more than six transitions', async () => {
    const { solveToolkitRoute } = await import('../navgrid/planner-engine');
    const from = { x: 2586, z: 3418, level: 0 }, to = { x: 2740, z: 9510, level: 0 };
    const transports = { coins: 5000, hasAxe: true, stats: { woodcutting: 34, agility: 34 } };
    const solve = (maxPortals: number, hasAxe: boolean) => solveToolkitRoute({
        id: 1, from, to, opts: { graph: 'v3', maxPortals, maxMs: 30000, transports: { ...transports, hasAxe } },
    });
    assert.equal(solve(6, true).plan, null);
    const route = solve(12, true).plan;
    assert.ok(route);
    assert.deepEqual(route.flatMap(leg => leg.portal?.id ?? []), [
        'ship-ardougne-brimhaven', 'plank-brimhaven-off', 'brimhaven-dungeon-enter',
        'brim-vine1-w', 'brim-stones-s', 'brim-vine4-e', 'brim-vine5-e',
    ]);
    assert.equal(solve(12, false).plan, null);
}, 90000);


test('A Pirate command coordinates are separated from the reachable Brimhaven chamber', () => {
    const from = { x: 2655, z: 3283, level: 0 };
    const target = { x: 2735, z: 9500, level: 0 };
    const reachable = { x: 2738, z: 9500, level: 0 };
    const chamber = { x: 2740, z: 9508, level: 0 };
    const opts = { graph: 'v3' as const, maxPortals: 12, maxMs: 30_000,
        transports: { coins: 5000, hasAxe: true, stats: { woodcutting: 99, agility: 99 } } };
    assert.equal(planMultiLevel(from, target, opts), null);
    const route = planMultiLevel(from, reachable, opts);
    assert.ok(route);
    assert.deepEqual(route.flatMap(l => l.portal?.id ?? []), [
        'ship-ardougne-brimhaven', 'plank-brimhaven-off', 'brimhaven-dungeon-enter',
        'brim-vine1-w', 'brim-stones-s', 'brim-vine4-e', 'brim-vine5-e',
    ]);
    assert.deepEqual(route.at(-1)?.waypoints.at(-1), { x: reachable.x, z: reachable.z });
    assert.ok(planMultiLevel(from, chamber, opts));
    assert.equal(planMultiLevel(chamber, target, opts), null);
}, 90_000);

test('toolkit failure logs identify the numbered leg and failed approach, before dispatch', async () => {
    const p = ferry(), f = fixture(p, 1000), logs: string[] = [];
    Object.assign(f.sdk, { async sendInteractNpc() { assert.fail('must not board'); } });
    const route: Leg[] = [{ waypoints: [{ x: p.x, z: p.z }, { x: p.x + 1, z: p.z }], portal: p }, leg(cave())];
    const result = await executeToolkitRoute(f.sdk, f.state.player!, route, cave().dest, 0,
        async () => ({ success: false, reason: 'no_path', message: 'Blocked approach' }), m => logs.push(m));
    assert.equal(result.success, false);
    assert.ok(logs.some(m => m.includes('Toolkit leg 1/2') && m.includes('walking approach')));
    assert.ok(logs.some(m => m.includes('Toolkit leg 1/2') && m.includes('failed during walking approach: Blocked approach')));
    assert.ok(!logs.some(m => m.includes('Toolkit leg 2/2')));
});

for (const mode of ['stale-before-plank', 'late-stale-rejection', 'rejection-without-landing'] as const) {
    test('ferry to gangplank: ' + mode, async () => {
        const p = ferry(), plank = transport('plank-brimhaven-off'), f = fixture(p, 30);
        const clicked: string[] = [], reports: string[] = [];
        let plankDispatched = false, steps = 0;
        f.update({ nearbyNpcs: [{ id: 381, index: 42, x: 2679, z: 3275, distance: 4, optionsWithIndex: [{ opIndex: 1, text: 'Talk-to' }] }] as BotWorldState['nearbyNpcs'] });
        Object.assign(f.sdk, {
            async sendInteractNpc() {
                f.page('ferry-choice', '', [{ index: 1, text: 'Yes please.' }, { index: 2, text: 'No, thank you.' }]);
                return ack;
            },
            async sendClickDialog(index: number) {
                clicked.push(f.state.dialog.pageId!);
                if (f.state.dialog.pageId === 'ferry-choice') {
                    assert.equal(index, 1);
                    f.spend(30, 'You pay the 30 coins...');
                    f.move(p.dest);
                    if (mode === 'stale-before-plank') f.page('old-ferry-continue', 'Yes please.');
                    else f.update({ dialog: closed });
                    return ack;
                }
                assert.ok(plankDispatched);
                return { success: false, reason: 'client_rejected', message: 'Failed to click dialog option' };
            },
            async scanNearbyLocs() {
                return [{ id: plank.locId, x: plank.x, z: plank.z, level: plank.level, reachable: true,
                    optionsWithIndex: [{ opIndex: 1, text: 'Cross' }] }];
            },
            async sendInteractLoc(x: number, z: number, id: number, op: number) {
                assert.deepEqual({ x, z, id, op }, { x: plank.x, z: plank.z, id: plank.locId, op: 1 });
                assert.equal(plankDispatched, false, 'do not double-dispatch the gangplank');
                plankDispatched = true;
                // The game disembark script first moves on floor 1, then
                // p_delay(0) before jumping to floor 0.
                f.move({ x: 2774, z: 3234, level: 1 });
                if (mode !== 'stale-before-plank') f.page('late-ferry-continue', 'Yes please.');
                return ack;
            },
            async waitForCondition(ready: (state: BotWorldState) => boolean) {
                if (ready(f.state)) return f.state;
                if (plankDispatched && mode !== 'rejection-without-landing') {
                    steps++;
                    f.update({ dialog: closed });
                    f.move(plank.dest);
                    if (ready(f.state)) return f.state;
                }
                throw new Error('waitForCondition timed out');
            },
        });
        const legs: Leg[] = [leg(p), { waypoints: [{ x: p.dest.x, z: p.dest.z }], portal: plank }];
        const outcome = await executeToolkitRoute(f.sdk, f.state.player!, legs, plank.dest, 0, f.walk, m => reports.push(m));
        assert.ok(plankDispatched);
        assert.deepEqual(clicked, mode === 'stale-before-plank' ? ['ferry-choice'] : ['ferry-choice', 'late-ferry-continue']);
        assert.equal(outcome.success, mode !== 'rejection-without-landing');
        if (mode === 'rejection-without-landing') {
            assert.equal(outcome.reason, 'transport_dialogue_unconfirmed');
            assert.match(outcome.message, /client_rejected/);
            assert.equal(f.state.player!.level, 1);
        } else {
            assert.equal(steps, 1);
            assert.equal(f.state.player!.level, 0);
            assert.ok(reports.some(m => m.includes('Toolkit leg 2/2') && m.includes('transition completed')));
        }
    });
}

for (const mode of ['moving', 'blocked', 'missing-receipt'] as const) {
    test('behind Brimhaven entrance: ' + mode, async () => {
        const p = cave(), from = { x: 2743, z: 3157, level: 0 }, f = fixture(from, 2000);
        const locate = (x: number, z: number) => f.update({ nearbyNpcs: [{
            id: 1595, index: 612, name: 'Saniboch', x: 2745, z: 3152, tileX: x, tileZ: z, size: 1,
            reachable: true, optionsWithIndex: [{ opIndex: 3, text: 'Pay' }],
        }] as BotWorldState['nearbyNpcs'] });
        locate(2744, 3152);
        let probes = 0, pays = 0, walks = 0, admitted = false;
        Object.assign(f.sdk, {
            async scanNearbyLocs() {
                return [{ ...p, id: p.locId, optionsWithIndex: [{ opIndex: 1, text: 'Enter' }] }];
            },
            async sendInteractLoc() {
                probes++;
                if (admitted) f.move(p.dest);
                else f.page('refusal-' + probes, "You can't go in there without paying!");
                return ack;
            },
            async sendInteractNpc(index: number, op: number) {
                assert.deepEqual([index, op], [612, 3]);
                assert.equal(probes, ++pays, 'each attempt requires a separate admission refusal');
                assert.equal(admitted, false);
                const n = f.state.nearbyNpcs[0]!, player = f.state.player!;
                assert.equal(Math.abs(n.tileX! - player.worldX) + Math.abs(n.tileZ! - player.worldZ), 1);
                f.update({ dialog: closed });
                if (mode === 'blocked' && pays === 1) {
                    f.spend(0, "I can't reach that!");
                    locate(2746, 3152);
                    return ack;
                }
                admitted = true;
                f.spend(875, mode === 'missing-receipt' ? '' : 'You pay Saniboch 875 coins.');
                return ack;
            },
        });
        const result = await executeToolkitRoute(f.sdk, f.state.player!, [{ waypoints: [from], portal: p }], p.dest, 0,
            async to => {
                if (!admitted && ++walks === 1 && mode === 'moving') locate(2746, 3152);
                return f.walk(to);
            }, undefined, async () => 'current');
        assert.ok(result.success, result.message);
        assert.equal(pays, mode === 'blocked' ? 2 : 1);
        assert.equal(probes, pays + 1);
        assert.equal(f.state.inventory[0]!.count, 1125);
        assert.equal(walks, mode === 'missing-receipt' ? 1 : 2);
    }, 30_000);
}

for (const mode of ['contested', 'missing', 'busy', 'late-landing', 'cancel', 'death', 'lost-axe'] as const) {
    test('Brimhaven vine crossing: ' + mode, async () => {
        const p = transport('brim-vine4-e'), start = { ...p.stand!, level: 0 }, f = fixture(start, 0);
        const vine = { x: p.x, z: p.z, level: 0, id: p.locId, reachable: true,
            optionsWithIndex: [{ opIndex: 1, text: 'Chop-down' }] } as BotWorldState['nearbyLocs'][number];
        const controller = new AbortController();
        let sends = 0, step = 0;
        f.update({
            nearbyLocs: mode === 'missing' ? [] : [vine],
            inventory: [{ id: 1355, name: 'Mithril axe', count: 1, slot: 0, optionsWithIndex: [] }],
            skills: [{ name: 'Woodcutting', level: 99 }] as BotWorldState['skills'],
        });
        Object.assign(f.sdk, {
            async scanNearbyLocs() {
                if (mode === 'late-landing' && sends) f.move(p.dest);
                return f.state.nearbyLocs;
            },
            async sendInteractLoc() {
                assert.equal(f.state.player!.worldX, start.x);
                assert.ok(f.state.nearbyLocs.includes(vine));
                assert.notEqual(f.state.player!.animId, 871);
                sends++;
                if (mode === 'missing' || (mode === 'contested' && sends === 4)) f.move(p.dest);
                return ack;
            },
            async waitForCondition(ready: (s: BotWorldState) => boolean) {
                if (ready(f.state)) return f.state;
                assert.ok(++step <= 12, 'unexpected retry');
                if (mode === 'cancel') controller.abort(new Error('stopped at vine'));
                const player = { ...f.state.player!, isDead: mode === 'death', animId: mode === 'busy' ? 871 : -1 };
                f.update({ player, nearbyLocs: step % 2 ? [] : [vine], inventory: mode === 'lost-axe' ? [] : f.state.inventory });
                if (mode === 'busy' && step === 8) f.move(p.dest);
                assert.ok(ready(f.state));
                return f.state;
            },
        });
        const run = executionContext.run({ signal: controller.signal }, () =>
            executeToolkitRoute(f.sdk, f.state.player!, [{ waypoints: [start], portal: p }], p.dest, 0, f.walk));
        if (mode === 'cancel') await assert.rejects(run, /stopped at vine/);
        else {
            const result = await run;
            assert.equal(result.success, mode !== 'death' && mode !== 'lost-axe', result.message);
        }
        assert.equal(sends, mode === 'contested' ? 4 : 1);
    });
}
