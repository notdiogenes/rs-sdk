import { miningResources } from './mining-resources';
import type { BotWorldState } from './types';

export type ItemRequirement = {
    itemId: number;
    quantity: number;
    location: 'available' | 'bank' | 'inventory';
};

type Stack = { id: number; count: number };
type ItemState = {
    inventory: readonly Stack[];
    bank?: { isOpen: boolean; items: readonly Stack[] };
    questJournal?: BotWorldState['questJournal'];
};

export type ItemPrerequisite =
    | { type: 'level'; skill: 'Mining'; level: number }
    | { type: 'quest'; task: 'dwarf-cannon' };

export const ammoMould = 4;
type Ore = 'iron' | 'coal';
type Source = { provider: 'mine'; ore: Ore } | { provider: 'ammo-mould' };
const sources = new Map<number, Source>([
    [miningResources.iron.items[0], { provider: 'mine', ore: 'iron' }],
    [miningResources.coal.items[0], { provider: 'mine', ore: 'coal' }],
    [ammoMould, { provider: 'ammo-mould' }],
]);

export type ItemDeficit = {
    itemId: number;
    carried: number;
    banked: number;
    missing: number;
};

export type ItemAcquisition = { prerequisites: ItemPrerequisite[] } & (
    | { provider: 'mine'; deficits: (ItemDeficit & { ore: Ore })[] }
    | { provider: 'ammo-mould'; deficits: [ItemDeficit] }
);

export type ItemPlan =
    | { step: 'satisfied' }
    | { step: 'inspect-bank' }
    | { step: 'transfer'; itemId: number; to: 'bank' | 'inventory'; quantity: number }
    | ({ step: 'acquire' } & ItemAcquisition);

export function itemCount(items: readonly Stack[], itemId: number) {
    return items.reduce((n, item) => n + (item.id === itemId ? item.count : 0), 0);
}

/** Resolve the next action from one snapshot. Coalesce missing ores into
 * one trip. After each action the caller must inspect the original goals again. */
export function resolveItemRequirements(goals: readonly ItemRequirement[], state: ItemState): ItemPlan {
    const ores: (ItemDeficit & { ore: Ore })[] = [];
    const seen = new Set<number>();
    for (const { itemId, quantity, location } of goals) {
        if (!Number.isSafeInteger(itemId) || itemId < 0 || !Number.isSafeInteger(quantity) || quantity < 1) {
            throw new RangeError('An item goal needs a valid item ID and positive quantity.');
        }
        if (seen.has(itemId)) throw new Error(`Combine duplicate goals for item ${itemId} before resolving.`);
        seen.add(itemId);
        const carried = itemCount(state.inventory, itemId);
        if (location !== 'bank' && carried >= quantity) continue;
        if (!state.bank?.isOpen) return { step: 'inspect-bank' };
        const banked = itemCount(state.bank.items, itemId);
        if (location === 'bank' && banked >= quantity) continue;
        const missing = quantity - banked - carried;
        if (missing <= 0) {
            if (location === 'available') continue;
            return { step: 'transfer', itemId, to: location, quantity: quantity - (location === 'bank' ? banked : carried) };
        }
        const source = sources.get(itemId);
        if (!source) throw new Error(`No acquisition provider for item ${itemId}: missing ${missing} of ${quantity}.`);
        const deficit = { itemId, carried, banked, missing };
        if (source.provider === 'mine') {
            ores.push({ ...deficit, ore: source.ore });
            continue;
        }
        if (ores.length) break;
        if (quantity !== 1) throw new Error('The ammo mould provider supplies one reusable tool.');
        // A quest in progress may already permit free replacement. Its journal
        // text must be checked before deciding whether to resume or reclaim.
        const prerequisites: ItemPrerequisite[] = state.questJournal?.[7356] === 'not-started'
            ? [{ type: 'quest', task: 'dwarf-cannon' }] : [];
        return { step: 'acquire', provider: source.provider, deficits: [deficit], prerequisites };
    }
    if (!ores.length) return { step: 'satisfied' };
    const level = Math.max(...ores.map(({ ore }) => miningResources[ore].level));
    return { step: 'acquire', provider: 'mine', deficits: ores, prerequisites: [{ type: 'level', skill: 'Mining', level }] };
}
