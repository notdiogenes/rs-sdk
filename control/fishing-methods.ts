import { fishRecipes } from '../sdk/fish-recipes';

export const rawFish = Object.fromEntries(Object.entries(fishRecipes).map(([name, recipe]) =>
    [name, { id: recipe.raw, cooking: recipe.level, name: recipe.name, recipe }])) as {
    [K in keyof typeof fishRecipes]: { id: number; cooking: number; name: string; recipe: typeof fishRecipes[K] }
};

export type FishingStage = {
    label: string;
    level: number;
    spot: number;
    guildSpot?: number;
    option: RegExp;
    tool: { id: number; name: string; stock: number };
    fish: (typeof rawFish)[keyof typeof rawFish];
};

// The Catherby NPCs named Fishing spot have different catches even when
// their options have the same label. Match their NPC types as well.
export const stages: FishingStage[] = [
    { label: 'shrimp and anchovies', level: 1, spot: 320, option: /^net$/i,
        tool: { id: 303, name: 'small fishing net', stock: 5 }, fish: rawFish.shrimp },
    { label: 'mackerel and cod', level: 16, spot: 322, guildSpot: 313, option: /^net$/i,
        tool: { id: 305, name: 'big fishing net', stock: 5 }, fish: rawFish.mackerel },
    { label: 'tuna', level: 35, spot: 321, guildSpot: 312, option: /^harpoon$/i,
        tool: { id: 311, name: 'harpoon', stock: 2 }, fish: rawFish.tuna },
    { label: 'lobsters', level: 40, spot: 321, guildSpot: 312, option: /^cage$/i,
        tool: { id: 301, name: 'lobster pot', stock: 2 }, fish: rawFish.lobster },
    { label: 'sharks', level: 76, spot: 322, guildSpot: 313, option: /^harpoon$/i,
        tool: { id: 311, name: 'harpoon', stock: 2 }, fish: rawFish.shark },
];

export const guildStages = stages.flatMap(({ guildSpot, ...stage }) => guildSpot === undefined
    ? [] : [{ ...stage, level: Math.max(68, stage.level), spot: guildSpot }]);

export type FishingArea = 'catherby' | 'guild';
export const fishingAreaName = {catherby:'Catherby',guild:'the Fishing Guild'} as const;
export function fishingStages(area: FishingArea) { return area === 'guild' ? guildStages : stages; }
export function eligibleFishingStage(fishing: number, cooking: number | undefined, area: FishingArea) {
    return fishingStages(area).findLast(entry => fishing >= entry.level && (cooking === undefined || cooking >= entry.fish.cooking));
}

// Same bank-first selection used by the production script; a raw input is
// not a receipt for a cooked product.
export function bankedCookingRecipe(items: readonly {id:number;count:number}[], cooking:number, targetRaw:number,
    trainingCooking:boolean, retained:ReadonlySet<number> = new Set()) {
    const target = Object.values(fishRecipes).find(recipe=>recipe.raw===targetRaw);
    return Object.values(fishRecipes).filter(recipe=>recipe.level<=cooking && !retained.has(recipe.raw))
        .sort((a,b)=>Number(b.raw===targetRaw)-Number(a.raw===targetRaw)||b.level-a.level)
        .find(recipe=>items.some(row=>row.id===recipe.raw && row.count>0) &&
            (recipe.raw===targetRaw || !!target && cooking<target.level || trainingCooking));
}

export const guildToolSpawns: Partial<Record<number, { x:number; z:number; approachX?: number }>> = {
    305: { x: 2605, z: 3395 },
    311: { x: 2605, z: 3396, approachX: 2606 },
    301: { x: 2608, z: 3397 },
};
