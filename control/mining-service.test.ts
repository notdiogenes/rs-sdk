import { miningUpgrade } from '../sdk/mining-tools';
import * as shops from './tasks/shop-supply';
import { expect, spyOn, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { ScriptContext } from '../sdk/runner';
import type { BotWorldState, InventoryItem } from '../sdk/types';
import { activity, isActivity } from './dashboard-task-catalog';
import { coalTrucks, fishingGuildBank, miningBanks, miningDistance, miningResources, rankMiningSites, localMiningSite, miningSiteChoices } from './mining-routes';
import { mineResources, miningSiteMemory } from './tasks/mine-resources';

test('every supported resource has both modes and resource-specific routes', () => {
    const from = miningBanks.west;
    for (const resource of Object.keys(miningResources) as (keyof typeof miningResources)[]) {
        for (const mode of ['power', 'bank'] as const) {
            const task = `mine-${resource}-${mode}`;
            expect(isActivity(task)).toBe(true);
            if (isActivity(task)) expect(activity(task).script).toBe('mine-resources.ts');
            expect(rankMiningSites(resource, mode, from, 99).length).toBeGreaterThan(0);
        }
    }
    expect(rankMiningSites('copper', 'bank', miningBanks.falador, 14, 0, miningBanks.falador)[0]?.mine.name)
        .toBe('Falador west surface mine');
    expect(isActivity('mine-runite-bank')).toBe(false);
    expect(isActivity('mine-blurite-power')).toBe(false);
    expect(rankMiningSites('coal', 'bank', from, 59).some(site => site.guild)).toBe(false);
    expect(rankMiningSites('coal', 'bank', from, 61)[0]?.mine.name).toBe('Mining Guild');
    expect(rankMiningSites('coal', 'bank', from, 99, 68)[0]).toBe(coalTrucks);
    expect(localMiningSite('coal', coalTrucks.mine, 99, [])).toBe(coalTrucks);
    expect(miningSiteChoices('coal')).toContain('Coal Trucks');
    expect(rankMiningSites('iron', 'bank', from, 61)[0]?.mine.name)
        .not.toBe(rankMiningSites('iron', 'power', from, 61)[0]?.mine.name);
});

for (const scenario of ['none', 'level-up', 'inactive', 'banked-upgrade', 'distant-rock'] as const) {
    test(`a rune essence load uses one click per uninterrupted mining session (${scenario})`, async () => {
        const ore = { id: 1436, name: 'Rune essence', count: 1, slot: 0, optionsWithIndex: [] };
        const arrival = scenario === 'distant-rock' ? { x: 2907, z: 4835 } : { x: 2912, z: 4833 };
        const rockTile = scenario === 'distant-rock' ? { x: 2891, z: 4847 } : { x: 2913, z: 4833 };
        const rock = { id: 2491, ...rockTile, distance: miningDistance(rockTile, arrival), optionsWithIndex: [{ text: 'Mine', opIndex: 1 }] };
        const portalTile = { x: 2889, z: 4813 };
        const portal = { id: 2492, ...portalTile, level: 0, distance: miningDistance(portalTile, arrival),
            optionsWithIndex: [{ text: 'Use', opIndex: 1 }] };
        const bankedTools = scenario === 'banked-upgrade' ? [
            { ...ore, id: 1275, name: 'Rune pickaxe', slot: 1 },
            { ...ore, id: 1267, name: 'Iron pickaxe', slot: 2 },
        ] : [];
        const state = {
            inGame: true, tick: 1,
            player: { worldX: miningBanks.east.x, worldZ: miningBanks.east.z, level: 0, hp: 99, maxHp: 99, isDead: false },
            skills: [{ name: 'Mining', baseLevel: 1, level: 1, experience: 0 }],
            questJournal: { 7335: 'complete' },
            inventory: [], equipment: [{ id: 1265, name: 'Bronze pickaxe' }],
            bank: { isOpen: true, items: [{ ...ore, count: 100 }, ...bankedTools] },
            dialog: { isOpen: false, text: '', options: [] },
            nearbyLocs: [], nearbyPlayers: [], gameMessages: [],
        } as unknown as BotWorldState;
        const success = { success: true, message: '' };
        const actions: string[] = [];
        let mining = false;
        let teleporting = false;
        const context = {
            sdk: {
                getState: () => state,
                getStateAge: () => 0,
                scanNearbyLocs: async (radius = 15) => [rock, portal].filter(loc => loc.distance <= radius),
                waitForTicks: async () => { throw new Error('The essence run should find a mineable rock without waiting for sites.'); },
                findNearbyNpc: (name: string) => {
                    expect(name).toBe('Aubury');
                    return { index: 11, optionsWithIndex: [{ opIndex: 4, text: 'Teleport' }] };
                },
                sendInteractNpc: async (index: number, option: number) => {
                    expect([index, option]).toEqual([11, 4]);
                    actions.push('teleport');
                    teleporting = true;
                    return success;
                },
                sendInteractLoc: async (x: number, z: number, id: number) => {
                    if (id === rock.id) {
                        expect([x, z]).toEqual([rock.x, rock.z]);
                        expect(state.dialog.isOpen).toBe(false);
                        actions.push('mine');
                        mining = true;
                    } else {
                        expect(id).toBe(portal.id);
                        actions.push('exit');
                        mining = false;
                        state.player!.worldX = 3253;
                        state.player!.worldZ = 3401;
                    }
                    return success;
                },
                waitForCondition: async (check: (value: BotWorldState) => boolean) => {
                    if (teleporting) {
                        expect(check(state)).toBe(false);
                        teleporting = false;
                        state.player!.worldX = arrival.x;
                        state.player!.worldZ = arrival.z;
                        state.nearbyLocs = [rock, portal].filter(loc => loc.distance <= 15) as BotWorldState['nearbyLocs'];
                    }
                    if (!check(state) && mining) {
                        state.tick++;
                        state.inventory.push({ ...ore, slot: state.inventory.length });
                        state.skills[0]!.experience += 5;
                        if ((scenario === 'level-up' || scenario === 'inactive') && state.inventory.length === 1) {
                            mining = false;
                            if (scenario === 'level-up') {
                                state.dialog.isOpen = true;
                                state.dialog.text = 'Congratulations, you just advanced a mining level.';
                            }
                        }
                    }
                    if (!check(state)) {
                        actions.push('no progress');
                        throw new Error('No observed effect');
                    }
                    return structuredClone(state);
                },
            },
            bot: {
                travelTo({ x, z }: { x: number; z: number }, { tolerance = 0 } = {}) {
                    return this.walkTo(x, z);
                },
                walkTo: async (x: number, z: number) => {
                    state.player!.worldX = x;
                    state.player!.worldZ = z;
                    return success;
                },
                dismissBlockingUI: async () => {
                    expect(state.dialog.isOpen).toBe(true);
                    actions.push('dismiss level-up');
                    state.dialog.isOpen = false;
                    state.dialog.text = '';
                },
                openBank: async () => { state.bank.isOpen = true; return success; },
                closeBank: async () => { state.bank.isOpen = false; return success; },
                withdrawItem: async (item: InventoryItem) => {
                    actions.push(`withdraw ${item.name}`);
                    state.inventory.push(item);
                    state.bank.items = state.bank.items.filter(entry => entry.id !== item.id);
                    return success;
                },
                depositItem: async (item: InventoryItem) => {
                    actions.push('deposit');
                    state.bank.items[0]!.count += state.inventory.filter(entry => entry.id === item.id).length;
                    state.inventory = state.inventory.filter(entry => entry.id !== item.id);
                    return success;
                },
            },
        } as unknown as ScriptContext;
        await mineResources(context, 'mine-essence-bank', 103);
        const recovery = scenario === 'level-up' ? ['dismiss level-up', 'mine'] : scenario === 'inactive' ? ['no progress', 'mine'] : [];
        const setup = scenario === 'banked-upgrade' ? ['withdraw Iron pickaxe'] : [];
        expect(actions).toEqual([...setup, 'teleport', 'mine', ...recovery, 'exit', 'deposit']);
        expect(state.bank.items[0]!.count).toBe(103);
    });
}

for (const firstBankFails of [false, true]) {
    test(`setup delegates toll routing to the SDK and tries another bank on failure = ${firstBankFails}`, async () => {
        const gate = { x: 3267, z: 3227 };
        const state = {
            inGame: true,
            player: { worldX: gate.x, worldZ: gate.z, level: 0, hp: 99, maxHp: 99, isDead: false },
            skills: [{ name: 'Mining', baseLevel: 61, experience: 300000 }],
            inventory: [], equipment: [],
            bank: { isOpen: false, items: [{ id: 453, name: 'Coal', count: 6000, slot: 0 }] },
            dialog: { isOpen: true, text: 'You must pay a toll of 10 gold coins to pass.', options: [] },
        } as unknown as BotWorldState;
        const success = { success: true, message: '' };
        const walks: number[][] = [];
        const context = {
            sdk: {
                getState: () => state,
                getStateAge: () => 0,
            },
            bot: {
                travelTo({ x, z }: { x: number; z: number }, { tolerance = 0 } = {}) {
                    return this.walkTo(x, z, tolerance);
                },
                walkTo: async (x: number, z: number, tolerance: number) => {
                    walks.push([x, z, tolerance]);
                    if (firstBankFails && walks.length === 1) return { success: false, message: 'Path blocked' };
                    expect(state.dialog.isOpen).toBe(true);
                    state.dialog.isOpen = false;
                    state.player!.worldX = x;
                    state.player!.worldZ = z;
                    return success;
                },
                openBank: async () => { state.bank.isOpen = true; return success; },
                closeBank: async () => { state.bank.isOpen = false; return success; },
            },
        } as unknown as ScriptContext;
        await mineResources(context, 'mine-coal-bank', 6000);
        const { kharid, draynor } = miningBanks;
        expect(walks).toEqual(firstBankFails ? [[kharid.x, kharid.z, 4], [draynor.x, draynor.z, 4]] : [[kharid.x, kharid.z, 4]]);
        expect(state.bank.isOpen).toBe(false);
    });
}

for (const { name, fishing, guildUnavailable, expected } of [
    { name: 'below the requirement', fishing: 67, guildUnavailable: false, expected: [miningBanks.seers, miningBanks.seers] },
    { name: 'at the requirement', fishing: 68, guildUnavailable: false, expected: [fishingGuildBank, fishingGuildBank] },
    { name: 'when the guild bank fails', fishing: 68, guildUnavailable: true, expected: [fishingGuildBank, fishingGuildBank, miningBanks.seers] },
]) {
    test(`Coal Trucks selects the bank at setup and unloading ${name}`, async () => {
        const start = { x: 2576, z: 3479 };
        const rock = { id: 2096, x: start.x + 2, z: start.z, distance: 2, optionsWithIndex: [{ text: 'Mine', opIndex: 1 }] };
        const approach = { x: rock.x, z: rock.z - 1 };
        const ore = { id: 453, name: 'Coal', count: 1, slot: 0, optionsWithIndex: [] };
        const state = {
            inGame: true, tick: 1,
            player: { worldX: start.x, worldZ: start.z, level: 0, hp: 99, maxHp: 99, isDead: false },
            skills: [{ name: 'Mining', baseLevel: 59, experience: 250000 },
                { name: 'Fishing', level: fishing, baseLevel: 67 }],
            inventory: [],
            equipment: [{ id: 1275, name: 'Rune pickaxe' }],
            bank: { isOpen: false, items: [{ ...ore, count: 5999 }] },
            nearbyPlayers: [], nearbyLocs: [],
        } as unknown as BotWorldState;
        const success = { success: true, message: '' };
        const bankAttempts: number[][] = [];
        const routeProbes: number[][] = [];
        const context = {
            sdk: {
                getState: () => state,
                getStateAge: () => 0,
                scanNearbyLocs: async () => state.nearbyLocs,
                canRouteToTile: async (level: number, srcX: number, srcZ: number, destX: number, destZ: number, maxWaypoints: number) => {
                    routeProbes.push([level, srcX, srcZ, destX, destZ, maxWaypoints]);
                    return destX === approach.x && destZ === approach.z;
                },
                sendInteractLoc: async () => {
                    state.inventory.push(ore);
                    state.skills[0]!.experience += 50;
                    return success;
                },
                waitForCondition: async (check: (value: BotWorldState) => boolean) => {
                    expect(check(state)).toBe(true);
                    return state;
                },
            },
            bot: {
                travelTo({ x, z }: { x: number; z: number }, { tolerance = 0 } = {}) {
                    return this.walkTo(x, z);
                },
                walkTo: async (x: number, z: number) => {
                    const atMine = x === coalTrucks.mine.x && z === coalTrucks.mine.z;
                    const atRock = x === approach.x && z === approach.z;
                    state.player!.worldX = atMine ? start.x : x;
                    state.player!.worldZ = atMine ? start.z : z;
                    state.nearbyLocs = atMine || atRock ? [rock as BotWorldState['nearbyLocs'][number]] : [];
                    return success;
                },
                openBank: async () => {
                    const { worldX, worldZ } = state.player!;
                    bankAttempts.push([worldX, worldZ]);
                    if (guildUnavailable && bankAttempts.length === 2 && worldX === fishingGuildBank.x) {
                        return { success: false, message: 'Bank unavailable' };
                    }
                    state.bank.isOpen = true;
                    return success;
                },
                closeBank: async () => { state.bank.isOpen = false; return success; },
                depositItem: async () => {
                    state.bank.items[0]!.count += state.inventory.length;
                    state.inventory = [];
                    return success;
                },
            },
        } as unknown as ScriptContext;
        await mineResources(context, 'mine-coal-bank', 6000);
        expect(routeProbes).toEqual([
            [0, start.x, start.z, start.x + 1, start.z, 50],
            [0, start.x, start.z, approach.x, approach.z, 50],
        ]);
        expect(bankAttempts).toEqual(expected.map(({ x, z }) => [x, z]));
        expect(state.bank.items[0]!.count).toBe(6000);
        expect(state.bank.isOpen).toBe(false);
    });
}

for (const scenario of ['bank', 'power', 'stock-target'] as const) {
    test(`mining ${scenario} confirms pick withdrawal, switches sites, mines, and unloads`, async () => {
        const mode = scenario === 'power' ? 'power' : 'bank';
        const target = scenario === 'stock-target' ? 1000 : undefined;
        const partial = target !== undefined;
        const withByproducts = scenario === 'stock-target';
        const item = (id: number, name: string, slot: number, eat = false): InventoryItem => ({
            id, name, slot, count: 1, optionsWithIndex: eat ? [{ text: 'Eat', opIndex: 1 }] : [],
        });
        const state = {
            inGame: true,
            tick: 1,
            player: { worldX: miningBanks.west.x, worldZ: miningBanks.west.z, level: 0, hp: 99, maxHp: 99, isDead: false },
            skills: [{ name: 'Mining', baseLevel: 61, experience: 300000 }],
            inventory: Array.from({ length: partial ? 24 : 26 }, (_, slot) => item(379, 'Lobster', slot, true)),
            equipment: [],
            bank: { isOpen: true, items: [item(1275, 'Rune pickaxe', 0)] },
            nearbyLocs: [],
            nearbyPlayers: [],
            opFeedback: { opRejectedCount: 0 },
            gameMessages: [],
        } as unknown as BotWorldState;
        if (target !== undefined) state.bank.items.push({ slot: 1, id: 440, name: 'Iron ore', count: 999 });
        const success = { success: true, message: '' };
        const trips: string[] = [];
        let mine = 0;
        let haul = 0;
        let pendingOre = false;
        const context = {
            sdk: {
                getState: () => state,
                getStateAge: () => 0,
                waitForTicks: async (ticks: number) => { state.tick += ticks; return state; },
                scanNearbyLocs: async () => state.nearbyLocs,
                waitForCondition: async (check: (value: BotWorldState) => boolean) => {
                    if (!check(state) && pendingOre) {
                        pendingOre = false;
                        state.inventory.push(item(440, 'Iron ore', 27));
                        if (withByproducts) {
                            state.inventory.push(item(1623, 'Uncut sapphire', 24), item(1617, 'Uncut diamond', 25));
                        }
                        state.skills[0]!.experience += 35;
                        trips.push('verified ore');
                    }
                    if (!check(state)) throw new Error('No observed effect');
                    return state;
                },
                sendInteractLoc: async () => {
                    if (haul) {
                        state.player!.isDead = true;
                        return { success: false, message: 'End fixture' };
                    }
                    state.gameMessages = [{ tick: ++state.tick, text: 'You swing your pick at the rock.',
                        type: 0, sender: '', fromSelf: false }];
                    pendingOre = true;
                    return success;
                },
            },
            bot: {
                withdrawItem: async (entry: InventoryItem) => {
                    state.inventory.push({ ...entry, slot: 26 });
                    trips.push('withdraw rune pick');
                    return success;
                },
                closeBank: async () => { state.bank.isOpen = false; return success; },
                openBank: async () => { state.bank.isOpen = true; return success; },
                travelTo({ x, z }: { x: number; z: number }, { tolerance = 0 } = {}) {
                    return this.walkTo(x, z);
                },
                walkTo: async (x: number, z: number) => {
                    if (!Object.values(miningBanks).some(bank => bank.x === x && bank.z === z)) {
                        if (!state.nearbyLocs.some(loc => loc.x === x + 1 && loc.z === z)) {
                            mine++;
                            if (mine === 1) return { success: false, message: 'Site travel unreachable' };
                        }
                        state.nearbyLocs = [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]].map(([rockX, rockZ], offset) => ({ id: 2092, x: rockX, z: rockZ, name: 'Rocks',
                            distance: offset, optionsWithIndex: [{ text: 'Mine', opIndex: 1 }] })) as BotWorldState['nearbyLocs'];
                    }
                    state.player!.worldX = x;
                    state.player!.worldZ = z;
                    return success;
                },
                depositItem: async (entry: InventoryItem) => {
                    expect(withByproducts ? [440, 1623, 1617] : [440]).toContain(entry.id);
                    const existing = state.bank.items.find(i => i.id === entry.id);
                    if (existing) existing.count += entry.count;
                    else state.bank.items.push({ ...entry });
                    state.inventory = state.inventory.filter(i => i.id !== entry.id);
                    haul++;
                    trips.push(entry.id === 440 ? 'bank ore' : 'bank gem');
                    return success;
                },
                dropItem: async (entry: InventoryItem) => {
                    expect(entry.id).toBe(440);
                    state.inventory = state.inventory.filter(i => i.id !== entry.id);
                    haul++;
                    trips.push('drop ore');
                    return success;
                },
            },
        } as unknown as ScriptContext;
        const run = mineResources(context, `mine-iron-${mode}`, target);
        if (target === undefined) await expect(run).rejects.toThrow('living player');
        else {
            await run;
            expect(state.bank.items.find(item => item.id === 440)?.count).toBe(target);
            expect(state.bank.isOpen).toBe(false);
        }
        expect(mine).toBeGreaterThanOrEqual(2);
        expect(trips).toEqual(['withdraw rune pick', 'verified ore', mode === 'bank' ? 'bank ore' : 'drop ore',
            ...(withByproducts ? ['bank gem', 'bank gem'] : [])]);
        expect(state.inventory.some(entry => entry.id === 1275)).toBe(true);
        if (withByproducts) {
            expect(state.bank.items.find(item => item.id === 1623)?.count).toBe(1);
            expect(state.bank.items.find(item => item.id === 1617)?.count).toBe(1);
            expect(state.inventory.every(item => item.id === 1275 || item.id === 379)).toBe(true);
            expect(state.inventory.filter(item => item.id === 379)).toHaveLength(24);
        }
    });
}

test.each([
    ['iron', 61, 1275, 'Rune pickaxe', 440, 2092, false],
    ['copper', 1, 1265, 'Bronze pickaxe', 436, 2090, false],
    ['copper', 1, 1265, 'Bronze pickaxe', 436, 2090, true],
] as const)('%s mining rechecks exhausted sites and reaches its bank target on a later pass (case %#)',
async (resource, level, pick, name, id, rockId, losePick) => {
    const sites = rankMiningSites(resource, 'bank', miningBanks.west, level);
    const firstMine = sites[0]!.mine;
    const ore = { id, name: `${resource} ore`, slot: 0, count: 1, optionsWithIndex: [] };
    const rock = { id: rockId, x: firstMine.x + 1, z: firstMine.z, distance: 1,
        optionsWithIndex: [{ text: 'Mine', opIndex: 1 }] };
    const state = {
        inGame: true, tick: 1,
        player: { worldX: miningBanks.west.x, worldZ: miningBanks.west.z, level: 0, hp: 99, maxHp: 99, isDead: false },
        skills: [{ name: 'Mining', baseLevel: level, level, experience: 0 }],
        inventory: [], equipment: [{ id: pick, name }],
        bank: { isOpen: true, items: [] }, nearbyLocs: [], nearbyPlayers: [],
    } as unknown as BotWorldState;
    const success = { success: true, message: '' };
    const blockedWalks: { x: number; z: number }[] = [];
    const waits: number[] = [];
    const context = {
        sdk: {
            getState: () => state,
            getStateAge: () => 0,
            waitForTicks: async (ticks: number) => {
                waits.push(ticks);
                state.tick += ticks;
                return state;
            },
            scanNearbyLocs: async () => state.nearbyLocs,
            sendInteractLoc: async () => {
                state.inventory.push(ore);
                state.skills[0]!.experience += 35;
                return success;
            },
            waitForCondition: async (check: (value: BotWorldState) => boolean) => {
                expect(check(state)).toBe(true);
                return state;
            },
        },
        bot: {
            travelTo({ x, z }: { x: number; z: number }, { tolerance = 0 } = {}) {
                return this.walkTo(x, z);
            },
            walkTo: async (x: number, z: number) => {
                if (waits.length < 3) {
                    blockedWalks.push({ x, z });
                    return { success: false, message: 'Site temporarily unreachable' };
                }
                state.player!.worldX = x;
                state.player!.worldZ = z;
                if (x === firstMine.x && z === firstMine.z) {
                    state.nearbyLocs = [rock as BotWorldState['nearbyLocs'][number]];
                }
                return success;
            },
            openBank: async () => { state.bank.isOpen = true; return success; },
            closeBank: async () => { state.bank.isOpen = false; return success; },
            depositItem: async () => {
                state.bank.items.push(ore);
                state.inventory = [];
                return success;
            },
        },
    } as unknown as ScriptContext;

    // Banking the final ore already completes the goal, even if the tool was lost.
    await mineResources(context, `mine-${resource}-bank`, 1, async () => {
        if (losePick && state.inventory.some(item => item.id === id)) state.equipment = [];
    });
    expect(state.equipment).toHaveLength(losePick ? 0 : 1);

    const sweep = sites.map(({ mine: { x, z } }) => ({ x, z }));
    expect(blockedWalks.length).toBe(sweep.length * 3);
    for (let index = 0; index < blockedWalks.length; index += sweep.length) {
        expect(new Set(blockedWalks.slice(index, index + sweep.length).map(tile => `${tile.x}:${tile.z}`))).toEqual(
            new Set(sweep.map(tile => `${tile.x}:${tile.z}`)));
    }
    expect(waits).toEqual([100, 100, 100]);
    expect(state.bank.items).toEqual([ore]);
    expect(state.bank.isOpen).toBe(false);
});


test('automatic Coal Trucks persists across congestion, full haul and process resume at bank', async () => {
    const dir = mkdtempSync(join(process.cwd(), '.mining-site-test-'));
    const path = join(dir, 'site');
    const memory = miningSiteMemory(path);
    try {
        const origin = { x: coalTrucks.mine.x + 1, z: coalTrucks.mine.z };
        const rock = { id: 2096, x: origin.x, z: origin.z + 1, distance: 1, reachable: true,
            optionsWithIndex: [{ text: 'Mine', opIndex: 1 }] };
        const ore = { id: 453, name: 'Coal', count: 1, slot: 0, optionsWithIndex: [] };
        const state = {
            inGame: true, tick: 1,
            player: { worldX: origin.x, worldZ: origin.z, level: 0, hp: 99, maxHp: 99, isDead: false },
            skills: [{ name: 'Mining', baseLevel: 99, experience: 0 }, { name: 'Fishing', level: 99 }],
            inventory: [], equipment: [{ id: 1275, name: 'Rune pickaxe' }],
            bank: { isOpen: false, items: [{ ...ore, count: 100 }] },
            nearbyLocs: [rock], nearbyPlayers: [{ x: origin.x, z: origin.z }], dialog: { isOpen: false },
        } as unknown as BotWorldState;
        const success = { success: true, message: '' };
        const destinations: string[] = [];
        let swings = 0;
        let mined = 0;
        let depletedWaits = 0;
        let deposits = 0;
        let pauseAfterBank = true;
        const move = (x: number, z: number) => {
            const bank = x === fishingGuildBank.x && z === fishingGuildBank.z;
            if (bank) destinations.push('bank');
            else if (x === coalTrucks.mine.x && z === coalTrucks.mine.z) destinations.push('mine');
            else expect(miningDistance({ x, z }, coalTrucks.mine)).toBeLessThanOrEqual(2);
            state.player!.worldX = x;
            state.player!.worldZ = z;
            state.nearbyLocs = bank ? [] : [rock as BotWorldState['nearbyLocs'][number]];
            return success;
        };
        const context = {
            sdk: {
                getState: () => state, getStateAge: () => 0,
                scanNearbyLocs: async () => state.nearbyLocs,
                canRouteToTile: async () => true,
                waitForTicks: async (ticks: number) => {
                    state.tick += ticks;
                    // Entire patch is temporarily depleted after several
                    // contested swings; later observations show ore again.
                    if (!state.nearbyLocs.length && state.player!.worldX !== fishingGuildBank.x) {
                        if (++depletedWaits === 8) state.nearbyLocs = [rock as BotWorldState['nearbyLocs'][number]];
                    }
                    return state;
                },
                sendInteractLoc: async () => {
                    swings++;
                    if (swings <= 9) {
                        if (swings === 4) state.nearbyLocs = [];
                        return { success: false, message: 'Another miner got the ore' };
                    }
                    state.inventory.push({ ...ore, slot: state.inventory.length });
                    mined++;
                    state.skills[0]!.experience += 50;
                    return success;
                },
                waitForCondition: async (check: (value: BotWorldState) => boolean) => {
                    expect(check(state)).toBe(true);
                    return state;
                },
            },
            bot: {
                walkTo: async (x: number, z: number) => move(x, z),
                travelTo: async ({ x, z }: { x: number; z: number }) => move(x, z),
                openBank: async () => { state.bank.isOpen = true; return success; },
                closeBank: async () => { state.bank.isOpen = false; return success; },
                depositItem: async () => {
                    deposits++;
                    state.bank.items[0]!.count += state.inventory.length;
                    state.inventory = [];
                    return success;
                },
            },
        } as unknown as ScriptContext;
        const checkpoint = async () => {
            if (pauseAfterBank && deposits === 1 && !state.bank.isOpen) {
                pauseAfterBank = false;
                throw new (await import('./tasks/update-checkpoint')).TaskUpdateAccepted();
            }
        };
        await expect(mineResources(context, 'mine-coal-bank', 130, checkpoint, undefined, memory)).rejects.toThrow('safe update checkpoint');
        expect(swings).toBe(37);
        expect(depletedWaits).toBe(8);
        expect(mined).toBe(28);
        expect(state.bank.items[0]!.count).toBe(128);
        expect(memory.read()).toBe('Coal Trucks');
        expect(destinations).toEqual(['bank', 'mine', 'bank']);
        // Deliberately start a new script instance from the bank, using a fresh
        // memory handle as the production worker does.
        await mineResources(context, 'mine-coal-bank', 130, undefined, undefined, miningSiteMemory(path));
        expect(destinations).toEqual(['bank', 'mine', 'bank', 'mine', 'bank']);
        expect(state.bank.items[0]!.count).toBe(130);
        expect(memory.read()).toBeUndefined();
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test.each([true, false])('a long order quotes an affordable upgrade once and keeps a usable kit (stock %s)', async stock => {
    const stack = (id: number, count = 1) => ({ id, count, name: String(id), slot: 0, optionsWithIndex: [] });
    const state = {
        inGame: true, player: { lifeId: 1, hp: 99, worldX: miningBanks.east.x, worldZ: miningBanks.east.z, level: 0 },
        inventory: [stack(1265)], equipment: [], bank: { isOpen: true, items: [stack(995, 500), stack(440, 20)] },
        skills: ['Mining', 'Attack', 'Strength', 'Defence', 'Hitpoints'].map(name => ({ name, baseLevel: 99, level: 99 })),
    } as unknown as BotWorldState;
    expect(miningUpgrade(state, 5)).toBeUndefined();
    expect(miningUpgrade(state, 480, 500)).toBeUndefined();
    expect(miningUpgrade(state, 480)).toMatchObject({ id: 1269, price: 500 });
    const ok = { success: true, message: '' };
    const ctx = {
        sdk: { getState: () => state, getStateAge: () => 0 },
        bot: {
            withdrawItem: async (item: InventoryItem, n: number) => {
                expect([item.id, n]).toEqual([995, 500]);
                state.inventory.push(stack(995, n));
                state.bank.items = state.bank.items.filter(i => i.id !== 995);
                return ok;
            },
            closeBank: async () => { state.bank.isOpen = false; return ok; },
            openBank: async () => { state.bank.isOpen = true; return ok; },
            depositItem: async (item: InventoryItem) => {
                state.bank.items.push(item);
                state.inventory = state.inventory.filter(i => i.id !== item.id);
                return ok;
            },
        },
    } as unknown as ScriptContext;
    const shop = spyOn(shops, 'buyShopSupply').mockImplementation(async (_, source, _need, opts) => {
        expect([source.id, source.itemId, opts?.maxUnitPrice]).toEqual(['nurmof', 1269, 500]);
        if (!stock) throw new shops.ShopSupplyError('zero-stock', 'Sold out');
        state.inventory = [stack(1265), stack(1269)];
        return { acquired: 1, quantity: 1, requested: 1, stock: 1, coinsSpent: 500, price: 500, message: '' };
    });
    try {
        await expect(mineResources(ctx, 'mine-iron-bank', 500, async () => {
            if (!state.bank.isOpen) throw new Error('Ready at mine handoff');
        }, undefined, undefined, 0, {
            detour: async () => ({outbound:220, inbound:230, travel:450}),
        })).rejects.toThrow('Ready at mine handoff');
        expect(state.inventory).toEqual([stack(stock ? 1269 : 1265)]);
        expect(shop).toHaveBeenCalledTimes(1);
    } finally {
        shop.mockRestore();
    }
});
