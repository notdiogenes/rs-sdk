import { expect, test } from 'bun:test';
import { ikovItems, recoverIkovItem } from './temple-of-ikov-supplies';
import type { QuestContext } from './shared';

function fixture(id: number, options: { carried?: boolean; worn?: boolean; stock?: number; noGain?: boolean }) {
    const pack = options.carried ? [{ id, count: 1 }] : [];
    const attempted: number[] = [];
    let open = false;
    let visits = 0;
    const ctx = {
        sdk: {
            getInventory: () => pack,
            getEquipment: () => options.worn ? [{ id, count: 1 }] : [],
            getState: () => ({ player: { hp: 99, lifeId: 1, isDead: false } }),
            isBankOpen: () => open,
            getBankItems: () => options.stock ? [{ id, count: options.stock }] : [],
        },
        bot: {
            closeBank: async () => { open = false; },
            withdrawItem: async (row: { id: number }, count: number, mode: { asNote: boolean }) => {
                expect(open).toBe(true);
                expect(mode.asNote).toBe(false);
                attempted.push(count);
                if (!options.noGain) pack.push({ id: row.id, count });
                return { success: true };
            },
        },
    } as unknown as QuestContext;
    return {
        check: () => recoverIkovItem(ctx, id, async () => { visits++; open = true; }),
        report: () => ({ open, visits, attempted, pack }),
    };
}

for (const id of [ikovItems.lucienPendant, ikovItems.armadylPendant, ikovItems.staff]) {
    test('Ikov checks banked journal item ' + id + ' before returning to an NPC', async () => {
        const bank = fixture(id, { stock: 2 });
        expect(await bank.check()).toBe(true);
        expect(await bank.check()).toBe(true);
        expect(bank.report()).toEqual({ open: false, visits: 1, attempted: [1], pack: [{ id, count: 1 }] });
        const worn = fixture(id, { worn: true });
        expect(await worn.check()).toBe(true);
        expect(worn.report().visits).toBe(0);
        const lost = fixture(id, {});
        expect(await lost.check()).toBe(false);
        expect(lost.report()).toEqual({ open: false, visits: 1, attempted: [], pack: [] });
    });
}

test('Ikov does not request a replacement when a bank withdrawal is unverified', async () => {
    const bank = fixture(ikovItems.lucienPendant, { stock: 1, noGain: true });
    await expect(bank.check()).rejects.toThrow('Could not confirm recovery');
    expect(bank.report().open).toBe(false);
});
