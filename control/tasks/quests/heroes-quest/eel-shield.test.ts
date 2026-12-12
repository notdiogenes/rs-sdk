import { expect, test } from 'bun:test';
import type { QuestContext } from '../shared';
import { ensureHeroesEelShield } from './eel-shield';

const request = "I seek a shield that will protect me from the dragon's breath.";
const row = (id: number, slot: number) => ({ id, name: 'Same name', count: 1, slot });
const ok = { success: true, message: 'ok' };
const duke = { name: 'Duke Horacio', id: 741, index: 84, reachable: true, optionsWithIndex: [{ opIndex: 1, text: 'Talk-to' }] };

function fixture(pack = [1583], bank: number[] = [], equipped = false) {
    const calls: string[] = [];
    const player = { lifeId: 1, isDead: false, hp: 70, worldX: 3221, worldZ: 3218, level: 0 };
    const data = { tick: 1, open: false, menu: false, equipped, credit: true, wear: true,
        journal: 'complete', refused: false, slot: 5 };
    const dialog = () => ({ isOpen: data.menu, isWaiting: false, options: data.menu
        ? [{ text: 'Have you any quests for me?' }, { text: request }] : [] });
    const state = () => ({ player: { ...player }, tick: data.tick, inGame: true, inventory: pack.map(row),
        equipment: data.equipped ? [row(1540, data.slot)] : [], questPoints: 55,
        questJournal: { 7363: 'in-progress', 7383: data.journal }, nearbyNpcs: [{ ...duke, id: 740, index: 11 }, duke],
        modalInterface: data.open ? 5292 : -1, dialog: dialog() });
    function move(x: number, z: number, level: number) {
        Object.assign(player, { worldX: x, worldZ: z, level });
        calls.push([x, z, level].join(','));
        return ok;
    }
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => 0, getDialog: dialog, getInventory: () => pack.map(row),
            isBankOpen: () => data.open, getBankItems: () => bank.map(row),
            waitForTicks: async (n: number) => { data.tick += n; return state(); },
            clickDialogByText: async (choice: RegExp) => {
                if (!choice.test(request) || pack.length >= 28) throw new Error('Incorrect Duke request');
                calls.push('shield');
                data.menu = false;
                if (data.credit) pack.push(1540);
                return ok;
            },
        },
        bot: {
            openBank: async () => { calls.push('bank'); data.open = true; return ok; },
            closeBank: async () => { data.open = false; return ok; },
            withdrawItem: async (i: ReturnType<typeof row>, count: number, opts: { asNote: boolean }) => {
                if (opts.asNote || count !== 1 || !data.open) throw new Error('Wrong withdrawal');
                calls.push('withdraw-' + i.id);
                if (!data.refused) pack.push(...bank.splice(i.slot, 1));
                data.refused = false;
                return ok;
            },
            travelTo: async ({ x, z, level }: { x: number; z: number; level: number }) => move(x, z, level),
            walkTo: async (x: number, z: number) => move(x, z, player.level),
            talkTo: async ({ index }: { index: number }) => {
                calls.push('talk-' + index);
                data.menu = true;
                return ok;
            },
            equipItem: async (item: ReturnType<typeof row>) => {
                calls.push('equip-' + item.id);
                pack.splice(item.slot, 1);
                data.equipped = data.wear;
                return ok;
            },
        },
    } as unknown as QuestContext;
    return { ctx, data, pack, bank, player, calls };
}

test('held shield equips by ID and a worn shield needs no further action', async () => {
    const f = fixture([1541, 1583, 1540]);
    expect(await ensureHeroesEelShield(f.ctx)).toBe('held');
    expect(await ensureHeroesEelShield(f.ctx)).toBe('worn');
    expect(f.calls).toEqual(['equip-1540']);
    expect(f.pack).toEqual([1541, 1583]);
});

test('retry a missed bank withdrawal before visiting the Duke', async () => {
    const f = fixture([1583], [1541, 1540]);
    f.data.refused = true;
    expect(await ensureHeroesEelShield(f.ctx)).toBe('bank');
    expect(f.calls).toEqual(['bank', 'withdraw-1540', 'withdraw-1540', 'equip-1540']);
    expect(f.bank).toEqual([1541]);
    expect(f.data.open).toBe(false);
});

test('confirm missing stock, the Duke dialogue, surface return and shield slot', async () => {
    const f = fixture();
    expect(await ensureHeroesEelShield(f.ctx)).toBe('duke-reissue');
    expect(f.calls).toEqual(['bank', '3205,3209,1', '3210,3220,1', 'talk-84', 'shield', '3205,3209,0', 'equip-1540']);
    expect(f.player.level).toBe(0);
    expect(f.data.equipped).toBe(true);
});

test('reject ineligible Duke access, absent handout and unconfirmed or wrong-slot equips', async () => {
    const denied = fixture();
    denied.data.journal = 'in-progress';
    await expect(ensureHeroesEelShield(denied.ctx)).rejects.toThrow(/Dragon Slayer/);
    expect(denied.calls).toEqual(['bank']);
    const missed = fixture();
    missed.data.credit = false;
    await expect(ensureHeroesEelShield(missed.ctx)).rejects.toThrow(/did not replace/);
    for (const change of [{ wear: false }, { slot: 3 }]) {
        const f = fixture([1583, 1540]);
        Object.assign(f.data, change);
        await expect(ensureHeroesEelShield(f.ctx)).rejects.toThrow(/Unconfirmed/);
    }
});
