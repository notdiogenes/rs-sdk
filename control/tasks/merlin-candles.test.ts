import { expect, test } from 'bun:test';
import { carriedCandle, findMerlinCandle } from './merlin-candles';
import type { QuestContext } from './quests/shared';

function fixture(held: number[], stock: number[]) {
    const item = (id: number) => ({ id, name: String(id), count: 1 });
    const inventory = held.map(item);
    const player = { lifeId: 1, isDead: false, worldX: 2809, worldZ: 3441 };
    const taken: number[] = [];
    const sdk = {
        getState: () => ({ player: { ...player }, inventory: [...inventory], inGame: true }),
        getInventory: () => inventory,
        isBankOpen: () => true,
        getBankItems: () => stock.map(item),
    };
    let closed = 0;
    const bot = {
        async withdrawItem(entry: { id: number }, amount: number) {
            expect(amount).toBe(1);
            taken.push(entry.id);
            inventory.push(item(entry.id));
            return { success: true };
        },
        async closeBank() { closed++; return { success: true }; },
    };
    const ctx = { bot, sdk } as unknown as QuestContext;
    return { ctx, bot, taken, player, inventory, closed: () => closed };
}

for (const [name, held, stock, expected, withdrawn] of [
    ['lit takes precedence over spare', [38, 32], [30], 32, []],
    ['unlit already held', [38], [30], 38, []],
    ['lit before banked unlit or wax', [], [30, 38, 32], 32, [32]],
    ['unlit before banked wax', [], [30, 38], 38, [38]],
    ['withdraw only wax for the exchange', [], [30], undefined, [30]],
    ['never withdraw a second bucket of wax', [30], [30], undefined, []],
    ['save held wax when a candle is banked', [30], [32, 38], 32, [32]],
    ['empty bank leaves the exchange available', [], [], undefined, []],
] as const) {
    test(name, async () => {
        const f = fixture([...held], [...stock]);
        expect([(await findMerlinCandle(f.ctx, /.*/))?.id]).toEqual([expected]);
        expect(f.taken).toEqual([...withdrawn]);
        expect(f.closed()).toBe(Number(!held.some(i => i === 32 || i === 38)));
        expect(f.inventory.map(i => i.id)).toEqual([...held, ...withdrawn]);
    });
}

test('reconcile an interrupted withdrawal before requesting more wax', async () => {
    const f = fixture([], [38]);
    const take = f.bot.withdrawItem;
    f.bot.withdrawItem = async (entry, amount) => {
        await take(entry, amount);
        throw new Error('Interrupted after withdrawal');
    };
    expect((await findMerlinCandle(f.ctx, /.*/))?.id).toBe(38);
    expect(f.taken).toEqual([38]);
    expect(carriedCandle(f.ctx.sdk.getState()!)?.id).toBe(38);
});

test('a changed life cannot satisfy an interrupted withdrawal', async () => {
    const f = fixture([], [32]);
    f.bot.withdrawItem = async () => {
        f.player.lifeId++;
        throw new Error('Interrupted');
    };
    await expect(findMerlinCandle(f.ctx, /.*/)).rejects.toThrow('Player life changed');
});
