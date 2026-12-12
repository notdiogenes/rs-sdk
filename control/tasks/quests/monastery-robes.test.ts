import { expect, test } from 'bun:test';
import { equipMonasteryRobes } from '../monastery-robes';
import type { QuestContext } from './shared';

const ok = { success: true, message: 'ok' };
const row = (id: number, slot: number) => ({ id, slot, count: 1, name: "Monk's robe" });
const ask = 'How do I get further into the monastery?';
const join = 'Well can I join your order?';
const heal = "Can you heal me? I'm injured.";

function fixture() {
    const player = { worldX: 2837, worldZ: 3517, level: 0, lifeId: 2, hp: 55, maxHp: 70, isDead: false };
    const pack = [1265, 2149, ...Array<number>(8).fill(379)];
    const equipment: ReturnType<typeof row>[] = [];
    const bank: number[] = [], took: number[] = [], picked: number[] = [], ladders: number[] = [], choices: string[] = [];
    const data = { tick: 3, open: false, visits: 0, scans: 0, age: 0, journal: 'in-progress', prayer: 43,
        member: false, options: [] as string[], skip: 0, lost: false, missing: 0, badEquip: false,
        scan: () => {}, bankFault: false, change: () => {} };
    const dialog = () => ({ isOpen: !!data.options.length, options: data.options.map(text => ({ text })) });
    const state = () => ({ inGame: true, player: { ...player }, tick: data.tick, inventory: pack.map(row),
        equipment: [...equipment], dialog: dialog(), modalInterface: -1, questJournal: { 7363: data.journal },
        questPoints: 55, prayers: { prayerLevel: data.prayer, prayerPoints: data.prayer, activePrayers: [] } });
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => data.age, isBankOpen: () => data.open,
            getBankItems: () => bank.map(row), getDialog: dialog,
            waitForTicks: async (n: number) => {
                data.tick += n;
                if (data.tick > 300) throw new Error('Unexpected additional observations.');
            },
            findNearbyNpc: () => ({ id: 801, name: 'Abbot Langley', index: 10 }),
            clickDialogByText: async (re: RegExp) => {
                const choice = data.options.find(text => re.test(text));
                if (!choice) throw new Error('Wrong choice');
                choices.push(choice);
                data.options = choice === ask ? [join, 'Oh, sorry.'] : [];
                if (choice === join) data.member = true;
                if (choice === heal) player.hp = Math.min(player.hp + 12, player.maxHp);
                return ok;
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
                equipment.push(row(id, data.badEquip ? 2 : id === 544 ? 4 : 7));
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
            talkTo: async () => { data.options = data.member ? [heal] : [heal, ask]; return ok; },
            pickupItem: async ({ x, z, id }: { x: number; z: number; id: number }) => {
                expect([player.level,player.worldX,player.worldZ,x,z]).toEqual([1,3058,id === 544 ? 3487 : 3488,3059,player.worldZ]);
                picked.push(id);
                if (data.lost) { data.lost = false; return { success: false, message: 'taken' }; }
                pack.push(id);
                return { success: false, message: 'lost acknowledgement' };
            },
        },
    } as unknown as QuestContext;
    return { ctx, data, equipment, player, pack, bank, took, picked, choices, ladders };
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
