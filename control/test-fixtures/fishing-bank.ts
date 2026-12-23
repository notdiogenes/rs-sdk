import assert from 'node:assert/strict';
import type { ScriptContext } from '../../sdk/runner';
import type { BankItem, BotWorldState, InventoryItem } from '../../sdk/types';

export const raw = 383, cooked = 385, burnt = 387, harpoon = 311;
export const item = (id: number, count = 1): InventoryItem => ({ id, name: id === 995 ? 'Coins' : id === 385 ? 'Shark' : String(id), slot: 0, count, optionsWithIndex: id === cooked ? [{ text: 'Eat', opIndex: 1 }] : [] });

export function fixture(area: 'catherby' | 'guild', stock: BankItem[], inventory: InventoryItem[] = []) {
    const guild = area === 'guild';
    const state = {
        inGame: true, tick: 1, player: { lifeId: 1, hp: 99, maxHp: 99, combat: { inCombat: false }, level: 0, worldX: guild ? 2586 : 2809, worldZ: guild ? 3419 : 3441 },
        inventory, equipment: [], bank: { isOpen: false, items: stock }, shop: { isOpen: false },
        interface: { isOpen: false }, dialog: { isOpen: false },
        skills: [...['Fishing', 'Cooking'].map(name => ({ name, level: 90, baseLevel: 90, experience: 1 })),
            ...['Attack', 'Strength', 'Defence', 'Hitpoints'].map(name => ({ name, level: 99, baseLevel: 99, experience: 1 }))],
        nearbyNpcs: [{ id: guild ? 313 : 322, index: 1, x: 0, z: 0, distance: 1, optionsWithIndex: [{ text: 'Harpoon', opIndex: 1 }] }],
        nearbyLocs: [{ id: 2728, x: guild ? 2616 : 2817, z: guild ? 3396 : 3444 }],
    } as unknown as BotWorldState;
    const success = { success: true, message: 'Observed' };
    const log = { casts: 0, cooks: 0, bankOpens: 0, deposits: [] as number[] };
    let fishing = false;
    let pending: BankItem | undefined;
    const stored = (id: number) => stock.find(entry => entry.id === id)?.count ?? 0;
    function flushBankUpdate() {
        if (!pending) return;
        const stack = stock.find(entry => entry.id === pending!.id);
        if (stack) stack.count += pending.count;
        else stock.push(pending);
        pending = undefined;
    }
    const ctx = {
        sdk: {
            getState: () => state, getStateAge: () => 0, waitForReady: async () => {},
            getInventory: () => state.inventory, getBankItems: () => stock, getEquipment: () => state.equipment,
            findBankItem: (pattern: RegExp) => stock.find(row => pattern.test(row.name)),
            findInventoryItem: (pattern: RegExp) => state.inventory.find(row => pattern.test(row.name)),
            countInventoryItems: (pattern: RegExp) => state.inventory.filter(row => pattern.test(row.name)).reduce((n, row) => n + row.count, 0),
            isBankOpen: () => state.bank.isOpen, getSkill: (name: string) => state.skills.find(s => s.name === name),
            waitForTicks: async () => state,
            sendInteractNpc: async () => { fishing = true; log.casts++; return success; },
            waitForCondition: async (predicate: (next: BotWorldState) => boolean) => {
                if (!predicate(state)) {
                    if (pending) flushBankUpdate();
                    else if (fishing) state.inventory.push(item(raw));
                }
                assert.ok(predicate(state));
                return state;
            },
        },
        bot: {
            walkTo: async (x: number, z: number) => {
                Object.assign(state.player!, { worldX: x, worldZ: z });
                fishing = false;
                return success;
            },
            travelTo: async ({ x, z, level }: { x: number; z: number; level: number }) => {
                Object.assign(state.player!, { worldX: x, worldZ: z, level });
                fishing = false;
                return success;
            },
            dismissBlockingUI: async () => {},
            openBank: async () => { log.bankOpens++; state.bank.isOpen = true; return success; },
            closeBank: async () => { flushBankUpdate(); state.bank.isOpen = false; return success; },
            depositItem: async ({ id }: InventoryItem) => {
                flushBankUpdate();
                const count = state.inventory.filter(entry => entry.id === id).reduce((n, entry) => n + entry.count, 0);
                state.inventory = state.inventory.filter(entry => entry.id !== id);
                pending = item(id, count);
                log.deposits.push(id);
                return success;
            },
            withdrawItem: async ({ id }: BankItem, amount = 1) => {
                const stack = stock.find(entry => entry.id === id)!;
                stack.count -= amount;
                if (id === 995 || id === 314) state.inventory.push(item(id, amount));
                else for (let i = 0; i < amount; i++) state.inventory.push(item(id));
                return success;
            },
            useItemOnLoc: async (fish: InventoryItem) => {
                const index = state.inventory.indexOf(fish);
                assert.ok(index >= 0);
                state.inventory[index] = item(++log.cooks === 1 ? burnt : cooked);
                return success;
            },
        },
    } as unknown as ScriptContext;
    return { ctx, log, stored, state };
}

