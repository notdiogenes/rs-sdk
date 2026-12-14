import { expect, test } from 'bun:test';
import type { ScriptContext } from '../sdk/runner';
import type { BotWorldState, InventoryItem } from '../sdk/types';
import { craftLawRunes } from './tasks/craft-law-runes';

test.each([[false, false], [true, false], [false, true]])(
    'banks crafted Law runes after both ferries (dialogue changed: %s, banked talisman: %s)', async (dialogueChanged, bankedTalisman) => {
    const item = (id: number, name: string, slot = 0, count = 1) => ({ id, name, slot, count, optionsWithIndex: [] });
    const essence = item(1436, 'Rune essence');
    const talisman = item(1458, 'Law talisman', 27);
    const sword = item(1277, 'Bronze sword', 3);
    const body = item(1115, 'Iron platebody', 4);
    const law = item(563, 'Law rune');
    const state = {
        inGame: true, tick: 0, player: { worldX: 3092, worldZ: 3243, level: 0, isDead: false },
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
    let craftingDelayEndsAt = 0;
    const move = (x: number, z: number, level = state.player!.level) => {
        Object.assign(state.player!, { worldX: x, worldZ: z, level });
        return success;
    };
    let ferryChoice = '';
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
                ferryChoice = state.player!.worldX > 3000 ? "Yes, okay, I'm ready to go." : "Yes, I'm ready to go.";
                return success;
            },
        },
        sdk: {
            getState: () => state,
            getDialog: () => ferryChoice ? { isOpen: true, options: [{ text: ferryChoice, index: 1 }] } : null,
            findNearbyNpc: () => state.nearbyNpcs[0],
            waitForTicks: async (ticks: number) => { state.tick += ticks; },
            waitForCondition: async (predicate: (state: BotWorldState) => boolean) => {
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
                    // The server discards movement and location actions during p_delay(3).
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
        },
    } as unknown as ScriptContext;

    await craftLawRunes(ctx);
    expect(actions).toEqual(['bank Rune essence', 'bank Bronze sword', 'bank Iron platebody',
        'sail to Entrana', 'craft Law runes', 'sail to Port Sarim', 'bank Law rune']);
    expect(withdrawals).toEqual(bankedTalisman ? ['Law talisman', 'Rune essence'] : ['Rune essence']);
    expect(state.bank.items.find(entry => entry.id === law.id)?.count).toBe(27);
    expect(state.bank.isOpen).toBe(false);
});
