import { expect, test } from 'bun:test';
import { canSmithMace, ensureSmithMace, smithMaceBar } from './merlin-smith';
import type { QuestContext } from './quests/shared';
import { TaskUpdateAccepted } from './update-checkpoint';

const names: Record<number, string> = {
    995: 'Coins', 2309: 'Bread', 30: 'Bucket of wax', 1925: 'Bucket', 1891: 'Cake',
    440: 'Iron ore', 449: 'Adamantite ore', 453: 'Coal', 2347: 'Hammer', 1265: 'Bronze pickaxe',
    2351: 'Iron bar', 2353: 'Steel bar', 2361: 'Adamantite bar',
    1420: 'Iron mace', 1424: 'Steel mace', 1430: 'Adamant mace',
};
const variants = [
    { id: 1420, smithing: 17, bar: 2351, ore: 440, coal: 0 },
    { id: 1424, smithing: 32, bar: 2353, ore: 440, coal: 2 },
    { id: 1430, smithing: 72, bar: 2361, ore: 449, coal: 6 },
];
const quantity = (items: number[], id: number) => items.filter(i => i === id).length;
const stock = (items: number[]) => new Map(items.map(id => [id, quantity(items, id)]));

function fixture(inventory: number[], bank: number[] = []) {
    const events: string[] = [];
    const config = {
        Smithing: 72, Mining: 1, failOnce: false, furnaceMissing: false, hammerStock: 1,
        falseSmith: false, die: false, partial: false, stale: false, equipped: false,
    };
    const player = { lifeId: 1, worldX: 2975, worldZ: 3368, hp: 30, level: 0, combat: { inCombat: false } };
    const ok = { success: true };
    let shop = false, dialog = false, tick = 1;
    const slots = () => inventory.map((id, slot) => ({ id, slot, name: names[id] ?? 'Clutter', count: id === 995 ? 30 : 1 }));
    const state = () => ({
        inGame: true, player, tick, inventory: slots(), equipment: config.equipped ? [{ id: 1265, slot: 3 }] : [],
        skills: [{ name: 'Mining', level: config.Mining }, { name: 'Smithing', level: config.Smithing }],
        shop: { isOpen: shop, shopItems: [{ id: 2347, count: config.hammerStock, buyPrice: 3 }] },
        dialog: { isOpen: dialog, options: dialog ? [{ componentId: 3991 }] : [] },
    });
    const move = (x: number, z: number) => {
        Object.assign(player, { worldX: x, worldZ: z });
        return ok;
    };
    const smelt = (ore: number, iron = false) => {
        const coal = ore === 449 ? 6 : iron || quantity(inventory, 453) < 2 || config.Smithing < 30 ? 0 : 2;
        const bar = coal === 6 ? 2361 : coal === 2 ? 2353 : 2351;
        if (!inventory.includes(ore) || quantity(inventory, 453) < coal) throw new Error('Unexpected recipe.');
        inventory.splice(inventory.indexOf(ore), 1);
        for (let n = 0; n < coal; n++) inventory.splice(inventory.indexOf(453), 1);
        events.push('smelt-' + bar);
        if (!config.failOnce) inventory.push(bar);
        config.failOnce = false;
        if (config.die) player.lifeId++;
        return ok;
    };
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => config.stale ? 11_000 : 0, getInventory: slots,
            getSkill: (skill: 'Smithing' | 'Mining') => ({ level: config[skill] }),
            countInventoryItems: (pattern: RegExp) => slots().filter(item => pattern.test(item.name)).length,
            getBankItems: () => [...stock(bank)].map(([id, count]) => ({ id, name: names[id], count })),
            isBankOpen: () => true,
            async waitForTicks(n: number) { tick += n; return state(); },
            async waitForCondition(check: (s: ReturnType<typeof state>) => boolean) {
                if (!check(state())) throw new Error('No inventory effect');
                return state();
            },
            async scanNearbyLocs() {
                const { worldX: x, worldZ: z } = player;
                if (config.furnaceMissing && x === 2975) { events.push('missing-furnace'); return []; }
                const loc = (id: number) => ({ id, x, z, distance: 1, optionsWithIndex: [{ text: 'Smelt', opIndex: 2 }] });
                if (x === 2975 || x === 3226 || x === 3272) return [loc(2781)];
                const rock = x < 3000 ? 2092 : x === 3242 || x === 3299 ? 2104 : 2096;
                return [{ ...loc(rock), x: x + 1 }];
            },
            async scanGroundItems() {
                const { worldX: x, worldZ: z } = player;
                const id = x === 2684 && z === 3318 ? 2347 : 1265;
                return [{ id, name: names[id], x, z, distance: 0, reachable: true }];
            },
            async sendUseItemOnLoc(slot: number) { return smelt(inventory[slot]!); },
            async sendInteractLoc() { dialog = true; return ok; },
            async sendClickComponent(id: number) {
                if (id !== 3991 || !dialog) throw new Error('Wrong smelting component');
                dialog = false;
                events.push('iron-one');
                return smelt(440, true);
            },
        },
        bot: {
            travelTo: async ({ x, z }: { x: number; z: number }) => move(x, z),
            walkTo: async (x: number, z: number) => move(x, z),
            closeBank: async () => ok,
            async withdrawItem({ id }: { id: number }, count: number) {
                events.push('withdraw-' + id + '-' + count);
                for (let n = 0; n < count; n++) {
                    inventory.push(...bank.splice(bank.indexOf(id), 1));
                    if (config.partial) { config.partial = false; break; }
                }
                return ok;
            },
            async depositItem({ slot }: { slot: number }) {
                events.push('deposit-' + inventory[slot]);
                bank.push(...inventory.splice(slot, 1));
                return ok;
            },
            async openShop() { shop = true; events.push('shop'); return ok; },
            async closeShop() { shop = false; return ok; },
            async buyFromShop({ id }: { id: number }) {
                events.push('buy-' + id);
                inventory.push(id);
                return ok;
            },
            async pickupItem({ id }: { id: number }) {
                events.push('pickup-' + id);
                inventory.push(id);
                return ok;
            },
            async mineRock({ id }: { id: number }) {
                if (!config.equipped && !inventory.includes(1265)) throw new Error('Missing pickaxe');
                const ore = id === 2092 ? 440 : id === 2104 ? 449 : 453;
                inventory.push(ore);
                events.push('mine-' + ore);
                return ok;
            },
            async smithAtAnvil(product: string, { barPattern }: { barPattern: RegExp }) {
                const variant = variants.find(v => names[v.id] === product);
                if (!variant || !inventory.includes(2347) || !inventory.includes(variant.bar) || !barPattern.test(names[variant.bar]!)) {
                    throw new Error('Wrong smithing ingredients');
                }
                events.push('smith-' + variant.id);
                inventory[inventory.indexOf(variant.bar)] = config.falseSmith ? 42 : variant.id;
                return ok;
            },
        },
    } as unknown as QuestContext;
    const run = (id: number) => ensureSmithMace(ctx, id, { stock: () => stock(bank), keep: /^Bucket$/ });
    return { ctx, config, events, inventory, bank, run };
}

for (const { id, smithing, bar, ore, coal } of variants) {
    test('Smithing eligibility and banked bar take priority for ' + id, async () => {
        const f = fixture([ore], [bar, 2347, 453]);
        f.config.Smithing = smithing - 1;
        expect(canSmithMace(f.ctx, id)).toBe(false);
        await expect(f.run(id)).rejects.toThrow('requires Smithing');
        f.config.Smithing = smithing;
        expect(smithMaceBar(id)).toBe(bar);
        await f.run(id);
        await f.run(id);
        expect(f.events).toEqual(['withdraw-' + bar + '-1', 'withdraw-2347-1', 'smith-' + id]);
        expect(f.inventory).toEqual([ore, id, 2347]);
    });

    test('Smelt exactly one bar from a full recipe with no pickaxe for ' + id, async () => {
        const f = fixture([2347, ore, ...Array(coal).fill(453)]);
        await f.run(id);
        expect(f.events).toEqual(['smelt-' + bar, 'smith-' + id]);
        expect(f.inventory).toEqual([2347, id]);
    });
}

test('Wait for the three-tick anvil delay before handing the item to the gear resolver', async () => {
    const f = fixture([2347, 2353]);
    const start = f.ctx.sdk.getState()!.tick;
    await f.run(1424);
    expect(f.ctx.sdk.getState()!.tick - start).toBe(3);
    expect(f.inventory).toEqual([2347, 1424]);
});

test('Replace an impure iron smelt from the bank and switch an unavailable furnace', async () => {
    const f = fixture([2347, 440, 453, 453], [440, 440]);
    f.config.failOnce = true;
    f.config.furnaceMissing = true;
    await f.run(1420);
    expect(f.events).toEqual(['missing-furnace', 'iron-one', 'smelt-2351', 'withdraw-440-1', 'iron-one', 'smelt-2351', 'smith-1420']);
    expect(f.bank).toEqual([440]);
    expect(f.inventory).toEqual([2347, 453, 453, 1420]);
});

test('Partial coal withdrawal recounts and protects the quest kit under slot pressure', async () => {
    const f = fixture([449, 453, 2347, ...Array(21).fill(42), 1925, 30, 2309, 1891], Array(8).fill(453));
    f.config.partial = true;
    await f.run(1430);
    expect(f.events).toEqual([...Array(5).fill('deposit-42'), 'withdraw-453-5', 'withdraw-453-4', 'smelt-2361', 'smith-1430']);
    expect(f.inventory.slice(-5)).toEqual([1925, 30, 2309, 1891, 1430]);
});

test('Pickaxe and Mining are conditional on the actual missing ore', async () => {
    const f = fixture([2347]);
    f.config.Mining = 14;
    await expect(f.run(1420)).rejects.toThrow('No eligible smithing source');
    expect(f.events).toEqual([]);
    f.config.Mining = 15;
    await f.run(1420);
    expect(f.events).toEqual(['pickup-1265', 'mine-440', 'smelt-2351', 'smith-1420']);
});

test('Use banked pickaxe to mine exactly the missing coal', async () => {
    const f = fixture([2347, 440, 453], [1265]);
    f.config.Mining = 30;
    await f.run(1424);
    expect(f.events).toEqual(['withdraw-1265-1', 'mine-453', 'smelt-2353', 'smith-1424']);
});

test('Mine adamantite with an eligible worn pickaxe only at Mining 70', async () => {
    const f = fixture([2347, ...Array(6).fill(453)]);
    f.config.equipped = true;
    f.config.Mining = 69;
    await expect(f.run(1430)).rejects.toThrow('No eligible smithing source');
    expect(f.events).toEqual([]);
    f.config.Mining = 70;
    await f.run(1430);
    expect(f.events).toEqual(['mine-449', 'smelt-2361', 'smith-1430']);
});

test('Exhausted smelting materials do not count as a replacement', async () => {
    const f = fixture([2347, 440]);
    f.config.failOnce = true;
    await expect(f.run(1420)).rejects.toThrow('No eligible smithing source');
    expect(f.events).toEqual(['smelt-2351']);
    expect(f.inventory).toEqual([2347]);
});

test('Hammer shop then ground pickup when stock is exhausted', async () => {
    const f = fixture([2351, 995]);
    await f.run(1420);
    expect(f.events).toEqual(['shop', 'buy-2347', 'smith-1420']);
    const g = fixture([2351, 995]);
    g.config.hammerStock = 0;
    await g.run(1420);
    expect(g.events).toEqual(['shop', 'pickup-2347', 'smith-1420']);
});

test('Anvil action acknowledgment alone cannot satisfy the goal', async () => {
    const f = fixture([2347, 2351]);
    f.config.falseSmith = true;
    await expect(f.run(1420)).rejects.toThrow('No Iron mace');
    expect(f.events).toEqual(['smith-1420']);
});

test('Reject stale state, life changes and checkpoint cancellation', async () => {
    const f = fixture([2347, 440]);
    f.config.stale = true;
    await expect(f.run(1420)).rejects.toThrow('fresh state');
    f.config.stale = false;
    await expect(ensureSmithMace(f.ctx, 1420, { checkpoint: async () => { throw new TaskUpdateAccepted(); } }))
        .rejects.toBeInstanceOf(TaskUpdateAccepted);
    f.config.die = true;
    await expect(f.run(1420)).rejects.toThrow('same living player');
    expect(f.events).toEqual(['smelt-2351']);
});
