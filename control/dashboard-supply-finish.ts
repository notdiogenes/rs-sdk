const locations = ['bank', 'backpack'] as const;
export const supplyFinishRules = {
    'essence-exhausted': {
        label: 'Rune essence runs out', evidence: 'verified restock check', supply: 'Rune essence', locations,
        unit: 'items', baseline: 'absolute',
        item: 1436, milestone: 'runecraft-essence-exhausted',
        observations: { bank: 'bankEssence', backpack: 'essence' },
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

export function supplyFinishObservation(type: SupplyFinishType, entry: Record<string, unknown>, selectedLimit?: number) {
    const rule = supplyFinishRules[type];
    if (entry.kind !== 'milestone' || entry.name !== rule.milestone) return;
    const limit = 'quantity' in rule ? selectedLimit : 0;
    if (limit === undefined || 'quantity' in rule && entry.limit !== limit) return;
    const counts = rule.locations.map(location => entry[rule.observations[location]]);
    if (!counts.every((count): count is number => typeof count === 'number' && Number.isSafeInteger(count) && count >= 0)) return;
    const observed = counts.reduce((sum, count) => sum + count, 0);
    return observed <= limit ? { observed, items: [rule.item] } : undefined;
}
