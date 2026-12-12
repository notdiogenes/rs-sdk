import { expect, test } from 'bun:test';
import { planRoute } from '../../sdk/navgrid/index';
import { readFileSync, realpathSync } from 'node:fs';
import { ensureUsablePickaxe, type PickaxeOptions } from './mining-pickaxes';
import type { QuestContext } from './quests/shared';
import { TaskUpdateAccepted } from './update-checkpoint';

const ids = [1265, 1267, 1269, 1273, 1271, 1275] as const;
type Tool = typeof ids[number];
type Fallback = { cohort: string; itemId: number; sources: { id: string }[] };
const manifest = JSON.parse(readFileSync(new URL('../bench/projects/heroes-quest/suite.json', import.meta.url), 'utf8'));
const rows = (manifest.itemFallbacks as Fallback[]).filter(r => r.cohort === 'ice-kit' && r.itemId >= 466 &&
    (r.itemId <= 490 || ids.some(id => id === r.itemId)));
const item = (id: number, slot: number, count = 1) => ({ id, slot, count, name: id === 995 ? 'Coins' : 'Item ' + id,
    optionsWithIndex: [{ opIndex: 1, text: 'Open' }] });
const ok = { success: true, message: 'ok' };
const disabled = (id: Tool, ...only: string[]) => new Map(rows.find(r => r.itemId === id)!.sources
    .filter(s => !only.includes(s.id)).map(s => ['i' + id + '-' + s.id, 'Isolated source']));
const options = (itemId: Tool, ...only: string[]): PickaxeOptions => ({
    itemId, bank: [3092, 3243], unavailable: disabled(itemId, ...only),
});

function fixture() {
    const kit: number[] = [], worn: number[] = [], travel: string[] = [], shops: string[] = [], traded: number[] = [];
    const stock = new Map<number, number>();
    const drops: { id: number; x: number; z: number; reachable?: boolean }[] = [];
    const targets: { id: number; index: number; hp: number; x: number; z: number }[] = [];
    const npcs = [{ id: 594, reachable: true, distance: 1 }, { id: 597, reachable: true, distance: 1 }];
    const locs: { id: number }[] = [];
    const rows: { id: number; count: number; buyPrice: number }[] = [];
    const player = { worldX: 2900, worldZ: 3500, level: 0, combatLevel: 80, hp: 60, maxHp: 60, lifeId: 1,
        combat: { inCombat: false }, isDead: false };
    const data = { tick: 5, mining: 55, coins: 0, age: 0, bank: false, open: false, failTrade: false,
        failPickup: false, wrongPayment: false, missingAfterPayment: false, failShop: false, wrongPlane: false, modalInterface: -1,
        waits: 0, reward: 0, attacks: 0, next: () => {}, onTravel: () => {}, onWait: () => {}, onPickup: () => {} };
    const inventory = () => [...kit.map((id, i) => item(id, i)), ...(data.coins ? [item(995, kit.length, data.coins)] : [])];
    const state = () => ({ inGame: true, player: { ...player }, tick: data.tick, inventory: inventory(),
        equipment: worn.map(id => item(id, 3)), skills: [{ name: 'Mining', level: data.mining, baseLevel: 55 }],
        questJournal: { 7352: 'complete', 7376: 'complete', 7379: 'complete' }, nearbyNpcs: [...npcs, ...targets], combatEvents: [], nearbyLocs: locs,
        dialog: { isOpen: false }, gameMessages: [], modalInterface: data.modalInterface, shop: { isOpen: data.open, shopItems: rows } });
    function move(x: number, z: number, level = 0) {
        travel.push([x, z, level].join(','));
        Object.assign(player, { worldX: x, worldZ: z, level: data.wrongPlane ? 0 : level });
        data.onTravel();
        return ok;
    }
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => data.age, getInventory: inventory, isBankOpen: () => data.bank,
            getBankItems: () => [...stock].map(([id, count]) => ({ id, count, name: 'Stock' })),
            scanGroundItems: async () => drops, getDialog: () => state().dialog,
            getSkill: () => ({ baseLevel: 65 }), countInventoryItems: () => 6,
            waitForTicks: async (n: number) => {
                data.tick += n;
                if (data.tick > 2000) throw new Error('Unexpected fixture loop');
                data.next();
                if (n === 10) {
                    if (++data.waits > 2) throw new Error('Unexpected repeat of exhausted choices');
                    data.onWait();
                }
                return state();
            },
            sendUseItemOnItem: async (a: number, b: number) => {
                const head = kit[b]!;
                if (kit[a] !== 466 || head < 480 || head > 490) throw new Error('Wrong pickaxe components');
                kit.splice(Math.max(a, b), 1);
                kit.splice(Math.min(a, b), 1);
                kit.push(ids[(head - 480) / 2]!);
                return ok;
            },
            sendUseItem: async (slot: number) => {
                kit.splice(slot, 1);
                if (data.reward) kit.push(data.reward);
                data.modalInterface = 6960;
                return ok;
            },
        },
        bot: {
            travelTo: async ({ x, z, level }: { x: number; z: number; level: number }) => move(x, z, level),
            attack: async (npc: typeof targets[number]) => {
                data.attacks++;
                npc.hp = 0;
                if (data.reward) drops.push({ id: data.reward, x: npc.x, z: npc.z });
                return ok;
            },
            openBank: async () => { data.bank = true; return ok; },
            closeBank: async () => { data.bank = false; return ok; },
            withdrawItem: async ({ id }: { id: number }, amount: number) => {
                if (amount !== 1 || !stock.get(id)) throw new Error('Unexpected withdrawal');
                kit.push(id); stock.set(id, stock.get(id)! - amount);
                return ok;
            },
            depositItem: async ({ slot }: { slot: number }) => {
                kit.splice(slot, 1);
                return ok;
            },
            unequipItem: async ({ id }: { id: number }) => { worn.splice(worn.indexOf(id), 1); kit.push(id); return ok; },
            useItemOnNpc: async ({ id, slot }: { id: number; slot: number }, npc: { id: number }) => {
                if (npc.id !== 594) throw new Error('Wrong repair NPC');
                const index = (id - 468) / 2;
                data.coins -= [0, 0, 17, 43, 107, 1100][index]! + Number(data.wrongPayment);
                kit.splice(slot, 1, ids[index]!);
                return ok;
            },
            openShop: async (npc: RegExp) => {
                shops.push(npc.source);
                data.open = !data.failShop;
                return ok;
            },
            closeShop: async () => { data.open = false; return ok; },
            buyFromShop: async ({ id, buyPrice }: { id: number; buyPrice: number }, quantity: number) => {
                if (!data.open || quantity !== 1 || data.coins < buyPrice) throw new Error('Invalid purchase');
                traded.push(id);
                if (!data.failTrade) {
                    if (!data.missingAfterPayment) kit.push(id);
                    data.coins -= buyPrice + Number(data.wrongPayment);
                }
                return ok;
            },
            pickupItem: async ({ id }: { id: number }) => {
                data.onPickup();
                if (!data.failPickup) kit.push(id);
                return ok;
            },
            closeInterface: async () => { data.modalInterface = -1; return ok; },
            interactLoc: async ({ id }: { id: number }) => { if (id === 4464) kit.push(1265); return ok; },
        },
    } as unknown as QuestContext;
    return { ctx, data, player, targets, kit, worn, stock, drops, rows, locs, npcs, travel, shops, traded };
}

// Use map locations and the walk grid independently of the resolver's route list.
// Destination map squares and fixed crawl arrivals are from hauntedmine_locs.rs2.
function mineRoom(f: ReturnType<typeof fixture>) {
    const { ctx, player } = f;
    const landings: Record<number, [number, number]> = {
        4965: [43, 71], 4966: [53, 150], 4967: [43, 70], 4968: [42, 70], 4969: [42, 70], 4970: [43, 71],
    };
    const crawls: Record<number, [number, number]> = {
        4921: [3429, 3233], 4914: [3405, 9631], 4915: [3409, 9623], 4922: [3428, 3225],
    };
    const crossings: number[] = [];
    const control = { crossings, before: (_n: number) => {}, landed: (_n: number) => {} };
    const walk = ctx.bot.travelTo.bind(ctx.bot);
    ctx.bot.travelTo = async (destination, options) => {
        if (!planRoute(player.worldX, player.worldZ, destination.x, destination.z, { arrive: 0, maxExpansions: 4096 }))
            throw new Error('Simulated walk between disconnected mine rooms');
        return walk(destination, options);
    };
    Object.assign(ctx.sdk, {
        scanNearbyLocs: async () => {
            control.before(crossings.length);
            const mx = player.worldX >> 6, mz = player.worldZ >> 6;
            const data = readFileSync(realpathSync(new URL('../../sdk', import.meta.url)) +
                '/../server/content/maps/m' + mx + '_' + mz + '.jm2', 'utf8').split('==== LOC ====')[1]!;
            return [...data.matchAll(/^0 (\d+) (\d+): (49\d+) 10\b/gm)].map(([, x, z, id]) => ({
                x: mx * 64 + Number(x), z: mz * 64 + Number(z), id: Number(id), level: 0,
                optionsWithIndex: [{ opIndex: 1 }],
            }));
        },
        sendInteractLoc: async (x: number, z: number, id: number, op: number) => {
            if (op !== 1 || Math.abs(player.worldX - x) + Math.abs(player.worldZ - z) !== 1)
                throw new Error('Wrong mine approach');
            const [a, b] = crawls[id] ?? landings[id]!;
            player.worldX = crawls[id] ? a : a * 64 + player.worldX % 64;
            player.worldZ = crawls[id] ? b : b * 64 + player.worldZ % 64;
            crossings.push(id);
            control.landed(crossings.length);
            return ok;
        },
        waitForCondition: async (check: () => boolean) => {
            if (!check()) throw new Error('Wrong landing');
            return ctx.sdk.getState();
        },
    });
    return control;
}

const shops: Record<string, [string, string]> = {
    bob: ['Bob', '3231,3203,0'], arhein: ['Arhein', '2803,3430,0'], drogo: ['Drogo dwarf', '3036,9846,0'],
    aemad: ['Aemad', '2613,3294,0'], kortan: ['Kortan', '2615,3292,0'], khazard: ['Shop keeper', '2641,3171,0'],
    bolkoy: ['Bolkoy', '2527,3161,1'], chadwell: ['Chadwell', '2464,3287,0'], jiminua: ['Jiminua', '2767,3122,0'],
    obli: ['Obli', '2824,2959,0'], taxfree: ['Noterazzo', '3025,3701,0'], nurmof: ['Nurmof', '2998,9844,0'],
};

for (const row of rows) for (const { id: source } of row.sources) {
    const id = row.itemId;
    const isTool = ids.some(tool => tool === id);
    const broken = id >= 468 && id <= 478;
    const tier = isTool ? ids.indexOf(id as Tool) : id === 466 ? 0 : (id - (broken ? 468 : 480)) / 2;
    const tool = ids[tier]!;
    const expected = isTool ? source : broken ? 'repair' : 'reattach';
    test('pickaxe supply i' + id + '-' + source + ' reaches an exact usable tool', async () => {
        const f = fixture();
        const opts = options(tool, expected, ...(isTool ? [] : ['bank']));
        f.data.coins = 1200;
        const start = (x: number, z: number) => Object.assign(f.player, { worldX: x, worldZ: z });
        if (!isTool && !broken) f.kit.push(id === 466 ? 480 : 466);
        if (source === 'pack') f.kit.push(id);
        else if (source === 'worn') f.worn.push(id);
        else if (source === 'bank') f.stock.set(id, 1);
        else if (source === 'reattach') f.kit.push(466, 480 + tier * 2);
        else if (source === 'repair') f.kit.push(468 + tier * 2);
        else if (source === 'lost-head') f.drops.push({ id, x: 2901, z: 3500 });
        else if (source.startsWith('spawn-')) {
            const [, x, z] = source.split('-').map(Number);
            if (z! < 4608 && z! > 4400) { start(2792, 4597); mineRoom(f); }
            f.drops.push({ id, x: x!, z: z! });
        } else if (shops[source]) {
            if (['jiminua', 'obli'].includes(source)) start(2824, 2959);
            if (source === 'taxfree') start(3025, 3701);
            f.rows.push({ id, buyPrice: 11, count: 1 });
        } else if (['dwarf', 'rock-crab', 'possessed'].includes(source)) {
            if (source === 'possessed') start(2792, 4597);
            f.data.reward = id;
            f.targets.push({ id: source === 'dwarf' ? 118 : source === 'rock-crab' ? 1267 : 1536,
                index: 933, hp: 50, x: source === 'possessed' ? 2792 : 8, z: source === 'possessed' ? 4597 : 10 });
        } else if (source === 'castle-wars') {
            start(2373, 3129);
            f.locs.push({ id: 4464 });
            f.data.next = () => { if (f.kit.includes(tool)) start(2441, 3090); };
        } else if (source === 'trail-reward') {
            opts.trailCasketId = id === 1269 ? 2714 : id === 1271 ? 2802 : 2724;
            f.kit.push(opts.trailCasketId);
            f.data.reward = id;
        } else throw new Error('Missing test for ' + source);
        const result = await ensureUsablePickaxe(f.ctx, opts);
        expect(result.itemId).toBe(tool);
        expect(result.source).toBe(expected);
        expect(result.tick).toBe(f.data.tick);
        expect([...f.kit, ...f.worn]).toEqual([tool]);
        if (shops[source]) {
            expect(f.travel).toEqual([shops[source]![1]]);
            expect(f.shops).toEqual(['^' + shops[source]![0] + '$']);
            expect(f.data.coins).toBe(1189);
            expect(f.data.open).toBe(false);
        }
        if (source.startsWith('spawn-')) {
            const [, x, z] = source.split('-');
            if (Number(z) < 4608 && Number(z) > 4400) {
                expect(f.travel.filter(t => t === [x, z, 0].join(','))).toHaveLength(1);
                expect(!!planRoute(f.player.worldX, f.player.worldZ, 2792, 4597, { arrive: 0 })).toBe(true);
            } else expect(f.travel).toEqual([[x, z, x === '3229' ? 2 : 0].join(',')]);
        }
        if (f.targets.length) expect(f.data.attacks).toBe(1);
        if (source === 'trail-reward') expect(f.data.modalInterface).toBe(-1);
        if (source === 'bank') expect(f.data.bank).toBe(false);
        if (isTool && (source === 'pack' || source === 'worn')) expect(f.travel).toHaveLength(0);
    });
}

test('all six alternatives share a single bank probe and only withdraw a currently usable tool', async () => {
    const f = fixture();
    f.stock.set(1265, 4);
    f.stock.set(1269, 3);
    f.stock.set(1275, 1);
    f.data.mining = 6;
    const result = await ensureUsablePickaxe(f.ctx, { bank: [3092, 3243] });
    expect([result.source, result.itemId]).toEqual(['bank', 1269]);
    expect(f.travel).toHaveLength(1);
    expect(f.kit).toEqual([1269]);
    expect([...f.stock.values()]).toEqual([4, 2, 1]);
    expect(f.shops).toHaveLength(0);
});

test('current Mining eligibility is checked even for a carried tool', async () => {
    const f = fixture();
    f.data.mining = 30;
    f.kit.push(1275);
    await expect(ensureUsablePickaxe(f.ctx, { itemId: 1275 })).rejects.toThrow(/Mining level/);
    f.kit.push(1273);
    expect((await ensureUsablePickaxe(f.ctx)).itemId).toBe(1273);
    expect(f.travel).toHaveLength(0);
});

test('a missing source, failed pickup and near miss switch to the next exact tile without a duplicate purchase', async () => {
    const f = fixture();
    f.drops.push({ id: 1265, x: 2963, z: 3217 }, { id: 1266, x: 2963, z: 3216 },
        { id: 1265, x: 3081, z: 3429 }, { id: 1265, x: 3009, z: 3342 });
    let tries = 0;
    f.data.onPickup = () => { f.data.failPickup = ++tries === 1; };
    const r = await ensureUsablePickaxe(f.ctx, { bank: [3092, 3243] });
    expect(r.source).toBe('spawn-3009-3342');
    expect(f.travel).toEqual(['3092,3243,0', '2963,3216,0', '3081,3429,0', '3009,3342,0']);
    expect(tries).toBe(2);
    expect(f.kit).toEqual([1265]);
    expect(f.shops).toHaveLength(0);
});

test('the wrong plane cannot satisfy a spawn and temporary contention is retried on fresh state', async () => {
    const f = fixture();
    f.data.wrongPlane = true;
    f.drops.push({ id: 1265, x: 3229, z: 3215 });
    f.data.onWait = () => { f.data.wrongPlane = false; };
    expect((await ensureUsablePickaxe(f.ctx, options(1265, 'spawn-3229-3215'))).source).toBe('spawn-3229-3215');
    expect(f.data.waits).toBe(1);
    expect(f.kit).toEqual([1265]);
});

test('banking clutter in a full pack preserves reserved items and takes one tool', async () => {
    const f = fixture();
    f.kit.push(...Array<number>(27).fill(51), 1583);
    f.stock.set(1265, 1);
    await ensureUsablePickaxe(f.ctx, { bank: [3092, 3243], keep: /^Item 1583$/i });
    expect(f.kit).toHaveLength(28);
    expect(f.kit.slice(-2)).toEqual([1583, 1265]);
    expect(f.data.bank).toBe(false);
});

test('repair uses the correct broken ID among equal names and pays only the observed shortfall', async () => {
    const f = fixture();
    f.kit.push(468, 478);
    f.data.coins = 1080;
    const targets: number[] = [];
    const opts = options(1275, 'repair');
    opts.fund = async total => { targets.push(total); f.data.coins = total; };
    expect((await ensureUsablePickaxe(f.ctx, opts)).source).toBe('repair');
    expect(targets).toEqual([1100]);
    expect(f.kit).toEqual([468, 1275]);
    expect(f.data.coins).toBe(0);
});

test('a missing component does not consume an incompatible head', async () => {
    const f = fixture();
    f.kit.push(466, 486);
    f.drops.push({ id: 1265, x: 2963, z: 3216 });
    const result = await ensureUsablePickaxe(f.ctx, options(1265, 'reattach', 'spawn-2963-3216'));
    expect(result.source).toBe('spawn-2963-3216');
    expect(f.kit).toEqual([466, 486, 1265]);
});

test('a shop with no row and then zero stock earns no coins until the live quote appears', async () => {
    const f = fixture();
    const opts = options(1265, 'bob');
    const targets: number[] = [];
    opts.fund = async total => {
        expect(f.data.open).toBe(false);
        targets.push(total);
        f.data.coins = total;
        if (targets.length === 1) f.rows[0]!.buyPrice = 15;
    };
    f.data.onWait = () => { f.rows[0] = { id: 1265, count: f.data.waits - 1, buyPrice: 3 }; };
    const result = await ensureUsablePickaxe(f.ctx, opts);
    expect(result.source).toBe('bob');
    expect(f.data.waits).toBe(2);
    expect(targets).toEqual([12, 15]);
    expect(f.traded).toEqual([1265]);
    expect(f.data.coins).toBe(0);
});

test('a second Khazard merchant can serve the same shop when the first is absent', async () => {
    const f = fixture();
    f.rows.push({ id: 1265, count: 1, buyPrice: 1 });
    f.data.coins = 1;
    f.data.onTravel = () => { f.data.failShop = f.travel.length === 1; };
    expect((await ensureUsablePickaxe(f.ctx, options(1265, 'khazard'))).source).toBe('khazard');
    expect(f.travel).toEqual(['2641,3171,0', '2655,3152,0']);
    expect(f.traded).toEqual([1265]);
});

test('a failed funding attempt is followed by a cheaper source, with no open interface', async () => {
    const f = fixture();
    f.data.coins = 1;
    const opts = options(1265, 'bob', 'arhein');
    opts.fund = async () => { throw new Error('Coin route unavailable'); };
    f.data.onTravel = () => { f.rows[0] = { id: 1265, count: 1, buyPrice: f.travel.length === 1 ? 3 : 1 }; };
    expect((await ensureUsablePickaxe(f.ctx, opts)).source).toBe('arhein');
    expect(f.data.open).toBe(false);
    expect(f.traded).toEqual([1265]);
});

test('inconsistent payment cannot silently certify a tool or trigger a second charge', async () => {
    const f = fixture();
    f.data.coins = 50;
    f.data.wrongPayment = true;
    f.rows.push({ id: 1265, count: 1, buyPrice: 3 });
    await expect(ensureUsablePickaxe(f.ctx, options(1265, 'bob', 'arhein'))).rejects.toThrow(/payment/);
    expect(f.traded).toEqual([1265]);
    expect(f.data.open).toBe(false);
    const g = fixture();
    g.data.coins = 50;
    g.data.wrongPayment = true;
    g.kit.push(472);
    await expect(ensureUsablePickaxe(g.ctx, options(1269, 'repair'))).rejects.toThrow(/payment/);
});

test('a no-effect purchase with a late delivery is reconciled before switching vendors', async () => {
    const f = fixture();
    f.data.coins = 3;
    f.data.failTrade = true;
    f.rows.push({ id: 1265, count: 1, buyPrice: 3 });
    f.data.next = () => { if (!f.kit.length) { f.data.coins -= 3; f.kit.push(1265); } };
    expect((await ensureUsablePickaxe(f.ctx, options(1265, 'bob', 'arhein'))).source).toBe('bob');
    expect(f.traded).toEqual([1265]);
    expect(f.data.coins).toBe(0);
});

test('revalidate an existing tool on every request, including a later complete loss', async () => {
    const f = fixture();
    f.kit.push(1265);
    expect((await ensureUsablePickaxe(f.ctx)).source).toBe('pack');
    f.kit.splice(0, 1);
    f.drops.push({ id: 1265, x: 2963, z: 3216 });
    expect((await ensureUsablePickaxe(f.ctx, options(1265, 'spawn-2963-3216'))).source).toBe('spawn-2963-3216');
});

test('never continue stale or dead work, including a fresh life between acquisition and confirmation', async () => {
    for (const invalidate of [(f: ReturnType<typeof fixture>) => { f.data.age = 11_000; },
        (f: ReturnType<typeof fixture>) => { f.player.isDead = true; },
        (f: ReturnType<typeof fixture>) => { f.player.lifeId++; }]) {
        const f = fixture();
        f.drops.push({ id: 1265, x: 2963, z: 3216 });
        f.data.onPickup = () => invalidate(f);
        await expect(ensureUsablePickaxe(f.ctx, options(1265, 'spawn-2963-3216', 'bob'))).rejects.toThrow(/same living player/);
        expect(f.shops).toHaveLength(0);
    }
});

test('unsafe or unrelated routes stay disabled without proof of eligibility', async () => {
    const f = fixture();
    f.npcs.length = 0;
    f.player.hp = 10;
    f.kit.push(2714);
    const opts = options(1265, 'dwarf', 'rock-crab', 'taxfree', 'castle-wars', 'jiminua', 'obli', 'spawn-2795-4579');
    await expect(ensureUsablePickaxe(f.ctx, opts)).rejects.toThrow(/No eligible/);
    await expect(ensureUsablePickaxe(f.ctx, options(1269, 'trail-reward'))).rejects.toThrow(/No eligible/);
    expect(f.kit).toEqual([2714]);
    expect(f.travel).toHaveLength(0);
});

test('an accepted task update interrupts recovery before the next source', async () => {
    const f = fixture();
    const opts = options(1265, 'spawn-2963-3216', 'bob');
    opts.checkpoint = async () => { throw new TaskUpdateAccepted(); };
    await expect(ensureUsablePickaxe(f.ctx, opts)).rejects.toBeInstanceOf(TaskUpdateAccepted);
    expect(f.shops).toHaveLength(0);
});

test('coins lost without a tool suspend acquisition before another charge', async () => {
    const f = fixture();
    f.data.coins = 15;
    f.data.missingAfterPayment = true;
    f.rows.push({ id: 1265, count: 2, buyPrice: 3 });
    await expect(ensureUsablePickaxe(f.ctx, options(1265, 'bob', 'arhein'))).rejects.toThrow(/without the tool/);
    expect(f.traded).toEqual([1265]);
    expect(f.data.coins).toBe(12);
    expect(f.kit).toHaveLength(0);
});

test('a static iron spawn beside a crab and a different-tier drop cannot receive kill credit', async () => {
    const f = fixture();
    f.targets.push({ id: 1267, index: 42, hp: 50, x: 2672, z: 3728 });
    f.drops.push({ id: 1267, x: 2672, z: 3728 });
    f.data.reward = 1265;
    f.data.onWait = () => {
        f.targets[0] = { id: 1265, index: 41, hp: 50, x: 2675, z: 3729 };
        f.data.reward = 1267;
    };
    expect((await ensureUsablePickaxe(f.ctx, options(1267, 'rock-crab'))).source).toBe('rock-crab');
    expect(f.data.waits).toBe(1);
    expect(f.data.attacks).toBe(2);
    expect(f.kit).toEqual([1267]);
});

test('an ineligible tier after a checkpoint causes a fresh plan before attempting trade', async () => {
    const f = fixture();
    const opts = options(1275, 'nurmof');
    opts.beforeTravel = async () => { f.data.mining = 40; };
    await expect(ensureUsablePickaxe(f.ctx, opts)).rejects.toThrow(/Mining level/);
    expect(f.shops).toHaveLength(0);
});

test('an unsuccessful casket roll does not certify a pick or consume another casket', async () => {
    const f = fixture();
    f.kit.push(2714, 2717);
    f.data.reward = 123;
    const opts = { ...options(1269, 'trail-reward'), trailCasketId: 2714 };
    await expect(ensureUsablePickaxe(f.ctx, opts)).rejects.toThrow(/No eligible/);
    expect(f.kit).toEqual([2717, 123]);
    expect(f.data.modalInterface).toBe(-1);
});

test('Bob reopens and verifies the quoted row after four separate west pile pickups', async () => {
    const f = fixture();
    const opts = options(1265, 'bob');
    f.rows.push({ id: 1265, count: 1, buyPrice: 11 });
    let next = 0, tick = 0;
    const picks: number[] = [];
    Object.assign(f.ctx.sdk, {
        getSkill: () => ({ level: 0 }), getNearbyNpcs: () => [],
        scanNearbyLocs: async () => [
            { x: 3237, z: 3458, level: 0, id: 882 }, { x: 3237, z: 9858, level: 0, id: 1755 },
            { x: 3230, z: 3504, level: 0, id: 1754 }, { x: 3230, z: 9904, level: 0, id: 1755 },
        ],
        scanGroundItems: async () => f.player.worldX === 3228 && tick >= next
            ? [{ id: 995, x: 3228, z: 3504, count: 3, distance: 1, reachable: true }] : [],
        waitForTicks: async (n: number) => {
            tick += n;
            if (tick > 350) throw new Error('Unexpected repeat');
        },
    });
    Object.assign(f.ctx.bot, {
        walkTo: async (x: number, z: number) => { Object.assign(f.player, { worldX: x, worldZ: z }); return ok; },
        interactLoc: async ({ id }: { id: number }) => { f.player.worldZ += id === 1755 ? -6400 : 6400; return ok; },
        pickupItem: async () => {
            expect(f.data.open).toBe(false);
            expect(tick).toBeGreaterThanOrEqual(next);
            picks.push(tick);
            f.data.coins += 3;
            next = tick + 100;
            return ok;
        },
    });
    expect((await ensureUsablePickaxe(f.ctx, opts)).source).toBe('bob');
    expect(f.shops).toEqual(['^Bob$', '^Bob$']);
    expect(picks).toEqual([0, 100, 200, 300]);
    expect(f.traded).toEqual([1265]);
    expect(f.data.coins).toBe(1);
});

test('an exact table pickup beside a blocked tile still needs the real tool gain', async () => {
    const f = fixture();
    f.drops.push({ id: 1265, x: 2963, z: 3216, reachable: false });
    f.data.onTravel = () => { f.player.worldZ = 3217; };
    f.data.failPickup = true;
    f.data.onWait = () => { f.data.failPickup = false; };
    const result = await ensureUsablePickaxe(f.ctx, options(1265, 'spawn-2963-3216'));
    expect(f.data.waits).toBe(1);
    expect(result.source).toBe('spawn-2963-3216');
    expect(f.kit).toEqual([1265]);
});

function localRogue() {
    const f = fixture(), opts = options(1265, 'bob');
    const plan = { attempts: 0, scans: 0, gain: 25, level: 32, offscreen: false, stun: false };
    const npc = { id: 187, index: 32, x: 3079, z: 3909, reachable: true, inCombat: false,
        hp: 17, distance: 1, optionsWithIndex: [{ text: 'Pickpocket', opIndex: 3 }] };
    Object.assign(f.player, { worldX: 3079, worldZ: 3909 });
    f.rows.push({ id: 1265, count: 1, buyPrice: 12 });
    Object.assign(f.ctx.sdk, {
        getSkill: () => ({ level: plan.level }),
        getNearbyNpcs: () => {
            plan.scans++;
            return f.data.tick === 5 || plan.offscreen ? [] : [npc];
        },
    });
    Object.assign(f.ctx.bot, {
        pickpocketNpc: async (target: typeof npc) => {
            expect(target.id).toBe(187);
            expect(f.travel).toEqual([]);
            expect(f.shops).toEqual([]);
            expect(f.data.tick).toBeGreaterThan(5);
            plan.attempts++;
            if (plan.stun && plan.attempts === 1) return { success: false, reason: 'stunned' };
            f.data.coins += plan.gain;
            f.kit.push(556, 1993, 1523, 1219);
            return { ...ok, xpGained: 36 };
        },
    });
    return { ...f, opts, plan, npc };
}

for (const amount of [25, 40]) {
    test('a local Rogue releases before Bob, pays ' + amount + ' coins and keeps secondary loot', async () => {
        const f = localRogue();
        f.plan.gain = amount;
        f.plan.stun = amount === 40;
        expect(await ensureUsablePickaxe(f.ctx, f.opts)).toMatchObject({ source: 'bob', itemId: 1265 });
        expect(f.plan.attempts).toBe(f.plan.stun ? 2 : 1);
        expect(f.travel).toEqual(['3231,3203,0']);
        expect(f.shops).toEqual(['^Bob$']);
        expect(f.data.coins).toBe(amount - 12);
        expect(f.kit).toEqual([556, 1993, 1523, 1219, 1265]);
    });
}

test('one local Rogue dispatch can pay after an early rejection without a second click', async () => {
    const f = localRogue();
    const state = f.ctx.sdk.getState.bind(f.ctx.sdk);
    let xp = 998458;
    Object.assign(f.ctx.sdk, {
        getState: () => {
            const s = state()!;
            return { ...s, skills: [...s.skills, { name: 'Thieving', level: 70, experience: xp }] };
        },
    });
    f.ctx.bot.pickpocketNpc = async () => {
        f.plan.attempts++;
        const rejected = ++f.data.tick;
        f.data.next = () => {
            expect(f.data.tick).toBe(rejected + 8);
            f.data.coins += 29;
            xp += 912;
            f.data.next = () => {};
        };
        return { success: false, reason: 'rejected', message: 'Early rejection' };
    };
    expect(await ensureUsablePickaxe(f.ctx, f.opts)).toMatchObject({ source: 'bob', itemId: 1265 });
    expect(f.plan.attempts).toBe(1);
    expect(f.data.coins).toBe(17);
    expect(f.traded).toEqual([1265]);
});

for (const fault of ['absent', 'too far', 'not Rogue', 'unreachable', 'level', 'hp', 'combat', 'blocked',
    'wrong floor', 'outside region', 'no loot room']) {
    test('no Rogue detour before the ordinary Bob visit with ' + fault, async () => {
        const f = localRogue();
        if (fault === 'absent') f.plan.offscreen = true;
        if (fault === 'too far') f.npc.x += 9;
        if (fault === 'not Rogue') f.npc.id = 9;
        if (fault === 'unreachable') f.npc.reachable = false;
        if (fault === 'level') f.plan.level = 31;
        if (fault === 'hp') f.player.hp = 4;
        if (fault === 'combat') f.player.combat.inCombat = true;
        if (fault === 'blocked') f.opts.unavailable = new Map<string, string>([...(f.opts.unavailable ?? []), ['i995-rogue','Blocked']]);
        if (fault === 'wrong floor') f.player.level = 1;
        if (fault === 'outside region') f.player.worldZ = f.npc.z = 3203;
        if (fault === 'no loot room') f.kit.push(...Array(23).fill(42));
        f.data.onTravel = () => { throw new TaskUpdateAccepted(); };
        await expect(ensureUsablePickaxe(f.ctx, f.opts)).rejects.toBeInstanceOf(TaskUpdateAccepted);
        expect(f.plan.attempts).toBe(0);
        expect(f.travel).toEqual(['3231,3203,0']);
        expect(f.data.coins).toBe(0);
    });
}

test('a usable or banked tool, a full reserve and a custom funder all precede local earning', async () => {
    for (const first of ['held', 'bank', 'balance', 'fund']) {
        const f = localRogue();
        if (first === 'held') f.kit.push(1265);
        if (first === 'bank') {
            f.opts.unavailable = disabled(1265, 'bank','bob');
            f.stock.set(1265,1);
        }
        if (first === 'balance') f.data.coins = 12;
        if (first === 'fund') f.opts.fund = async target => { f.data.coins = target; };
        const result = await ensureUsablePickaxe(f.ctx, f.opts);
        expect(result.source).toBe(first === 'held' ? 'pack' : first === 'bank' ? 'bank' : 'bob');
        expect(f.plan.attempts).toBe(0);
        expect(f.plan.scans).toBe(0);
    }
});

test('a changed life before Rogue release cancels the purchase', async () => {
    const f = localRogue();
    f.data.next = () => { f.player.lifeId++; };
    await expect(ensureUsablePickaxe(f.ctx, f.opts)).rejects.toThrow('same living player');
    expect(f.travel).toEqual([]);
    expect(f.plan.attempts).toBe(0);
});

test('a contested deep iron is rescanned in place and carried back over the reverse crossings', async () => {
    const f = fixture();
    Object.assign(f.player, { worldX: 2792, worldZ: 4597 });
    const { crossings } = mineRoom(f);
    const outward = [4966, 4921, 4915, 4965, 4969, 4967];
    f.data.onWait = () => {
        expect(crossings).toEqual(outward);
        expect([f.player.worldX, f.player.worldZ]).toEqual([2770, 4515]);
        f.drops.push({ id: 1267, x: 2770, z: 4515 });
    };
    const result = await ensureUsablePickaxe(f.ctx, options(1267, 'spawn-2770-4515'));
    expect(result.source).toBe('spawn-2770-4515');
    expect(f.data.waits).toBe(1);
    expect(crossings).toEqual([...outward, 4968, 4970, 4966, 4922, 4914, 4965]);
    expect(f.travel.filter(x => x === '2770,4515,0')).toHaveLength(2);
    expect([f.player.worldX, f.player.worldZ]).toEqual([2774, 4577]);
});

test('switch between mine branches without assuming a direct walk or an entrance start', async () => {
    const f = fixture();
    Object.assign(f.player, { worldX: 2801, worldZ: 4493 });
    const { crossings } = mineRoom(f);
    f.drops.push({ id: 1265, x: 2811, z: 4572 });
    const result = await ensureUsablePickaxe(f.ctx, options(1265, 'spawn-2811-4572'));
    expect(result.source).toBe('spawn-2811-4572');
    expect(crossings).toEqual([4968, 4970, 4966, 4921, 4915, 4965, 4966, 4922, 4914, 4965]);
});

for (const [fault, reason] of Object.entries({
    'wrong landing': /Wrong landing/, 'wrong approach': /Missing Haunted Mine approach/,
    'lost tool': /Lost pickaxe/, 'changed life': /same living player/,
})) {
    test('no mine receipt on the return trip after ' + fault, async () => {
        const f = fixture();
        Object.assign(f.player, { worldX: 2792, worldZ: 4597 });
        const sim = mineRoom(f);
        f.drops.push({ id: 1265, x: 2801, z: 4493 });
        sim.before = n => { if (n === 2 && fault === 'wrong approach') f.player.worldX++; };
        sim.landed = n => {
            if (n !== 3) return;
            if (fault === 'wrong landing') f.player.worldZ++;
            if (fault === 'changed life') f.player.lifeId++;
            if (fault === 'lost tool') f.kit.length = 0;
        };
        await expect(ensureUsablePickaxe(f.ctx, options(1265, 'spawn-2801-4493')))
            .rejects.toThrow(reason);
        expect(sim.crossings.length).toBeGreaterThanOrEqual(2);
        expect(f.data.waits).toBe(0);
    });
}

test('wake the entrance pickaxe without going through the reward doors', async () => {
    const f = fixture();
    Object.assign(f.player, { worldX: 2792, worldZ: 4597 });
    const dormant = { id: 1537, index: 830, hp: 50, x: 2792, z: 4597, optionsWithIndex: [{ opIndex: 1, text: 'Take' }] };
    f.targets.push({ ...dormant, x: 2770, z: 4591, index: 10 }, dormant);
    f.data.reward = 1267;
    const attempts: number[][] = [];
    f.ctx.sdk.sendInteractNpc = async (index, op) => {
        attempts.push([index, op ?? 0]);
        dormant.id = 1536;
        return ok;
    };
    expect((await ensureUsablePickaxe(f.ctx, options(1267, 'possessed'))).source).toBe('possessed');
    expect(attempts).toEqual([[830, 1]]);
    expect(f.travel).toEqual(['2792,4596,0']);
    expect(f.data.attacks).toBe(1);
});

test('stop after two failed routes to the same destination ending on the same tile', async () => {
    const f = fixture();
    Object.assign(f.player, { worldX: 2792, worldZ: 4597 });
    let tries = 0;
    f.ctx.bot.travelTo = async () => {
        tries++;
        Object.assign(f.player, { worldX: 2789, worldZ: 4594 });
        return { success: false, reason: 'no_path', message: 'Stuck at (2789, 4594)' };
    };
    await expect(ensureUsablePickaxe(f.ctx, options(1267, 'possessed'))).rejects.toThrow(/No reachable pickaxe source.*Stuck/);
    expect(tries).toBe(2);
    expect(f.data.waits).toBe(1);
});

test('one stalled route retries and a failed pickup does not retire the source', async () => {
    const f = fixture();
    const walk = f.ctx.bot.travelTo.bind(f.ctx.bot);
    let tries = 0;
    f.ctx.bot.travelTo = async (destination, options) => {
        if (++tries === 1) return { success: false, reason: 'no_path', message: 'No route' };
        if (tries === 3) f.drops.push({ id: 1265, x: 2963, z: 3216 });
        return walk(destination, options);
    };
    expect((await ensureUsablePickaxe(f.ctx, options(1265, 'spawn-2963-3216'))).itemId).toBe(1265);
    expect(tries).toBe(3);
});

test('an unreachable pickaxe route keeps alternative sources available', async () => {
    const f = fixture();
    const walk = f.ctx.bot.travelTo.bind(f.ctx.bot);
    let stops = 0;
    f.ctx.bot.travelTo = async (destination, options) => {
        if (destination.x === 2963) {
            stops++;
            return { success: false, reason: 'no_path', message: 'No route' };
        }
        f.drops.push({ id: 1265, x: 3081, z: 3429 });
        return walk(destination, options);
    };
    expect((await ensureUsablePickaxe(f.ctx, options(1265, 'spawn-2963-3216', 'spawn-3081-3429'))).source)
        .toBe('spawn-3081-3429');
    expect(stops).toBe(1);
});

for (const signal of ['dormant', 'stale', 'unrelated', 'kill'] as const) {
    test('distinguish a mine interruption from a fresh defeat: ' + signal, async () => {
        const f = fixture();
        Object.assign(f.player, { worldX: 2792, worldZ: 4597 });
        const target = { id: 1536, index: 830, hp: 14, x: 2792, z: 4597 };
        f.targets.push({ ...target });
        f.data.reward = 1267;
        // The active NPC vanishes and an item becomes visible on its tile.
        // Only a new kill on this index may justify that pickup without zero HP.
        f.data.next = () => {
            if (f.data.attacks !== 1 || f.data.waits) return;
            if (signal === 'dormant') f.targets[0] = { ...target, id: 1537 };
            else f.targets.length = 0;
        };
        const read = f.ctx.sdk.getState;
        Object.assign(f.ctx.sdk, { getState: () => ({
            ...read(),
            combatEvents: signal === 'dormant' || f.data.attacks !== 1 ? [] : [{
                tick: signal === 'stale' ? 1 : f.data.tick, type: 'kill', sourceType: 'player',
                targetType: 'npc', targetIndex: signal === 'unrelated' ? 831 : 830,
            }],
        }) });
        f.data.onWait = () => {
            expect(f.kit).not.toContain(1267);
            f.drops.length = 0;
            f.targets[0] = { ...target };
        };
        const result = await ensureUsablePickaxe(f.ctx, options(1267, 'possessed'));
        expect(result.source).toBe('possessed');
        expect(f.data.attacks).toBe(signal === 'kill' ? 1 : 2);
        expect(f.kit).toEqual([1267]);
    });
}

test('keep a live mine encounter through dormancy until the returning target reaches zero HP', async () => {
    const f = fixture();
    Object.assign(f.player, { worldX: 2792, worldZ: 4596 });
    const target = { id: 1536, index: 830, hp: 14, x: 2792, z: 4597 };
    f.targets.push({ ...target });
    let updates = 0;
    Object.assign(f.ctx.bot, { attack: async () => {
        f.data.attacks++;
        f.player.combat.inCombat = true;
        return ok;
    } });
    f.data.next = () => {
        if (!f.data.attacks) return;
        updates++;
        if (updates === 1) f.targets[0] = { ...target, id: 1537 };
        if (updates === 3) f.player.combat.inCombat = false;
        if (updates === 63) f.targets[0] = { ...target, hp: 0 };
        if (updates === 64) {
            f.targets.length = 0;
            f.drops.push({ id: 1267, x: target.x, z: target.z });
        }
    };
    f.data.onWait = () => { throw new Error('abandoned an active encounter between hits'); };
    const result = await ensureUsablePickaxe(f.ctx, options(1267, 'possessed'));
    expect(result.source).toBe('possessed');
    expect(f.kit).toEqual([1267]);
    expect(f.data.attacks).toBe(1);
});
