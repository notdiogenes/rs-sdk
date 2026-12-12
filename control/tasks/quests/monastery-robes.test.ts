import { expect, test } from 'bun:test';
import { equipHolySymbol } from '../holy-symbol';
import { equipMonasteryRobes } from '../monastery-robes';
import type { QuestContext } from './shared';

const ok = { success: true, message: 'ok' };
const row = (id: number, slot: number) => ({ id, slot, count: 1, name: "Monk's robe" });
const ask = 'How do I get further into the monastery?';
const join = 'Well can I join your order?';
const heal = "Can you heal me? I'm injured.";
const help = 'What can you do to help a bold adventurer like myself?';
const bless = 'Yes please.';

function fixture() {
    const player = { worldX: 2837, worldZ: 3517, level: 0, lifeId: 2, hp: 55, maxHp: 70, isDead: false, combat: { inCombat: false } };
    const pack = [1265, 2149, ...Array<number>(8).fill(379)];
    const equipment: ReturnType<typeof row>[] = [];
    const bank: number[] = [], took: number[] = [], picked: number[] = [], ladders: number[] = [], choices: string[] = [];
    const purchases: number[][] = [], shopVisits: number[] = [];
    const data = { tick: 3, open: false, visits: 0, scans: 0, age: 0, journal: 'in-progress', prayer: 43,
        member: false, options: [] as string[], skip: 0, lost: false, missing: 0, badEquip: false,
        coins: 0, shop: 0, restock: 0, hideAemad: false, fail: '', silverPrice: 200,
        strings: 0, blessings: 0, hideJered: 0, pockets: 0,
        scan: () => {}, bankFault: false, change: () => {} };
    const dialog = () => ({ isOpen: !!data.options.length, options: data.options.map(text => ({ text })) });
    const inventory = () => [...pack.map(row), ...(data.coins ? [{ ...row(995,pack.length), count: data.coins }] : [])];
    const vendors = [{ id: 569, name: 'Silver merchant' }, { id: 590, name: 'Aemad' }, { id: 591, name: 'Kortan' }];
    const nearby = () => vendors.filter(v => v.id !== 590 || !data.hideAemad)
        .map(v => ({ ...v, optionsWithIndex: [{text:'Trade', opIndex:3}] }));
    const state = () => ({ inGame: true, player: { ...player }, tick: data.tick, inventory: inventory(),
        shop: { isOpen: !!data.shop, shopItems: data.shop === 569
            ? [{ id: 1714, buyPrice: data.silverPrice, count: data.tick < data.restock ? 0 : 2 }]
            : [{ id: 1759, buyPrice: 2, count: 30 }] }, nearbyNpcs: nearby(),
        equipment: [...equipment], dialog: dialog(), modalInterface: -1, questJournal: { 7363: data.journal },
        questPoints: 55, prayers: { prayerLevel: data.prayer, prayerPoints: data.prayer, activePrayers: [] } });
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => data.age, isBankOpen: () => data.open,
            getBankItems: () => bank.map(row), getDialog: dialog, getInventory: inventory,
            getSkill: () => ({level:1}), getNearbyNpcs: () => [
                { id: 1, index: 12, distance: 1, optionsWithIndex: [{text:'Pickpocket', opIndex:3}] }],
            waitForTicks: async (n: number) => {
                data.tick += n;
                if (data.tick > 300) throw new Error('Unexpected additional observations.');
            },
            findNearbyNpc: (target: RegExp) => target.test('Abbot Langley') ? { id: 801, name: 'Abbot Langley', index: 10 }
                : data.hideJered-- > 0 ? undefined : { id: 802, name: 'Brother Jered', index: 11 },
            clickDialogByText: async (re: RegExp) => {
                const choice = data.options.find(text => re.test(text));
                if (!choice) throw new Error('Wrong choice');
                choices.push(choice);
                data.options = choice === ask ? [join, 'Oh, sorry.'] : [];
                if (choice === join) data.member = true;
                if (choice === heal) player.hp = Math.min(player.hp + 12, player.maxHp);
                if (choice === help) data.options = [bless, 'No thank you.'];
                if (choice === bless) {
                    expect([player.level, pack.includes(1716)]).toEqual([1,true]);
                    data.blessings++;
                    if (data.fail !== 'free-blessing') pack.splice(pack.indexOf(1716),1);
                    if (data.fail !== 'lost-blessing') pack.push(1718);
                }
                return ok;
            },
            sendUseItemOnItem: async (ball: number, star: number) => {
                expect([pack[ball], pack[star]]).toEqual([1759,1714]);
                data.strings++;
                if (data.fail === 'miss' && data.strings === 1) return ok;
                pack.splice(pack.indexOf(1759),1);
                if (data.fail !== 'partial') pack.splice(pack.indexOf(1714),1);
                pack.push(1716);
                return { success:false, message:'lost acknowledgement' };
            },
            scanNearbyLocs: async () => [{ x: 3057, z: 3483, level: player.level, id: player.level ? 1746 : 2641,
                reachable: true, optionsWithIndex: [{ opIndex: 1, text: player.level ? 'Climb-down' : 'Climb-up' }] }],
            sendInteractLoc: async (x: number, z: number, id: number, option: number) => {
                expect([x,z,option,player.worldX,player.worldZ]).toEqual([3057,3483,1,3057,3484]);
                expect(data.member).toBe(true);
                ladders.push(id);
                if (ladders.length > data.skip) player.level = 1 - player.level;
                return ok;
            },
            scanGroundItems: async () => {
                data.scans++;
                data.scan();
                const wrong = [{ id: 544, x: 3059, z: 3488, count: 1 }, { id: 542, x: 3057, z: 3488, count: 1 }];
                if (data.scans <= data.missing) return wrong;
                return [...wrong, { id: 544, x: 3059, z: 3487, count: 1 }, { id: 542, x: 3059, z: 3488, count: 1 }];
            },
        },
        bot: {
            openBank: async () => { data.visits++; data.open = true; return ok; },
            closeBank: async () => { data.open = false; return ok; },
            openShop: async ({ id }: { id: number }) => {
                expect(data.open).toBe(false);
                shopVisits.push(id);
                data.shop = id;
                return ok;
            },
            closeShop: async () => { data.shop = 0; return ok; },
            pickpocketNpc: async () => {
                expect([data.shop, data.open]).toEqual([0,false]);
                data.coins += 3;
                data.pockets++;
                return ok;
            },
            buyFromShop: async ({ id, buyPrice }: { id: number; buyPrice: number }, qty: number) => {
                expect([qty, data.coins >= buyPrice, inventory().length < 28]).toEqual([1,true,true]);
                purchases.push([data.shop, id, buyPrice]);
                data.coins -= buyPrice + Number(data.fail === 'debit');
                if (data.fail !== 'no-gain') pack.push(id);
                return ok;
            },
            withdrawItem: async ({ id }: { id: number }, qty: number) => {
                expect([qty, data.open, bank.includes(id), pack.length < 28]).toEqual([1, true, true, true]);
                took.push(id);
                if (!data.bankFault) bank.splice(bank.indexOf(id), 1);
                pack.push(id);
                return ok;
            },
            equipItem: async ({ id, slot }: { id: number; slot: number }) => {
                expect(data.open).toBe(false);
                expect(pack[slot]).toBe(id);
                pack.splice(slot, 1);
                equipment.push(row(id, data.badEquip ? 5 : id === 1718 ? 2 : id === 544 ? 4 : 7));
                data.change();
                return ok;
            },
            travelTo: async ({ x,z }: { x: number; z: number }) => {
                expect(player.level).toBe(0);
                Object.assign(player, { worldX: x, worldZ: z });
                return ok;
            },
            walkTo: async (x: number, z: number) => {
                Object.assign(player, { worldX: x, worldZ: z });
                return ok;
            },
            talkTo: async ({id}: {id: number}) => {
                data.options = id === 802 ? [help, 'Praise be to Saradomin!'] : data.member ? [heal] : [heal, ask];
                return ok;
            },
            pickupItem: async ({ x, z, id }: { x: number; z: number; id: number }) => {
                expect([player.level,player.worldX,player.worldZ,x,z]).toEqual([1,3058,id === 544 ? 3487 : 3488,3059,player.worldZ]);
                picked.push(id);
                if (data.lost) { data.lost = false; return { success: false, message: 'taken' }; }
                pack.push(id);
                return { success: false, message: 'lost acknowledgement' };
            },
        },
    } as unknown as QuestContext;
    return { ctx, data, equipment, player, pack, bank, took, picked, choices, ladders, purchases, shopVisits };
}

test('empty bank visits the order, heals, retries a missed climb and takes the two exact contested spawns', async () => {
    const f = fixture();
    const original = [...f.pack];
    Object.assign(f.data, { skip: 1, missing: 21, lost: true });
    expect(await equipMonasteryRobes(f.ctx, 7363)).toEqual([
        { id: 544, slot: 4, source: 'monastery' }, { id: 542, slot: 7, source: 'monastery' },
    ]);
    expect(f.choices).toEqual([ask, join, heal]);
    expect(f.player).toMatchObject({ level: 0, worldX: 3057, worldZ: 3484, hp: 67 });
    expect(f.ladders).toEqual([2641,2641,1746]);
    expect(f.picked).toEqual([544,544,542]);
    expect(f.equipment).toEqual([row(544,4),row(542,7)]);
    expect(f.data.visits).toBe(1);
    expect(f.pack).toEqual(original);
});

test('worn, carried and banked robes are preferred before any visit, with one slot sufficient for both', async () => {
    const ready = fixture();
    ready.equipment.push(row(544, 4));
    ready.pack.push(542);
    expect((await equipMonasteryRobes(ready.ctx)).map(i => i.source)).toEqual(['worn','pack']);
    expect(ready.data.visits).toBe(0);
    const f = fixture();
    f.bank.push(542,544);
    while (f.pack.length < 27) f.pack.push(1925);
    expect((await equipMonasteryRobes(f.ctx)).map(i => i.source)).toEqual(['bank','bank']);
    expect(f.took).toEqual([544,542]);
    expect(f.bank).toEqual([]);
    expect(f.pack).toHaveLength(27);
    expect(f.ladders).toEqual([]);
    expect(f.equipment).toEqual([row(544,4),row(542,7)]);
});

test('returning member fills only the part absent from the bank', async () => {
    const f = fixture();
    f.data.member = true;
    f.bank.push(542);
    expect((await equipMonasteryRobes(f.ctx)).map(i => i.source)).toEqual(['monastery','bank']);
    expect(f.took).toEqual([542]);
    expect(f.picked).toEqual([544]);
    expect(f.choices).not.toContain(join);
    expect(f.player.level).toBe(0);
});

test('an unavailable bank falls back to the table, retaining existing arm equipment', async () => {
    const f = fixture();
    f.equipment.push(row(100, 6));
    f.ctx.bot.openBank = async () => { f.data.visits++; return { success: false, message: 'bank unavailable' }; };
    expect(await equipMonasteryRobes(f.ctx, 7363)).toEqual([{ id: 542, slot: 7, source: 'monastery' }]);
    expect(f.data.visits).toBeGreaterThan(1);
    expect(f.picked).toEqual([542]);
    expect(f.equipment).toEqual([row(100, 6), row(542, 7)]);
});

test('occupied slots, a full pack or insufficient Prayer never authorize a clothing swap or climbing', async () => {
    for (const fault of ['occupied', 'full', 'untrained']) {
        const f = fixture();
        if (fault === 'occupied') f.equipment.push(row(1125,4),row(1077,7));
        if (fault === 'full') while (f.pack.length < 28) f.pack.push(1925);
        if (fault === 'untrained') f.data.prayer = 30;
        const before = [...f.equipment];
        expect(await equipMonasteryRobes(f.ctx)).toEqual([]);
        expect(f.equipment).toEqual(before);
        expect(f.ladders).toHaveLength(0);
        expect(f.took).toHaveLength(0);
    }
});

test('refuse false bank or equip receipts, lost quest items, changed life and stale pickups', async () => {
    for (const fault of ['bank', 'slot', 'life', 'journal', 'protected', 'stale', 'ladder', 'occupied', 'full']) {
        const f = fixture();
        if (fault === 'bank') { f.bank.push(544); f.data.bankFault = true; }
        if (fault === 'slot') f.data.badEquip = true;
        if (fault === 'life') f.data.change = () => f.player.lifeId++;
        if (fault === 'journal') f.data.change = () => f.data.journal = 'complete';
        if (fault === 'protected') f.data.change = () => f.pack.splice(f.pack.indexOf(2149), 1);
        if (fault === 'stale') f.data.scan = () => f.data.age = 2500;
        if (fault === 'ladder') f.data.skip = 9;
        if (fault === 'occupied') f.data.scan = () => f.equipment.push(row(1125,4));
        if (fault === 'full') f.data.scan = () => { while (f.pack.length < 28) f.pack.push(1925); };
        await expect(equipMonasteryRobes(f.ctx, 7363)).rejects.toThrow();
        expect(f.data.open).toBe(false);
        if (['bank', 'stale', 'ladder', 'occupied', 'full'].includes(fault)) expect(f.picked).toHaveLength(0);
        if (['life', 'journal', 'protected'].includes(fault)) expect(f.ladders).toEqual([2641]);
    }
});

test('a worn, carried or stored Holy symbol avoids buying or crafting any ingredients', async () => {
    for (const source of ['worn', 'pack', 'bank']) {
        const f = fixture();
        if (source === 'worn') f.equipment.push(row(1718, 2));
        if (source === 'pack') f.pack.push(1718);
        f.bank.push(1718, 1716, 1714, 1759);
        expect(await equipHolySymbol(f.ctx, 7363)).toEqual({itemId:1718, slot:2, source});
        expect(f.took).toEqual(source === 'bank' ? [1718] : []);
        expect(f.data.visits).toBe(Number(source === 'bank'));
        expect(f.equipment).toEqual([row(1718, 2)]);
        expect(f.shopVisits).toEqual([]);
        expect(f.ladders).toEqual([]);
    }
});

test('empty bank earns live prices, waits through restock, changes vendor and verifies both symbol exchanges', async () => {
    const f = fixture();
    const original = [...f.pack];
    f.equipment.push(row(544, 4), row(542, 7));
    Object.assign(f.data, { restock: 110, hideAemad: true, hideJered: 1, fail: 'miss' });
    expect(await equipHolySymbol(f.ctx, 7363)).toEqual({itemId:1718, slot:2, source:'brother-jered'});
    expect(f.data.pockets).toBe(68);
    expect(f.data.coins).toBe(2);
    expect(f.purchases).toEqual([[569,1714,200],[591,1759,2]]);
    expect(f.choices).toEqual([ask, join, heal, help, bless]);
    expect(f.data.strings).toBe(2);
    expect(f.data.blessings).toBe(1);
    expect(f.ladders).toEqual([2641,1746]);
    expect(f.player.level).toBe(0);
    expect(f.equipment).toEqual([row(544,4),row(542,7),row(1718,2)]);
    expect(f.pack).toEqual(original);
});

test('a stored unblessed symbol skips stringing, and a partial bank funds only the missing component', async () => {
    for (const id of [1716, 1714, 1759]) {
        const f = fixture();
        f.data.coins = 250;
        f.data.member = true;
        f.bank.push(id);
        expect((await equipHolySymbol(f.ctx, 7363))?.source).toBe('brother-jered');
        expect(f.took).toEqual([id]);
        expect(f.purchases).toEqual(id === 1716 ? [] : id === 1714 ? [[590,1759,2]] : [[569,1714,200]]);
        expect(f.data.strings).toBe(Number(id !== 1716));
        expect(f.choices).not.toContain(join);
        expect(f.equipment).toEqual([row(1718,2)]);
    }
});

test('preserve occupied slots, scarce room and coins when the symbol route is unavailable', async () => {
    for (const fault of ['neck', 'room', 'level', 'price']) {
        const f = fixture();
        if (fault === 'neck') f.equipment.push(row(1704,2));
        if (fault === 'room') while (f.pack.length < 26) f.pack.push(1925);
        if (fault === 'level') f.data.prayer = 30;
        if (fault === 'price') f.data.silverPrice = 999;
        const before = [...f.pack];
        expect(await equipHolySymbol(f.ctx, 7363)).toBeUndefined();
        expect(f.equipment).toEqual(fault === 'neck' ? [row(1704,2)] : []);
        expect(f.data.pockets).toBe(0);
        expect(f.purchases).toEqual([]);
        expect(f.ladders).toEqual([]);
        expect(f.pack).toEqual(before);
    }
});

test('do not repay or repeat a partly committed purchase, string, blessing or equip', async () => {
    for (const fail of ['no-gain', 'debit', 'partial', 'free-blessing', 'lost-blessing', 'equip', 'life']) {
        const f = fixture();
        Object.assign(f.data, { fail, coins: 250, badEquip: fail === 'equip' });
        if (fail === 'life') f.data.change = () => f.player.lifeId++;
        await expect(equipHolySymbol(f.ctx, 7363)).rejects.toThrow();
        expect(f.data.shop).toBe(0);
        expect(f.data.open).toBe(false);
        expect(f.data.strings).toBeLessThanOrEqual(1);
        expect(f.data.blessings).toBeLessThanOrEqual(1);
        expect(f.purchases).toHaveLength(['no-gain','debit'].includes(fail) ? 1 : 2);
    }
});
