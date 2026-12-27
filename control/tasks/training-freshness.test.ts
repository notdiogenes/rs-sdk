import { expect, test } from 'bun:test';
import type { BotWorldState } from '../../sdk/types';
import { fixture, item } from '../test-fixtures/fishing-bank';
import { recoverQuestLife } from './quests/recover-life';
import { executeToolkitQuest } from './quests/toolkit-quest';
import { trainSkill } from './skill-training';
import { StaleSupplyState } from './supply-freshness';

function learner() {
    const f = fixture('catherby', [item(305)]);
    const { state } = f;
    const fishing = state.skills.find(s => s.name === 'Fishing')!;
    fishing.level = fishing.baseLevel = 19;
    state.nearbyNpcs[0]!.optionsWithIndex = [{ text: 'Net', opIndex: 1 }];
    state.questJournal = { 8438: 'in-progress' };
    return f;
}

test('a stale Net route returns to the journal after two fresh living ticks, without replaying a completed step', async () => {
    const { ctx, state } = learner();
    const { sdk } = ctx;
    const listeners = new Set<(s: BotWorldState) => void>();
    const visits: number[] = [];
    let latest = state, age = 0, casts = 0;
    Object.assign(sdk, {
        waitForReady: async () => latest,
        getState: () => latest,
        getStateAge: () => age,
        onStateUpdate(cb: (s: BotWorldState) => void) {
            listeners.add(cb);
            return () => listeners.delete(cb);
        },
        onConnectionStateChange: () => () => {},
        async sendInteractNpc(index: number, option: number) {
            expect([index, option]).toEqual([1, 1]);
            casts++;
            age = 12_001;
            return { success: false, reason: 'route_search_unavailable', message: 'Planner unavailable' };
        },
    });
    Object.assign(ctx.bot, { closeInterface: async () => {} });
    const publish = async (tick: number, complete = false) => {
        latest = { ...state, tick, questJournal: { 8438: complete ? 'complete' : 'in-progress' } };
        for (const listener of [...listeners]) listener(latest);
        await Bun.sleep(0);
    };
    const run = recoverQuestLife(ctx, () => {
        visits.push(latest.tick);
        return executeToolkitQuest(ctx, 'Death Plateau', 8438,
            () => trainSkill(ctx, 'fish-sharks', 'Fishing', 20));
    });
    await Bun.sleep(0);
    expect(casts).toBe(1);
    await publish(2);
    age = 0;
    await publish(3);
    await publish(3);
    expect(visits).toEqual([1]);
    await publish(4, true);
    await run;
    expect(visits).toEqual([1, 4]);
    expect(casts).toBe(1);
    expect(listeners.size).toBe(0);
});

test.each(['dead', 'unavailable', 'changed-life', 'stale'])('classify %s on a failed Net cast', async reason => {
    const { ctx, state } = learner();
    let age = 0;
    ctx.sdk.getStateAge = () => age;
    ctx.sdk.sendInteractNpc = async () => {
        age = 12_001;
        if (reason === 'dead') state.player!.isDead = true;
        if (reason === 'unavailable') state.inGame = false;
        if (reason === 'changed-life') state.player!.lifeId++;
        return { success: false, reason: 'route_search_unavailable', message: 'Planner unavailable' };
    };
    const error = await trainSkill(ctx, 'fish-sharks', 'Fishing', 20).catch(e => e);
    expect(error.message).toContain('Fishing requires a fresh game state');
    expect(error instanceof StaleSupplyState).toBe(reason === 'stale');
});

test('the training checkpoint distinguishes stale state from a dead or unavailable player', async () => {
    const { ctx, state } = learner();
    ctx.sdk.getStateAge = () => 10_001;
    for (const reason of ['stale', 'dead', 'unavailable']) {
        state.player!.isDead = reason === 'dead';
        state.inGame = reason !== 'unavailable';
        const error = await trainSkill(ctx, 'fish-sharks', 'Fishing', 20).catch(e => e);
        expect(error.message).toContain('Fishing training requires fresh state');
        expect(error instanceof StaleSupplyState).toBe(reason === 'stale');
    }
});
