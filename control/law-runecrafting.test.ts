import { expect, test } from 'bun:test';
import { BotSDK } from '../sdk/index';
import type { ScriptContext } from '../sdk/runner';
import type { BotWorldState, InventoryItem } from '../sdk/types';
import { craftLawRunes, leaveLawRoute } from './tasks/craft-law-runes';
import { craftBodyRunes } from './tasks/craft-body-runes';

test.each([
    [false, false, true, ''], [true, false, true, ''], [false, true, true, ''], [false, false, false, ''],
    [false, false, true, 'resume'], [false, false, true, 'short-walk'], [false, false, true, 'talk'],
    [false, false, true, 'late-talk'], [false, false, true, 'late-crossing'], [false, false, true, 'repeat-talk'],
] as const)(
    'Law rune ferry handoff (changed dialogue: %s, banked talisman: %s, feedback: %s, return failure: %s)',
    async (dialogueChanged, bankedTalisman, feedback, returnFailure) => {
    const item = (id: number, name: string, slot = 0, count = 1) => ({ id, name, slot, count, optionsWithIndex: [] });
    const essence = item(1436, 'Rune essence');
    const talisman = item(1458, 'Law talisman', 27);
    const sword = item(1277, 'Bronze sword', 3);
    const body = item(1115, 'Iron platebody', 4);
    const law = item(563, 'Law rune');
    let state = {
        inGame: true, tick: 0, player: { worldX: 3092, worldZ: 3243, level: 0, isDead: false },
        opFeedback: feedback ? { mapFlagUnsetCount: 0, lastMapFlagUnsetTick: -1, opRejectedCount: 0, lastOpRejectedTick: -1 } : undefined,
        skills: [{ name: 'Runecraft', baseLevel: 54, experience: 150000 }],
        inventory: [...Array.from({ length: 27 }, (_, slot) => ({ ...essence, slot })), ...(bankedTalisman ? [] : [talisman])],
        equipment: [sword, body], bank: { isOpen: false, items: bankedTalisman ? [{ ...talisman }] : [] },
        nearbyNpcs: [{ name: 'Monk of Entrana' }],
        nearbyLocs: [{ id: 2413, x: 3048, z: 3232 }, { id: 2415, x: 2834, z: 3333 },
            { id: 2459, x: 2858, z: 3380 }, { id: 2485, x: 2463, z: 4831 }, { id: 2472, x: 2464, z: 4817 }],
    } as unknown as BotWorldState;
    const success = { success: true, message: '' };
    const actions: string[] = [];
    const withdrawals: string[] = [];
    const exitTicks: number[] = [];
    let craftingDelayEndsAt = 0;
    const move = (x: number, z: number, level = state.player!.level) => {
        Object.assign(state.player!, { worldX: x, worldZ: z, level });
        return success;
    };
    let ferryChoice = '';
    const returnTalkTicks: number[] = [];
    const readyToLeave = "Yes, I'm ready to go.";
    const ctx = {
        bot: {
            walkTo: async (x: number, z: number) => {
                if (x === 2464 && z === 4817) {
                    return { success: false, message: 'The route made no lasting progress.' };
                }
                return move(x, z);
            },
            travelTo: async ({ x, z, level }: { x: number; z: number; level: number }) => move(x, z, level),
            dismissBlockingUI: async () => {},
            openBank: async () => {
                expect(state.player).toMatchObject({ worldX: 3092, worldZ: 3243, level: 0 });
                state.bank.isOpen = true;
                return success;
            },
            closeBank: async () => { state.bank.isOpen = false; return success; },
            depositItem: async (target: InventoryItem, quantity: number) => {
                expect(state.bank.isOpen).toBe(true);
                const matching = state.inventory.filter(entry => entry.id === target.id);
                const taken = quantity === -1 ? matching : matching.slice(0, quantity);
                state.inventory = state.inventory.filter(entry => !taken.includes(entry));
                state.bank.items.push({ ...target, count: taken.reduce((sum, entry) => sum + entry.count, 0) });
                actions.push(`bank ${target.name}`);
                return success;
            },
            withdrawItem: async (target: InventoryItem, quantity: number, options: { asNote: boolean }) => {
                expect(options.asNote).toBe(false);
                withdrawals.push(target.name);
                target.count -= quantity;
                if (!target.count) state.bank.items = state.bank.items.filter(entry => entry !== target);
                state.inventory.push(...Array.from({ length: quantity }, () => ({ ...target, count: 1 })));
                return success;
            },
            unequipItem: async (target: InventoryItem) => {
                expect(state.bank.isOpen).toBe(false);
                expect(state.inventory.length).toBeLessThan(28);
                state.equipment = state.equipment.filter(entry => entry.slot !== target.slot);
                state.inventory.push(target);
                return success;
            },
            talkTo: async () => {
                if (state.player!.worldX < 3000) {
                    returnTalkTicks.push(state.tick);
                    if (returnFailure && returnFailure !== 'resume' && returnTalkTicks.length <= (returnFailure === 'repeat-talk' ? 4 : 1)) {
                        const stalled = returnFailure === 'short-walk' ? ': Stuck at (2837, 3335): the same route made no lasting progress.' : '';
                        return { success: false, message: `Cannot reach Monk of Entrana${stalled}` };
                    }
                }
                ferryChoice = state.player!.worldX > 3000 ? "Yes, okay, I'm ready to go." : readyToLeave;
                return success;
            },
        },
        sdk: Object.assign(new BotSDK({ botUsername: 'test' }), {
            getState: () => state,
            getDialog: () => ferryChoice ? { isOpen: true, options: [{ text: ferryChoice, index: 1 }] } : null,
            findNearbyNpc: () => state.nearbyNpcs[0],
            waitForTicks: async (ticks: number) => {
                state.tick += ticks;
                if (returnFailure === 'late-talk' && ticks === 3 && returnTalkTicks.length === 1) ferryChoice = readyToLeave;
                if (returnFailure === 'late-crossing' && ticks === 3 && returnTalkTicks.length === 1) {
                    actions.push('sail to Port Sarim');
                    move(3048, 3231, 1);
                }
            },
            waitForCondition: async (predicate: (state: BotWorldState) => boolean) => {
                for (let ticks = 0; ticks < 8 && !predicate(state); ticks++) state = { ...state, tick: state.tick + 1 };
                expect(predicate(state)).toBe(true);
                return state;
            },
            clickDialogByText: async (choice: RegExp) => {
                expect(choice.test(ferryChoice)).toBe(true);
                ferryChoice = '';
                if (state.player!.worldX > 3000) {
                    expect(state.equipment).toEqual([]);
                    expect(state.inventory).toHaveLength(28);
                    expect(new Set(state.inventory.map(entry => entry.id))).toEqual(new Set([1436, 1458]));
                    actions.push('sail to Entrana');
                    return move(2834, 3331, 1);
                }
                actions.push('sail to Port Sarim');
                move(3048, 3231, 1);
                return dialogueChanged ? { success: false, message: 'Dialogue changed before the click; read fresh state and choose again' } : success;
            },
            sendUseItemOnLoc: async (slot: number, x: number, z: number, id: number) => {
                expect([slot, x, z, id]).toEqual([talisman.slot, 2858, 3380, 2459]);
                return move(2464, 4819);
            },
            sendInteractLoc: async (_x: number, _z: number, id: number) => {
                if (id === 2413) return move(3048, 3233, 0);
                if (id === 2415) return move(2834, 3334, 0);
                if (id === 2472) {
                    expect(state.player).toMatchObject({ worldX: 2464, worldZ: 4830, level: 0 });
                    exitTicks.push(state.tick);
                    // The altar can discard a click without advancing the rejection counters.
                    if (state.tick < craftingDelayEndsAt) return success;
                    return move(2858, 3378);
                }
                expect(id).toBe(2485);
                state.inventory = [talisman, { ...law, count: 27 }];
                state.skills[0]!.experience += 27 * 9.5;
                craftingDelayEndsAt = state.tick + 4;
                actions.push('craft Law runes');
                return move(2464, 4830);
            },
        }),
    } as unknown as ScriptContext;

    if (returnFailure === 'resume') {
        move(2464, 4830);
        state.inventory = [talisman, { ...law, count: 23 }];
        state.equipment = [];
        await leaveLawRoute(ctx);
        await leaveLawRoute(ctx);
        expect(actions).toEqual(['sail to Port Sarim']);
        expect(state.inventory[1]!.count).toBe(23);
        return;
    }
    await craftLawRunes(ctx);
    if (returnFailure === 'repeat-talk') {
        expect(returnTalkTicks.map((tick, index) => tick - returnTalkTicks[Math.max(0, index - 1)]!)).toEqual([0, 3, 6, 12, 24]);
    } else {
        expect(returnTalkTicks).toHaveLength(returnFailure === 'short-walk' || returnFailure === 'talk' ? 2 : 1);
    }
    if (returnTalkTicks.length === 2) expect(returnTalkTicks[1]! - returnTalkTicks[0]!).toBe(3);
    expect(actions).toEqual(['bank Rune essence', 'bank Bronze sword', 'bank Iron platebody',
        'sail to Entrana', 'craft Law runes', 'sail to Port Sarim', 'bank Law rune']);
    expect(withdrawals).toEqual(bankedTalisman ? ['Law talisman', 'Rune essence'] : ['Rune essence']);
    expect(exitTicks).toEqual([craftingDelayEndsAt]);
    expect(state.bank.items.find(entry => entry.id === law.id)?.count).toBe(27);
    expect(state.bank.isOpen).toBe(false);
});

test.each([
    { name: 'Air', level: 10, finalLevel: 10, altar: 2478, portal: 2465, rune: 556, temple: { worldX: 2841, worldZ: 4830 }, outside: { worldX: 2985, worldZ: 3292 } },
    { name: 'Body', level: 54, finalLevel: 54, altar: 2483, portal: 2470, rune: 559, temple: { worldX: 2523, worldZ: 4838 }, outside: { worldX: 3053, worldZ: 3445 } },
    { name: 'Body', level: 98, finalLevel: 99, altar: 2483, portal: 2470, rune: 559, temple: { worldX: 2523, worldZ: 4838 }, outside: { worldX: 3053, worldZ: 3445 } },
])('banks a fresh $name rune after the altar action lock at level $finalLevel', async ({ name, level, finalLevel, altar, portal, rune, temple, outside }) => {
    const essence = { id: 1436, name: 'Rune essence', slot: 0, count: 1 };
    const output = { id: rune, name: `${name} rune`, slot: 0, count: 1 };
    const bankedEssence = finalLevel === 99 ? [{ ...essence, count: 27 }] : [];
    const player: { worldX: number; worldZ: number; level: number } = { ...temple, level: 0 };
    const skill: BotWorldState['skills'][number] = { name: 'Runecraft', level, baseLevel: level, experience: level === 10 ? 1154 : 150000 };
    let state = {
        inGame: true, tick: 50, player,
        opFeedback: { mapFlagUnsetCount: 0, lastMapFlagUnsetTick: -1, opRejectedCount: 0, lastOpRejectedTick: -1 },
        inventory: [essence], bank: { isOpen: false, items: [...bankedEssence] },
        nearbyLocs: [{ id: altar }, { id: portal, optionsWithIndex: [{ text: 'Use', opIndex: 1 }] }],
        skills: [skill],
    };
    const exitTicks: number[] = [];
    const success = { success: true, message: 'Dispatched' };
    const sdk = Object.assign(new BotSDK({ botUsername: 'test' }), {
        getState: () => state as unknown as BotWorldState,
        async waitForCondition(predicate: (world: BotWorldState) => boolean) {
            for (let ticks = 0; ticks < 8 && !predicate(this.getState()); ticks++) state = { ...state, tick: state.tick + 1 };
            expect(predicate(this.getState())).toBe(true);
            return this.getState();
        },
        async sendInteractLoc(_x: number, _z: number, id: number) {
            expect(id).toBe(portal);
            exitTicks.push(state.tick);
            // The action can be discarded even on a client that publishes opFeedback.
            if (state.tick >= 54) state = { ...state, player: { ...outside, level: 0 } };
            return success;
        },
        async waitForTicks(ticks: number) { state = { ...state, tick: state.tick + ticks }; },
    });
    const bot = {
        async interactLoc(target: { id: number }) {
            expect(target.id).toBe(altar);
            state.inventory = [output];
            skill.experience += 5;
            skill.baseLevel = finalLevel;
            skill.level = finalLevel;
            return success;
        },
        async travelTo({ x, z, level }: { x: number; z: number; level: number }) {
            state.player = { worldX: x, worldZ: z, level };
            return success;
        },
        async openBank() {
            const useDraynor = name === 'Air';
            expect(state.player).toMatchObject(useDraynor ? { worldX: 3092, worldZ: 3243 } : { worldX: 3185, worldZ: 3436 });
            state.bank.isOpen = true;
            return success;
        },
        async closeBank() { state.bank.isOpen = false; return success; },
        async depositItem(item: typeof output) {
            expect(state.bank.isOpen).toBe(true);
            state.inventory = [];
            state.bank.items.push(item);
            return success;
        },
    };
    await craftBodyRunes({ sdk, bot } as unknown as ScriptContext);
    expect(exitTicks).toEqual([54]);
    expect(state.bank.items).toEqual([...bankedEssence, output]);
    expect(state.bank.isOpen).toBe(false);
});
