// Local replay of an observation timeout after an actual citizen coin credit.
import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { runScript } from '../../../../sdk/runner';
import { ensureFood } from '../../../tasks/food';

const { SERVER, GATEWAY_URL, BOT_USERNAME } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') ||
    !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !/^sp[a-f0-9]{9}$/.test(BOT_USERNAME ?? '')) throw new Error('Expected an isolated local food replay.');

const result = await runScript(async ctx => {
    const { sdk, bot } = ctx;
    const getState = sdk.getState.bind(sdk);
    const getAge = sdk.getStateAge.bind(sdk);
    const pickpocket = bot.pickpocketNpc.bind(bot);
    const boundary = new Error('Funded food source selected');
    let triggered = false;
    let unsubscribe: (() => void) | undefined;
    function clearGap() {
        sdk.getState = getState;
        sdk.getStateAge = getAge;
        unsubscribe?.();
    }
    bot.pickpocketNpc = async target => {
        const before = getState();
        const taken = await pickpocket(target);
        const paid = getState();
        if (triggered || !before?.player || !paid?.player) return taken;
        const previous = countItems(before.inventory, 995), coins = countItems(paid.inventory, 995);
        if (coins <= previous) return taken;
        if (previous !== 272 || coins !== 275 || paid.player.lifeId !== before.player.lifeId ||
            paid.tick <= before.tick) throw new Error('Unexpected citizen coin credit.');
        triggered = true;
        sdk.getState = () => before;
        sdk.getStateAge = () => 11_001;
        auditEvent('setback', 'heroes-food-stale-injected', {
            frozenTick: before.tick, paidTick: paid.tick, before: previous, after: coins,
            lifeId: paid.player.lifeId, ageMs: 11_001, state: auditState(paid),
        });
        unsubscribe = sdk.onStateUpdate(next => {
            if (next.tick < paid.tick + 3) return;
            clearGap();
            auditEvent('check', 'heroes-food-stale-released', {
                tick: next.tick, lifeId: next.player?.lifeId, state: auditState(next),
            });
        });
        throw new Error('waitForCondition timed out');
    };
    try {
        try {
            await ensureFood(ctx, 8, {
                unavailable: new Map([['bank', 'Empty bank checked before the seeded handoff']]),
                coinSpots: [[3017, 3238]],
                beforeTravel: async () => {
                    if (triggered) throw boundary;
                },
            });
            throw new Error('Missing funded food handoff.');
        } catch (error) {
            if (error !== boundary) throw error;
        }
        const state = getState();
        if (!state?.player || getAge() > 10_000) throw new Error('Missing fresh state at the funded handoff.');
        auditEvent('milestone', 'heroes-food-stale-handoff', {
            tick: state.tick, lifeId: state.player.lifeId, state: auditState(state),
        });
    } finally {
        clearGap();
    }
}, { printState: false });
if (!result.success) {
    auditEvent('failure', 'heroes-food-stale-exit', { message: result.error?.message });
    process.exitCode = 1;
}
