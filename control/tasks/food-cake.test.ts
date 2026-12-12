import { expect, test } from 'bun:test';
import { cakeSources } from './food-cake';
import sites from './food-vessels.json';
import { ensureVessel } from './food-vessels';
import type { QuestContext } from './quests/shared';

const names: Record<number, string> = {
    30: 'Bucket of wax', 35: 'Excalibur', 995: 'Coins', 1887: 'Cake tin', 1889: 'Uncooked cake', 1891: 'Cake',
    1903: 'Burnt cake', 1925: 'Bucket', 1927: 'Bucket of milk', 1931: 'Pot', 1933: 'Pot of flour', 1944: 'Egg',
    2309: 'Bread', 379: 'Lobster',
};
const ingredients = [1887, 1933, 1944, 1927];
const keep = /^(?:Bucket|Excalibur)$/i;

function fixture(items: number[], bank: number[] = [], disabled: string[] = []) {
    const inventory = [...items];
    const player = { lifeId: 1, worldX: 3231, worldZ: 3197, hp: 30, level: 0, combat: { inCombat: false } };
    const setup = { coins: 90, debit: 10, stock: 1, wrongFloor: false, cooking: 40, hat: false, burn: false, loseEgg: false, die: false, noTin: false };
    const fault = { hideOnce: false, restock: false, wrongDrop: false, noGain: false, dead: false, leak: false };
    const questJournal: Record<number, string> = {};
    const events: string[] = [];
    const nearbyNpcs: { id: number; name: string; optionsWithIndex: { text: string }[] }[] = [];
    const shops = new Map<string, number>();
    const spawns = new Map<string, number>();
    const slots = () => inventory.map((id, slot) => ({ id, slot, count: id === 995 ? setup.coins : 1, name: names[id] ?? 'Clutter' }));
    const find = (pattern: RegExp) => slots().find(s => pattern.test(s.name));
    const tile = () => [player.worldX, player.worldZ].join(',');
    const ok = { success: true };
    let tick = 1, open = false;
    const state = () => ({
        inGame: true, player, tick, questJournal, inventory: slots(), nearbyNpcs,
        shop: { isOpen: open, shopItems: [{ id: shops.get(tile()), count: setup.stock, buyPrice: 10 }] },
    });
    const move = (x: number, z: number, level = 0) => {
        Object.assign(player, { worldX: x, worldZ: z, level });
        return ok;
    };
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => 0, getInventory: slots, findInventoryItem: find,
            countInventoryItems: (p: RegExp) => slots().filter(item => p.test(item.name)).length,
            getSkill: () => ({ level: setup.cooking }), getEquipment: () => setup.hat ? [{ id: 1949 }] : [],
            isBankOpen: () => true, getBankItems: () => bank.map(id => ({ id, name: names[id], count: 1 })),
            async scanNearbyLocs() {
                return [{ id: 2728, x: player.worldX, z: player.worldZ, level: setup.wrongFloor ? 0 : player.level }, { name: 'Flour bin' }];
            },
            async scanGroundItems() {
                const id = spawns.get(tile());
                if (fault.hideOnce && id) {
                    events.push('miss-' + id);
                    fault.hideOnce = false;
                    return [];
                }
                if (fault.dead) player.lifeId++;
                if (fault.wrongDrop && id) return [{ id, x: player.worldX + 1, z: player.worldZ },
                    { id: 1927, x: player.worldX, z: player.worldZ }];
                return id ? [{ id, name: names[id], x: player.worldX, z: player.worldZ, reachable: true, distance: 0 }] : [];
            },
            async waitForTicks(n: number) {
                if (!open && fault.restock && setup.stock === 0) {
                    events.push('release');
                    setup.stock = 1;
                }
                tick += n;
                return state();
            },
            async waitForCondition(check: (s: ReturnType<typeof state>) => boolean) {
                if (!check(state())) throw new Error('Unconfirmed change.');
                return state();
            },
            async sendUseItemOnItem(a: number, b: number) {
                if (inventory[a] === 1929 && inventory[b] === 1935) {
                    events.push('transfer');
                    inventory[a] = 1925;
                    if (!fault.leak) inventory[b] = 1937;
                    return ok;
                }
                if (inventory[a] !== 1944 || inventory[b] !== 1887 || !ingredients.every(id => inventory.includes(id))) {
                    throw new Error('Invalid recipe.');
                }
                events.push('mix');
                if (setup.die) player.lifeId++;
                if (setup.loseEgg) {
                    inventory.splice(a, 1);
                    return ok;
                }
                for (const id of ingredients) inventory.splice(inventory.indexOf(id), 1);
                inventory.push(1931, 1889, 1925);
                return ok;
            },
        },
        bot: {
            travelTo: async ({ x, z, level }: { x: number; z: number; level: number }) => move(x, z, level),
            walkTo: async (x: number, z: number) => {
                if (x === 3225 && z === 3294) expect(tile()).toBe('3225,3293');
                return move(x, z, player.level);
            },
            closeBank: async () => ok,
            async withdrawItem({ id }: { id: number }) {
                events.push('withdraw-' + id);
                inventory.push(...bank.splice(bank.indexOf(id), 1));
                return ok;
            },
            async depositItem({ slot }: { slot: number }) {
                events.push('deposit-' + inventory[slot]);
                bank.push(...inventory.splice(slot, 1));
                return ok;
            },
            async openShop() { events.push('shop-' + tile()); open = true; return ok; },
            async closeShop() { open = false; return ok; },
            async buyFromShop({ id }: { id: number }, n: number) {
                if (!open || n !== 1 || shops.get(tile()) !== id) throw new Error('Unexpected purchase');
                setup.coins -= n * setup.debit;
                inventory.push(id);
                events.push('buy-' + id);
                return ok;
            },
            async pickupItem({ id }: { id: number }) {
                if (id === 1887 && player.level !== 1) throw new Error('Wrong floor.');
                events.push('pickup-' + id);
                if (!fault.noGain) inventory.push(id);
                return ok;
            },
            async useItemOnNpc(bucket: RegExp, cow: RegExp) {
                if (!cow.test('Cow') || tile() !== '3255,3288') throw new Error('Wrong cow.');
                inventory[find(bucket)!.slot] = 1927;
                events.push('milk');
                return ok;
            },
            async interactLoc({ name }: { name: string }) {
                if (name !== 'Flour bin' || !inventory.includes(1931)) throw new Error('Missing pot.');
                inventory[inventory.indexOf(1931)] = 1933;
                events.push('mill');
                return ok;
            },
            async useItemOnLoc({ slot }: { slot: number }, loc: { id: number }) {
                if (loc.id !== 2728 || inventory[slot] !== 1889 || inventory.length >= 28) throw new Error('Cannot bake.');
                inventory[slot] = setup.burn ? 1903 : 1891;
                if (!setup.noTin) inventory.push(1887);
                events.push(setup.burn ? 'burn' : 'bake');
                return ok;
            },
        },
    } as unknown as QuestContext;
    const [oven, mix] = cakeSources(ctx, keep, () => new Map(bank.map(id => [id, 1])),
        new Map(disabled.map(key => [key, 'Unavailable'])));
    return { ctx, fault, questJournal, inventory, events, setup, shops, spawns, player, nearbyNpcs, oven: oven!, mix: mix! };
}

test('cake sources check Cooking 40 before collecting or mixing ingredients', () => {
    const f = fixture(ingredients);
    f.setup.cooking = 39;
    expect(f.oven.blocked?.()).toContain('Cooking 40');
    expect(f.mix.blocked?.()).toContain('Cooking 40');
    f.setup.cooking = 40;
    expect(f.mix.blocked?.()).toBeUndefined();
    expect(f.oven.blocked?.()).toContain('No carried');
});

test('bake one carried mix under slot pressure, keeping bread, wax and other meals', async () => {
    const f = fixture([1889, 1889, 42, 2309, 379, 30, ...Array(22).fill(35)], [1889]);
    await f.oven.work();
    expect(f.events).toEqual(['deposit-42', 'bake']);
    expect(f.inventory).toEqual([1891, 1889, 2309, 379, 30, ...Array(22).fill(35), 1887]);
});

test('banked mix takes priority over missing ingredients and returns a tin', async () => {
    const f = fixture([2309, 1925], [1889, ...ingredients]);
    await f.mix.work();
    expect(f.events).toEqual(['withdraw-1889', 'bake']);
    expect(f.inventory).toEqual([2309, 1925, 1891, 1887]);
});

for (const id of ingredients) {
    test('replace only missing ingredient ' + id + ' from bank and verify the cooked cake', async () => {
        const f = fixture([2309, ...ingredients.filter(item => item !== id)], [...ingredients]);
        await f.mix.work();
        expect(f.events).toEqual(['withdraw-' + id, 'mix', 'bake']);
        expect(f.inventory).toEqual([2309, 1931, 1891, 1925, 1887]);
    });
}

for (const [id, merchant, visits] of [
    [1887, '2803,3430', 1], [1887, '2566,3098', 2], [1933, '2641,3171', 1], [1933, '2566,3098', 2], [1933, '3014,3204', 3],
] as const) {
    test('one ingredient ' + id + ' from ' + merchant + ' after earlier vendors lack stock', async () => {
        const f = fixture([995, ...ingredients.filter(item => item !== id)]);
        f.shops.set(merchant, id);
        await f.mix.work();
        expect(f.events.filter(s => s.startsWith('shop-'))).toHaveLength(visits);
        expect(f.events.slice(-4)).toEqual(['shop-' + merchant, 'buy-' + id, 'mix', 'bake']);
    });
}

test('the mapped tin is upstairs and requires access to the Chefs’ Guild', async () => {
    const f = fixture([1933, 1927, 1944]);
    f.spawns.set('3141,3452', 1887);
    await expect(f.mix.work()).rejects.toThrow('Cake tin');
    expect(f.events).toEqual([]);
    f.setup.hat = true;
    await f.mix.work();
    expect(f.events).toEqual(['pickup-1887', 'mix', 'bake']);
    expect(f.player.level).toBe(0);
});

test('mill and gather egg, milk a cow with a spare bucket and preserve the reserved bucket', async () => {
    const f = fixture([1887, 1931, 2309, 30, 1925]);
    f.spawns.set('3227,3300', 1944);
    f.spawns.set('3225,3294', 1925);
    await f.mix.work();
    expect(f.events).toEqual(['mill', 'pickup-1944', 'pickup-1925', 'milk', 'mix', 'bake']);
    expect(f.inventory).toEqual([2309, 30, 1925, 1931, 1891, 1925, 1887]);
});

test('a burned cake can reuse the returned tin without consuming another meal', async () => {
    const f = fixture([1889, 2309, 379, 1933, 1927, 1944]);
    f.setup.burn = true;
    await expect(f.oven.work()).rejects.toThrow('Burned');
    f.setup.burn = false;
    await f.mix.work();
    expect(f.events).toEqual(['burn', 'mix', 'bake']);
    expect(f.inventory).toEqual([1903, 2309, 379, 1931, 1891, 1925, 1887]);
});

test('interrupted mixing replans the lost ingredient on the next attempt', async () => {
    const f = fixture(ingredients);
    f.setup.loseEgg = true;
    await expect(f.mix.work()).rejects.toThrow('Egg');
    f.setup.loseEgg = false;
    f.spawns.set('3227,3300', 1944);
    await f.mix.work();
    expect(f.events).toEqual(['mix', 'pickup-1944', 'mix', 'bake']);
});

test('changed life during mixing stops before the oven', async () => {
    const f = fixture(ingredients);
    f.setup.die = true;
    await expect(f.mix.work()).rejects.toThrow('same living player');
    expect(f.events).toEqual(['mix']);
});

test('a missing returned tin remains observable after a cake gain', async () => {
    const f = fixture([1889]);
    f.setup.noTin = true;
    await expect(f.oven.work()).rejects.toThrow('recover the cake tin');
    expect(f.events).toEqual(['bake']);
    expect(f.inventory).toEqual([1891]);
});

function grocer(id: 1927 | 1933, npc: 600 | 603) {
    const earlier = id === 1933 ? ['cake-flour-khazard', 'cake-flour-frenita', 'cake-flour-wydin']
        : npc === 600 ? ['cake-milk', 'cake-milk-heck'] : ['cake-milk'];
    const f = fixture([995, 2309, 379, ...ingredients.filter(item => item !== id)], [id], ['cake-bank', ...earlier]);
    const [x, z] = npc === 600 ? [2448, 3509] : [2493, 3488];
    f.shops.set(x + ',' + z, id);
    f.setup.stock = 5;
    Object.assign(f.player, { worldX: x, worldZ: z, level: 1 });
    f.nearbyNpcs.push({ id: npc, name: npc === 600 ? 'Hudo' : 'Heckel Funch', optionsWithIndex: [{ text: 'Trade' }] });
    return f;
}

for (const [item, npc, at, range] of [
    [1927, 603, '2493,3488', [2482, 3479]], [1927, 600, '2448,3509', [2448, 3510]],
    [1933, 600, '2448,3509', [2448, 3510]],
] as const) {
    test('grocer ' + npc + ' supplies ' + item + ' before the plane-one bake and tin return', async () => {
        const f = grocer(item, npc);
        await f.mix.work();
        expect(f.events).toEqual(['shop-' + at, 'buy-' + item, 'mix', 'bake']);
        expect(f.setup.coins).toBe(80);
        expect(f.inventory).toEqual([995, 2309, 379, 1931, 1891, 1925, 1887]);
        expect([f.player.worldX, f.player.worldZ]).toEqual([...range]);
        expect(f.player.level).toBe(1);
    });
}

for (const fault of ['out of stock', 'no payment', 'unaffordable', 'wrong merchant', 'wrong shop floor', 'wrong range floor']) {
    test('cannot complete an upstairs purchase and bake with ' + fault, async () => {
        const f = grocer(1927, 600);
        if (fault === 'out of stock') f.setup.stock = 0;
        if (fault === 'no payment') f.setup.debit = 0;
        if (fault === 'unaffordable') f.setup.coins = 9;
        if (fault === 'wrong merchant') f.nearbyNpcs[0]!.id = 603;
        if (fault === 'wrong shop floor') f.player.level = 0;
        if (fault === 'wrong range floor') f.setup.wrongFloor = true;
        await expect(f.mix.work()).rejects.toThrow();
        expect(f.inventory).not.toContain(1891);
        expect(f.events).not.toContain('bake');
    });
}

const vesselIds = [...sites.map(s => 'vessel-' + s.itemId + '-' + s.source), 'vessel-1925-empty'];
function isolate(item: number, source: string) {
    const disabled = ['cake-bank', 'cake-flour-khazard', 'cake-flour-frenita', 'cake-flour-wydin', 'cake-flour-hudo',
        ...vesselIds.filter(k => k !== 'vessel-' + item + '-' + source)];
    const f = fixture([995, ...ingredients.filter(i => i !== (item === 1925 ? 1927 : 1933))], [], disabled);
    const site = sites.find(s => s.itemId === item && s.source === source);
    if (site) {
        const [x, z] = site.tile;
        const at = site.tile.join(',');
        Object.assign(f.player, {worldX: x, worldZ: z, level: site.level});
        if (site.quest) f.questJournal[site.quest] = 'complete';
        if (site.hat) f.setup.hat = true;
        if (site.shop) {
            f.shops.set(at, item);
            f.setup.stock = 0;
            f.fault.restock = true;
            f.nearbyNpcs.push({ id: site.npcId!, name: site.name!, optionsWithIndex: [{ text: 'Trade' }] });
        } else {
            f.spawns.set(at, item);
            f.fault.hideOnce = true;
        }
    }
    return f;
}

for (const site of sites) {
    test('supply ' + site.itemId + ' via ' + site.source + ', recover both vessels and the tin', async () => {
        const f = isolate(site.itemId, site.source);
        const at = 'shop-' + site.tile.join(',');
        await f.mix.work();
        const expected = site.shop ? [at, 'release', at, 'buy-' + site.itemId] : ['miss-' + site.itemId, 'pickup-' + site.itemId];
        expect(f.events).toEqual([...expected, site.itemId === 1925 ? 'milk' : 'mill', 'mix', 'bake']);
        expect(f.inventory).toEqual([995, 1931, 1891, 1925, 1887]);
        expect(f.player.level).toBe(0);
    });
}

test('reuse a held empty vessel with no travel or replacement', async () => {
    const f = fixture([1925,1931]);
    await ensureVessel(f.ctx, 1931, 1);
    await ensureVessel(f.ctx, 1925, 1);
    expect(f.events).toEqual([]);
    expect(f.player.worldX).toBe(3231);
});

test('only transfer spare water to a spare jug, with four confirmed inventory changes', async () => {
    const f = isolate(1925, 'empty');
    f.inventory.push(1929,1935);
    await f.mix.work();
    expect(f.events).toEqual(['transfer','milk','mix','bake']);
    expect(f.inventory).toEqual([995,1937,1931,1891,1925,1887]);
    for (const keep of [/^Jug$/i, /^Bucket of water$/i]) {
        const reserved = fixture([1929,1935]);
        const unavailable = new Map(vesselIds.slice(0,-1).map(id => [id,'Unavailable']));
        await expect(ensureVessel(reserved.ctx,1925,1,{keep,unavailable})).rejects.toThrow();
        expect(reserved.inventory).toEqual([1929,1935]);
    }
    const leaked = isolate(1925, 'empty');
    leaked.inventory.push(1929,1935);
    leaked.fault.leak = true;
    await expect(leaked.mix.work()).rejects.toThrow('transfer');
    expect(leaked.events).toEqual(['transfer']);
});

for (const fault of ['no debit','wrong NPC','no release','wrong location','quest','no hat','no gain','adjacent pickup','life']) {
    test('reject vessel supply on ' + fault, async () => {
        const f = isolate(1931, ['no hat','no gain','adjacent pickup','life'].includes(fault) ? 'spawn-3144-3449' : 'rellekka');
        if (fault === 'no debit') f.setup.debit = 0;
        if (fault === 'wrong NPC') f.nearbyNpcs[0]!.id++;
        if (fault === 'no release') f.fault.restock = false;
        if (fault === 'wrong location') f.player.level++;
        if (fault === 'quest') f.questJournal[10115] = 'in-progress';
        if (fault === 'no hat') f.setup.hat = false;
        if (fault === 'no gain') f.fault.noGain = true;
        if (fault === 'adjacent pickup') f.fault.wrongDrop = true;
        if (fault === 'life') f.fault.dead = true;
        await expect(f.mix.work()).rejects.toThrow();
        expect(f.events).not.toContain('mill');
        expect(f.events).not.toContain('bake');
        if (fault === 'adjacent pickup' || fault === 'life') expect(f.events).not.toContain('pickup-1931');
    });
}
