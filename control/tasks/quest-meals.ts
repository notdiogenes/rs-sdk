import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { ensureFood, mealCount, mealItems, type FoodOptions } from './food';
import { itemNamed, prepareQuestStep, type QuestContext } from './quests/shared';

export type QuestMealOptions = FoodOptions & {
    /** Retain quest items and gear. The meal and coin pools are separate. */
    protectIds?: readonly number[];
    /** Slots still needed after the food is in the backpack, e.g. for a drop. */
    freeSlots?: number;
};

/** Resolve one mixed meal goal. Quest-specific equipment and handoffs stay with the caller. */
export async function ensureQuestMeals(ctx: QuestContext, target: number, {
    protectIds = [], freeSlots = 0, keep, ...supply
}: QuestMealOptions = {}) {
    if (!Number.isSafeInteger(target) || target < 1 || !Number.isSafeInteger(freeSlots) ||
        freeSlots < 0 || target + freeSlots > 28) throw new Error('Invalid meal target or free slot requirement.');
    const { sdk } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    function state() {
        throwIfExecutionAborted();
        const current = sdk.getState();
        if (!current?.inGame || !current.player || current.player.isDead || current.player.hp <= 0 ||
            current.player.lifeId !== life || sdk.getStateAge() > 10_000) {
            throw new Error('Quest meals require a fresh state from the same living player.');
        }
        return current;
    }

    const entry = state();
    const protectedIds = new Set(protectIds);
    const retained = [...protectedIds].map(id => ({
        id, carried: countItems(entry.inventory, id), worn: countItems(entry.equipment, id),
    })).filter(item => item.carried || item.worn);
    // Never count a reserved quest handoff as expendable food or funding.
    if (retained.some(item => item.id === 995 || mealItems.some(meal => meal.id === item.id))) {
        throw new Error('Reserved quest items overlap the meal or coin supply.');
    }
    const unavailable = new Map(supply.unavailable);
    for (const { id, carried } of retained) {
        if (!carried) continue;
        unavailable.set('cook-' + id, 'Ingredient reserved for the quest');
        if ([1887, 1889, 1927, 1931, 1933, 1944, 1947].includes(id)) {
            unavailable.set('cake-mix', 'Ingredient reserved for the quest');
            if (id === 1889) unavailable.set('cake-oven', 'Uncooked cake reserved for the quest');
        }
    }
    const fixed = new RegExp([keep?.source, '^(?:Coins|Bread|Bucket of wax)$'].filter(Boolean).join('|'), 'i');
    const preserve = new RegExp([
        fixed.source, ...mealItems.map(i => itemNamed(i.name).source),
        ...entry.inventory.filter(i => protectedIds.has(i.id)).map(i => itemNamed(i.name).source),
    ].filter(Boolean).join('|'), 'i');

    function verify() {
        const current = state();
        const lost = retained.find(item => countItems(current.inventory, item.id) < item.carried ||
            countItems(current.equipment, item.id) < item.worn);
        if (lost) {
            auditEvent('setback', 'quest-meal-item-lost', { lost, state: auditFrame(current) });
            throw new Error('Missing protected quest item ' + lost.id + ' during meal acquisition.');
        }
        return current;
    }
    async function beforeBank() {
        verify();
        await supply.beforeBank?.();
        verify();
    }
    async function reserveSpace(slots: number) {
        if (28 - verify().inventory.length >= slots) return;
        await prepareQuestStep(ctx, {
            slots, keep: preserve, bank: supply.bank ?? 'nearest',
            beforeBank, observeBank: supply.observeBank,
            // Only after ordinary clutter. A matching display name can belong to
            // a different ID, and meals above target need not fill the backpack.
            bankIfNeeded(item) {
                if (protectedIds.has(item.id) || fixed.test(item.name)) return false;
                return !mealCount([item]) || mealCount(verify().inventory) - item.count >= target;
            },
        });
        verify();
    }

    const before = mealCount(entry.inventory);
    await reserveSpace(Math.max(0, target - before) + freeSlots);
    const result = await ensureFood(ctx, target, { ...supply, keep: preserve, unavailable, beforeBank,
        beforeTravel: async () => { verify(); await supply.beforeTravel?.(); verify(); },
    });
    // Purchases and cooking can leave a coin stack, byproducts or a returned tin.
    await reserveSpace(freeSlots);
    const final = verify();
    const carried = mealCount(final.inventory);
    const slots = 28 - final.inventory.length;
    const ready = carried >= target && slots >= freeSlots;
    auditEvent(ready ? 'milestone' : 'setback', 'quest-meal-loadout', {
        ...result, target, before, carried, remaining: Math.max(0, target - carried),
        freeSlots: slots, requiredSlots: freeSlots, retained, state: auditFrame(final),
    });
    if (!ready) throw new Error('Meal loadout changed before the next quest step.');
    return { ...result, carried, freeSlots: slots };
}
