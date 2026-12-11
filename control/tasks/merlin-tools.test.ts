import { expect, test } from 'bun:test';
import { ensureMerlinTool, merlinToolSources, merlinsWaxPage } from './merlin-tools';
import { merlinHives } from './merlin-wax';
import type { QuestContext } from './quests/shared';
import { buyTool } from './tool-shop';

type Tool = Parameters<typeof ensureMerlinTool>[1];
const ok = { success: true };
const row = (id: number, count = 1, buyPrice = 3) => ({ id, count, buyPrice });
const isolate = (item: Tool, source: string) => {
    const all = merlinToolSources(item);
    if (!all.includes(source)) throw new Error('Missing source ' + source);
    return new Map(all.filter(id => id !== source).map(id => [id, 'Isolate ' + source]));
};

function fixture(initial: number[] = [2309]) {
    const kit = [...initial];
    const player = { lifeId: 1, hp: 10, worldX: 2809, worldZ: 3441, level: 0, combat: { inCombat: false } };
    const stock = new Map<number, number>();
    const shops = new Map<string, ReturnType<typeof row>[]>();
    const spawns: { id: number; x: number; z: number }[] = [];
    const visited: string[] = [], purchases: number[] = [], withdrawals: number[] = [], pickups: number[] = [];
    const data = { age: 0, coins: 12, opened: '', tick: 0, waits: 0, enabled: true, bank: true,
        afterWait: () => {}, onBuy: () => {}, onPick: () => {} };
    const inventory = () => [...kit.map((id, slot) => ({ id, count: 1, slot, name: id === 2309 ? 'Bread' : 'Tool' })),
        ...(data.coins ? [{ id: 995, name: 'Coins', count: data.coins, slot: kit.length }] : [])];
    const dialog = { isOpen: false, isWaiting: false, pageId: 0, text: '' };
    const state = () => ({ inGame: true, player: { ...player }, tick: data.tick, inventory: inventory(), nearbyNpcs: [],
        questJournal: { 7352: 'complete', 7376: 'complete', 10115: 'complete' }, dialog, gameMessages: [], modalInterface: -1,
        shop: { isOpen: !!data.opened, shopItems: shops.get(data.opened) ?? [] } });
    const move = (x: number, z: number) => {
        player.worldX = x;
        player.worldZ = z;
        return ok;
    };
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => data.age, getInventory: inventory, isBankOpen: () => data.bank,
            getBankItems: () => [...stock].map(([id, count]) => ({ id, count, name: 'Bank item' })),
            scanGroundItems: async () => spawns, sendWalk: move,
            waitForTicks: async (n: number) => {
                data.tick += n;
                if (n === 10) {
                    if (++data.waits > 2) throw new Error('Unexpected repeated wait');
                    data.afterWait();
                }
                return state();
            },
            waitForCondition: async (test: (s: unknown) => boolean) => {
                if (!test(state())) throw new Error('Missing state change');
                return state();
            },
        },
        bot: {
            travelTo: async ({ x, z }: { x: number; z: number }) => move(x, z), walkTo: move,
            openBank: async () => { data.bank = true; return ok; },
            closeBank: async () => { data.bank = false; return ok; },
            withdrawItem: async ({ id }: { id: number }, amount: number) => {
                withdrawals.push(amount);
                if (id === 995) data.coins += amount;
                else kit.push(...Array<number>(amount).fill(id));
                stock.set(id, stock.get(id)! - amount);
                return ok;
            },
            openShop: async () => {
                data.opened = [player.worldX, player.worldZ].join(',');
                visited.push(data.opened);
                return ok;
            },
            closeShop: async () => { data.opened = ''; return ok; },
            buyFromShop: async (item: ReturnType<typeof row>, n: number) => {
                purchases.push(n);
                data.onBuy();
                if (!data.enabled) return ok;
                kit.push(...Array<number>(n).fill(item.id));
                data.coins -= item.buyPrice * n;
                item.count -= n;
                return ok;
            },
            pickupItem: async ({ id }: { id: number }) => {
                pickups.push(id);
                data.onPick();
                if (!data.enabled) return { success: false, reason: 'taken_by_other' };
                kit.push(id);
                return ok;
            },
        },
    } as unknown as QuestContext;
    return { ctx, data, kit, player, dialog, shops, stock, spawns, visited, purchases, withdrawals, pickups };
}

for (const id of [28, 30, 590, 1925] as const) {
    test('bank and inventory take priority for ' + id, async () => {
        const f = fixture();
        f.stock.set(id, 3);
        expect((await ensureMerlinTool(f.ctx, id)).source).toBe('bank');
        expect((await ensureMerlinTool(f.ctx, id)).source).toBe('inventory');
        expect(f.withdrawals).toEqual([1]);
        expect(f.kit).toEqual([2309, id]);
        expect(f.visited).toEqual([]);
    });
}

const locations: Record<string, string> = {
    arhein: '2803,3430', ardougne: '2613,3295', khazard: '2641,3171', lumbridge: '3211,3246',
    falador: '2957,3386', rimmington: '2947,3216', varrock: '3218,3415', edgeville: '3080,3511',
    alkharid: '3316,3184', burthorpe: '2928,3546', karamja: '2902,3146', chadwell: '2464,3287',
    sigmund: '2641,3680', yanille: '2566,3098', jiminua: '2767,3122', obli: '2824,2959',
};
for (const id of [590, 1925] as const) {
    for (const source of merlinToolSources(id).filter(source => source in locations)) {
        test(id + ' isolates ' + source + ' and buys only the shortfall', async () => {
            const f = fixture([2309, id]);
            if (['karamja', 'jiminua', 'obli'].includes(source)) Object.assign(f.player, { worldX: 2800, worldZ: 3100 });
            f.shops.set(locations[source]!, [row(1927), row(id, 4)]);
            expect((await ensureMerlinTool(f.ctx, id, { target: 2, unavailable: isolate(id, source) })).source).toBe(source);
            expect(f.purchases).toEqual([1]);
            expect(f.data.opened).toBe('');
            expect(f.kit).toEqual([2309, id, id]);
        });
    }
}

test('depleted, invalid, missing and ineffective trades advance to the next shop', async () => {
    const f = fixture();
    f.shops.set('2803,3430', [row(590, 0)]);
    f.shops.set('2613,3295', [row(590, 1, NaN)]);
    f.shops.set('2641,3171', [row(1925)]);
    f.shops.set('3211,3246', [row(590)]);
    f.shops.set('2957,3386', [row(590)]);
    f.data.onBuy = () => { f.data.enabled = f.data.opened === '2957,3386'; };
    expect((await ensureMerlinTool(f.ctx, 590)).source).toBe('falador');
    expect(f.visited).toEqual(['2803,3430', '2613,3295', '2641,3171', '3211,3246', '2957,3386']);
    expect(f.purchases).toEqual([1, 1]);
    expect(f.kit).toEqual([2309, 590]);
});

test('a partial bank withdrawal and a contested bucket lead to an exact shop fill', async () => {
    const f = fixture();
    f.stock.set(1925, 1);
    f.spawns.push({ id: 1925, x: 2766, z: 3441 });
    f.data.onPick = () => { f.data.enabled = false; };
    f.data.onBuy = () => { f.data.enabled = true; };
    f.shops.set('2803,3430', [row(1925, 5)]);
    expect((await ensureMerlinTool(f.ctx, 1925, { target: 2 })).source).toBe('arhein');
    expect(f.withdrawals).toEqual([1]);
    expect(f.purchases).toEqual([1]);
    expect(f.kit).toEqual([2309, 1925, 1925]);
});

test('fund the observed price after closing the shop and recheck a price rise', async () => {
    const f = fixture();
    f.data.coins = 1;
    f.shops.set('2803,3430', [row(590, 1, 4)]);
    const shop = { id: 'arhein', npc: /^Arhein$/, tile: [2803, 3430] as const, itemId: 590 };
    const targets: number[] = [];
    const spent = await buyTool(f.ctx, shop, () => 1, async total => {
        expect(f.data.opened).toBe('');
        targets.push(total);
        f.data.coins = total;
        f.shops.set('2803,3430', [row(590, 1, 5)]);
    });
    expect(targets).toEqual([4, 5]);
    expect(spent).toBe(5);
    expect(f.purchases).toEqual([1]);
    expect(f.data.coins).toBe(0);
    expect(f.data.opened).toBe('');
});

test('a funded transaction spends the live price and reserves bread', async () => {
    const f = fixture();
    f.data.coins = 1;
    f.stock.set(995, 8);
    f.shops.set('2803,3430', [row(590, 1, 5)]);
    expect((await ensureMerlinTool(f.ctx, 590)).source).toBe('arhein');
    expect(f.withdrawals).toEqual([4]);
    expect(f.kit).toEqual([2309, 590]);
    expect(f.data.coins).toBe(0);
});

test('waits for a contested repellent spawn and ignores wrong tiles and item IDs', async () => {
    const f = fixture();
    f.spawns.push({ id: 28, x: 2806, z: 3450 }, { id: 30, x: 2807, z: 3450 });
    f.data.afterWait = () => { f.spawns.push({ id: 28, x: 2807, z: 3450 }); };
    expect((await ensureMerlinTool(f.ctx, 28)).source).toBe('repellent-spawn');
    expect(f.data.waits).toBe(1);
    expect(f.pickups).toEqual([28]);
    expect(f.kit).toEqual([2309, 28]);
});

for (const [source, x, z] of [
    ['catherby', 2766, 3441], ['lumbridge-ground', 3225, 3294], ['alkharid-ground', 3307, 3195],
    ['ardougne-ground', 2616, 3255], ['manor-ground', 3121, 3359], ['farm-west', 3020, 3291], ['farm-east', 3026, 3289],
] as const) {
    test('empty bucket spawn ' + source, async () => {
        const f = fixture();
        f.spawns.push({ id: 1927, x, z }, { id: 1925, x, z });
        expect((await ensureMerlinTool(f.ctx, 1925, { unavailable: isolate(1925, source) })).source).toBe(source);
        expect(f.pickups).toEqual([1925]);
    });
}

test('the upper-floor tinderbox route climbs and descends both staircases', async () => {
    const f = fixture();
    const floors: number[] = [];
    const stair = (x: number, z: number, up: boolean) => ({ x, z, name: 'Staircase', level: f.player.level,
        optionsWithIndex: [{ text: up ? 'Climb-up' : 'Climb-down', opIndex: up ? 1 : 2 }] });
    Object.assign(f.ctx.sdk, { scanNearbyLocs: async () => [stair(3108, 3363, true), stair(3104, 3362, true),
        stair(3105, 3363, false), stair(3108, 3364, false)] });
    Object.assign(f.ctx.bot, { interactLoc: async (_loc: unknown, option: number) => {
        f.player.level += option === 1 ? 1 : -1;
        floors.push(f.player.level);
        return ok;
    } });
    f.spawns.push({ id: 590, x: 3112, z: 3369 });
    expect((await ensureMerlinTool(f.ctx, 590, { unavailable: isolate(590, 'tinderbox-ground') })).source)
        .toBe('tinderbox-ground');
    expect(floors).toEqual([1, 2, 1, 0]);
    expect(f.pickups).toEqual([590]);
});

test('stale inventory, life changes and permanently excluded sources cannot claim a pass', async () => {
    const f = fixture();
    f.data.age = 11_000;
    await expect(ensureMerlinTool(f.ctx, 28)).rejects.toThrow('fresh');
    f.data.age = 0;
    await expect(ensureMerlinTool(f.ctx, 28, { unavailable: new Map([['bank', 'empty'], ['repellent-spawn', 'blocked']]) }))
        .rejects.toThrow('No eligible');
    f.data.onBuy = () => { f.player.lifeId++; };
    f.shops.set('2803,3430', [row(590)]);
    await expect(ensureMerlinTool(f.ctx, 590)).rejects.toThrow('fresh');
    expect(f.purchases).toEqual([1]);
});

function waxFixture(initial = [28, 1925]) {
    const f = fixture(initial);
    const visits: string[] = [];
    const effects = { leaveBucket: false, lostClick: false, blockedCentre: false };
    const page = (text: string) => Object.assign(f.dialog, { text, isOpen: !!text, pageId: f.dialog.pageId + 1 });
    Object.assign(f.ctx.sdk, {
        scanNearbyLocs: async () => merlinHives.map(([x, z]) => ({
            x, z, level: 0, id: 68, reachable: !(effects.blockedCentre && x === 2759),
        })),
        sendUseItemOnLoc: async (_slot: number, x: number, z: number) => {
            visits.push('repel-' + x + '-' + z);
            page('You pour insect repellent on the beehive. You see bees leaving the hive.');
            return ok;
        },
        sendInteractLoc: async (x: number, z: number) => {
            visits.push('take-' + x + '-' + z);
            page('You try to get some wax from the beehive.');
            return ok;
        },
        clickDialogByText: async () => {
            if (effects.lostClick) {
                effects.lostClick = false;
                return { success: false, reason: 'stale_dialog' };
            }
            if (merlinsWaxPage(f.ctx.sdk.getState()) === 'gather') {
                if (!effects.leaveBucket) f.kit.splice(f.kit.indexOf(1925), 1);
                f.kit.push(30);
                page('You get some wax from the hive.');
            } else page('');
            return ok;
        },
    });
    return { ...f, effects, visits, page };
}

for (const [x, z] of merlinHives) {
    test('wax collection verifies exact bucket exchange at ' + [x, z], async () => {
        const f = waxFixture();
        const source = 'hive-' + [x, z].join('-');
        const result = await ensureMerlinTool(f.ctx, 30, { unavailable: isolate(30, source) });
        expect(result.source).toBe(source);
        expect(f.visits).toEqual(['repel-' + x + '-' + z, 'take-' + x + '-' + z]);
        expect(merlinsWaxPage(result.state)).toBe('collected');
        expect(f.kit).toEqual([28, 30]);
    });
}

test('after losing the centre hive, replace missing tools and retry a stale confirmation', async () => {
    const f = waxFixture([2309]);
    f.stock.set(28, 1);
    f.spawns.push({ id: 1925, x: 2766, z: 3441 });
    f.effects.blockedCentre = f.effects.lostClick = true;
    const result = await ensureMerlinTool(f.ctx, 30);
    expect(result.source).toBe('hive-2758-3447');
    expect(f.withdrawals).toEqual([1]);
    expect(f.pickups).toEqual([1925]);
    expect(f.visits).toEqual(['repel-2758-3447', 'take-2758-3447']);
    expect(f.kit).toEqual([2309, 28, 30]);
});

test('resume a saved repelled page in place, without a new bank visit', async () => {
    const f = waxFixture();
    f.page('You pour insect repellent on the beehive again. The bees have already left.');
    f.stock.set(30, 1);
    await ensureMerlinTool(f.ctx, 30);
    expect(f.withdrawals).toEqual([]);
    expect(f.visits).toEqual(['take-2759-3444']);
    expect(f.kit).toEqual([28, 30]);
});

test('a wax delta without bucket consumption is not a verified exchange', async () => {
    const f = waxFixture();
    f.effects.leaveBucket = true;
    await expect(ensureMerlinTool(f.ctx, 30)).rejects.toThrow('exact empty bucket exchange');
});

test('approach the Al Kharid shop before locating the wandering keeper', async () => {
    const f = fixture();
    const tolerances: (number | undefined)[] = [];
    const go = f.ctx.bot.travelTo.bind(f.ctx.bot);
    f.ctx.bot.travelTo = async (point, options) => {
        tolerances.push(options?.tolerance);
        return go(point, options);
    };
    f.data.coins = 10;
    f.shops.set('3316,3184', [row(1925)]);
    await buyTool(f.ctx, { id: 'alkharid', npc: /Shop keeper/, tile: [3316, 3184], itemId: 1925 }, () => 1);
    expect(tolerances).toEqual([1]);
    expect(f.purchases).toEqual([1]);
});
