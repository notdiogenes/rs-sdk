import { expect, test } from 'bun:test';
import { PRAYER_INDICES } from '../../../sdk/types';
import { crossThrowerTrolls } from './troll-stronghold-pass';
import type { QuestContext } from './shared';

const missiles = PRAYER_INDICES.protect_from_missiles;

function crossingFixture({
    x = 2908, z = 3654, level = 40, points = level, hp = 65, food = 8, potion = false, activates = true,
}: {
    x?: number; z?: number; level?: number; points?: number; hp?: number; food?: number; potion?: boolean; activates?: boolean;
} = {}) {
    const actions: string[] = [];
    const player = { worldX: x, worldZ: z, level: 0, hp, maxHp: 65, isDead: false };
    const prayers = { prayerLevel: level, prayerPoints: points, activePrayers: Array<boolean>(15).fill(false) };
    const supplies = [
        ...Array.from({ length: food }, (_, slot) => ({ slot, name: 'Shark', optionsWithIndex: [] })),
        ...(potion ? [{ slot: food, name: 'Prayer potion(3)', optionsWithIndex: [{ text: 'Drink', opIndex: 1 }] }] : []),
    ];
    const state = { player, prayers };
    const ctx = {
        sdk: {
            getState: () => state,
            getSkill: () => ({ baseLevel: level }),
            getPrayerState: () => prayers,
            findInventoryItem: (name: RegExp) => supplies.find(item => name.test(item.name)),
            countInventoryItems: (name: RegExp) => supplies.filter(item => name.test(item.name)).length,
            waitForCondition: async (predicate: (value: typeof state) => boolean) => predicate(state) ? state : null,
            waitForTicks: async () => {},
            sendUseItem: async () => {
                actions.push('drink potion');
                prayers.prayerPoints += 17;
                return { success: true };
            },
        },
        bot: {
            walkTo: async (worldX: number, worldZ: number) => {
                actions.push(`walk ${worldX},${worldZ} ${prayers.activePrayers[missiles] ? 'protected' : 'unprotected'}`);
                Object.assign(player, { worldX, worldZ });
                return { success: true };
            },
            activatePrayer: async () => {
                actions.push('activate missiles');
                prayers.activePrayers[missiles] = activates;
                return { success: activates };
            },
            deactivatePrayer: async () => {
                actions.push('deactivate missiles');
                prayers.activePrayers[missiles] = false;
                return { success: true };
            },
            eatFood: async (item: (typeof supplies)[number]) => {
                const isPotion = /^prayer potion/i.test(item.name);
                actions.push(isPotion ? 'drink potion' : 'eat food');
                supplies.splice(supplies.indexOf(item), 1);
                if (isPotion) prayers.prayerPoints += 17;
                else player.hp = Math.min(player.maxHp, player.hp + 20);
                return { success: true };
            },
        },
    } as unknown as QuestContext;
    return { ctx, actions };
}

test('walks from the cave to the approach and protects every exposed leg at 40 Prayer', async () => {
    const { ctx, actions } = crossingFixture();
    await crossThrowerTrolls(ctx);
    expect(actions).toEqual([
        'walk 2913,3688 unprotected', 'activate missiles',
        'walk 2905,3699 protected', 'walk 2897,3702 protected', 'walk 2886,3702 protected',
        'walk 2876,3693 protected', 'deactivate missiles',
    ]);
});

test('drinks a carried potion before activating protection when points are low', async () => {
    const { ctx, actions } = crossingFixture({ points: 0, potion: true });
    await crossThrowerTrolls(ctx);
    expect(actions.slice(0, 4)).toEqual([
        'walk 2913,3688 unprotected', 'drink potion', 'activate missiles', 'walk 2905,3699 protected',
    ]);
});

test.each([false, true])('stops on the safe side if protection cannot be used (points available %s)', async havePoints => {
    const { ctx, actions } = crossingFixture({ points: havePoints ? 20 : 0, activates: false });
    await expect(crossThrowerTrolls(ctx)).rejects.toThrow(/replenish Prayer|verify Protect from Missiles/);
    expect(actions.filter(action => action.startsWith('walk'))).toEqual(['walk 2913,3688 unprotected']);
});

test('uses food and crosses without attempting the locked overhead below 40 Prayer', async () => {
    const { ctx, actions } = crossingFixture({ level: 39, hp: 30 });
    await crossThrowerTrolls(ctx);
    expect(actions).toEqual([
        'walk 2913,3688 unprotected', 'eat food', 'walk 2905,3699 unprotected',
        'walk 2897,3702 unprotected', 'walk 2886,3702 unprotected', 'walk 2876,3693 unprotected',
    ]);
});

test('stops before exposure when the food fallback is understocked', async () => {
    const { ctx, actions } = crossingFixture({ level: 39, food: 3 });
    await expect(crossThrowerTrolls(ctx)).rejects.toThrow('at least four pieces of food');
    expect(actions).toEqual(['walk 2913,3688 unprotected']);
});

test('resumes in the bend without walking back through it', async () => {
    const { ctx, actions } = crossingFixture({ x: 2895, z: 3702, points: 8 });
    await crossThrowerTrolls(ctx);
    expect(actions).toEqual(['activate missiles', 'walk 2886,3702 protected', 'walk 2876,3693 protected', 'deactivate missiles']);
});

test('skips the prayer and waypoints when already past the throwers', async () => {
    const { ctx, actions } = crossingFixture({ x: 2876, z: 3693 });
    await crossThrowerTrolls(ctx);
    expect(actions).toEqual([]);
});

test('retreats east from the Stronghold using protection before entering thrower range', async () => {
    const { ctx, actions } = crossingFixture({ x: 2840, z: 3690, hp: 37, food: 0, points: 20 });
    await crossThrowerTrolls(ctx, 'east');
    expect(actions).toEqual([
        'walk 2876,3693 unprotected', 'activate missiles', 'walk 2886,3702 protected',
        'walk 2897,3702 protected', 'walk 2905,3699 protected', 'walk 2913,3688 protected', 'deactivate missiles',
    ]);
});
test('retreat with no food and insufficient Prayer stops on the western safe approach', async () => {
    const { ctx, actions } = crossingFixture({ x: 2840, z: 3690, hp: 37, food: 0, points: 2 });
    await expect(crossThrowerTrolls(ctx, 'east')).rejects.toThrow('at least eight pieces of food');
    expect(actions).toEqual(['walk 2876,3693 unprotected']);
});

test('restores low health before a protected west crossing even at 43 Prayer', async () => {
    const { ctx, actions } = crossingFixture({ level: 43, hp: 14 });
    await crossThrowerTrolls(ctx);
    expect(actions.slice(1, 4)).toEqual(['eat food', 'eat food', 'activate missiles']);
});

test('blocks a protected departure at 14 HP when no healing is available', async () => {
    const { ctx, actions } = crossingFixture({ level: 43, hp: 14, food: 0 });
    await expect(crossThrowerTrolls(ctx)).rejects.toThrow('Not enough health');
    expect(actions).toEqual(['walk 2913,3688 unprotected']);
});
