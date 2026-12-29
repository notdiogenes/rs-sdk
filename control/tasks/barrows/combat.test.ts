import { expect, test } from 'bun:test';
import { PRAYER_INDICES, type InventoryItem, type NearbyNpc, type PrayerName } from '../../../sdk/types';
import { care, clearAttackers, fight, killForPotential } from './combat';
import { progress, Restock, type BarrowsContext } from './context';

function npc(id: number, index = id): NearbyNpc {
    return { id, index, kind: 'npc', name: 'NPC ' + id, combatLevel: 77, distance: 1, x: 3535, z: 9711,
        targetIndex: -1, inCombat: false, reachable: true, hp: null, maxHp: null, healthPercent: null,
        lastCombatTick: null, animId: -1, spotanimId: -1, options: ['Attack'], optionsWithIndex: [{ text: 'Attack', opIndex: 2 }] };
}

function fixture(...targets: NearbyNpc[]) {
    const actions: string[] = [];
    const state = {
        tick: 0, inGame: true, barrows: { layout: 1, kills: 0 },
        player: { lifeId: 1, isDead: false, hp: 99, maxHp: 99, level: 0, worldX: 3534, worldZ: 9711,
            combat: { targetIndex: -1, targetType: 'none' } },
        inventory: [] as InventoryItem[], nearbyNpcs: targets, nearbyPlayers: [{ index: 7 }],
        prayers: { prayerPoints: 99, prayerLevel: 99, activePrayers: Array<boolean>(15).fill(false) },
    };
    const hooks = { tick: () => {}, attack: (index: number) => {} };
    const ctx = {
        sdk: {
            getState: () => state, getStateAge: () => 0,
            waitForTicks: async () => { state.tick++; hooks.tick(); },
            sendInteractNpc: async (index: number, op: number) => {
                actions.push('attack ' + index + '/' + op);
                hooks.attack(index);
                return { success: true };
            },
        },
        bot: {
            activatePrayer: async (name: PrayerName) => {
                actions.push(name);
                state.prayers.activePrayers.fill(false);
                state.prayers.activePrayers[PRAYER_INDICES[name]] = true;
                return { success: true };
            },
            deactivatePrayer: async (name: PrayerName) => {
                actions.push('off');
                state.prayers.activePrayers[PRAYER_INDICES[name]] = false;
                return { success: true };
            },
            eatFood: async (i: InventoryItem) => {
                actions.push('consume ' + i.id);
                state.inventory.splice(state.inventory.indexOf(i), 1);
                if (i.id === 385) state.player.hp += 20;
                else state.prayers.prayerPoints += 31;
                return { success: true };
            },
        },
        log: (event: string) => { if (event === 'barrows-kill') actions.push('credit'); },
    } as unknown as BarrowsContext;
    return { ctx, state, actions, hooks };
}

function supply(id: number): InventoryItem {
    return { id, count: 1, slot: 0, name: 'Supply', optionsWithIndex: [{ text: id === 385 ? 'Eat' : 'Drink', opIndex: 1 }] };
}

test('each brother gets the matching overhead and protection is removed between fights', async () => {
    const { ctx, actions } = fixture();
    for (const index of [0, 1, 2, 3, 4, 5]) await care(ctx, index);
    await care(ctx);
    expect(actions).toEqual(['protect_from_magic', 'protect_from_melee', 'protect_from_missiles', 'protect_from_melee', 'off']);
});

test.each([2434, 139, 141, 143])('drinks prayer potion %i only for a brother and verifies food', async id => {
    const { ctx, state, actions } = fixture();
    state.prayers.prayerPoints = 0;
    state.player.hp = 64;
    state.inventory.push(supply(id), supply(385));
    await care(ctx);
    expect(actions).toEqual(['consume 385']);
    await care(ctx, 1);
    expect(actions).toEqual(['consume 385', 'consume ' + id, 'protect_from_melee']);
});

test('unsafe supplies interrupt the trip before an attack', async () => {
    const { ctx, state, actions } = fixture();
    state.player.hp = 50;
    await expect(care(ctx)).rejects.toBeInstanceOf(Restock);
    state.player.hp = 99;
    state.prayers.prayerPoints = 13;
    await expect(care(ctx, 1)).rejects.toBeInstanceOf(Restock);
    expect(actions).toEqual([]);
});

test('a brother needs personal kill credit even when the counter or NPC slot changes', async () => {
    const dharok = npc(2026, 13);
    const { ctx, state, actions, hooks } = fixture(dharok);
    hooks.attack = () => {
        state.nearbyNpcs = [npc(2032, 13)];
        state.barrows.kills = 1 << 17;
    };
    await expect(fight(ctx, dharok, 1)).rejects.toThrow(/No kill credit/);
    expect(actions).toEqual(['protect_from_melee', 'attack 13/2']);
});

test('the last brother takes priority over a tunnel attacker and is credited only on the correct bit', async () => {
    const rat = { ...npc(2032), targetIndex: 32769 };
    const { ctx, state, actions, hooks } = fixture(rat, npc(2025, 25));
    state.barrows.kills = 62;
    hooks.attack = index => {
        state.nearbyNpcs = state.nearbyNpcs.filter(n => n.index !== index);
        if (index === rat.index) state.barrows.kills += 1 << 17;
    };
    hooks.tick = () => { if (state.tick === 4) state.barrows.kills |= 1; };
    await clearAttackers(ctx);
    expect(actions).toEqual(['protect_from_magic', 'attack 25/2', 'credit', 'off', 'attack 2032/2', 'credit']);
    expect(progress(ctx).kills).toBe(63);
});

test('replenishes after a soft timer drains active prayer during the fight', async () => {
    const karil = npc(2028);
    const { ctx, state, actions, hooks } = fixture(karil);
    state.inventory.push(supply(141));
    hooks.tick = () => {
        if (state.tick === 1) {
            state.prayers.prayerPoints = 0;
            state.prayers.activePrayers.fill(false);
        }
        if (state.tick === 2) state.barrows.kills = 8;
    };
    await fight(ctx, karil, 3);
    expect(actions).toEqual(['protect_from_missiles', 'attack 2028/2', 'consume 141',
        'protect_from_missiles', 'credit', 'off']);
});

test('a changed life cannot receive credit from an old fight', async () => {
    const ahrim = npc(2025);
    const { ctx, state, actions, hooks } = fixture(ahrim);
    hooks.tick = () => { state.player.lifeId++; state.barrows.kills = 1; };
    await expect(fight(ctx, ahrim, 0)).rejects.toThrow(/living player/);
    expect(actions).not.toContain('credit');
});

test('only free targets in the current section can increase potential, and the cap ends hunting', async () => {
    const elsewhere = { ...npc(2032), x: 3550 };
    const occupied = { ...npc(2033), targetIndex: 32768 + 7 };
    const { ctx, state, actions, hooks } = fixture(elsewhere, occupied, { ...npc(2034), reachable: false }, npc(2036), npc(2037));
    state.barrows.kills = 63 | (923 << 6) | (10 << 17);
    hooks.attack = () => { state.barrows.kills = 63 | (1000 << 6) | (11 << 17); };
    await clearAttackers(ctx);
    expect(actions).toEqual([]);
    await killForPotential(ctx);
    expect(progress(ctx).potential).toBe(1012);
    expect(actions).toEqual(['attack 2036/2', 'credit']);
});

test('does not pursue monsters during collapse or when the personal level total is capped', async () => {
    const { ctx, state, actions } = fixture(npc(2036));
    state.barrows.kills = 62 | (1000 << 6);
    await killForPotential(ctx);
    state.barrows.layout |= 1 << 26;
    state.barrows.kills = 63;
    await killForPotential(ctx);
    expect(actions).toEqual([]);
});

test('long fights survive delayed hit timestamps with fresh HP or experience evidence', async () => {
    const ahrim = { ...npc(2025), hp: 100 };
    const { ctx, state, hooks } = fixture(ahrim);
    hooks.tick = () => {
        if (state.tick % 45 === 0) ahrim.hp -= 20;
        if (state.tick === 181) state.barrows.kills = 1;
    };
    await fight(ctx, ahrim, 0);
    expect(progress(ctx).kills).toBe(1);
});

test('a timed out prayer after drinking is rechecked before one bounded retry', async () => {
    const { ctx, state } = fixture();
    state.prayers.prayerPoints = 0;
    state.inventory.push(supply(2434));
    let tries = 0;
    Object.assign(ctx.bot, { activatePrayer: async () => {
        if (++tries === 1) return { success: false, reason: 'timeout' };
        state.prayers.activePrayers[14] = true;
        return { success: true };
    } });
    await care(ctx, 5);
    expect(tries).toBe(2);
    expect(state.prayers.activePrayers[14]).toBe(true);
    state.prayers.activePrayers[14] = false;
    Object.assign(ctx.bot, { activatePrayer: async () => { tries++; return { success: false, reason: 'timeout' }; } });
    await expect(care(ctx, 5)).rejects.toBeInstanceOf(Restock);
    expect(tries).toBe(4);
});

test('at the cap ordinary fights only make room for a missing brother in crowded rooms', async () => {
    const rats = Array.from({ length: 9 }, (_, index) => ({ ...npc(2032, 50 + index), targetIndex: 32769 }));
    const { ctx, state, actions, hooks } = fixture(...rats);
    state.barrows.kills = 62 | (1000 << 6);
    hooks.attack = index => {
        state.nearbyNpcs = state.nearbyNpcs.filter(n => n.index !== index);
        state.barrows.kills += 1 << 17;
    };
    await clearAttackers(ctx);
    expect(actions).toEqual(['attack 50/2', 'credit']);
    await clearAttackers(ctx);
    expect(actions).toHaveLength(2);
    expect(progress(ctx).potential).toBe(1010);
});

test('separates a fresh dose from activation and rechecks protection without toggling it off', async () => {
    const { ctx, state, actions, hooks } = fixture();
    state.inventory.push(supply(2434), supply(139));
    state.prayers.prayerPoints = 0;
    hooks.tick = () => { state.prayers.activePrayers[14] = true; };
    await care(ctx, 1);
    expect(state.tick).toBe(1);
    expect(actions).toEqual(['consume 2434']);
    state.prayers.prayerPoints = 5;
    await care(ctx, 1);
    expect(state.tick).toBe(1);
    expect(actions).toEqual(['consume 2434', 'consume 139']);
});
