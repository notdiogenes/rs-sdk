import { expect, test } from 'bun:test';
import { bakeBread } from './bread-baking';
import type { QuestContext } from './quests/shared';

const keep = /^(?:Excalibur|Bucket of wax)$/i;
const names: Record<number, string> = {
    30: 'Bucket of wax', 35: 'Excalibur', 995: 'Coins', 1925: 'Bucket', 1929: 'Bucket of water', 1931: 'Pot',
    1933: 'Pot of flour', 1935: 'Jug', 1937: 'Jug of water', 2307: 'Bread dough', 2309: 'Bread', 2311: 'Burnt bread',
};

function fixture(items: number[], bank: number[] = []) {
    const inventory = [...items];
    const player = { worldX: 3231, worldZ: 3197, level: 0, lifeId: 1 };
    const events: string[] = [];
    const stock = new Map<string, number>();
    const spawns = new Map<string, number>();
    const shops: string[] = [];
    const scanned = new Set<string>();
    const tile = () => [player.worldX, player.worldZ].join(',');
    const vendors: Record<string, string> = {
        '3014,3204': 'Wydin', '2641,3171': 'Shop keeper', '2566,3098': 'Frenita', '3304,3123': 'Shantay',
    };
    const faults = {
        burns: 0, deniedRanges: 0, staleMix: false, death: false,
        deniedTap: false, interruptedMill: false, lostDough: false,
    };
    const slots = () => inventory.map((id, slot) => ({ id, name: names[id] ?? 'Clutter', count: id === 995 ? 100 : 1, slot }));
    const find = (pattern: RegExp) => slots().find(item => pattern.test(item.name));
    const ok = { success: true };
    let tick = 1;
    let choice = false;
    const dialog = () => ({ isOpen: choice, options: choice ? [{ text: 'Bread dough.' }] : [] });
    const shopItems = () => {
        const id = stock.get(tile());
        return [{ id: id ?? 1933, name: names[id ?? 1933], count: id ? 1 : 0, buyPrice: 12 }];
    };
    const state = () => ({ tick, player, inGame: true, inventory: slots(), dialog: dialog(), shop: { shopItems: shopItems() } });
    const move = (x: number, z: number) => {
        Object.assign(player, { worldX: x, worldZ: z });
        return ok;
    };
    const ctx = {
        sdk: {
            getInventory: slots, findInventoryItem: find, countInventoryItems: (p: RegExp) => Number(!!find(p)),
            getState: state, getStateAge: () => 0, getDialog: dialog, isBankOpen: () => true,
            getBankItems: () => bank.map(id => ({ id, count: 1, name: names[id] })),
            waitForTicks: async (n: number) => { tick += n; return state(); },
            async waitForCondition(check: (s: ReturnType<typeof state>) => boolean) {
                if (!check(state())) throw new Error('Observation missing');
                return state();
            },
            async scanNearbyLocs() {
                const x = player.worldX, z = player.worldZ;
                return [{ id: 2728, x, z, level: 0 }, { id: 879, x, z, level: 0 }, { name: 'Flour bin' }];
            },
            async scanGroundItems() {
                scanned.add(tile());
                const id = spawns.get(tile());
                return id ? [{ id, name: names[id], x: player.worldX, z: player.worldZ, distance: 0, reachable: true }] : [];
            },
            async sendUseItemOnItem(a: number, b: number) {
                if (![1929, 1937].includes(inventory[a]!) || inventory[b] !== 1933 || inventory.length > 27) {
                    throw new Error('Invalid recipe');
                }
                events.push('mix');
                choice = true;
                return ok;
            },
            async clickDialogByText(option: RegExp) {
                if (!option.test('Bread dough.') || !choice) throw new Error('Invalid dough choice');
                choice = false;
                if (faults.staleMix) {
                    faults.staleMix = false;
                    return { success: false, message: 'Stale choice' };
                }
                inventory[inventory.indexOf(1933)] = 1931;
                const liquid = inventory.findIndex(id => id === 1929 || id === 1937);
                inventory[liquid] = inventory[liquid] === 1929 ? 1925 : 1935;
                inventory.push(2307);
                return ok;
            },
        },
        bot: {
            travelTo: async ({ x, z }: { x: number; z: number }) => move(x, z), walkTo: move,
            closeBank: async () => ok, closeShop: async () => ok,
            async openShop(pattern: RegExp) {
                const npc = vendors[tile()];
                if (!npc || !pattern.test(npc)) throw new Error('Wrong vendor');
                shops.push(npc);
                events.push('shop');
                return ok;
            },
            async buyFromShop({ id }: { id: number }) {
                if (stock.get(tile()) !== id) throw new Error('No stock');
                inventory.push(id);
                return ok;
            },
            async pickupItem({ id }: { id: number }) {
                events.push('pickup-' + id);
                inventory.push(id);
                return ok;
            },
            async depositItem({ slot }: { slot: number }) {
                events.push('deposit-' + inventory[slot]);
                bank.push(...inventory.splice(slot, 1));
                return ok;
            },
            async withdrawItem({ id }: { id: number }) {
                events.push('withdraw-' + id);
                inventory.push(...bank.splice(bank.indexOf(id), 1));
                return ok;
            },
            async interactLoc({ name }: { name: string }) {
                if (name !== 'Flour bin' || !inventory.includes(1931)) throw new Error('Need a pot');
                if (faults.interruptedMill) {
                    faults.interruptedMill = false;
                    events.push('interrupted');
                    throw new Error('Interrupted at mill');
                }
                events.push('mill');
                inventory[inventory.indexOf(1931)] = 1933;
                return ok;
            },
            async useItemOnLoc(item: RegExp | { id: number }, loc: { id: number }) {
                if (loc.id === 879 && item instanceof RegExp) {
                    if (faults.deniedTap) {
                        events.push('tap-denied');
                        return { success: false, message: 'Denied' };
                    }
                    const vessel = find(item)!;
                    inventory[vessel.slot] = vessel.id === 1925 ? 1929 : 1937;
                    events.push('fill');
                    return ok;
                }
                if (item instanceof RegExp || item.id !== 2307 || loc.id !== 2728) throw new Error('Unexpected cooking inputs');
                if (faults.death) player.lifeId++;
                if (faults.deniedRanges-- > 0) return { success: false, message: 'Denied' };
                if (faults.lostDough) {
                    faults.lostDough = false;
                    events.push('dough-lost');
                    inventory.splice(inventory.indexOf(2307), 1);
                    return ok;
                }
                const burn = faults.burns-- > 0;
                events.push(burn ? 'burn' : 'bake');
                inventory[inventory.indexOf(2307)] = burn ? 2311 : 2309;
                return ok;
            },
        },
    } as unknown as QuestContext;
    return { ctx, inventory, events, faults, stock, shops, spawns, scanned, move };
}

test('uses carried dough first, switches ovens on rejection and adds one loaf', async () => {
    const f = fixture([2307, 2307, 2309], [2307]);
    f.faults.deniedRanges = 1;
    await bakeBread(f.ctx, keep);
    expect(f.inventory).toEqual([2309, 2307, 2309]);
    expect(f.events).toEqual(['bake']);
});

test('after burning a banked dough, withdraw only missing ingredients and refill the jug', async () => {
    const f = fixture([1935, 30], [2307, 1933]);
    f.faults.burns = 1;
    await bakeBread(f.ctx, keep);
    expect(f.events).toEqual(['withdraw-2307', 'burn', 'withdraw-1933', 'fill', 'mix', 'bake']);
    expect(f.inventory).toEqual([1935, 30, 2311, 1931, 2309]);
});

test('frees the extra slot, preserves quest items and reopens an interrupted dough choice', async () => {
    const f = fixture([42, 1929, 1933, 30, ...Array(24).fill(35)]);
    f.faults.staleMix = true;
    await bakeBread(f.ctx, keep);
    expect(f.events).toEqual(['deposit-42', 'mix', 'mix', 'bake']);
    expect(f.inventory).toEqual([1925, 1931, 30, ...Array(24).fill(35), 2309]);
});

test('the mill uses the carried pot when all three shops lack flour', async () => {
    const f = fixture([995, 1931, 1937, 35]);
    await bakeBread(f.ctx, keep);
    expect(f.shops).toEqual(['Wydin', 'Shop keeper', 'Frenita']);
    expect(f.events).toEqual(['shop', 'shop', 'shop', 'mill', 'mix', 'bake']);
    expect(f.inventory).toContain(2309);
});

for (const [vendor, tile, visits] of [
    ['Wydin', '3014,3204', ['Wydin']],
    ['Khazard', '2641,3171', ['Wydin', 'Shop keeper']],
    ['Frenita', '2566,3098', ['Wydin', 'Shop keeper', 'Frenita']],
] as const) {
    test('buys flour from ' + vendor + ' when earlier shops have zero stock', async () => {
        const f = fixture([995, 1937, 35]);
        f.stock.set(tile, 1933);
        await bakeBread(f.ctx, keep);
        expect(f.shops).toEqual([...visits]);
        expect(f.events.slice(-2)).toEqual(['mix', 'bake']);
        expect(f.inventory).toEqual([995, 1935, 35, 1931, 2309]);
    });
}

test('buys a Khazard pot for milling when no vendor sells flour', async () => {
    const f = fixture([995, 1937, 30]);
    f.stock.set('2641,3171', 1931);
    await bakeBread(f.ctx, keep);
    expect(f.shops).toEqual(['Wydin', 'Shop keeper', 'Frenita', 'Shop keeper']);
    expect(f.events.slice(-3)).toEqual(['mill', 'mix', 'bake']);
    expect(f.inventory).toEqual([995, 1935, 30, 1931, 2309]);
});

test('an unavailable pot at Lumbridge falls back to the other spawn', async () => {
    const f = fixture([1937, 35]);
    f.spawns.set('3148,3211', 1931);
    await bakeBread(f.ctx, keep);
    expect([...f.scanned]).toEqual(['3208,3213', '3148,3211']);
    expect(f.events).toEqual(['pickup-1931', 'mill', 'mix', 'bake']);
    expect(f.inventory).toContain(2309);
});

for (const [id, vessel, visits] of [[1937, 1935, 1], [1929, 1925, 2]] as const) {
    test('buys ' + names[id] + ' from Shantay after a depleted spawn', async () => {
        const f = fixture([995, 1933, 30]);
        f.move(3302, 3170);
        f.stock.set('3304,3123', id);
        await bakeBread(f.ctx, keep);
        expect([...f.scanned]).toEqual(['3302,3170']);
        expect(f.shops).toEqual(Array(visits).fill('Shantay'));
        expect(f.inventory).toEqual([995, 1931, 30, vessel, 2309]);
    });
}

for (const [id, visits] of [[1925, 1], [1935, 2]] as const) {
    test('buys and fills a Khazard ' + names[id] + ' after the jug spawn is depleted', async () => {
        const f = fixture([995, 1933, 30]);
        f.move(2568, 3102);
        f.stock.set('2641,3171', id);
        await bakeBread(f.ctx, keep);
        expect([...f.scanned]).toEqual(['2568,3102']);
        expect(f.shops).toEqual(Array(visits).fill('Shop keeper'));
        expect(f.events.slice(-3)).toEqual(['fill', 'mix', 'bake']);
        expect(f.inventory).toEqual([995, 1931, 30, id, 2309]);
    });
}

for (const [x, z, id, vessel] of [
    [2820, 3452, 1929, 1925], [2823, 3449, 1929, 1925], [2568, 3102, 1937, 1935],
] as const) {
    test('uses the ' + names[id] + ' spawn at ' + x + ', ' + z + ' without coins', async () => {
        const f = fixture([1933, 30]);
        f.move(x, z);
        f.spawns.set([x, z].join(','), id);
        await bakeBread(f.ctx, keep);
        expect(f.events).toEqual(['pickup-' + id, 'mix', 'bake']);
        expect(f.inventory).toEqual([1931, 30, vessel, 2309]);
    });
}

for (const tile of ['3225,3294', '3307,3195']) {
    test('takes the empty bucket spawn at ' + tile + ' and refills it without coins', async () => {
        const f = fixture([1933, 30]);
        f.spawns.set(tile, 1925);
        await bakeBread(f.ctx, keep);
        expect(f.events).toEqual(['pickup-1925', 'fill', 'mix', 'bake']);
        expect(f.inventory).toEqual([1931, 30, 1925, 2309]);
    });
}

test('a changed life interrupts baking before another source can run', async () => {
    const f = fixture([2307]);
    f.faults.death = true;
    f.faults.deniedRanges = 1;
    await expect(bakeBread(f.ctx, keep)).rejects.toThrow('Lost the active player');
    expect(f.events).toEqual([]);
});

test('a consumed dough without a loaf rechecks the bank and retries interrupted milling', async () => {
    const f = fixture([2307, 35], [1931, 1929]);
    f.faults.lostDough = true;
    f.faults.interruptedMill = true;
    await bakeBread(f.ctx, keep);
    expect(f.events).toEqual(['dough-lost', 'withdraw-1931', 'withdraw-1929', 'interrupted', 'mill', 'mix', 'bake']);
    expect(f.inventory).toEqual([35, 1931, 1925, 2309]);
});

test('a denied fountain switches to a water spawn without using the wax bucket', async () => {
    const f = fixture([1933, 1925, 30]);
    f.faults.deniedTap = true;
    f.spawns.set('3302,3170', 1937);
    await bakeBread(f.ctx, keep);
    expect(f.events).toEqual(['tap-denied', 'pickup-1937', 'mix', 'bake']);
    expect(f.inventory).toEqual([1931, 1925, 30, 1935, 2309]);
});

test('a full pack of protected quest items blocks mixing without losing anything', async () => {
    const items = [1929, 1933, ...Array(26).fill(35)];
    const f = fixture(items);
    await expect(bakeBread(f.ctx, keep)).rejects.toThrow('free inventory slots');
    expect(f.events).toEqual([]);
    expect(f.inventory).toEqual(items);
});

test('nine more loaves fit alongside the quest kit by banking spent containers', async () => {
    const bank = Array.from({ length: 9 }, () => [1933, 1937]).flat();
    const f = fixture([995, 2309, ...Array(14).fill(35)], bank);
    for (let n = 0; n < 9; n++) await bakeBread(f.ctx, keep);
    expect(f.inventory.filter(id => id === 2309)).toHaveLength(10);
    expect(f.inventory.filter(id => id === 35)).toHaveLength(14);
    expect(f.inventory.length).toBeLessThanOrEqual(28);
    expect(bank.length).toBeGreaterThan(0);
    expect(bank.every(id => id === 1931 || id === 1935)).toBeTrue();
});
