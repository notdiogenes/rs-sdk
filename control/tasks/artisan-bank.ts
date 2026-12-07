import { countItems } from '../../sdk/action-quantity';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import type { InventoryItem } from '../../sdk/types';
import type { QuestContext } from './quests/shared';

type RetainedQuantity = (id: number) => number;

export const backpackSpace = ({ sdk }: QuestContext) => 28 - sdk.getInventory().length;

function inventoryCounts(items: readonly InventoryItem[]) {
    const counts = new Map<number, number>();
    for (const { id, count } of items) counts.set(id, (counts.get(id) ?? 0) + count);
    return counts;
}

export function hasArtisanSurplus({ sdk }: QuestContext, keep: RetainedQuantity) {
    return [...inventoryCounts(sdk.getInventory())].some(([id, count]) => count > keep(id));
}

export async function depositArtisanSurplus({ sdk, bot }: QuestContext, keep: RetainedQuantity) {
    const count = (id: number) => countItems(sdk.getInventory(), id);
    for (const [id] of inventoryCounts(sdk.getInventory())) {
        const retained = keep(id);
        let held = count(id);
        while (held > retained) {
            throwIfExecutionAborted();
            const item = sdk.getInventory().find(entry => entry.id === id)!;
            const result = await bot.depositItem(item, retained === 0 ? -1 : held - retained);
            const remaining = count(id);
            if (remaining >= held || remaining < retained) throw new Error(result.message);
            held = remaining;
        }
    }
}

// The artisan recipes and tools withdrawn here are unstackable.
export async function withdrawArtisanStock(ctx: QuestContext, id: number, limit: number) {
    const { sdk, bot } = ctx;
    const count = () => countItems(sdk.getInventory(), id);
    const target = count() + limit;
    while (count() < target && backpackSpace(ctx) > 0) {
        throwIfExecutionAborted();
        const stock = sdk.getBankItems().find(item => item.id === id && item.count > 0);
        if (!stock) return;
        const before = count();
        const amount = Math.min(target - before, backpackSpace(ctx), stock.count);
        const result = await bot.withdrawItem(stock, amount, { asNote: false });
        if (count() <= before) throw new Error(result.message);
    }
}

export async function withArtisanBank(ctx: QuestContext, phase: string, open: () => Promise<void>,
    transfer: () => Promise<void>) {
    const { sdk, bot } = ctx;
    try {
        if (!sdk.isBankOpen()) await open();
        if (!sdk.isBankOpen()) throw new Error('Bank interface did not open.');
        await transfer();
    } catch (error) {
        throwIfExecutionAborted();
        throw new Error(`${phase}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
    } finally {
        if (sdk.isBankOpen()) await bot.closeBank();
    }
}
