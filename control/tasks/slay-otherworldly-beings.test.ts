import { expect, test } from 'bun:test';
import { slayOtherworldlyBeings } from './slay-otherworldly-beings';

function context(player: object, age = 0) {
    return { sdk: { waitForReady: async () => {}, getStateAge: () => age,
        getState: () => ({ inGame: true, player }) }, bot: {} } as never;
}

const safePlayer = { level: 0, worldX: 3153, worldZ: 9578, hp: 99, maxHp: 99,
    isDead: false, lifeId: 1, combat: { inCombat: false } };

test('does not start from stale state, combat, or outside Zanaris', async () => {
    await expect(slayOtherworldlyBeings(context(safePlayer, 10_001))).rejects.toThrow('fresh living');
    await expect(slayOtherworldlyBeings(context({ ...safePlayer, combat: { inCombat: true } }))).rejects.toThrow('outside combat');
    await expect(slayOtherworldlyBeings(context({ ...safePlayer, worldX: 3000 }))).rejects.toThrow('Start in Zanaris');
    await expect(slayOtherworldlyBeings(context({ ...safePlayer, maxHp: 80 }))).rejects.toThrow('more than 80');
});
