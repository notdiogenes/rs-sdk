import { expect, test } from 'bun:test';
import { cakeSources } from './food-cake';
import { cakeDropSources } from './food-cake-drops';
import type { QuestContext } from './quests/shared';

function fixture(item = 1944, npcId = 708) {
    const player = { lifeId: 1, level: 0, hp: 99, worldX: 2630, worldZ: 3210, combat: { inCombat: false } };
    const npc = { id: npcId, index: 3, x: 2631, z: 3210, distance: 1, hp: 8, reachable: true,
        optionsWithIndex: [{ text: 'Attack' }] };
    const gear: { id: number; slot: number }[] = [];
    const questJournal = { 8115: 'complete' };
    const inventory: number[] = [], actions: string[] = [];
    const slots = () => inventory.map((id, slot) => ({ id, slot, count: 1,
        name: id === 1944 ? 'Egg' : id === 1887 ? 'Cake tin' : 'Other' }));
    const listeners = new Set<(s: object) => void>(), gameMessages: object[] = [];
    const faults = { lost: false, wrongIndex: false, missAgain: false, form: false };
    let tick = 1, attacks = 0, respawn = 0;
    const state = () => ({ inGame: true, tick, player: { ...player }, questJournal, inventory: slots(),
        nearbyNpcs: tick >= respawn ? [npc] : [], gameMessages: [...gameMessages], equipment: gear });
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => 0, getInventory: slots, getEquipment: () => gear,
            getSkill: () => ({ level: 99 }), getPrayerState: () => undefined,
            onStateUpdate: (listener: (s: object) => void) => {
                listeners.add(listener);
                return () => listeners.delete(listener);
            },
            waitForTicks: async (n: number) => {
                tick += n;
                if (faults.lost && attacks === 1 && n === 5) player.lifeId++;
            },
            scanGroundItems: async () => attacks === 2 && !faults.missAgain ? [{ id: item, x: npc.x, z: npc.z }] : [],
            findInventoryItem: (name: RegExp) => slots().find(i => name.test(i.name)),
            sendUseItemOnItem: async (i: number, j: number) => {
                expect(inventory[i]).toBe(1944);
                expect(inventory[j]).toBe(1887);
                expect([...inventory].sort()).toEqual([1887, 1927, 1933, 1944]);
                inventory.splice(0, inventory.length, 1889, 1925, 1931);
                actions.push('mix');
                return { success: true };
            },
            waitForCondition: async (ready: () => boolean) => { expect(ready()).toBe(true); },
            scanNearbyLocs: async () => [{ id: 2728, x: player.worldX, z: player.worldZ, level: 0 }],
        },
        bot: {
            attack: async () => {
                tick++;
                attacks++;
                actions.push('attack');
                gameMessages.push({ type: 0, sender: '', tick, text: '[rs-sdk-combat-v1]' + JSON.stringify([
                    attacks, tick, 'kill', 'npc', faults.wrongIndex ? 4 : npc.index,
                    faults.form ? 1030 : npc.id, 'NPC', npc.x, npc.z, 0, 8,
                ]) });
                respawn = tick + 10;
                listeners.forEach(listener => listener(state()));
            },
            pickupItem: async () => { inventory.push(item); actions.push('pickup'); },
            travelTo: async ({ x, z }: { x: number; z: number }) => {
                Object.assign(player, { worldX: x, worldZ: z });
                return { success: true };
            },
            useItemOnLoc: async ({ slot }: { slot: number }) => {
                expect(inventory[slot]).toBe(1889);
                inventory[slot] = 1891;
                inventory.push(1887);
                actions.push('bake');
                return { success: true };
            },
        },
    } as unknown as QuestContext;
    const source = (name: string) => cakeDropSources(ctx, item).find(s => s.id === 'drop-' + name + '-' + item)!;
    return { ctx, source, actions, inventory, gear, npc, player, faults, questJournal, listeners };
}

test('a missed imp egg retries once, feeds the real mixing planner and bakes a single cake', async () => {
    const f = fixture();
    f.inventory.push(1887, 1933, 1927);
    const denied = ['cake-bank', 'cake-egg', 'cake-egg-rellekka', ...['3229-3299','2851-3372','2852-3369',
        '2853-3370','3016-3295','3017-3295','3221-9596'].map(tile => 'cake-egg-spawn-' + tile)];
    const mix = cakeSources(f.ctx, /keep/, () => new Map(), new Map(denied.map(id => [id, 'Unavailable'])))
        .find(s => s.id === 'cake-mix')!;
    await mix.work();
    expect(f.actions).toEqual(['attack', 'attack', 'pickup', 'mix', 'bake']);
    expect(f.inventory).toEqual([1891, 1925, 1931, 1887]);
    expect(f.listeners.size).toBe(0);
});

test('a second miss ends this attempt, unrelated credit and changed life cannot trigger a retry', async () => {
    for (const key of ['missAgain', 'wrongIndex', 'lost'] as const) {
        const f = fixture(1931);
        f.faults[key] = true;
        await expect(f.source('imp').work()).rejects.toThrow();
        expect(f.actions).toEqual(key === 'missAgain' ? ['attack', 'attack'] : ['attack']);
        expect(f.inventory).toEqual([]);
        expect(f.listeners.size).toBe(0);
    }
});

test('a citizen bucket needs the exact worn item, access and a matching untransformed kill', async () => {
    const f = fixture(1925, 1024), citizen = f.source('canafis-citizen');
    f.inventory.push(2952);
    expect(citizen.blocked()).toBeDefined();
    f.gear.push({ id: 2952, slot: 3 });
    f.questJournal[8115] = 'available';
    expect(citizen.blocked()).toBeDefined();
    f.questJournal[8115] = 'complete';
    f.npc.id = 1030;
    expect(citizen.blocked()).toBeDefined();
    f.npc.id = 1024;
    f.faults.form = true;
    await expect(citizen.work()).rejects.toThrow();
    expect(f.actions).toEqual(['attack']);
    expect(f.inventory).not.toContain(1925);
});

test('only attackable Rellekka variants can supply a citizen bucket', async () => {
    const f = fixture(1925), citizen = f.source('viking-citizen');
    for (const id of [1304, 1305, 1309, 1313, 1314, 1317]) {
        f.npc.id = id;
        expect(citizen.blocked()).toBeDefined();
    }
    for (const id of [1306, 1307, 1308, 1310, 1311, 1312]) {
        f.npc.id = id;
        expect(citizen.blocked()).toBeUndefined();
    }
    await citizen.work();
    expect(f.inventory).toEqual([1925]);
});

test('flour tables exclude the knight titan, other knight variants and a tribesman without a return', () => {
    const f = fixture(1933, 221), black = f.source('black-knight'), white = f.source('white-knight');
    expect(black.blocked()).toBeDefined();
    f.npc.id = 19;
    expect(black.blocked()).toBeDefined();
    expect(white.blocked()).toBeUndefined();
    for (const id of [178, 179]) {
        f.npc.id = id;
        expect(black.blocked()).toBeUndefined();
        expect(white.blocked()).toBeDefined();
    }
    const tribe = f.source('tribesman');
    Object.assign(f.player, { worldX: 2731, worldZ: 3161 });
    f.npc.id = 191;
    expect(tribe.blocked()).toBeDefined();
    f.gear.push({ id: 1381, slot: 3 });
    f.inventory.push(557, 563);
    expect(tribe.blocked()).toBeUndefined();
    f.npc.id = 1595;
    expect(tribe.blocked()).toBeDefined();
});
