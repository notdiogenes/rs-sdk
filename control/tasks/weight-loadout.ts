import { auditEvent } from '../../sdk/audit-trace';
import { carriedWeightGrams, itemWeightGrams, observedWeightGrams } from '../../sdk/item-weight';
import type { InventoryItem } from '../../sdk/types';
import { reconcileBankLoadout } from './loadout';
import { openNearestQuestBank, type QuestContext } from './quests/shared';

export function weightCheck({ sdk }: QuestContext, maximumGrams: number, reserveGrams: number) {
    const reportedKg = sdk.getState()?.player?.runWeight;
    const grams = observedWeightGrams(sdk.getInventory(), sdk.getEquipment(), reportedKg);
    // A negative whole kilogram is an upper bound. Zero cannot prove negative weight.
    const upperBound = grams ?? (reportedKg !== undefined && reportedKg < 0 ? reportedKg * 1000 : undefined);
    return { reportedKg, grams, reserveGrams, ready: upperBound !== undefined && upperBound + reserveGrams < maximumGrams };
}

/** Deposit surplus equipment and keep optional items in descending priority.
 * Account for items the route will pick up before its next bank visit. */
export async function prepareWeightLoadout(ctx: QuestContext, {
    protectedIds, preserveStacks, maximumGrams, reserveGrams, freeSlots, priority,
}: {
    protectedIds: readonly number[]; preserveStacks: readonly number[]; maximumGrams: number;
    reserveGrams: number; freeSlots: number; priority: (item: InventoryItem) => number;
}) {
    const { sdk, bot } = ctx;
    const inventory = sdk.getInventory(), equipment = sdk.getEquipment();
    const keepEquipment = (item: { id: number }) => protectedIds.includes(item.id) || (itemWeightGrams(item.id) ?? 0) < 0;
    const worn = equipment.filter(keepEquipment);
    const seen = new Set(worn.map(item => item.id));
    const base = inventory.filter(item => {
        if (!protectedIds.includes(item.id)) return false;
        if (preserveStacks.includes(item.id)) return true;
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
    });
    const retain = new Map<number, number>();
    const add = (id: number, quantity: number) => retain.set(id, (retain.get(id) ?? 0) + quantity);
    for (const item of base) add(item.id, item.count);
    const weight = carriedWeightGrams(base, worn);
    if (weight === undefined || weight + reserveGrams >= maximumGrams)
        throw new Error('Required equipment exceeds the loadout weight limit or has unknown weight.');
    let grams = weight;
    let slots = base.length;
    const optional = inventory.filter(item => !protectedIds.includes(item.id) && priority(item) > 0)
        .sort((a, b) => priority(b) - priority(a) || (itemWeightGrams(a.id) ?? Infinity) - (itemWeightGrams(b.id) ?? Infinity));
    for (const item of optional) {
        const mass = itemWeightGrams(item.id);
        if (mass === undefined || slots >= 28 - freeSlots || grams + mass * item.count + reserveGrams >= maximumGrams) continue;
        add(item.id, item.count);
        grams += mass * item.count;
        slots++;
    }
    auditEvent('decision', 'weight-loadout-plan', { weightGrams: grams, reserveGrams, maximumGrams, freeSlots,
        retained: [...retain], equipment: worn.map(item => item.id) });
    try {
        await reconcileBankLoadout(ctx, { retain: id => retain.get(id) ?? 0, keepEquipment, freeSlots },
            () => openNearestQuestBank(ctx));
    } finally {
        if (sdk.isBankOpen()) {
            const closed = await bot.closeBank();
            if (sdk.isBankOpen()) throw new Error('Could not close weight preparation bank: ' + closed.message);
        }
    }
    await sdk.waitForTicks(2);
    const verified = weightCheck(ctx, maximumGrams, reserveGrams);
    if (!verified.ready || sdk.getInventory().length + freeSlots > 28)
        throw new Error('Could not verify loadout weight and free slots after banking.');
    return verified;
}
