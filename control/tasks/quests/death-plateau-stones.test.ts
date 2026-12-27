import { expect, test } from 'bun:test';
import type { QuestContext } from './shared';
import { placePlateauStone } from './death-plateau';

const stone = { id: 3110, at: [2894, 3562], mechanism: 3676 } as const;
function fixture(mode: 'unchanged' | 'rejected' | 'lost' | 'moved' | 'stuck') {
    const player = { level: 0, isDead: false, lifeId: 2 };
    const inventory = [{ id: stone.id, count: 1, slot: 7 }];
    const slots: number[] = [];
    const ctx = { sdk: {
        getState: () => ({ player, tick: 16 }),
        getInventory: () => inventory,
        scanNearbyLocs: async () => [{ id: stone.mechanism, level: 0, x: 2894, z: 3562 }],
        scanGroundItems: async () => mode === 'moved' ? [{ id: 3110, x: 2894, z: 3562 }] : [],
        sendUseItemOnLoc: async (slot: number) => {
            slots.push(slot);
            if (mode === 'lost') player.lifeId++;
            if (slots.length > 1 && mode !== 'stuck') inventory.pop();
            if (slots.length === 1) inventory[0]!.slot = 8;
            return { success: mode !== 'rejected' || slots.length > 1 };
        },
        waitForTicks: async () => {},
        waitForCondition: async (check: (state: object) => boolean) => {
            if (!check({ player })) throw new Error('waitForCondition timed out');
        },
    } } as unknown as QuestContext;
    return { ctx, slots };
}
for (const mode of ['unchanged', 'rejected'] as const) {
    test('rechecks the stone slot after an ' + mode + ' dispatch', async () => {
        const { ctx, slots } = fixture(mode);
        await placePlateauStone(ctx, stone);
        expect(slots).toEqual([7, 8]);
    });
}
test('never places twice after the exact stone appears on the mechanism', async () => {
    const { ctx, slots } = fixture('moved');
    await placePlateauStone(ctx, stone);
    expect(slots).toEqual([7]);
});
test('a new life cancels the old placement immediately', async () => {
    const { ctx, slots } = fixture('lost');
    await expect(placePlateauStone(ctx, stone)).rejects.toThrow('Lost player');
    expect(slots).toEqual([7]);
});
test('repeated no-effect placement stops without credit', async () => {
    const { ctx, slots } = fixture('stuck');
    await expect(placePlateauStone(ctx, stone)).rejects.toThrow('Could not place stone');
    expect(slots).toEqual([7, 8, 8]);
});
