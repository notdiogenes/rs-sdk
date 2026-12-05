import { expect, test } from 'bun:test';
import type { QuestContext } from './shared';
import { crossGrid, effect } from './underground-pass-route';
import { fightPassNpc } from './underground-pass';

test('a forced bridge crossing waits for the landing across gaps in tick updates', async () => {
    const player = { lifeId: 1, worldX: 2446, worldZ: 9721 };
    const state = { player };
    const ctx = {
        sdk: {
            getState: () => state,
            async waitForCondition(predicate: () => boolean, timeout: number) {
                expect(timeout).toBeGreaterThan(6_000);
                expect(predicate()).toBe(false);
                player.worldX = 2447;
                player.worldZ = 9716;
                expect(predicate()).toBe(false);
                player.worldX = 2442;
                expect(predicate()).toBe(true);
            },
            async waitForTicks() {
                throw new Error('waitForTicks(1) safety timeout - no state updates received');
            },
        },
    } as unknown as QuestContext;
    let shots = 0;

    const crossed = await effect(ctx, 'fire-at-bridge', {}, async () => {
        shots++;
        return { success: true, message: 'Fired' };
    }, () => player.worldX === 2442 && player.worldZ === 9716, { timeout: 40_000 });

    expect(crossed).toBe(true);
    expect(shots).toBe(1);
});

test('a contested paladin drop can appear after the old combat-attempt budget', async () => {
    const badge = { id: 1488, x: 2424, z: 9721 };
    const player = { lifeId: 1, worldX: badge.x, worldZ: badge.z, level: 0 };
    let pickedUp = false;
    let tick = 0;
    const state = () => ({ player, tick });
    const ctx = {
        sdk: {
            getState: state,
            getNearbyNpcs: () => [],
            getEquipment: () => [{ id: 1333 }],
            getInventory: () => pickedUp ? [badge] : [],
            scanGroundItems: async () => tick >= 150 && !pickedUp ? [badge] : [],
            waitForTicks: async (count: number) => { tick += count; },
            async waitForCondition(predicate: () => boolean) {
                expect(predicate()).toBe(true);
                return state();
            },
        },
        bot: {
            walkTo: async () => ({ success: true }),
            async pickupItem(item: typeof badge) {
                expect(item).toBe(badge);
                pickedUp = true;
                return { success: true, message: 'Picked up badge' };
            },
        },
    } as unknown as QuestContext;

    await fightPassNpc(ctx, 988, [badge.x, badge.z], [badge.id]);

    expect(tick).toBe(150);
    expect(pickedUp).toBe(true);
});

test('a low-health player heals before the pit climb even when fall damage arrives late', async () => {
    const player = { lifeId: 1, worldX: 2396, worldZ: 9559, level: 0, hp: 2, maxHp: 90 };
    const state = { player };
    const actions: string[] = [];
    const ctx = {
        sdk: {
            getState: () => state,
            findInventoryItem: () => ({ id: 385 }),
            async waitForTicks(ticks: number) {
                expect(player.hp).toBeGreaterThanOrEqual(31);
                if (ticks === 3) player.hp -= 15;
            },
            async waitForCondition(predicate: () => boolean) {
                expect(predicate()).toBe(true);
                return state;
            },
            async sendInteractLoc() {
                expect(player.hp).toBeGreaterThanOrEqual(31);
                actions.push('climb');
                player.worldX = 2477;
                player.worldZ = 9677;
                return { success: true, message: 'Climbed' };
            },
            async sendWalk(x: number, z: number) {
                player.worldX = x;
                player.worldZ = z;
                return { success: true, message: 'Moved' };
            },
        },
        bot: {
            async eatFood() {
                actions.push('eat');
                player.hp += 20;
                return { success: true };
            },
        },
    } as unknown as QuestContext;

    await crossGrid(ctx);

    expect(actions).toEqual(['eat', 'eat', 'eat', 'climb']);
    expect(player.worldX).toBe(2466);
});
