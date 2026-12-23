import { expect, spyOn, test } from 'bun:test';
import type { ScriptContext } from '../sdk/runner';
import type { BankItem, BotWorldState, InventoryItem, NearbyNpc, ShopItem } from '../sdk/types';
import { fishRecipes } from '../sdk/fish-recipes';
import { resolveItemRequirements } from '../sdk/item-requirements';
import { provisionCombatFood } from './tasks/combat-food';
import { fishSharks } from './tasks/fish-sharks';

const raw = 383, cooked = 385, burnt = 387, harpoon = 311;
const item = (id: number, count = 1): InventoryItem => ({ id, name: id === 995 ? 'Coins' : id === 385 ? 'Shark' : String(id), slot: 0, count, optionsWithIndex: [] });

function fixture(area: 'catherby' | 'guild', stock: BankItem[], inventory: InventoryItem[] = []) {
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
            getInventory: () => state.inventory, getBankItems: () => stock,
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
                expect(predicate(state)).toBe(true);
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
                expect(index).toBeGreaterThanOrEqual(0);
                state.inventory[index] = item(++log.cooks === 1 ? burnt : cooked);
                return success;
            },
        },
    } as unknown as ScriptContext;
    return { ctx, log, stored, state };
}

for (const area of ['catherby', 'guild'] as const) {
    for (const cook of [false, true]) {
        const product = cook ? cooked : raw;
        test(`${area}, cooking=${cook}: existing shark stock finishes without touching the backpack`, async () => {
            const f = fixture(area, [item(product, 250)], [item(995, 20)]);
            await fishSharks(f.ctx, cook, undefined, area, 250);
            expect(f.log).toEqual({ bankOpens: 1, casts: 0, cooks: 0, deposits: [] });
            expect(f.state.bank.isOpen).toBe(false);
            expect(f.state.inventory).toHaveLength(1);
        });

        test(`${area}, cooking=${cook}: counts the right sharks and banks a partial final load`, async () => {
            const f = fixture(area, [item(product, 1), item(cook ? raw : cooked, 250), item(burnt, 250), item(harpoon)]);
            await fishSharks(f.ctx, cook, undefined, area, 2);
            expect(f.stored(product)).toBe(2);
            expect(f.stored(burnt)).toBe(cook ? 251 : 250);
            expect(f.log.casts).toBe(cook ? 0 : 1);
            if (cook) expect(f.stored(raw)).toBe(248);
            expect(f.log.cooks).toBe(cook ? 2 : 0);
            expect(f.state.bank.isOpen).toBe(false);
        });
    }
}

test('resuming with the last raw sharks in the backpack confirms their deposit before fishing', async () => {
    const f = fixture('catherby', [item(raw, 8)], [item(raw, 2)]);
    await fishSharks(f.ctx, false, undefined, 'catherby', 10);
    expect(f.log.casts).toBe(0);
    expect(f.stored(raw)).toBe(10);
    expect(f.log.deposits).toEqual([raw]);
});

test.each([false, true])('Fishing Guild entry rescans the entrance and crosses (already open: %s)', async open => {
    const f = fixture('guild', [item(harpoon)]);
    const { ctx, state } = f;
    Object.assign(state.player!, { worldX: 2615, worldZ: 3332 });
    const trips = spyOn(ctx.bot, 'travelTo');
    const actions: unknown[][] = [];
    let scans = 0;
    Object.assign(ctx.sdk, {
        async scanNearbyLocs() {
            if (++scans === 1) return [];
            return [{ id: open ? 1535 : 2025, level: 0, x: 2611, z: open ? 3393 : 3394 }];
        },
        async sendWalk(x: number, z: number, running: boolean) {
            actions.push(['walk', x, z, running]);
            Object.assign(state.player!, { worldX: x, worldZ: z });
            return { success: true, message: 'Observed.' };
        },
        async sendInteractLoc(x: number, z: number, id: number, op: number) {
            expect(state.player).toMatchObject({ worldX: 2611, worldZ: 3393 });
            actions.push(['door', x, z, id, op]);
            Object.assign(state.player!, { worldX: x, worldZ: z });
            return { success: true, message: 'Observed.' };
        },
        waitForTicks: async () => state,
    });

    await fishSharks(ctx, false, undefined, 'guild', 1);

    expect(trips.mock.calls.map(([target]) => target)).toContainEqual({ x: 2613, z: 3376, level: 0 });
    expect(trips.mock.calls.map(([target]) => target)).not.toContainEqual({ x: 2611, z: 3393, level: 0 });
    expect(actions).toEqual([
        ['walk', 2611, 3393, true],
        open ? ['walk', 2611, 3395, false] : ['door', 2611, 3394, 2025, 1],
    ]);
    expect(f.stored(raw)).toBe(1);
});

test('a missing banked harpoon uses the Guild spawn after closing the bank', async () => {
    const f = fixture('guild', []);
    let scans = 0;
    let pickups = 0;
    const spawn = { ...item(harpoon), x: 2605, z: 3396 };
    Object.assign(f.ctx.sdk, {
        scanGroundItems: async () => {
            expect(f.state.bank.isOpen).toBe(false);
            expect(f.state.player).toMatchObject({ worldX: 2606, worldZ: 3396 });
            return ++scans === 1 ? [] : [spawn];
        },
        waitForTicks: async () => f.state,
    });
    Object.assign(f.ctx.bot, {
        pickupItem: async (found: typeof spawn) => {
            expect(found).toBe(spawn);
            pickups++;
            f.state.inventory.push(item(harpoon));
            return { success: true, message: 'Observed' };
        },
    });

    await fishSharks(f.ctx, false, undefined, 'guild', 1);

    expect(scans).toBe(2);
    expect(pickups).toBe(1);
    expect(f.stored(raw)).toBe(1);
});

test('fishing keeps recasting at the nearest spot and banks a catch after seven misses', async () => {
    const f = fixture('catherby', [item(harpoon)]);
    f.state.nearbyNpcs.unshift({ ...f.state.nearbyNpcs[0]!, index: 2, distance: 2 });
    const cast = spyOn(f.ctx.sdk, 'sendInteractNpc');
    const observe = f.ctx.sdk.waitForCondition.bind(f.ctx.sdk);
    const pauses: number[] = [];
    Object.assign(f.ctx.sdk, { waitForTicks: async (ticks: number) => { pauses.push(ticks); return f.state; } });
    let dryCasts = 0;
    spyOn(f.ctx.sdk, 'waitForCondition').mockImplementation(async (predicate, timeout, options) => {
        if (timeout === 35_000 && dryCasts < 7) {
            expect(options?.expectedTimeout).toBe(true);
            dryCasts++;
            throw new Error('waitForCondition timed out');
        }
        return observe(predicate, timeout);
    });

    await fishSharks(f.ctx, false, undefined, 'catherby', 1);

    expect(dryCasts).toBe(7);
    expect(cast.mock.calls.map(([index]) => index)).toEqual(Array(8).fill(1));
    expect(pauses).toEqual(Array(7).fill(2));
    expect(f.stored(raw)).toBe(1);
});

test('travel from Al Kharid to Catherby uses destination travel for both legs', async () => {
    const f = fixture('catherby', [item(harpoon)]);
    Object.assign(f.state.player!, { worldX: 3269, worldZ: 3167 });
    const travel = spyOn(f.ctx.bot, 'travelTo');

    await fishSharks(f.ctx, false, undefined, 'catherby', 1);

    expect(travel).toHaveBeenCalledWith({ x: 3269, z: 3167, level: 0 }, { tolerance: 3 });
    expect(travel).toHaveBeenCalledWith({ x: 2809, z: 3441, level: 0 }, { tolerance: 3 });
    expect(f.stored(raw)).toBe(1);
});

test('a missed first trade with Harry refreshes the target and buys a lobster pot', async () => {
    const f = fixture('catherby', [item(995, 202)]);
    const fishing = f.state.skills.find(skill => skill.name === 'Fishing')!;
    fishing.level = fishing.baseLevel = 40;
    const harry = { id: 576, index: 1, x: 2834, z: 3443 } as NearbyNpc;
    f.state.nearbyNpcs = [harry];
    const pot = { id: 301, count: 2, baseCost: 20, buyPrice: 20 } as ShopItem;
    const success = { success: true, message: 'Observed' };
    const tradePositions: number[] = [];
    const walk = spyOn(f.ctx.bot, 'travelTo');
    Object.assign(f.ctx.sdk, { waitForTicks: async () => f.state });
    Object.assign(f.ctx.bot, {
        openShop: async (target: NearbyNpc) => {
            expect(f.state.player).toMatchObject({ worldX: 2835, worldZ: 3445 });
            tradePositions.push(target.x);
            if (tradePositions.length === 1) {
                f.state.nearbyNpcs = [{ ...harry, x: 2836 }];
                return { success: false, message: 'Timed out waiting for shop to open' };
            }
            Object.assign(f.state.shop, { isOpen: true, shopItems: [pot] });
            return success;
        },
        closeShop: async () => { f.state.shop.isOpen = false; return success; },
        buyFromShop: async (stock: ShopItem, count: number) => {
            expect(f.state.shop.isOpen).toBe(true);
            expect(stock.id).toBe(pot.id);
            const payment = f.state.inventory.find(entry => entry.id === 995)!;
            expect(payment.count).toBeGreaterThanOrEqual(pot.baseCost);
            f.state.inventory.splice(f.state.inventory.indexOf(payment), 1, item(stock.id, count));
            return success;
        },
    });
    const endOfSetup = new Error('Finished preparing for the first lobster catch');

    await expect(fishSharks(f.ctx, true, async () => { throw endOfSetup; }, 'catherby', 250)).rejects.toThrow(endOfSetup.message);

    expect(walk).toHaveBeenCalledWith({ x: 2835, z: 3445, level: 0 }, { tolerance: 0 });
    expect(tradePositions).toEqual([2834, 2836, 2836]);
    expect(f.state.inventory).toEqual([item(pot.id)]);
});

test('an invalid shark target fails before any game action', async () => {
    const f = fixture('guild', []);
    for (const target of [0, 1.2, 100_001, NaN]) {
        await expect(fishSharks(f.ctx, true, undefined, 'guild', target)).rejects.toThrow('bank target');
    }
    expect(f.log.bankOpens).toBe(0);
});

test('combat bank shortage provisions the exact reserve, keeps protected kit, and returns with the bank open', async () => {
    const key = 983;
    const f = fixture('catherby', [item(raw, 10), item(harpoon)], [item(key), item(995, 5000)]);
    f.state.equipment = [item(1305)] as BotWorldState['equipment'];
    Object.assign(f.state.player!, { worldX: 3185, worldZ: 3436 });
    f.state.bank.isOpen = true;
    await provisionCombatFood(f.ctx, { missing: 4, acceptable: row => row.id === cooked,
        reserve: 4, reserveCoins: 5000 });
    expect(f.stored(cooked)).toBe(4);
    expect(f.log.casts).toBe(0);
    expect(f.state.inventory.map(i => i.id).sort()).toEqual([key, 995].sort());
    expect(f.state.equipment.map(i => i.id)).toEqual([1305]);
    expect(f.state.player).toMatchObject({ worldX: 3185, worldZ: 3436 });
    expect(f.state.bank.isOpen).toBe(true);
    // A subsequent trip uses the existing bank food rather than topping up.
    const cooks = f.log.cooks;
    await provisionCombatFood(f.ctx, { missing: 4, acceptable: row => row.id === cooked, reserve: 250 });
    expect(f.log.cooks).toBe(cooks);
});

test('a permanently dry visible spot fails after bounded recasts', async () => {
    const f = fixture('catherby', [item(harpoon)]);
    const observe = f.ctx.sdk.waitForCondition.bind(f.ctx.sdk);
    spyOn(f.ctx.sdk, 'waitForCondition').mockImplementation(async (predicate, timeout) => {
        if (timeout === 35_000) throw new Error('waitForCondition timed out');
        return observe(predicate, timeout);
    });
    await expect(fishSharks(f.ctx, false, undefined, 'catherby', 1)).rejects.toThrow('No productive fishing spot');
    expect(f.log.casts).toBe(8);
});

test('fish provider distinguishes raw and cooked exact bank goals', () => {
    const f = fixture('catherby', [item(raw, 12), item(cooked, 3)]);
    f.state.bank.isOpen = true;
    expect(resolveItemRequirements([{ itemId: cooked, quantity: 5, location: 'bank' }], f.state))
        .toMatchObject({ step: 'acquire', provider: 'fish', deficits: [{ itemId: cooked, banked: 3, missing: 2 }] });
    expect(resolveItemRequirements([{ itemId: raw, quantity: 10, location: 'bank' }], f.state))
        .toEqual({ step: 'satisfied' });
});

test('fresh maxed-melee account progresses from net through cooked sharks using the shared bank order', async () => {
    const f = fixture('catherby', [item(303), item(305), item(311), item(301)]);
    const fishing = f.state.skills.find(s => s.name === 'Fishing')!;
    const cooking = f.state.skills.find(s => s.name === 'Cooking')!;
    fishing.level = fishing.baseLevel = cooking.level = cooking.baseLevel = 1;
    const steps = [
        { raw: 317, fishing: 16, cooking: 10, npc: 320, option: 'Net' },
        { raw: 353, fishing: 35, cooking: 30, npc: 322, option: 'Net' },
        { raw: 359, fishing: 40, cooking: 40, npc: 321, option: 'Harpoon' },
        { raw: 377, fishing: 76, cooking: 80, npc: 321, option: 'Cage' },
        { raw: 383, fishing: 76, cooking: 80, npc: 322, option: 'Harpoon' },
    ];
    let stage = 0;
    const methods: string[] = [];
    const setSpot = () => {
        const spec = steps[stage]!;
        f.state.nearbyNpcs = [{ id: spec.npc, index: 1, x: 2844, z: 3429, distance: 1,
            optionsWithIndex: [{ text: spec.option, opIndex: 1 }] }] as NearbyNpc[];
    };
    setSpot();
    const original = f.ctx.sdk.waitForCondition.bind(f.ctx.sdk);
    const success = { success: true, message: 'Observed' };
    spyOn(f.ctx.sdk, 'sendInteractNpc').mockImplementation(async () => {
        methods.push(steps[stage]!.option);
        return success;
    });
    spyOn(f.ctx.sdk, 'waitForCondition').mockImplementation(async (predicate, timeout) => {
        if (timeout === 35_000 && !predicate(f.state)) {
            const next = steps[stage]!;
            f.state.inventory.push(item(next.raw));
            fishing.level = fishing.baseLevel = next.fishing;
            fishing.experience++;
            expect(predicate(f.state)).toBe(true);
            return f.state;
        }
        return original(predicate, timeout);
    });
    spyOn(f.ctx.bot, 'useItemOnLoc').mockImplementation(async (fish) => {
        const row = fish as InventoryItem;
        const recipe = Object.values(fishRecipes).find(r => r.raw === row.id)!;
        f.state.inventory[f.state.inventory.indexOf(row)] = item(recipe.cooked);
        cooking.level = cooking.baseLevel = steps[stage]!.cooking;
        cooking.experience++;
        if (stage < steps.length - 1 && !f.state.inventory.some(i => i.id === row.id)) { stage++; setSpot(); }
        return success;
    });
    f.state.bank.isOpen = true;
    await provisionCombatFood(f.ctx, { missing: 4, acceptable: row => row.id === cooked, reserve: 4 });
    expect(f.stored(cooked)).toBe(4);
    expect(fishing.baseLevel).toBe(76);
    expect(cooking.baseLevel).toBe(80);
    expect(methods).toEqual(['Net', 'Net', 'Harpoon', 'Cage', 'Harpoon']);
});
