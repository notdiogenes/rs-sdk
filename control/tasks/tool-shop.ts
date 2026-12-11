import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { travel, type QuestContext } from './quests/shared';

type ToolShop = { id: string; npc: RegExp; tile: readonly [number, number]; itemId: number };

/** Check live stock before earning coins and allow one further top-up if the price increases. */
export async function buyTool(ctx: QuestContext, shop: ToolShop, deficit: () => number,
    fund?: (total: number) => Promise<void>) {
    const { sdk, bot } = ctx;
    const { id: source, itemId } = shop;
    const life = sdk.getState()?.player?.lifeId;
    function current() {
        throwIfExecutionAborted();
        const state = sdk.getState();
        if (!state?.inGame || !state.player || state.player.isDead || state.player.lifeId !== life || sdk.getStateAge() > 10_000) {
            throw new Error('Tool purchase requires fresh state from the same living player.');
        }
        return state;
    }
    const count = (id: number) => countItems(current().inventory, id);
    let funded = 0;
    while (deficit()) {
        if (current().shop.isOpen) await bot.closeShop();
        // The Al Kharid keeper can wander north of the wall at the southern approach.
        await travel(ctx, ...shop.tile, source === 'alkharid' ? 1 : 3);
        current();
        let cost: number;
        try {
            const opened = await bot.openShop(shop.npc);
            if (!current().shop.isOpen) throw new Error(opened.message || 'Tool shop did not open.');
            const row = current().shop.shopItems.find(item => item.id === itemId);
            const requested = deficit(), coins = count(995);
            auditEvent('check', 'tool-shop-stock', { source, itemId, rowPresent: !!row, stock: row?.count,
                price: row?.buyPrice, requested, coins, state: auditFrame(current()) });
            if (!requested) return 0;
            if (!row) throw new Error('Missing shop row for ' + itemId);
            if (row.count <= 0) throw new Error('Zero stock for ' + itemId);
            if (!Number.isSafeInteger(row.buyPrice) || row.buyPrice <= 0) throw new Error('Invalid price for ' + itemId);
            const available = Math.min(requested, row.count, 28 - current().inventory.length);
            if (!available) throw new Error('No space for ' + itemId);
            const quantity = Math.min(available, Math.floor(coins / row.buyPrice));
            if (quantity > 0) {
                const before = count(itemId), stock = row.count;
                const bought = await bot.buyFromShop(row, quantity);
                const acquired = count(itemId) - before, coinsSpent = coins - count(995);
                auditEvent(acquired === requested ? 'milestone' : 'setback', 'tool-shop-purchase', {
                    source, itemId, requested, quantity, before, acquired, coinsSpent, message: bought.message,
                    state: auditFrame(current()),
                });
                if (acquired < 1) throw new Error('No purchase effect for ' + itemId + ': ' + bought.message);
                auditEvent('milestone', 'merlins-crystal-supply-bought', {
                    shop: shop.npc.source, id: itemId, stock, quantity: acquired, coinsSpent,
                });
                return coinsSpent;
            }
            cost = available * row.buyPrice;
        } finally {
            if (current().shop.isOpen) await bot.closeShop();
        }
        if (!fund || funded === 2) throw new Error('Insufficient coins for ' + itemId);
        await fund(cost);
        funded++;
        if (count(995) < cost) throw new Error('Funding did not cover ' + itemId);
    }
    return 0;
}
