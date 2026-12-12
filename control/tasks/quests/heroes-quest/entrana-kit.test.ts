import { expect, test } from 'bun:test';
import type { InventoryItem } from '../../../../sdk/types';
import type { QuestContext } from '../shared';
import { entranaRestricted, prepareEntranaKit } from './entrana-kit';

const row = (id: number, slot: number): InventoryItem => ({
    id, slot, count: 1, name: 'Duplicate name', optionsWithIndex: [],
});
const gloves = 1580, pick = 1265;
const full = (id: number) => Array<number>(28).fill(id);

function fixture(pack: number[] = [], worn: InventoryItem[] = [], bank: number[] = []) {
    const calls: string[] = [];
    const data = { open: false, tick: 1, fail: '', delayed: false, journal: 'in-progress',
        advance: () => {}, transferred: () => {} };
    const player = { lifeId: 1, isDead: false, hp: 60, worldX: 2837, worldZ: 3517, level: 0 };
    const ok = { success: true, message: 'ok' };
    const inventory = () => pack.map(row);
    const stock = () => [...new Set(bank)].map((id, slot) => ({
        ...row(id, slot), count: bank.filter(i => i === id).length,
    }));
    const ctx = {
        sdk: {
            getState: () => ({ tick: data.tick, inGame: true, player: { ...player },
                inventory: inventory(), equipment: [...worn], dialog: { isOpen: false },
                modalInterface: data.open ? 5292 : -1, modalOpen: data.open,
                questPoints: 55, questJournal: { 7363: data.journal } }),
            getStateAge: () => 0, isBankOpen: () => data.open, getBankItems: stock, getInventory: inventory,
            waitForTicks: async (n: number) => { data.tick += n; data.advance(); },
        },
        bot: {
            openBank: async () => { calls.push('open'); data.open = true; return ok; },
            closeBank: async () => { calls.push('close'); data.open = false; return ok; },
            depositItem: async (item: InventoryItem, count: number) => {
                if (!data.open || pack[item.slot] !== item.id) throw new Error('Wrong deposit');
                calls.push('deposit-' + item.id);
                const amount = count < 0 ? pack.filter(i => i === item.id).length : count;
                for (let i = 0; i < amount; i++) {
                    pack.splice(pack.indexOf(item.id), 1);
                    if (data.fail !== 'deposit') bank.push(item.id);
                }
                data.transferred();
                return ok;
            },
            withdrawItem: async (item: InventoryItem, count: number, options: { asNote: boolean }) => {
                if (!data.open || pack.length >= 28 || count !== 1 || options.asNote || item.id !== gloves)
                    throw new Error('Wrong withdrawal');
                calls.push('withdraw');
                if (data.fail !== 'withdraw') pack.push(...bank.splice(bank.indexOf(item.id), 1));
                return ok;
            },
            equipItem: async (item: InventoryItem) => {
                if (data.open || pack[item.slot] !== gloves) throw new Error('Wrong equip');
                calls.push('equip');
                const move = () => {
                    pack.splice(item.slot, 1);
                    const hand = worn.findIndex(i => i.slot === 9);
                    if (hand !== -1) pack.push(worn.splice(hand, 1)[0]!.id);
                    worn.push(row(gloves, 9));
                    data.advance = () => {};
                };
                if (data.delayed) data.advance = move;
                else if (data.fail !== 'equip') move();
                return ok;
            },
            unequipItem: async (item: InventoryItem) => {
                if (data.open || pack.length >= 28) throw new Error('Unsafe removal');
                calls.push('remove-' + item.id);
                if (data.fail !== 'unequip') pack.push(worn.splice(worn.indexOf(item), 1)[0]!.id);
                return ok;
            },
        },
    } as unknown as QuestContext;
    return { ctx, data, player, pack, worn, bank, calls };
}

test('use the monk table for both containers and preserve unrelated supplies', async () => {
    expect([pick, 1125, 1077, 1165, 1540].every(entranaRestricted)).toBe(true);
    expect([gloves, 2149, 995, 1059].some(entranaRestricted)).toBe(false);
    const f = fixture([pick, 2149, gloves, pick, 995, 1125], [row(1165, 0), row(1077, 7), row(1275, 3)], [pick]);
    await prepareEntranaKit(f.ctx);
    expect(f.worn).toEqual([row(gloves, 9)]);
    expect(f.pack).toEqual([2149, 995]);
    expect(f.bank.sort()).toEqual([pick, pick, pick, 1125, 1165, 1077, 1275].sort());
    expect(f.calls.filter(c => c === 'open')).toHaveLength(1);
    expect(f.data.open).toBe(false);
    const before = f.calls.slice();
    await prepareEntranaKit(f.ctx);
    expect(f.calls).toEqual(before);
});

test('banked gloves require one exact unnoted withdrawal even with a full backpack and occupied hands', async () => {
    const f = fixture([2149, ...Array<number>(27).fill(1511)], [row(1059, 9)], [1511, gloves, gloves]);
    await prepareEntranaKit(f.ctx);
    expect(f.pack).toHaveLength(27);
    expect(f.pack).toContain(2149);
    expect(f.pack).toContain(1059);
    expect(f.worn).toEqual([row(gloves, 9)]);
    expect(f.bank.filter(i => i === gloves)).toHaveLength(1);
    expect(f.calls.filter(c => c === 'withdraw')).toHaveLength(1);
    expect(f.data.open).toBe(false);
});

test('clear space before removing a worn pickaxe, preserve meal reserve and objective', async () => {
    const f = fixture([2149, ...Array<number>(26).fill(379), 1511], [row(gloves, 9), row(pick, 3)]);
    await prepareEntranaKit(f.ctx);
    expect(f.calls.indexOf('deposit-1511')).toBeLessThan(f.calls.indexOf('remove-' + pick));
    expect(f.bank).toEqual([1511, pick]);
    expect(f.pack).toEqual([2149, ...Array<number>(26).fill(379)]);
});

test('aboard and ashore equip directly, observe a delayed effect once and never seek a bank', async () => {
    for (const level of [0, 1]) {
        const f = fixture([gloves, ...Array<number>(27).fill(2149)]);
        Object.assign(f.player, { worldX: 2834, worldZ: 3331, level });
        f.data.delayed = true;
        await prepareEntranaKit(f.ctx, { allowBank: false });
        await prepareEntranaKit(f.ctx, { allowBank: false });
        expect(f.calls).toEqual(['equip']);
        expect(f.pack).toHaveLength(27);
    }
});

test('reject restricted or full island resumes without touching equipment or banking', async () => {
    for (const pack of [[pick], full(1511)]) {
        const f = fixture(pack, [row(gloves, 9)]);
        await expect(prepareEntranaKit(f.ctx, { allowBank: false })).rejects.toThrow('requires a mainland bank');
        expect(f.calls).toEqual([]);
    }
});

test('missing bank gloves or no safe space stops without losing items and closes bank', async () => {
    const absent = fixture([pick, 2149], [], [1059]);
    await expect(prepareEntranaKit(absent.ctx)).rejects.toThrow('Missing ice gloves');
    expect(absent.pack).toEqual([pick, 2149]);
    expect(absent.calls).toEqual(['open', 'close']);
    const protectedOnly = fixture(full(2149), [row(gloves, 9)]);
    await expect(prepareEntranaKit(protectedOnly.ctx)).rejects.toThrow('No safe item');
    expect(protectedOnly.bank).toEqual([]);
    expect(protectedOnly.data.open).toBe(false);
});

test('require confirmed bank and equipment effects even after successful SDK replies', async () => {
    for (const [action, f] of [
        ['equip', fixture([gloves])], ['unequip', fixture([], [row(gloves, 9), row(pick, 3)])],
        ['deposit', fixture([pick], [row(gloves, 9)])], ['withdraw', fixture([], [], [gloves])],
    ] as const) {
        f.data.fail = action;
        await expect(prepareEntranaKit(f.ctx)).rejects.toThrow('Unconfirmed Entrana ' + action);
        expect(f.data.open).toBe(false);
    }
});

test('stop on a changed life or quest rather than using old kit observations', async () => {
    for (const change of ['life', 'journal']) {
        const f = fixture([pick], [], [gloves]);
        f.data.transferred = () => {
            if (change === 'life') f.player.lifeId++;
            else f.data.journal = 'complete';
        };
        await expect(prepareEntranaKit(f.ctx)).rejects.toThrow('Player or quest changed');
        expect(f.calls).not.toContain('withdraw');
        expect(f.calls).not.toContain('equip');
    }
});
