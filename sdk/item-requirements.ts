import { desertSupplies } from './desert-supplies';
import { fishRecipes } from './fish-recipes';
import { bronzeBar } from './bronze';
import { selectMiningPickaxe } from './mining-tools';
import { miningResources } from './mining-resources';
import type { BotWorldState } from './types';

export type ItemRequirement = {
    itemId: number;
    quantity: number;
    location: 'available' | 'bank' | 'inventory';
};

export type StockClaim = ItemRequirement & { use?: 'consume' | 'retain' | 'reserve' };

/** One reusable tool may be shared. Consumables and protected allocations
 * each need distinct units. Combine claims before selecting a provider. */
export function combineClaims(claims: readonly StockClaim[]): ItemRequirement[] {
    const groups = new Map<number, { location: ItemRequirement['location']; spent: number; kept: number }>();
    for (const { itemId, quantity, location, use = 'retain' } of claims) {
        if (!Number.isSafeInteger(quantity) || quantity <= 0 || !Number.isSafeInteger(itemId) || itemId < 0) {
            throw new RangeError('An item goal needs a valid item ID and positive quantity.');
        }
        const group = groups.get(itemId) ?? { location, spent: 0, kept: 0 };
        if (group.location !== location) throw new Error('Split storage claims for item ' + itemId + ' require separate handoffs.');
        if (use === 'retain') group.kept = Math.max(group.kept, quantity);
        else group.spent += quantity;
        if (!Number.isSafeInteger(group.kept + group.spent)) throw new RangeError('Combined quantity exceeds the safe range.');
        groups.set(itemId, group);
    }
    return [...groups].map(([itemId, g]) => ({ itemId, quantity: g.spent + g.kept, location: g.location }));
}

export type SupplyGoal = StockClaim | { tool: 'pickaxe' };
export const coins = 995;
export const rope = 954;
// The common stock of the Port Sarim and Varrock magic shops. Law runes
// require a separate source and must not be sent through these merchants.
export const shopRunes = new Map([
    [554, { name: 'Fire rune', cost: 4 }], [555, { name: 'Water rune', cost: 4 }],
    [556, { name: 'Air rune', cost: 4 }], [557, { name: 'Earth rune', cost: 4 }],
    [558, { name: 'Mind rune', cost: 3 }], [559, { name: 'Body rune', cost: 3 }],
    [560, { name: 'Death rune', cost: 30 }], [562, { name: 'Chaos rune', cost: 15 }],
]);
export function coinRequirement(target: number): ItemRequirement {
    return { itemId: coins, quantity: target, location: 'inventory' };
}

type Stack = { id: number; count: number };
type ItemState = {
    inventory: readonly Stack[];
    bank?: { isOpen: boolean; items: readonly Stack[] };
    skills?: BotWorldState['skills'];
    equipment?: BotWorldState['equipment'];
    questJournal?: BotWorldState['questJournal'];
};

export type ItemPrerequisite =
    | { type: 'level'; skill: 'Mining'; level: number }
    | { type: 'quest'; task: 'dwarf-cannon' | 'rune-mysteries' };

export const ammoMould = 4;
export type Ore = 'copper' | 'tin' | 'iron' | 'coal';
type Source = ({ provider: 'mine'; ore: Ore } |
    { provider: 'ordinary' | 'essence' | 'ammo-mould' | 'coins' | 'bronze' | 'rope' | 'rune' | 'fish' | 'fishing-tackle' }) & {
    /** May leave a quest bank to acquire the deficit without repacking the caller's inventory. */
    preservesQuestKit?: true;
};
const sources = new Map<number, Source>([
    [miningResources.copper.items[0], { provider: 'mine', ore: 'copper' }],
    [miningResources.tin.items[0], { provider: 'mine', ore: 'tin' }],
    [bronzeBar, { provider: 'bronze' }],
    [miningResources.iron.items[0], { provider: 'mine', ore: 'iron' }],
    [miningResources.coal.items[0], { provider: 'mine', ore: 'coal' }],
    [1436, { provider: 'essence' }],
    ...[36, 225, 229, 233, 590, 946, 1059, 1061, 1925, 1978, ...desertSupplies.keys()].map((id): [number, Source] =>
        [id, { provider: 'ordinary', preservesQuestKit: true }]),
    [ammoMould, { provider: 'ammo-mould' }],
    [coins, { provider: 'coins' }],
    [rope, { provider: 'rope', preservesQuestKit: true }],
    ...[...shopRunes.keys()].map((id): [number, Source] => [id, { provider: 'rune', preservesQuestKit: true }]),
    ...Object.values(fishRecipes).flatMap((recipe): [number, Source][] => [[recipe.raw, { provider: 'fish' }], [recipe.cooked, { provider: 'fish' }]]),
    ...[301, 303, 305, 309, 311, 314].map((id): [number, Source] => [id, { provider: 'fishing-tackle' }]),
]);

export function supportsQuestKit(itemId: number) {
    return sources.get(itemId)?.preservesQuestKit === true;
}

export type ItemDeficit = {
    itemId: number;
    carried: number;
    banked: number;
    missing: number;
};

export type ItemAcquisition = { prerequisites: ItemPrerequisite[] } & (
    | { provider: 'mine'; deficits: (ItemDeficit & { ore: Ore })[] }
    | { provider: 'ammo-mould'; deficits: [ItemDeficit] }
    | { provider: 'rune'; deficits: ItemDeficit[] }
    | { provider: 'bronze'; deficits: [ItemDeficit] }
    | { provider: 'ordinary' | 'essence' | 'coins' | 'rope'; deficits: [ItemDeficit] }
    | { provider: 'fish' | 'fishing-tackle'; deficits: [ItemDeficit] }
    | { provider: 'pickaxe'; deficits: [] }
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
export function resolveItemRequirements(goals: readonly SupplyGoal[], state: ItemState): ItemPlan {
    const runes: ItemDeficit[] = [];
    const ores: (ItemDeficit & { ore: Ore })[] = [];
    // Preserve tool priority and coalesce claims before making any transfer.
    const grouped = new Map(combineClaims(goals.filter((goal): goal is StockClaim => !('tool' in goal)))
        .map(claim => [claim.itemId, claim]));
    for (const goal of goals) {
        if (runes.length && ('tool' in goal || !shopRunes.has(goal.itemId))) break;
        if ('tool' in goal) {
            if (!state.skills || !state.equipment) throw new Error('Waiting for skills and equipment before choosing a pickaxe.');
            const selection = selectMiningPickaxe({ ...state, skills: state.skills, equipment: state.equipment });
            if (selection.source === 'held') continue;
            if (selection.source === 'inspect-bank') return { step: 'inspect-bank' };
            if (selection.source === 'bank') {
                return { step: 'transfer', itemId: selection.pickaxe.id, to: 'inventory', quantity: 1 };
            }
            return { step: 'acquire', provider: 'pickaxe', deficits: [], prerequisites: [] };
        }
        const claim = grouped.get(goal.itemId);
        if (!claim) continue;
        grouped.delete(goal.itemId);
        const { itemId, quantity, location } = claim;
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
        if (source.provider === 'rune') {
            if (location === 'inventory' && banked > 0) {
                return { step: 'transfer', itemId, to: 'inventory', quantity: banked };
            }
            runes.push(deficit);
            continue;
        }
        if (source.provider === 'bronze') {
            return { step: 'acquire', provider: 'bronze', deficits: [deficit], prerequisites: [] };
        }
        if (source.provider === 'essence') {
            const prerequisites: ItemPrerequisite[] = state.questJournal?.[7335] === 'complete' ? []
                : [{ type: 'quest', task: 'rune-mysteries' }];
            return { step: 'acquire', provider: 'essence', deficits: [deficit], prerequisites };
        }
        if (source.provider === 'ordinary' || source.provider === 'coins' || source.provider === 'rope') {
            // Draw down partial inventory claims before earning or buying,
            // then observe the new balance on the next pass.
            if (location === 'inventory' && banked > 0) {
                return { step: 'transfer', itemId, to: 'inventory', quantity: banked };
            }
            return { step: 'acquire', provider: source.provider, deficits: [deficit], prerequisites: [] };
        }
        if (source.provider === 'fish' || source.provider === 'fishing-tackle') {
            return { step: 'acquire', provider: source.provider, deficits: [deficit], prerequisites: [] };
        }
        if (quantity !== 1) throw new Error('The ammo mould provider supplies one reusable tool.');
        // A quest in progress may already permit free replacement. Its journal
        // text must be checked before deciding whether to resume or reclaim.
        const prerequisites: ItemPrerequisite[] = state.questJournal?.[7356] === 'not-started'
            ? [{ type: 'quest', task: 'dwarf-cannon' }] : [];
        return { step: 'acquire', provider: source.provider, deficits: [deficit], prerequisites };
    }
    if (runes.length) return { step: 'acquire', provider: 'rune', deficits: runes, prerequisites: [] };
    if (!ores.length) return { step: 'satisfied' };
    const level = Math.max(...ores.map(({ ore }) => miningResources[ore].level));
    return { step: 'acquire', provider: 'mine', deficits: ores, prerequisites: [{ type: 'level', skill: 'Mining', level }] };
}
