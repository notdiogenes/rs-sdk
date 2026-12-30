import { expect, test } from 'bun:test';
import { progress, TARGET, type BarrowsContext } from './context';
import { confirmSix, StandaloneProgress } from './standalone';

function fixture(points: number[], step = 1) {
    const standalone = new StandaloneProgress();
    for (let id = 2025; id <= 2030; id++) standalone.credit(id);
    let index = 0;
    const state = {
        tick: 10, inGame: true, combatTargetTelemetryVersion: 2,
        player: { worldX: 3551, worldZ: 9694, level: 0, hp: 99, lifeId: 1 },
        prayers: { prayerPoints: points[0]!, prayerLevel: 43, activePrayers: Array(15).fill(false) },
        inventory: [],
    };
    const ctx = {
        standalone, log() {}, bot: { deactivateAllPrayers() {} },
        sdk: { getState: () => state, getStateAge: () => 1, waitForTicks() {
            state.tick += step;
            state.prayers.prayerPoints = points[++index] ?? state.prayers.prayerPoints;
        } },
    } as unknown as BarrowsContext;
    function cap() {
        for (let i = 0; i < 5; i++) standalone.credit(2036);
    }
    return { ctx, state, standalone, cap };
}

test('standalone counts distinct brothers, caps levels and keeps each expedition separate', () => {
    const { ctx, standalone, cap } = fixture([30, 16]);
    standalone.credit(2025);
    expect(progress(ctx)).toMatchObject({ kills: 63, brothers: 6, levels: 656, potential: 668, count: 6 });
    expect(() => standalone.credit(2038)).toThrow();
    expect(new StandaloneProgress().read().kills).toBe(0);
    cap();
    expect(progress(ctx)).toMatchObject({ count: 11, potential: TARGET });
    standalone.reset();
    expect(progress(ctx)).toMatchObject({ count: 0, kills: 0, tunnel: -1, potential: 0 });
});

test('a full drain only confirms six after reaching the cap in the current room', async () => {
    const { ctx, standalone, cap } = fixture([33, 33, 19]);
    await expect(confirmSix(ctx)).rejects.toThrow('chest progress');
    cap();
    await confirmSix(ctx);
    expect(standalone.sixConfirmed).toBe(true);
    standalone.reset();
    for (let i = 0; i < 5; i++) standalone.credit(2025 + i);
    cap();
    cap();
    expect(progress(ctx).potential).toBe(1010);
    await expect(confirmSix(ctx)).rejects.toThrow('chest progress');
    expect(standalone.sixConfirmed).toBe(false);
});

test('ambiguous drains, active prayers and changed sources cannot unlock the chest', async () => {
    const active = fixture([43, 43, 29]);
    active.state.prayers.activePrayers[0] = true;
    for (const f of [fixture([43, 30, 17]), fixture([14, 0]), fixture([32, 18], 2), active]) {
        f.cap();
        await expect(confirmSix(f.ctx)).rejects.toThrow();
        expect(f.standalone.sixConfirmed).toBe(false);
    }
    const { ctx, state } = fixture([32, 18]);
    Object.assign(state, { barrows: { layout: 0, kills: 0 } });
    expect(() => progress(ctx)).toThrow('source changed');
});

test('only a fresh door spawn can contribute once and only within its lifetime', () => {
    const { ctx, state, standalone } = fixture([43]);
    const npc = { index: 102, id: 2036, distance: 1, hp: null };
    const frame = Object.assign(state, { nearbyNpcs: [npc] });
    frame.player.worldX = 3568;
    frame.player.worldZ = 9717;
    let emit: (s: typeof frame) => void;
    Object.assign(ctx.sdk, { onStateUpdate(callback: typeof emit) { emit = callback; return () => {}; } });
    const stop = standalone.watchDoor(ctx.sdk, 'NE', 0);
    frame.tick++;
    frame.player.worldZ++;
    frame.nearbyNpcs.push({ ...npc, index: 103 });
    emit!(frame);
    stop();
    expect(standalone.freshSpawn(102, 2036, 11)).toBe(false);
    expect(standalone.freshSpawn(103, 2037, 11)).toBe(false);
    expect(standalone.freshSpawn(103, 2036, 11)).toBe(true);
    expect(standalone.freshSpawn(103, 2036, 511)).toBe(false);
    standalone.forgetSpawn(103);
    expect(standalone.freshSpawn(103, 2036, 12)).toBe(false);
});
