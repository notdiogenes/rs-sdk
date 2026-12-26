import { expect, test } from 'bun:test';
import { PRAYER_INDICES } from '../../../sdk/types';
import { QuestFightRetreated } from './quest-combat';
import { getPrisonKey } from './troll-stronghold';
import type { QuestContext } from './shared';

function generalEntry({ potion = true, restored = 36, active = true, changeLife = false } = {}) {
    const actions: string[] = [];
    const player = { worldX: 2840, worldZ: 3690, level: 0, lifeId: 1, hp: 99, maxHp: 99,
        isDead: false, combat: { inCombat: false } };
    const prayer = { prayerLevel: 43, prayerPoints: 18, activePrayers: Array<boolean>(15).fill(false) };
    const overhead = PRAYER_INDICES.protect_from_melee;
    const inventory = [{ id: 3135, name: 'Prison key', count: 1 }];
    if (potion) inventory.push({ id: 2434, name: 'Prayer potion(4)', count: 1 });
    const state = { player, groundItems: [], nearbyNpcs: [] };
    const ctx = {
        sdk: {
            getState: () => state, getDialog: () => null, getPrayerState: () => prayer,
            getSkill: () => ({ baseLevel: 43 }), getInventory: () => inventory,
            findInventoryItem: (pattern: RegExp) => inventory.find(i => pattern.test(i.name)),
            waitForTicks: async (ticks: number) => {
                actions.push('wait ' + ticks);
                if (changeLife) player.lifeId++;
            },
            scanNearbyLocs: async () => [
                { id: 3771, x: 2839, z: 3689, level: 0 }, { id: 3789, x: 2843, z: 10108, level: 2 },
            ],
            sendInteractLoc: async (_x: number, _z: number, id: number) => {
                expect(prayer.activePrayers[overhead]).toBeTrue();
                actions.push('cross ' + id);
                Object.assign(player, id === 3771 ? { worldX: 2837, worldZ: 10090, level: 2 }
                    : { worldX: 2841, worldZ: 10108, level: 1 });
                return { success: true };
            },
            waitForCondition: async (predicate: (s: typeof state) => boolean) => {
                if (!predicate(state)) throw new Error('Unconfirmed crossing');
                return state;
            },
        },
        bot: {
            walkTo: async (worldX: number, worldZ: number) => {
                Object.assign(player, { worldX, worldZ });
                return { success: true };
            },
            eatFood: async () => {
                actions.push('drink');
                inventory.pop();
                prayer.prayerPoints = restored;
                return { success: true };
            },
            activatePrayer: async () => {
                actions.push('activate');
                prayer.activePrayers[overhead] = active;
                return { success: true };
            },
            deactivatePrayer: async () => {
                actions.push('deactivate');
                prayer.activePrayers[overhead] = false;
                return { success: true };
            },
        },
    } as unknown as QuestContext;
    return { ctx, actions };
}

test('the last dose settles before activation and both crossings remain protected', async () => {
    const { ctx, actions } = generalEntry();
    await getPrisonKey(ctx, true);
    expect(actions).toEqual(['drink', 'wait 3', 'activate', 'cross 3771', 'cross 3789', 'deactivate']);
});

test.each([{ potion: false }, { restored: 18 }, { restored: 23 }, { active: false }])(
    'a dose or toggle receipt alone cannot authorize entry %j', async settings => {
        const { ctx, actions } = generalEntry(settings);
        await expect(getPrisonKey(ctx, true)).rejects.toBeInstanceOf(QuestFightRetreated);
        expect(actions.some(a => a.startsWith('cross'))).toBeFalse();
    });

test('a changed life while a potion settles cancels entry before prayer activation', async () => {
    const { ctx, actions } = generalEntry({ changeLife: true });
    await expect(getPrisonKey(ctx, true)).rejects.toThrow('Player changed during General encounter');
    expect(actions).toEqual(['drink', 'wait 3']);
});
