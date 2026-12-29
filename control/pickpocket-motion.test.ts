import { expect, test } from 'bun:test';
import type { BotWorldState, NearbyNpc } from '../sdk/types';
import { pocketMotion } from './tasks/pickpocket-motion';

function fixture() {
    const target = { index: 3585, id: 23, tileX: 10, tileZ: 20, x: 9, z: 20 } as NearbyNpc;
    const state = { tick: 100, inGame: true, player: { worldX: 9, worldZ: 20, level: 0, lifeId: 1 },
        nearbyNpcs: [target] } as BotWorldState;
    let now = 0;
    const listeners = new Set<(state: BotWorldState) => void>();
    const tracker = pocketMotion({
        getState: () => state,
        onStateUpdate(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    }, () => now);
    function step(x: number, ticks = 1, ms = 400) {
        state.tick += ticks;
        state.player!.worldX = x;
        now += ms;
        for (const listener of listeners) listener(state);
    }
    return { tracker, target, state, step, listeners };
}

test('separates moving with a previously contacted Knight from the stationary result on the same attempt', () => {
    const { tracker, target, step, listeners } = fixture();
    tracker.contact(target);
    target.tileX = 12;
    const attempt = tracker.observe(target);
    step(9, 0, 15);
    step(11, 1, 396);
    step(11);
    attempt.unsubscribe();
    step(11);
    expect(listeners.size).toBe(0);
    expect(attempt.timing).toEqual({ following: { ticks: 1, ms: 411 }, stationary: { ticks: 1, ms: 400 } });
});

test('bank return survives retry, overrides switching and ends on contact, while formation has its own interval', () => {
    const { tracker, target, step } = fixture();
    tracker.contact(target);
    tracker.banked();
    target.index++;
    target.tileX = 16;
    const first = tracker.observe(target);
    step(11);
    first.unsubscribe();
    expect(first.timing).toEqual({ returning: { ticks: 1, ms: 400 } });
    const retry = tracker.observe(target);
    step(13);
    step(15);
    step(15);
    retry.unsubscribe();
    expect(retry.timing).toEqual({ returning: { ticks: 2, ms: 800 }, stationary: { ticks: 1, ms: 400 } });
    tracker.contact(target);
    target.index++;
    target.tileX = 18;
    const change = tracker.observe(target);
    step(17);
    change.unsubscribe();
    expect(change.timing).toEqual({ switching: { ticks: 1, ms: 400 } });
    const ring = tracker.observe(target, true);
    step(19);
    ring.unsubscribe();
    expect(ring.timing).toEqual({ positioning: { ticks: 1, ms: 400 } });
});

test('first contact, stale frames, skipped ticks, teleport and respawn do not fabricate movement', () => {
    const { tracker, state, target, step } = fixture();
    const unknown = tracker.observe(target);
    step(8);
    step(9, 3);
    step(25);
    state.nearbyNpcs = [];
    step(25);
    unknown.unsubscribe();
    expect(unknown.timing).toEqual({});
    tracker.contact(target);
    tracker.banked();
    const interrupted = tracker.observe(target);
    state.nearbyNpcs = [target];
    state.player!.lifeId++;
    step(24);
    interrupted.unsubscribe();
    expect(interrupted.timing).toEqual({});
    tracker.reset();
    target.index++;
    const fresh = tracker.observe(target);
    step(23);
    fresh.unsubscribe();
    expect(fresh.timing).toEqual({});
});

test('recognizes a Knight changing tile mid-operation, ignoring render offsets', () => {
    const { tracker, target, step } = fixture();
    tracker.contact(target);
    const observation = tracker.observe(target);
    target.x++;
    step(9);
    target.tileX = 11;
    step(10);
    observation.unsubscribe();
    expect(observation.timing).toEqual({ stationary: { ticks: 1, ms: 400 }, following: { ticks: 1, ms: 400 } });
});

test('only coordinated moves start a formation observation, including cleanup on interrupted walks', async () => {
    const { pocketFormation } = await import('./tasks/pickpocket-position');
    const { tracker, target, state, step, listeners } = fixture();
    Object.assign(state.player!, { name: 'Beta' });
    target.x = 10;
    target.distance = 1;
    const sdk = {
        getState: () => state,
        canRouteToTile: async () => true,
        sendWalk: async () => ({ success: true }),
        waitForTicks: async () => step(10),
    };
    state.nearbyPlayers = [];
    const timings: ReturnType<typeof tracker.observe>[] = [];
    const move = pocketFormation({ sdk } as unknown as import('../sdk/runner').ScriptContext, {
        ...tracker,
        observe(npc, formation) {
            const observation = tracker.observe(npc, formation);
            timings.push(observation);
            return observation;
        },
    });
    expect(await move(target)).toBeFalse();
    expect(timings).toHaveLength(0);
    state.nearbyPlayers = [{ name: 'Alpha', animId: 881, x: 9, z: 20 }] as BotWorldState['nearbyPlayers'];
    expect(await move(target)).toBeTrue();
    expect(timings[0]?.timing).toEqual({ positioning: { ticks: 1, ms: 400 } });
    expect(listeners.size).toBe(0);
    sdk.sendWalk = async () => { throw new Error('cancelled walk'); };
    await expect(move(target)).rejects.toThrow('cancelled walk');
    expect(listeners.size).toBe(0);
});
