import { woodcuttingTrees, type WoodcuttingMode, type WoodcuttingTree } from './woodcutting-routes';

export const bowString = { id: 1777, name: 'Bow string' };
export const fletchingKnife = { id: 946, name: 'Knife' };

export const fletchingProducts = {
    shafts: { label: 'Arrow shafts', option: 'arrow shaft' },
    shortbow: { label: 'Unstrung shortbows', option: 'shortbow' },
    longbow: { label: 'Unstrung longbows', option: 'longbow' },
    'strung-shortbow': { label: 'Strung shortbows', unstrung: 'shortbow' },
    'strung-longbow': { label: 'Strung longbows', unstrung: 'longbow' },
} as const;

type Product = keyof typeof fletchingProducts;
type StrungProduct = 'strung-shortbow' | 'strung-longbow';
type CutProduct = Exclude<Product, StrungProduct>;
type Recipe = { level: number; item: number };
type BowRecipe = Recipe & { strung: number };
type Recipes = Record<'shortbow' | 'longbow', BowRecipe> & { shafts?: Recipe };

export const fletchingRecipes: Record<WoodcuttingTree, Recipes> = {
    normal: { shafts: { level: 1, item: 52 }, shortbow: { level: 5, item: 50, strung: 841 }, longbow: { level: 10, item: 48, strung: 839 } },
    oak: { shortbow: { level: 20, item: 54, strung: 843 }, longbow: { level: 25, item: 56, strung: 845 } },
    willow: { shortbow: { level: 35, item: 60, strung: 849 }, longbow: { level: 40, item: 58, strung: 847 } },
    maple: { shortbow: { level: 50, item: 64, strung: 853 }, longbow: { level: 55, item: 62, strung: 851 } },
    yew: { shortbow: { level: 65, item: 68, strung: 857 }, longbow: { level: 70, item: 66, strung: 855 } },
    magic: { shortbow: { level: 80, item: 72, strung: 861 }, longbow: { level: 85, item: 70, strung: 859 } },
};

export type FletchingSelection = {
    tree: WoodcuttingTree | 'auto';
    product: Product | 'auto';
    mode: WoodcuttingMode;
    tickManipulation?: boolean;
};

export type FletchingTask = `fletch-${FletchingSelection['tree']}-${FletchingSelection['product']}-${WoodcuttingMode}`;

const modes = ['bank', 'drop'] as const;
const automaticTrees = ['maple', 'willow', 'oak', 'normal'] as const;
const products = ['longbow', 'shortbow', 'shafts'] as const;
const strungProducts = ['strung-shortbow', 'strung-longbow'] as const;
export const fletchingTasks: readonly FletchingTask[] = [
    'fletch-auto-auto-drop',
    ...(Object.keys(fletchingRecipes) as WoodcuttingTree[]).flatMap(tree =>
        (['auto', ...Object.keys(fletchingRecipes[tree]) as CutProduct[], ...strungProducts] as const).flatMap(product =>
            modes.map(mode => `fletch-${tree}-${product}-${mode}` as const),
        ),
    ),
];

export function isFletchingTask(task: string): task is FletchingTask {
    return (fletchingTasks as readonly string[]).includes(task);
}

export function fletchingSelection(task: FletchingTask | 'train-fletching'): FletchingSelection {
    if (task === 'train-fletching') return { tree: 'auto', product: 'auto', mode: 'bank' };
    const [, tree, ...parts] = task.split('-');
    const mode = parts.pop() as WoodcuttingMode;
    return { tree: tree as FletchingSelection['tree'], product: parts.join('-') as FletchingSelection['product'], mode };
}

function isStrungProduct(product: FletchingSelection['product']): product is StrungProduct {
    return product === 'strung-shortbow' || product === 'strung-longbow';
}

export function fletchingStringingRecipe({ tree, product }: FletchingSelection) {
    if (tree === 'auto' || !isStrungProduct(product)) return;
    const bow = fletchingProducts[product].unstrung;
    const { level, item, strung } = fletchingRecipes[tree][bow];
    return { tree, log: woodcuttingTrees[tree].log, cut: bow, level, unstrung: item, item: strung };
}

export function fletchingProductName({ tree, product }: FletchingSelection) {
    if (tree === 'auto' || product === 'auto') return;
    if (product === 'shafts') return 'arrow shafts';
    const logs = woodcuttingTrees[tree].label.toLowerCase();
    if (isStrungProduct(product)) return `strung ${logs} ${fletchingProducts[product].unstrung}s`;
    return `unstrung ${logs} ${product}s`;
}

export function minimumFletchingLevel(selection: FletchingSelection): number {
    const { tree, product } = selection;
    if (tree === 'auto') return 1;
    if (isStrungProduct(product)) return fletchingStringingRecipe(selection)!.level;
    return product === 'auto' ? Math.min(...Object.values(fletchingRecipes[tree]).map(recipe => recipe.level))
        : fletchingRecipes[tree][product]!.level;
}

export function fletchingChoices({ tree, product }: FletchingSelection, level: number) {
    if (isStrungProduct(product)) return [];
    const species = tree === 'auto' ? automaticTrees : [tree];
    const requested = product === 'auto' ? products : [product];
    return species.flatMap(tree => {
        const selected = requested.find(product => (fletchingRecipes[tree][product]?.level ?? Infinity) <= level);
        return selected ? [{ tree, log: woodcuttingTrees[tree].log, product: fletchingProducts[selected].option,
            item: fletchingRecipes[tree][selected]!.item }] : [];
    });
}

export function fletchingOutputIds(selection: FletchingSelection) {
    const { tree, product } = selection;
    if (isStrungProduct(product)) {
        const recipe = fletchingStringingRecipe(selection);
        return new Set(recipe ? [recipe.item] : []);
    }
    const species = tree === 'auto' ? automaticTrees : [tree];
    return new Set(species.flatMap(tree => (product === 'auto' ? products : [product]).flatMap(product => {
        const recipe = fletchingRecipes[tree][product];
        return recipe ? [recipe.item] : [];
    })));
}

export function fletchingBankItem(selection: FletchingSelection) {
    const { tree, product, mode } = selection;
    if (mode !== 'bank' || tree === 'auto' || product === 'auto') return;
    const id = isStrungProduct(product) ? fletchingStringingRecipe(selection)?.item : fletchingRecipes[tree][product]?.item;
    const name = fletchingProductName(selection);
    if (id !== undefined && name) return { id, name };
}

// The same choice ordering drives the trainer and its level-by-level forecast.
// These are preferred recipes. A carried lower tier can still be used first.
export function fletchingStages(selection: FletchingSelection, target: number) {
    const levels = Object.values(fletchingRecipes).flatMap(recipes => Object.values(recipes).map(r => r.level));
    const changes = [...new Set(levels)].sort((a, b) => a - b).flatMap(level => {
        const choice = fletchingChoices(selection, level)[0];
        return choice && level < target && choice.item !== fletchingChoices(selection, level - 1)[0]?.item
            ? [{ ...choice, level }] : [];
    });
    return changes.map((choice, i) => ({ ...choice, until: changes[i + 1]?.level ?? target }));
}

export function cutProductName(tree: WoodcuttingTree, product: string) {
    return product === fletchingProducts.shafts.option ? fletchingProducts.shafts.label.toLowerCase()
        : (tree === 'normal' ? '' : woodcuttingTrees[tree].label.toLowerCase() + ' ') + product + 's';
}
