import { expect, test } from 'bun:test';
import { countItems } from '../../sdk/action-quantity';
import type { InventoryItem } from '../../sdk/types';
import { eligibleMerlinMaces, ensureMerlinGear, hasMerlinGear, merlinGearSources, merlinMaces } from './merlin-gear';
import { merlinsLoadoutReady, prepareMerlinsCrystal } from './quests/merlins-crystal-supplies';
import type { QuestContext } from './quests/shared';
import { createSupplyResolver } from './supply-requirements';
import { TaskUpdateAccepted } from './update-checkpoint';

const names = new Map<number, string>([[995, 'Coins'], [2309, 'Bread'], [379, 'Lobster'], [2347, 'Hammer']]);
for (const item of merlinMaces) names.set(item.id, item.name);
const entry = (id: number, slot: number, count = 1): InventoryItem =>
    ({ id, slot, count, name: names.get(id) ?? 'Other', optionsWithIndex: [] });
const row = (id: number, count: number, buyPrice: number) => ({ id, count, buyPrice });

function fixture() {
    const inventory = [2309, 379].map((id, slot) => entry(id, slot));
    const equipment: InventoryItem[] = [];
    const bank: InventoryItem[] = [];
    const ground: { id: number; x: number; z: number }[] = [];
    const player = { lifeId: 1, hp: 70, maxHp: 70, worldX: 2809, worldZ: 3441, level: 0, combat: { inCombat: false } };
    const shop = { isOpen: false, shopItems: [row(1420, 4, 63), row(1424, 4, 225), row(1430, 2, 1440)] };
    const npc = { id: 12, index: 7, hp: 14, inCombat: false, reachable: true, x: 1, z: 1, tileX: 0, tileZ: 0,
        optionsWithIndex: [{ text: 'Attack' }] };
    const state = { inGame: true, tick: 0, player, inventory, equipment, shop, nearbyNpcs: [npc], combatEvents: [] };
    const doors: number[] = [];
    const faults = { thieving: 60, age: 0, attack: 60, smithing: 1, reject: 0, lostAt: 0, misses: 0, waits: 0,
        onBuy: () => {}, onWait: () => {}, onWithdrawal: () => {} };
    const actions: string[] = [];
    const add = (id: number, n = 1) => {
        const coins = id === 995 && inventory.find(item => item.id === id);
        if (coins) coins.count += n;
        else inventory.push(entry(id, inventory.length, n));
    };
    const remove = (item: InventoryItem) => inventory.splice(inventory.indexOf(item), 1);
    const ok = { success: true };
    const ctx = {
        sdk: {
            getState: () => state, getStateAge: () => faults.age,
            getEquipment: () => equipment, getInventory: () => inventory,
            getSkill: (name: string) => {
                const baseLevel = name === 'Attack' ? faults.attack : name === 'Smithing' ? faults.smithing : 60;
                return { level: name === 'Attack' ? 99 : name === 'Thieving' ? faults.thieving : baseLevel, baseLevel };
            },
            isBankOpen: () => true, getBankItems: () => bank,
            countInventoryItems: (pattern: RegExp) => countItems(inventory, pattern),
            scanNearbyLocs: async () => [{ x: 2674, z: 3304, id: 2551, level: 0 }],
            sendInteractLoc: async (x: number, z: number, id: number, option: number) => {
                doors.push(option);
                expect([x, z, id]).toEqual([2674, 3304, 2551]);
                player.worldZ = option === 2 ? z - 1 : z;
                return ok;
            },
            scanGroundItems: async () => ground,
            waitForTicks: async (ticks: number) => {
                if (ticks === 10) {
                    if (++faults.waits > 1) throw new Error('Repeated wait');
                    faults.onWait();
                }
                state.tick += ticks;
                return state;
            },
        },
        bot: {
            travelTo: async ({ x, z }: { x: number; z: number }, { tolerance }: { tolerance: number }) => {
                if (x === 2675 && z === 3299 || x === 3111 && z === 3517) {
                    expect(tolerance).toBe(0);
                }
                player.worldX = x;
                player.worldZ = z;
                return ok;
            },
            openBank: async () => ok, closeBank: async () => ok,
            withdrawItem: async (item: InventoryItem, n: number) => {
                actions.push('withdraw ' + item.id + ' x' + n);
                item.count -= n;
                add(item.id, n);
                faults.onWithdrawal();
                return ok;
            },
            depositItem: async (item: InventoryItem) => {
                actions.push('deposit ' + item.id);
                remove(item);
                return ok;
            },
            equipItem: async (item: InventoryItem) => {
                actions.push('equip ' + item.id);
                if (item.id !== faults.reject) {
                    equipment.push(entry(item.id, 3));
                    remove(item);
                }
                return ok;
            },
            openShop: async () => { shop.isOpen = true; return ok; },
            closeShop: async () => { shop.isOpen = false; return ok; },
            buyFromShop: async (item: ReturnType<typeof row>, n: number) => {
                actions.push('buy ' + item.id + ' x' + n);
                faults.onBuy();
                if (faults.misses-- > 0) return ok;
                inventory.find(i => i.id === 995)!.count -= item.buyPrice * n;
                add(item.id, n);
                return ok;
            },
            pickupItem: async (item: typeof ground[number]) => {
                actions.push('take ' + item.id + ' at ' + item.x);
                if (item.x !== faults.lostAt) add(item.id);
                return ok;
            },
            attack: async () => {
                actions.push('npc ' + npc.id);
                npc.hp = 0;
                npc.tileX = player.worldX + 1;
                npc.tileZ = player.worldZ;
                return ok;
            },
            smithAtAnvil: async (name: string) => {
                const item = merlinMaces.find(m => m.name === name)!;
                actions.push('smith ' + item.id);
                add(item.id);
                return ok;
            },
        },
    } as unknown as QuestContext;
    return { ctx, inventory, equipment, ground, player, shop, bank, npc, faults, actions, doors, add };
}

const only = (...enabled: string[]) => ({
    unavailable: new Map(merlinGearSources().filter(id => !enabled.includes(id)).map(id => [id, 'forced outage'])),
});

test('already worn gear is reused without touching a stored alternative', async () => {
    const f = fixture();
    f.equipment.push(entry(1424, 3));
    f.bank.push(entry(1430, 0));
    expect((await ensureMerlinGear(f.ctx)).source).toBe('equipped');
    expect(f.actions).toEqual([]);
});

test('slot and base level matter, and an equip acknowledgement alone does not pass', async () => {
    const f = fixture();
    f.faults.attack = 5;
    f.faults.reject = 1424;
    f.equipment.push(entry(1430, 5));
    expect(hasMerlinGear(f.ctx)).toBe(false);
    expect(eligibleMerlinMaces(f.ctx).map(m => m.id)).toEqual([1424, 1420]);
    for (const id of [1430, 1424, 1420]) f.add(id);
    expect((await ensureMerlinGear(f.ctx)).source).toBe('carried');
    expect(f.actions).toEqual(['equip 1424', 'equip 1420']);
});

test('the shared resolver withdraws the next eligible banked alternative after a rejected equip', async () => {
    const f = fixture();
    f.bank.push(entry(1430, 0, 2), entry(1424, 1));
    f.faults.reject = 1430;
    const resolver = createSupplyResolver(f.ctx);
    resolver.observeBank(f.bank);
    expect((await resolver.ensureMerlinGear()).itemId).toBe(1424);
    expect(f.actions).toEqual(['withdraw 1430 x1', 'equip 1430', 'withdraw 1424 x1', 'equip 1424']);
});

test('the combined preparation withdrawal uses eligible bank stock again after loss', async () => {
    const f = fixture();
    f.faults.attack = 5;
    for (const id of [379, 379, 590, 28, 1925]) f.add(id);
    f.bank.push(entry(1430, 0), entry(1424, 1), entry(1420, 2));
    await prepareMerlinsCrystal(f.ctx);
    expect(merlinsLoadoutReady(f.ctx)).toBe(true);
    f.equipment.length = 0;
    expect(merlinsLoadoutReady(f.ctx)).toBe(false);
    await prepareMerlinsCrystal(f.ctx);
    expect(merlinsLoadoutReady(f.ctx)).toBe(true);
    expect(f.actions).toEqual(['withdraw 1424 x1', 'equip 1424', 'withdraw 1420 x1', 'equip 1420']);
});

test('the shared resolver preserves a caller-provided withdrawal and inventory observations', async () => {
    const f = fixture();
    const observed: number[] = [];
    const resolver = createSupplyResolver(f.ctx, {
        async withdraw(items, slots, any, visit) {
            expect(slots).toBe(1);
            expect(any).toBe(true);
            expect(items.map(i => i.id)).toEqual([1430, 1424, 1420]);
            f.add(1430);
            visit?.observeBank?.([{ id: 1420, count: 2 }]);
        },
    });
    const result = await resolver.ensureMerlinGear({ observeBank: rows => observed.push(...rows.map(i => i.id)) });
    expect(result).toEqual({ source: 'bank', itemId: 1430, coinsSpent: 0 });
    expect(observed).toEqual([1420]);
});

for (const [id, source, price] of [[1420, 'flynn-iron', 63], [1424, 'flynn-steel', 225], [1430, 'flynn-adamant', 1440]] as const) {
    test(source + ' buys only one after prior rows are exhausted', async () => {
        const f = fixture();
        f.add(995, price);
        for (const item of f.shop.shopItems) if (item.id < id) item.count = 0;
        expect(await ensureMerlinGear(f.ctx, { stock: () => new Map() })).toEqual({ source, itemId: id, coinsSpent: price });
        expect(f.actions).toEqual(['buy ' + id + ' x1', 'equip ' + id]);
        expect(f.shop.isOpen).toBe(false);
    });
}

test('an unavailable first row and an unaffordable or level-ineligible alternative give way to an exact pickup', async () => {
    const f = fixture();
    f.faults.attack = 5;
    f.shop.shopItems.shift();
    f.add(995, 100);
    f.ground.push({ id: 1420, x: 2676, z: 3299 }, { id: 1424, x: 2675, z: 3299 }, { id: 1420, x: 2675, z: 3299 });
    expect((await ensureMerlinGear(f.ctx)).source).toBe('ardougne');
    expect(f.actions).toEqual(['take 1420 at 2675', 'equip 1420']);
});

test('a changed price withdraws only the remaining deficit', async () => {
    const f = fixture();
    f.bank.push(entry(995, 0, 100));
    f.faults.onWithdrawal = () => { f.shop.shopItems[0]!.buyPrice = 69; };
    expect((await ensureMerlinGear(f.ctx)).source).toBe('flynn-iron');
    expect(f.actions).toEqual(['withdraw 995 x63', 'withdraw 995 x6', 'buy 1420 x1', 'equip 1420']);
    expect(f.shop.isOpen).toBe(false);
});

test('a second price rise falls through without an unbounded funding loop', async () => {
    const f = fixture();
    f.bank.push(entry(995, 0, 100));
    f.faults.onWithdrawal = () => { f.shop.shopItems[0]!.buyPrice += 6; };
    f.ground.push({ id: 1420, x: 2675, z: 3299 });
    expect((await ensureMerlinGear(f.ctx)).source).toBe('ardougne');
    expect(f.actions).toEqual(['withdraw 995 x63', 'withdraw 995 x6', 'take 1420 at 2675', 'equip 1420']);
    expect(f.shop.isOpen).toBe(false);
});

test('a missing purchase effect, followed by a rejected equip, reselects without duplicates', async () => {
    const f = fixture();
    f.faults.misses = 1;
    f.faults.reject = 1424;
    f.add(995, 2000);
    expect((await ensureMerlinGear(f.ctx)).source).toBe('flynn-adamant');
    expect(f.actions).toEqual(['buy 1420 x1', 'buy 1424 x1', 'equip 1424', 'buy 1430 x1', 'equip 1430']);
});

test('a contested Ardougne pickup falls through to Edgeville and frees a slot without losing the loaf', async () => {
    const f = fixture();
    while (f.inventory.length < 28) f.add(101);
    f.faults.lostAt = 2675;
    f.ground.push({ id: 1420, x: 2675, z: 3299 }, { id: 1420, x: 3111, z: 3517 });
    expect((await ensureMerlinGear(f.ctx, only('ardougne', 'edgeville'))).source).toBe('edgeville');
    expect(f.doors).toEqual([2, 1]);
    expect(f.actions).toEqual(['deposit 101', 'take 1420 at 2675', 'take 1420 at 3111', 'equip 1420']);
    expect(countItems(f.inventory, 2309)).toBe(1);
});

for (const [source, npc, itemId, x, z] of [
    ['barbarian', 12, 1420, 3079, 3436], ['barbarian', 17, 1420, 3079, 3436], ['black-knight', 178, 1424, 3102, 3220],
] as const) {
    test(source + ' ' + npc + ' requires the corresponding drop on the final NPC tile', async () => {
        const f = fixture();
        f.npc.id = npc;
        f.ground.push({ id: itemId, x: 1, z: 1 }, { id: 526, x, z }, { id: itemId, x, z });
        expect((await ensureMerlinGear(f.ctx, only(source))).source).toBe(source);
        expect(f.actions).toEqual(['npc ' + npc, 'take ' + itemId + ' at ' + x, 'equip ' + itemId]);
    });
}

test('a different NPC drop switches to an available bar and does not spend bread', async () => {
    const f = fixture();
    f.faults.smithing = 72;
    f.add(2347);
    f.add(2353);
    f.ground.push({ id: 526, x: 3079, z: 3436 });
    expect((await ensureMerlinGear(f.ctx, only('barbarian', 'smith-iron', 'smith-steel'))).source).toBe('smith-steel');
    expect(f.actions).toEqual(['npc 12', 'smith 1424', 'equip 1424']);
    expect(countItems(f.inventory, 2309)).toBe(1);
});

for (const [source, bar, itemId] of [['smith-iron', 2351, 1420], ['smith-steel', 2353, 1424], ['smith-adamant', 2361, 1430]] as const) {
    test(source + ' verifies the completed product in slot 3', async () => {
        const f = fixture();
        f.faults.smithing = 72;
        f.add(2347);
        f.add(bar);
        expect((await ensureMerlinGear(f.ctx, only(source))).itemId).toBe(itemId);
        expect(f.actions).toEqual(['smith ' + itemId, 'equip ' + itemId]);
    });
}

test('an ineligible source and an exhausted source are distinct', async () => {
    const f = fixture();
    f.faults.attack = 1;
    await expect(ensureMerlinGear(f.ctx, only('flynn-steel'))).rejects.toThrow('No eligible');
    expect(f.faults.waits).toBe(0);
    f.faults.onWait = () => { f.ground.push({ id: 1420, x: 3111, z: 3517 }); };
    expect((await ensureMerlinGear(f.ctx, only('edgeville'))).source).toBe('edgeville');
    expect(f.faults.waits).toBe(1);
});

test('stale state, death and an accepted checkpoint prevent further work', async () => {
    const f = fixture();
    f.faults.age = 11000;
    await expect(ensureMerlinGear(f.ctx)).rejects.toThrow('fresh');
    f.faults.age = 0;
    f.add(995, 100);
    f.faults.onBuy = () => { f.player.lifeId++; };
    await expect(ensureMerlinGear(f.ctx)).rejects.toThrow('fresh');
    expect(f.actions).toEqual(['buy 1420 x1']);
    const g = fixture();
    await expect(ensureMerlinGear(g.ctx, { ...only('ardougne'), checkpoint: async () => { throw new TaskUpdateAccepted(); } }))
        .rejects.toThrow(TaskUpdateAccepted);
});

test('accounts below Thieving 16 skip the locked room', async () => {
    const f = fixture();
    f.faults.thieving = 15;
    f.ground.push({ id: 1420, x: 2675, z: 3299 }, { id: 1420, x: 3111, z: 3517 });
    expect((await ensureMerlinGear(f.ctx, only('ardougne', 'edgeville'))).source).toBe('edgeville');
    expect(f.doors).toEqual([]);
});
