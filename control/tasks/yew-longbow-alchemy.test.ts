import { expect, test } from 'bun:test';
import type { ScriptContext } from '../../sdk/runner';
import { alchYewLongbows } from './yew-longbow-alchemy';

function fixture(bows: number, nature: number, fire?: number) {
    const inventory = new Map<number, number>([[66, 1]]); // unstrung bow must be preserved
    const bank = new Map<number, number>([[855, bows], [561, nature], [554, fire ?? 0]]);
    let opened = false, tick = 0, xp = 0, castCount = 0, bankVisits = 0, nextActionTick = 0;
    const castTicks: number[] = [];
    const bankTicks: number[] = [];
    const items = (stock: Map<number, number>, pack = false) =>
        [...stock].flatMap(([id, count]) => count <= 0 ? [] :
            pack && id === 855 ? Array.from({ length: count }, () => ({ id, count: 1 })) : [{ id, count }])
            .map((item, slot) => ({ ...item, slot }));
    const change = (stock: Map<number, number>, id: number, amount: number) =>
        stock.set(id, (stock.get(id) ?? 0) + amount);
    const sdk = {
        waitForReady: async () => {},
        getState: () => ({ tick, player: { hp: 99, isDead: false, lifeId: 1 }, modalOpen: opened }),
        getInventory: () => items(inventory, true),
        getBankItems: () => opened ? items(bank) : [],
        getEquipment: () => fire === undefined ? [{ id: 1387 }] : [],
        getSkill: (name: string) => name === 'Magic' ? { level: 55, experience: xp } : { baseLevel: 99 },
        isBankOpen: () => opened,
        waitForTicks: async (n: number) => { tick += n; },
        sendSpellOnItem: async (slot: number, spell: number) => {
            expect(opened).toBe(false);
            expect(tick).toBeGreaterThanOrEqual(nextActionTick);
            castTicks.push(tick);
            nextActionTick = tick + 5;
            expect(spell).toBe(1178);
            expect(items(inventory, true)[slot]?.id).toBe(855);
            expect(inventory.get(561)).toBeGreaterThan(0);
            if (fire !== undefined) {
                expect(inventory.get(554)).toBeGreaterThanOrEqual(5);
                change(inventory, 554, -5);
            }
            change(inventory, 855, -1);
            change(inventory, 561, -1);
            change(inventory, 995, 1);
            xp += 65;
            castCount++;
            return { success: true, message: 'dispatched' };
        },
    };
    const bot = {
        dismissBlockingUI: async () => {},
        openBank: async () => {
            expect(tick).toBeGreaterThanOrEqual(nextActionTick);
            bankTicks.push(tick);
            opened = true;
            bankVisits++;
            return { success: true };
        },
        closeBank: async () => { opened = false; return { success: true }; },
        withdrawItem: async (item: { id: number }, amount: number, options: { asNote: boolean }) => {
            expect(opened).toBe(true);
            expect(options.asNote).toBe(false);
            expect(bank.get(item.id)).toBeGreaterThanOrEqual(amount);
            change(bank, item.id, -amount);
            change(inventory, item.id, amount);
            expect(items(inventory, true).length).toBeLessThanOrEqual(28);
            return { success: true };
        },
        depositItem: async (item: { id: number }, amount: number) => {
            change(inventory, item.id, -amount);
            change(bank, item.id, amount);
            return { success: true };
        },
    };
    return { ctx: { sdk, bot } as unknown as ScriptContext, inventory, bank, castTicks, bankTicks,
        casts: () => castCount, visits: () => bankVisits, closed: () => !opened };
}

test('checks effects at four ticks and allows the next cast or bank on tick five', async () => {
    const f = fixture(3, 5);
    const confirmations: number[] = [];
    await alchYewLongbows(f.ctx, (_, name) => {
        if (name === 'alch-cast-confirmed') confirmations.push(f.ctx.sdk.getState()!.tick);
    });
    expect(f.castTicks).toEqual([0, 5, 10]);
    expect(confirmations).toEqual([4, 9, 14]);
    expect(f.bankTicks).toEqual([0, 15]);
});

test('bankstands through multiple batches until strung bows run out', async () => {
    const f = fixture(60, 80);
    const r = await alchYewLongbows(f.ctx);
    expect(r.reason).toBe('yew-longbows-depleted');
    expect(f.casts()).toBe(60);
    expect(r.totalNature).toBe(20);
    expect(f.inventory.get(66)).toBe(1);
    expect(f.visits()).toBeGreaterThan(2);
    expect(f.closed()).toBe(true);
});

test('stops when the last nature rune is consumed even with bows left in bank', async () => {
    const f = fixture(60, 5);
    const r = await alchYewLongbows(f.ctx);
    expect(r.reason).toBe('nature-runes-depleted');
    expect(r.totalBows).toBe(55);
    expect(f.casts()).toBe(5);
    expect(f.closed()).toBe(true);
});

test('works with finite fire runes instead of an equipped fire staff', async () => {
    const f = fixture(8, 12, 40);
    const r = await alchYewLongbows(f.ctx);
    expect(r.casts).toBe(8);
    expect(f.inventory.get(554)).toBe(0);
});

test('empty bank completes without dispatching a cast', async () => {
    const f = fixture(0, 10);
    const r = await alchYewLongbows(f.ctx);
    expect(r.casts).toBe(0);
    expect(f.closed()).toBe(true);
});

test('reports a fire prerequisite shortage separately from completion', async () => {
    const f = fixture(8, 12, 5);
    await expect(alchYewLongbows(f.ctx)).rejects.toThrow('Fire supply exhausted');
    expect(f.casts()).toBe(1);
});
