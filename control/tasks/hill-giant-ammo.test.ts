import { expect, test } from 'bun:test';
import { countItems } from '../../sdk/action-quantity';
import type { ScriptContext } from '../../sdk/runner';
import type { BankItem, InventoryItem } from '../../sdk/types';
import { rangedEquipment } from '../melee-equipment';
import { rangedAmmoKey } from '../ranged-training-ammo';
import { restockHillGiantAmmo } from './hill-giant-ammo';
import { trainHillGiants } from './train-hill-giants';
import { smithThrowingKnives, throwingKnivesHeld, withdrawOpenBankThrowingKnives } from './throwing-knives';

const bow = { id: 841, name: 'Shortbow', count: 1 };
const bronzeArrows = { id: 882, name: 'Bronze arrow', count: 100 };
const bronzeKnives = { id: 864, name: 'Bronze knife', count: 5 };
const ironKnives = { id: 863, name: 'Iron knife', count: 5 };
const coins = { id: 995, name: 'Coins', count: 1500 };
const bronzeBars = { id: 2349, name: 'Bronze bar', count: 20 };
const hammer = { id: 2347, name: 'Hammer', count: 1 };
const ok = { success: true, message: 'Confirmed' };
const ammoOption = [{ text: 'Wield', opIndex: 2 }];

function fixture(banked: Omit<BankItem, 'slot'>[]) {
    const inventory: InventoryItem[] = [], equipment: InventoryItem[] = [];
    const bank = banked.map((entry, slot) => ({ ...entry, slot }));
    const shopItems = [{ ...bronzeArrows, buyPrice: 12, slot: 0 }];
    const calls: string[] = [];
    let bankOpen = true, shopOpen = false, smithingLevel = 22;
    let tick = 10, lastSmelt = -100;
    let x = 3185, z = 3436;
    const item = (entry: Omit<BankItem, 'slot'>, slot: number) => ({ ...entry, slot, optionsWithIndex: ammoOption });
    const add = (entry: Omit<BankItem, 'slot'>, qty: number) => {
        if (entry.id === bronzeBars.id || entry.id === 385) {
            for (let i = 0; i < qty; i++) inventory.push(item({ ...entry, count: 1 }, inventory.length));
            return;
        }
        const held = inventory.find(i => i.id === entry.id);
        if (held) held.count += qty;
        else inventory.push(item({ ...entry, count: qty }, inventory.length));
    };
    const sdk = {
        getState: () => ({ inGame: true, tick, player: { lifeId: 1, worldX: x, worldZ: z, level: 0, isDead: false },
            inventory, equipment, skills: [{ name: 'Mining', baseLevel: 1 }, { name: 'Smithing', baseLevel: smithingLevel }],
            shop: { isOpen: shopOpen, shopItems }, dialog: { isOpen: false } }),
        getStateAge: () => 0,
        getInventory: () => inventory, getEquipment: () => equipment, getBankItems: () => bankOpen ? bank : [],
        isBankOpen: () => bankOpen, getDialog: () => ({ isOpen: false }),
        getSkill: (name: string) => ({ baseLevel: name === 'Smithing' ? smithingLevel : 13 }),
        async waitForTicks(n: number) { tick += n; },
    };
    const bot = {
        async travelTo(tile: { x: number; z: number }) {
            expect(bankOpen).toBe(false);
            expect(shopOpen).toBe(false);
            x = tile.x;
            z = tile.z;
            calls.push('travel ' + x + ',' + z);
            return ok;
        },
        async openBank() { expect(shopOpen).toBe(false); bankOpen = true; calls.push('open bank'); return ok; },
        async closeBank() { bankOpen = false; calls.push('close bank'); return ok; },
        async withdrawItem(entry: BankItem, n: number, options?: { asNote: boolean }) {
            expect(bankOpen).toBe(true);
            expect(options?.asNote).toBe(false);
            const qty = n < 0 ? entry.count : n;
            entry.count -= qty;
            add(entry, qty);
            calls.push('withdraw ' + entry.id + ' × ' + qty);
            return ok;
        },
        async openShop(npc: RegExp) {
            expect(npc.test('Hickton')).toBe(true);
            expect(bankOpen).toBe(false);
            shopOpen = true;
            calls.push('open shop');
            return ok;
        },
        async closeShop() { shopOpen = false; calls.push('close shop'); return ok; },
        async buyFromShop(entry: BankItem, n: number) {
            expect(shopOpen).toBe(true);
            inventory.find(i => i.id === coins.id)!.count -= n * shopItems[0]!.buyPrice;
            add(entry, n);
            calls.push('buy ' + entry.id + ' × ' + n);
            return ok;
        },
        async equipItem(entry: InventoryItem) {
            expect(bankOpen || shopOpen).toBe(false);
            const slot = entry.id === bronzeArrows.id ? 13 : 3;
            const equipped = equipment.findIndex(item => item.slot === slot);
            inventory.splice(inventory.indexOf(entry), 1);
            if (equipped === -1) equipment.push({ ...entry, slot });
            else {
                const old = equipment[equipped]!;
                if (old.id === entry.id) entry.count += old.count;
                else add(old, old.count);
                equipment[equipped] = { ...entry, slot };
            }
            calls.push('equip ' + entry.id);
            return ok;
        },
        async smithAtAnvil(product: string) {
            expect(product).toBe('bronze throwing knives');
            expect(tick - lastSmelt).toBeGreaterThanOrEqual(3);
            expect(bankOpen || shopOpen).toBe(false);
            const bar = inventory.findIndex(i => i.id === bronzeBars.id);
            expect(bar).toBeGreaterThanOrEqual(0);
            inventory.splice(bar, 1);
            add(bronzeKnives, 5);
            lastSmelt = tick;
            calls.push('forge knives');
            return ok;
        },
    };
    const context = { sdk, bot } as unknown as ScriptContext;
    const run = (blocked?: string[], allowed?: string[]) => restockHillGiantAmmo(context,
        rangedEquipment(context, blocked, allowed), { phase: () => {}, reportEquipment: () => {} });
    return { context, calls, equipment, inventory, bank, shopItems, add, run,
        setSmithingLevel: (level: number) => { smithingLevel = level; } };
}

test('use banked ammo and expect the bank to close before equipment changes', async () => {
    const f = fixture([bow, bronzeArrows]);
    await f.run();
    expect(f.calls).toEqual(['withdraw 841 × 1', 'withdraw 882 × 100', 'close bank', 'equip 882', 'equip 841']);
    expect(countItems(f.equipment, bronzeArrows.id)).toBe(100);
});

test('withdraw a banked-only shortbow and cap the bronze arrow purchase at 1,000 coins', async () => {
    const f = fixture([bow, coins]);
    await f.run();
    expect(f.calls).toEqual(['withdraw 841 × 1', 'withdraw 995 × 1000', 'close bank',
        'travel 2822,3442', 'open shop', 'buy 882 × 83', 'close shop', 'equip 882', 'equip 841']);
    expect(countItems(f.equipment, bronzeArrows.id)).toBe(83);
    expect(countItems(f.inventory, coins.id)).toBe(4);
});

test('depleted shop falls back to permitted knives and reuses the bar resolver', async () => {
    const f = fixture([bow, coins, bronzeBars, hammer, ironKnives]);
    f.shopItems[0]!.count = 0;
    await f.run(undefined, ['Bronze arrow', 'Bronze knife'].map(rangedAmmoKey));
    expect(f.calls.filter(call => call === 'forge knives')).toHaveLength(20);
    expect(f.calls).toContain('close shop');
    expect(f.calls).not.toContain('withdraw 863 × 5');
    expect(throwingKnivesHeld(f.context)).toBe(100);
    expect(countItems(f.equipment, bronzeKnives.id)).toBe(100);
});

test('blocked bronze arrows and knives have no permitted route even when banked', async () => {
    const f = fixture([bow, coins, bronzeArrows, bronzeKnives, ironKnives]);
    await expect(f.run(['Bronze arrow', 'Bronze knife', 'Iron knife'].map(rangedAmmoKey))).rejects
        .toThrow('could not equip a weapon with usable ammunition');
    expect(f.calls).toEqual(['close bank']);
});

test('withdraw only the knife deficit including equipment and preserve the caller’s bank session', async () => {
    const f = fixture([bronzeKnives, ironKnives]);
    f.equipment.push({ ...bronzeKnives, slot: 3, optionsWithIndex: ammoOption });
    const result = await withdrawOpenBankThrowingKnives(f.context, 8, { ids: [bronzeKnives.id] });
    expect(result).toEqual({ acquired: 3, hasMore: true });
    expect(f.calls).toEqual(['withdraw 864 × 3']);
    expect(f.context.sdk.isBankOpen()).toBe(true);
});

test('a stocked Ranged bot rotates camps and engages after twenty misses', async () => {
    let attempts = 0;
    const walks: number[][] = [];
    const state = {
        tick: 10, inGame: true,
        player: { lifeId: 1, level: 0, worldX: 3106, worldZ: 9827, hp: 99, maxHp: 99, combat: { inCombat: false } },
        combatStyle: { currentStyle: 1, styles: [{ type: 'Rapid', index: 1, trainsSkills: ['Ranged'] }] },
        nearbyNpcs: [{ id: 117, index: 5349, x: 3107, z: 9828, hp: 20, distance: 1, reachable: true }],
        combatEvents: [], skills: [],
    };
    const sdk = {
        waitForReady: async () => {}, getState: () => state, getStateAge: () => 0,
        getSkill: (skill: string) => ({ baseLevel: skill === 'Ranged' ? 93 : 99 }),
        getEquipment: () => [{ ...ironKnives, slot: 3, optionsWithIndex: [] }],
        getInventory: () => Array.from({ length: 4 }, (_, slot) => ({
            id: 385, slot, name: 'Shark', count: 1, optionsWithIndex: [{ text: 'Eat' }],
        })),
        waitForTicks: async (ticks: number) => {
            state.tick += ticks;
            if (attempts === 21 && ticks === 3) throw new Error('Reached projectile recovery');
            return state;
        },
    };
    const bot = {
        walkTo: async (x: number, z: number) => { walks.push([x, z]); return ok; },
        attack: async () => ++attempts === 21 ? ok : { success: false, message: 'No valid interaction tile' },
    };
    const ctx = { sdk, bot } as unknown as ScriptContext;
    await expect(trainHillGiants(ctx, undefined, undefined, true, 99)).rejects.toThrow('Reached projectile recovery');
    expect(attempts).toBe(21);
    expect(walks).toHaveLength(5);
    expect(new Set(walks.map(tile => tile.join(','))).size).toBe(3);
});

test('banked bronze bars use a single bank session even when protected items leave fewer than sixteen slots', async () => {
    const f = fixture([{ ...bronzeBars, count: 8 }]);
    f.add(hammer, 1);
    f.add({ id: 385, name: 'Shark', count: 18 }, 18);
    await smithThrowingKnives(f.context, 40, { ids: [864], keep: /^Shark$/i });
    expect(f.calls.filter(call => call === 'open bank')).toHaveLength(0); // already open
    expect(f.calls.filter(call => call === 'close bank')).toHaveLength(1);
    expect(f.calls).toContain('withdraw 2349 × 8');
    expect(f.calls.filter(call => call === 'forge knives')).toHaveLength(8);
    expect(countItems(f.inventory, 385)).toBe(18);
    expect(throwingKnivesHeld(f.context)).toBe(40);
});
