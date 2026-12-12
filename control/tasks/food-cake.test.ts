import { expect, test } from 'bun:test';
import { cakeSources } from './food-cake';
import { remoteShopBlocker, returnForCake } from './food-remote';
import sites from './food-vessels.json';
import { ensureVessel } from './food-vessels';
import type { QuestContext } from './quests/shared';

const names: Record<number, string> = {
    30: 'Bucket of wax', 35: 'Excalibur', 995: 'Coins', 1887: 'Cake tin', 1889: 'Uncooked cake', 1891: 'Cake',
    1903: 'Burnt cake', 1925: 'Bucket', 1927: 'Bucket of milk', 1931: 'Pot', 1933: 'Pot of flour', 1944: 'Egg',
    1949: "Chef's hat", 2309: 'Bread', 379: 'Lobster',
};
const ingredients = [1887, 1933, 1944, 1927];
const keep = /^(?:Bucket|Excalibur)$/i;

function fixture(items: number[], bank: number[] = [], disabled: string[] = []) {
    const inventory = [...items];
    const player = { lifeId: 1, worldX: 3231, worldZ: 3197, hp: 30, level: 0, combat: { inCombat: false } };
    const setup = { coins: 90, debit: 10, stock: 1, wrongFloor: false, cooking: 40, hat: false, burn: false, loseEgg: false, die: false, noTin: false };
    const trips: string[] = [];
    const guild = { actions: [] as number[], reopen: 0, stall: 0, missing: 0 };
    const fault = { badLanding: false, hideOnce: false, restock: false, wrongDrop: false, noGain: false, dead: false, leak: false };
    const questJournal: Record<number, string> = {};
    const events: string[] = [];
    const nearbyNpcs: { id: number; name: string; optionsWithIndex: { text: string }[] }[] = [];
    const shops = new Map<string, number>();
    const spawns = new Map<string, number>();
    const slots = () => inventory.map((id, slot) => ({ id, slot, count: id === 995 ? setup.coins : 1, name: names[id] ?? 'Clutter' }));
    const find = (pattern: RegExp) => slots().find(s => pattern.test(s.name));
    const tile = () => [player.worldX, player.worldZ].join(',');
    const ok = { success: true };
    let tick = 1, open = false, choice = '', title = '';
    const remote = { gear:0, magic:31, land:true, pay:true };
    const state = () => ({
        inGame: true, player, tick, questJournal, inventory: slots(), nearbyNpcs,
        skills: [{name:'Magic',level:remote.magic}], equipment: remote.gear ? [{slot:3,id:remote.gear,count:1}] : [],
        dialog: {isOpen:!!choice}, shop: { isOpen: open, title, shopItems: [
            { id: shops.get(tile()), count: setup.stock, buyPrice: 10 },
            ...(questJournal[8576] === 'complete' ? [{id:3204,count:5,buyPrice:10}] : []),
        ] },
    });
    const move = (x: number, z: number, level = 0) => {
        trips.push([x,z,level].join(','));
        if (fault.badLanding && x === 3260) x++;
        Object.assign(player, { worldX: x, worldZ: z, level });
        return ok;
    };
    const ctx = {
        sdk: {
            findNearbyNpc: (pattern:RegExp) => nearbyNpcs.find(n => pattern.test(n.name)),
            getDialog: () => ({isOpen:!!choice, options:choice ? [{text:choice}]:[]}),
            async clickDialogByText(pattern:RegExp) {
                if (!choice || !pattern.test(choice)) throw new Error('Wrong shop option');
                choice='';
                events.push('shop-'+tile());
                open=true;
                return ok;
            },
            async sendClickComponent(component:number) {
                if (component!==1167 || remote.gear!==1381) throw new Error('Unprepared Lumbridge cast');
                if (remote.pay) for (const id of [557,563]) inventory.splice(inventory.indexOf(id),1);
                events.push('return');
                if (remote.land) move(3221,3218);
                return ok;
            },
            getState: state, getStateAge: () => 0, getInventory: slots, findInventoryItem: find,
            countInventoryItems: (p: RegExp) => slots().filter(item => p.test(item.name)).length,
            getSkill: () => ({ level: setup.cooking }), getEquipment: () => setup.hat ? [{ id: 1949, slot: 0 }] : [],
            isBankOpen: () => true, getBankItems: () => bank.map(id => ({ id, name: names[id], count: 1 })),
            async sendWalk(x: number, z: number) {
                if (!setup.hat || !['3143,3448', player.level ? '3141,3451' : '3143,3444'].includes([x,z].join(',')))
                    throw new Error('Invalid indoor walk');
                return move(x, z, player.level);
            },
            async sendInteractLoc(x: number, z: number, loc: number, op: number) {
                if (!setup.hat || op !== 1) throw new Error('Invalid guild interaction');
                if (loc === 2712 && x === 3143 && z === 3444 && !player.level && tick >= guild.reopen &&
                    ['3143,3443','3143,3444'].includes(tile())) {
                    guild.actions.push(loc);
                    guild.reopen = tick + 3;
                    return move(x, player.worldZ === 3443 ? 3444 : 3443);
                }
                if (tile() !== '3143,3448' || x !== 3144 || z !== 3447 + player.level ||
                    loc !== (player.level ? 1740 : 1738)) throw new Error('Wrong stairs');
                guild.actions.push(loc);
                if (guild.stall === loc) return ok;
                return move(3143, 3448, 1 - player.level);
            },
            async scanNearbyLocs() {
                if (tile() === '3143,3448') {
                    const id = player.level ? 1740 : 1738;
                    return [{ id: guild.missing === id ? 1747 : id, level: player.level, x: 3144, z: 3447 + player.level }];
                }
                if (['3143,3443','3143,3444'].includes(tile()))
                    return [{ id: tick >= guild.reopen ? 2712 : 1535, level: 0, x: 3143, z: 3444 }];
                return [{ id: 2728, x: player.worldX, z: player.worldZ, level: setup.wrongFloor ? 0 : player.level }, { name: 'Flour bin' }];
            },
            async scanGroundItems() {
                const table = tile() === '3221,9595' && spawns.has('3221,9596');
                const tin = tile() === '3141,3451' && player.level === 1;
                const id = spawns.get(tin ? '3141,3452' : table ? '3221,9596' : tile());
                if (fault.hideOnce && id) {
                    events.push('miss-' + id);
                    fault.hideOnce = false;
                    return [];
                }
                if (fault.dead) player.lifeId++;
                if (fault.wrongDrop && id) return [{ id, x: player.worldX + 1, z: player.worldZ },
                    { id: 1927, x: player.worldX, z: player.worldZ }];
                return id ? [{ id, name: names[id], x: player.worldX, z: tin ? 3452 : table ? 9596 : player.worldZ, reachable: true, distance: 0 }] : [];
            },
            async waitForTicks(n: number) {
                if (!open && fault.restock && setup.stock === 0 && events.some(e=>e.startsWith('shop-'))) {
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
            async talkTo(n:{id:number;name:string}) {
                if (n.id===1208) {
                    choice='Yes please. What are you selling?';
                    title="Quartermaster's Stores";
                } else if (n.id===1253 || n.id===1254) {
                    n.id=1254; n.name='Razmire Keelgan';
                    choice='Can I see the general store please?';
                    title='Razmire General Store.';
                } else throw new Error('Unrecognized dialogue merchant');
                return ok;
            },
            async unequipItem() { inventory.push(remote.gear); remote.gear=0; events.push('remove'); return ok; },
            async openShop() { events.push('shop-' + tile()); open = true; return ok; },
            async closeShop() { open = false; return ok; },
            async buyFromShop({ id }: { id: number }, n: number) {
                if (!open || n !== 1 || shops.get(tile()) !== id) throw new Error('Unexpected purchase');
                setup.coins -= n * setup.debit;
                inventory.push(id);
                events.push('buy-' + id);
                return ok;
            },
            async equipItem({ id, slot }: { id: number; slot: number }) {
                if (id===1381) { remote.gear=inventory.splice(slot,1)[0]!; events.push('staff'); return ok; }
                if (id !== 1949 || inventory[slot] !== id) throw new Error('Unexpected equip');
                events.push('wear-1949');
                if (!fault.noGain) { inventory.splice(slot, 1); setup.hat = true; }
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
    return { ctx, remote, trips, guild, fault, questJournal, inventory, events, setup, shops, spawns, player, nearbyNpcs, oven: oven!, mix: mix! };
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
    f.spawns.set('3226,3301', 1944);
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
    f.spawns.set('3226,3301', 1944);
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
    if (item===1931) disabled.push('cake-flour-razmire');
    const f = fixture([995, ...ingredients.filter(i => i !== (item === 1925 ? 1927 : 1933))], [], disabled);
    const site = sites.find(s => s.itemId === item && s.source === source);
    if (site) {
        const [x, z] = site.tile;
        const at = site.tile.join(',');
        Object.assign(f.player, {worldX: x, worldZ: z, level: site.level});
        if (site.quest) f.questJournal[site.quest] = 'complete';
        if (site.hat) f.setup.hat = true;
        if ('remote' in site && site.remote) {
            f.inventory.push(557,563);
            f.remote.gear=1381;
            if (site.npcId===1208) f.questJournal[8576]=source.endsWith('-2')?'complete':'in-progress';
            if (site.npcId===1253) f.questJournal[8969]='complete';
            if (site.npcId===516) f.questJournal[7376]='complete';
            if (site.npcId===1436) { f.questJournal[11132]='complete'; f.remote.gear=4031; f.inventory.push(1381); }
        }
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
        if (site.npcId===1436) expected.push('remove','staff');
        if ('remote' in site && site.remote) expected.push('return');
        if (site.itemId!==1933) expected.push(site.itemId===1925 ? 'milk' : 'mill');
        expect(f.events).toEqual([...expected,'mix','bake']);
        expect(f.inventory).toEqual([995,...(site.npcId===1436 ? [4031] : []),1931,1891,1925,1887]);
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

const eggTiles = [[3226,3301],[3229,3299],[2851,3372],[2852,3369],[2853,3370],[3016,3295],[3017,3295],[3221,9596]] as const;
const eggKeys = eggTiles.map(([x,z]) => x===3226 ? 'cake-egg' : 'cake-egg-spawn-' + x + '-' + z);
function ingredientFixture(item: number, provider: string) {
    const all = ['cake-bank',...eggKeys,'cake-egg-rellekka','cake-milk','cake-milk-heck','cake-milk-hudo',
        'cake-milk-spawn-2685-3683'];
    return fixture([995,...ingredients.filter(i => i!==item)],[],all.filter(id => id!==provider));
}
for (const [x,z] of [...eggTiles,[2685,3683] as const]) {
    const item = x === 2685 ? 1927 : 1944;
    const provider = item===1927 ? 'cake-milk-spawn-2685-3683' : x===3226 ? 'cake-egg' : 'cake-egg-spawn-' + x + '-' + z;
    test(provider + ' retries an absent spawn, then mixes and bakes once', async () => {
        const f = ingredientFixture(item,provider);
        Object.assign(f.player,{worldX:x,worldZ:z===9596?z-1:z});
        f.questJournal[7367]='complete';
        f.fault.hideOnce = true;
        f.spawns.set([x,z].join(','),item);
        await f.mix.work();
        expect(f.events).toEqual(['miss-'+item,'pickup-'+item,'mix','bake']);
        if (x>=2851 && x<=2853) expect(f.trips).toContain('3048,3234,0');
        if (z===9596) expect(f.trips).toContain('3260,3171,0');
        expect(f.inventory).toEqual([995,1931,1891,1925,1887]);
    });
}

test('an adjacent egg, wrong landing, missing access, lost life or pickup without a gain cannot reach the mix', async () => {
    for (const fault of ['adjacent','landing','quest','life','missing']) {
        const f = ingredientFixture(1944,'cake-egg-spawn-3221-9596');
        Object.assign(f.player,{worldX:3221,worldZ:9595});
        if (fault!=='quest') f.questJournal[7367]='complete';
        f.spawns.set('3221,9596',1944);
        f.fault.dead = fault==='life';
        f.fault.wrongDrop = fault==='adjacent';
        f.fault.noGain = fault==='missing';
        f.fault.badLanding = fault==='landing';
        await expect(f.mix.work()).rejects.toThrow();
        expect(f.events).not.toContain('mix');
        if (fault==='adjacent' || fault==='quest') expect(f.events).not.toContain('pickup-1944');
    }
});

test('Sigmund sells exactly one egg to an eligible customer before baking', async () => {
    for (const problem of ['none','quest','cash','debit','seller','stock','floor']) {
        const f = ingredientFixture(1944,'cake-egg-rellekka');
        f.questJournal[10115] = problem==='quest' ? 'in-progress' : 'complete';
        Object.assign(f.player,{worldX:2641,worldZ:3680,level:problem==='floor'?1:0});
        f.nearbyNpcs.push({id:problem==='seller'?1315:1282,name:'Sigmund The Merchant',optionsWithIndex:[{text:'Trade'}]});
        f.shops.set('2641,3680',1944);
        f.setup.stock = problem==='stock'?0:10;
        if (problem==='cash') f.setup.coins = 9;
        if (problem==='debit') f.setup.debit = 0;
        if (problem==='none') {
            await f.mix.work();
            expect(f.events).toEqual(['shop-2641,3680','buy-1944','mix','bake']);
            expect(f.setup.coins).toBe(80);
        } else {
            await expect(f.mix.work()).rejects.toThrow();
            expect(f.events).not.toContain('mix');
        }
    }
});

for (const source of ['pack', 'bank', 'shop']) {
    test('chef hat from ' + source + ' reaches the guild tin and final cake', async () => {
        const f = fixture([1933, 1927, 1944, ...(source === 'pack' ? [1949] : source === 'shop' ? [995] : [])],
            source === 'bank' ? [1949] : [], ['tin-arhein', 'tin-frenita']);
        if (source === 'shop') {
            f.nearbyNpcs.push({ id: 554, name: 'Fancy dress shop owner', optionsWithIndex: [{ text: 'Trade' }] });
            f.shops.set('3281,3398', 1949);
        }
        f.spawns.set('3141,3452', 1887);
        await f.mix.work();
        expect(f.events).toEqual([...(source === 'bank' ? ['withdraw-1949'] :
            source === 'shop' ? ['shop-3281,3398','buy-1949'] : []), 'wear-1949','pickup-1887','mix','bake']);
        expect(f.player.level).toBe(0);
        expect(f.setup.hat).toBe(true);
        expect(f.inventory).not.toContain(1949);
        expect(f.inventory).toContain(1891);
    });
}

test('guild pickup bypasses the indoor door planner and waits for chefdoor to reset', async () => {
    const f = fixture([1933, 1927, 1944, 1949], [], ['cake-bank', 'tin-arhein', 'tin-frenita']);
    Object.assign(f.player, { worldX: 3143, worldZ: 3443 });
    f.spawns.set('3141,3452', 1887);
    const travel = f.ctx.bot.travelTo.bind(f.ctx.bot);
    f.ctx.bot.travelTo = async (...args) => {
        if (f.guild.actions.length && f.guild.actions.length < 4) throw new Error('Reopened entrance');
        return travel(...args);
    };
    await f.mix.work();
    expect(f.guild.actions).toEqual([2712, 1738, 1740, 2712]);
    expect(f.trips.slice(0, 9)).toEqual(['3143,3443,0', '3143,3444,0', '3143,3448,0', '3143,3448,1',
        '3141,3451,1', '3143,3448,1', '3143,3448,0', '3143,3444,0', '3143,3443,0']);
    expect(f.events).toEqual(['wear-1949', 'pickup-1887', 'mix', 'bake']);
});

for (const fault of ['missing', 'stall'] as const) {
    for (const id of [1738, 1740]) {
        test('guild stair ' + id + ' ' + fault + ' cannot count as a crossing', async () => {
            const f = fixture([1933, 1927, 1944, 1949], [], ['cake-bank', 'tin-arhein', 'tin-frenita']);
            f.guild[fault] = id;
            f.spawns.set('3141,3452', 1887);
            await expect(f.mix.work()).rejects.toThrow();
            expect(f.guild.actions).toEqual([2712, ...(id === 1740 ? [1738] : []),
                ...(fault === 'stall' ? [id] : []), ...(id === 1738 ? [2712] : [])]);
            expect(f.player.level).toBe(id === 1738 ? 0 : 1);
            expect(f.inventory.includes(1887)).toBe(id === 1740);
            expect(f.events).not.toContain('mix');
        });
    }
}

test('an acknowledged equip without a worn hat cannot open the guild door', async () => {
    const f = fixture([1933, 1927, 1944, 1949]);
    f.fault.noGain = true;
    await expect(f.mix.work()).rejects.toThrow('Cake tin');
    expect(f.events).toEqual(['wear-1949']);
    expect(f.inventory).toContain(1949);
});

for (const [id, name, x, z] of [[100, 'Goblin', 3246, 3246], [708, 'Imp', 2630, 3210],
    [183, 'Pirate', 2796, 3165]] as const) {
    test('guild hat from ' + name + ' survives a credited miss, pickup and return', async () => {
        const f = fixture([1933, 1927, 1944, ...(id === 183 ? [995] : [])], [],
            ['cake-bank','tin-arhein','tin-frenita','chef-bank','chef-varrock']);
        Object.assign(f.player, { worldX: x, worldZ: z, hp: 99 });
        f.setup.coins = 30;
        f.spawns.set('3141,3452', 1887);
        const { sdk, bot } = f.ctx;
        const read = sdk.getState.bind(sdk), move = bot.travelTo.bind(bot);
        const scan = sdk.scanGroundItems.bind(sdk), pickup = bot.pickupItem.bind(bot);
        let attempts = 0, dropped = false;
        const listeners = new Set<(s: object) => void>(), gameMessages: object[] = [];
        const state = () => ({ ...read(), gameMessages: [...gameMessages], nearbyNpcs: [{
            id, name, index: 40 + attempts, hp: 10, reachable: true, x, z, distance: 1,
            optionsWithIndex: [{ text: 'Attack', opIndex: 2 }],
        }] });
        Object.assign(sdk, {
            getState: state, getPrayerState: () => undefined,
            onStateUpdate: (fn: (s: object) => void) => { listeners.add(fn); return () => listeners.delete(fn); },
            scanGroundItems: async (radius: number) => dropped ? [{ id: 1949, x, z, reachable: true }] : scan(radius),
        });
        Object.assign(bot, {
            async attack() {
                const npcIndex = 40 + attempts++;
                await sdk.waitForTicks(1);
                const tick = state().tick!;
                gameMessages.push({ tick, type: 0, sender: '', text: '[rs-sdk-combat-v1]' +
                    JSON.stringify([1, tick, 'kill', 'npc', npcIndex, id, name, x, z, 0, 4]) });
                listeners.forEach(fn => fn(state()));
                dropped = attempts === 2;
            },
            async pickupItem(item: Parameters<typeof pickup>[0]) { dropped = false; return pickup(item); },
            async travelTo(dest: Parameters<typeof move>[0]) {
                if (dest.x === 2683 && dest.z === 3271) f.setup.coins -= 30;
                return move(dest);
            },
        });
        await f.mix.work();
        expect(attempts).toBe(2);
        expect(f.events).toEqual(['pickup-1949','wear-1949','pickup-1887','mix','bake']);
        expect(f.setup.coins).toBe(id === 183 ? 0 : 30);
        expect(f.inventory).toContain(1891);
    });
}

test('guild supply preserves occupied hat slots and ignores a different tin tile', async () => {
    const f = fixture([1933, 1927, 1944, 1949]);
    const equipped = f.ctx.sdk.getEquipment;
    Object.assign(f.ctx.sdk, { getEquipment: () => [{ slot: 0, id: 1165 }] });
    await expect(f.mix.work()).rejects.toThrow('Cake tin');
    expect(f.events).toEqual([]);
    f.ctx.sdk.getEquipment = equipped;
    f.fault.wrongDrop = true;
    f.spawns.set('3141,3452', 1887);
    await expect(f.mix.work()).rejects.toThrow('Cake tin');
    expect(f.player.level).toBe(0);
    expect(f.events).toEqual(['wear-1949']);
});

test('remote stores require access, an eligible local NPC and the equipped return kit', () => {
    for (const site of sites.filter(s=>'remote' in s && s.remote)) {
        const f=isolate(site.itemId,site.source);
        expect(remoteShopBlocker(f.ctx,site)).toBeUndefined();
        f.remote.magic=30;
        expect(remoteShopBlocker(f.ctx,site)).toBeTruthy();
        f.remote.magic=31;
        f.remote.gear=0;
        expect(remoteShopBlocker(f.ctx,site)).toBeTruthy();
        f.remote.gear=site.npcId===1436?4031:1381;
        for (const q of Object.keys(f.questJournal)) {
            f.questJournal[+q]='not-started';
            expect(remoteShopBlocker(f.ctx,site)).toBeTruthy();
        }
        f.nearbyNpcs.length=0;
        expect(remoteShopBlocker(f.ctx,site)).toBeTruthy();
    }
});
test('reject an acknowledged return without both a landing and an exact rune debit',async () => {
    for (const k of ['land','pay'] as const) {
        const f=isolate(1931,'karamja');
        f.inventory.push(1931);
        f.remote[k]=false;
        await expect(returnForCake(f.ctx,1931)).rejects.toThrow('return not confirmed');
    }
});
