import { expect, test } from 'bun:test';
import { fixture, item } from '../test-fixtures/fishing-bank';
import { makeRiverFish } from './river-fishing';

function trial(outcome: 'burns' | 'missing' | 'unbalanced' | 'stale' | 'empty') {
    const { ctx, state } = fixture('catherby', []);
    const log = { casts: 0, cooks: 0, drops: 0, reloads: 0 };
    state.nearbyNpcs[0]!.id = 315;
    state.nearbyNpcs[0]!.optionsWithIndex = [{ text: 'Lure', opIndex: 1 }];
    if (outcome === 'empty') state.skills.find(s => s.name === 'Fishing')!.baseLevel = 19;
    let age = 0;
    const success = { success: true, message: 'Observed' };
    Object.assign(ctx.sdk, {
        getStateAge: () => age,
        scanNearbyLocs: async () => [{ x: 2893, z: 3532, id: 2732, level: 0 }],
        sendInteractNpc: async () => {
            log.casts++;
            state.inventory.push(item(335));
            return success;
        },
        sendUseItemOnLoc: async () => {
            log.cooks++;
            if (outcome !== 'missing') state.inventory.pop();
            if (outcome === 'stale') age = 11000;
            if (outcome === 'burns' || outcome === 'stale') state.inventory.push(item(log.cooks > 6 ? 333 : 343));
            return success;
        },
        waitForCondition: async (check: (s: typeof state) => boolean) => {
            if (!check(state)) throw Error('waitForCondition timed out');
            return state;
        },
    });
    Object.assign(ctx.bot, { dropItem: async () => {
        expect(state.inventory.pop()?.id).toBe(343);
        log.drops++;
        return success;
    } });
    return { log, state, run: () => makeRiverFish(ctx, 1, {
        prepareTackle: async () => {}, reload: async () => { log.reloads++; },
    }) };
}

test('six verified trout burns can be replaced and cooked on the seventh attempt', async () => {
    const { run, log, state } = trial('burns');
    await run();
    expect(log).toEqual({ casts: 7, cooks: 7, drops: 6, reloads: 0 });
    expect(state.inventory.map(i => i.id)).toEqual([333]);
});

test.each(['missing', 'unbalanced', 'stale'] as const)('never recast on %s evidence', async outcome => {
    const { run, log } = trial(outcome);
    await expect(run()).rejects.toThrow(outcome === 'stale' ? 'same living player' : 'waitForCondition timed out');
    expect(log).toEqual({ casts: 1, cooks: 1, drops: 0, reloads: 0 });
});

test('an empty reload without the required level has a bounded failure', async () => {
    const { run, log } = trial('empty');
    await expect(run()).rejects.toThrow('No verified river fish cooking progress');
    expect(log.reloads).toBe(4);
});
