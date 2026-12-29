import { BROTHERS, TARGET } from './tasks/barrows/context';

const locations = ['bank', 'backpack'] as const;

/** One bank receipt for one full chest. Keep the quantities for a second
 * check at plan handoff, independent of the supervisor's event parser. */
export function barrowsBankObservation(entry?: Record<string, unknown>) {
    if (entry?.kind !== 'milestone' || entry.name !== 'barrows-chest-banked' || entry.truncated ||
        entry.brothers !== BROTHERS.length || entry.potential !== TARGET ||
        !entry.loot || typeof entry.loot !== 'object' || Array.isArray(entry.loot)) return;
    const rows = Object.entries(entry.loot);
    if (!rows.length || rows.length > BROTHERS.length + 1) return;
    const items: number[] = [];
    for (const [key, count] of rows) {
        const id = Number(key);
        // The ordinary drops and the 24 unnoted pieces in barrows_chest.rs2.
        const piece = id >= 4708 && id <= 4738 && id % 2 === 0 || id >= 4745 && id <= 4759 && id % 2 === 1;
        if (String(id) !== key || !Number.isSafeInteger(count) || count <= 0 ||
            (piece ? count !== 1 : ![558, 560, 562, 565, 985, 987, 995, 1149, 4740].includes(id))) return;
        items.push(id);
    }
    const { kind, name, brothers, potential, loot } = entry;
    return { observed: 1, items, barrows: { kind, name, brothers, potential, loot } };
}
export const bankStockFinishRule = {
    label: 'Bank total', evidence: 'verified bank stock', unit: 'items', baseline: 'absolute',
    quantity: { min: 1, max: 100_000, default: 250 },
    milestone: 'mining-bank-target-confirmed',
} as const;

export function bankStockObservation(entry: Record<string, unknown>, target: number, expected?: readonly number[]) {
    if (entry.kind !== 'milestone' || entry.name !== bankStockFinishRule.milestone || entry.target !== target ||
        typeof entry.banked !== 'number' || !Number.isSafeInteger(entry.banked) || entry.banked < target || !expected?.length) return;
    const items = Array.isArray(entry.items) ? entry.items : [entry.item];
    if (items.length === expected.length && expected.every(id => items.includes(id))) return { observed: entry.banked, items: [...expected] };
}

export const supplyFinishRules = {
    'essence-exhausted': {
        label: 'Rune essence runs out', evidence: 'verified restock check', supply: 'Rune essence', locations,
        unit: 'items', baseline: 'absolute',
        item: 1436, milestone: 'runecraft-essence-exhausted',
        observations: { bank: 'bankEssence', backpack: 'essence' },
    },
    'alch-supplies-exhausted': {
        label: 'Yew longbows or Nature runes run out', evidence: 'verified restock check',
        supply: 'Yew longbows or Nature runes', locations, unit: 'items', baseline: 'absolute',
        item: 855, alternativeItem: 561, milestone: 'alch-supplies-exhausted',
        observations: { bank: 'banked', backpack: 'carried' },
    },
    'shark-stock-low': {
        label: 'Cooked shark stock runs low', evidence: 'verified restock check', supply: 'Cooked sharks', locations,
        unit: 'items', baseline: 'absolute',
        item: 385, milestone: 'pickpocket-shark-stock-low', observations: { bank: 'banked', backpack: 'carried' },
        quantity: { min: 0, max: 100_000, default: 0 },
    },
} as const;

export type SupplyFinishType = keyof typeof supplyFinishRules;
export type SupplyFinish = {
    [Type in SupplyFinishType]: { type: Type } & (
        typeof supplyFinishRules[Type] extends { quantity: object } ? { quantity: number } : unknown
    );
}[SupplyFinishType];

export function isSupplyFinishType(type: string): type is SupplyFinishType {
    return Object.hasOwn(supplyFinishRules, type);
}

export function supplyFinishLimit(condition: SupplyFinish) {
    return 'quantity' in condition ? condition.quantity : 0;
}

export function supplyFinishItems(type: SupplyFinishType): readonly number[] {
    const rule = supplyFinishRules[type];
    return 'alternativeItem' in rule ? [rule.item, rule.alternativeItem] : [rule.item];
}

export function supplyFinishObservation(type: SupplyFinishType, entry: Record<string, unknown>, selectedLimit?: number) {
    const rule = supplyFinishRules[type];
    if (entry.kind !== 'milestone' || entry.name !== rule.milestone) return;
    const limit = 'quantity' in rule ? selectedLimit : 0;
    if (limit === undefined || 'quantity' in rule && entry.limit !== limit) return;
    const counts = rule.locations.map(location => entry[rule.observations[location]]);
    if (!counts.every((count): count is number => typeof count === 'number' && Number.isSafeInteger(count) && count >= 0)) return;
    const observed = counts.reduce((sum, count) => sum + count, 0);
    const item = 'alternativeItem' in rule ? entry.itemId : rule.item;
    if (typeof item !== 'number' || !supplyFinishItems(type).includes(item)) return;
    return observed <= limit ? { observed, items: [item] } : undefined;
}
