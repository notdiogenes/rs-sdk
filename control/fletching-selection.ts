import { woodcuttingTrees, type WoodcuttingMode, type WoodcuttingTree } from './woodcutting-routes';

export const fletchingProducts = {
    shafts: { label: 'Arrow shafts', option: 'arrow shaft' },
    shortbow: { label: 'Unstrung shortbows', option: 'shortbow' },
    longbow: { label: 'Unstrung longbows', option: 'longbow' },
} as const;

type Product = keyof typeof fletchingProducts;
type Recipe = { level: number; item: number };
type Recipes = Partial<Record<Product, Recipe>>;

export const fletchingRecipes: Record<WoodcuttingTree, Recipes> = {
    normal: { shafts: { level: 1, item: 52 }, shortbow: { level: 5, item: 50 }, longbow: { level: 10, item: 48 } },
    oak: { shortbow: { level: 20, item: 54 }, longbow: { level: 25, item: 56 } },
    willow: { shortbow: { level: 35, item: 60 }, longbow: { level: 40, item: 58 } },
    maple: { shortbow: { level: 50, item: 64 }, longbow: { level: 55, item: 62 } },
    yew: { shortbow: { level: 65, item: 68 }, longbow: { level: 70, item: 66 } },
    magic: { shortbow: { level: 80, item: 72 }, longbow: { level: 85, item: 70 } },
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
export const fletchingTasks: readonly FletchingTask[] = [
    'fletch-auto-auto-drop',
    ...(Object.keys(fletchingRecipes) as WoodcuttingTree[]).flatMap(tree =>
        (['auto', ...Object.keys(fletchingRecipes[tree])] as FletchingSelection['product'][]).flatMap(product =>
            modes.map(mode => `fletch-${tree}-${product}-${mode}` as const),
        ),
    ),
];

export function isFletchingTask(task: string): task is FletchingTask {
    return (fletchingTasks as readonly string[]).includes(task);
}

export function fletchingSelection(task: FletchingTask | 'train-fletching'): FletchingSelection {
    if (task === 'train-fletching') return { tree: 'auto', product: 'auto', mode: 'bank' };
    const [, tree, product, mode] = task.split('-') as [string, FletchingSelection['tree'], FletchingSelection['product'], WoodcuttingMode];
    return { tree, product, mode };
}

export function minimumFletchingLevel({ tree, product }: FletchingSelection): number {
    if (tree === 'auto') return 1;
    return product === 'auto' ? Math.min(...Object.values(fletchingRecipes[tree]).map(recipe => recipe.level))
        : fletchingRecipes[tree][product]!.level;
}

export function fletchingChoices({ tree, product }: FletchingSelection, level: number) {
    const species = tree === 'auto' ? automaticTrees : [tree];
    const requested = product === 'auto' ? products : [product];
    return species.flatMap(tree => {
        const selected = requested.find(product => (fletchingRecipes[tree][product]?.level ?? Infinity) <= level);
        return selected ? [{ tree, log: woodcuttingTrees[tree].log, product: fletchingProducts[selected].option,
            item: fletchingRecipes[tree][selected]!.item }] : [];
    });
}

export function fletchingOutputIds({ tree, product }: FletchingSelection) {
    const species = tree === 'auto' ? automaticTrees : [tree];
    return new Set(species.flatMap(tree => (product === 'auto' ? products : [product]).flatMap(product => {
        const recipe = fletchingRecipes[tree][product];
        return recipe ? [recipe.item] : [];
    })));
}

export function fletchingBankItem({ tree, product, mode }: FletchingSelection) {
    if (mode !== 'bank' || tree === 'auto' || product === 'auto') return;
    const recipe = fletchingRecipes[tree][product];
    if (!recipe) return;
    return {
        id: recipe.item,
        name: product === 'shafts' ? 'arrow shafts' : `unstrung ${woodcuttingTrees[tree].label.toLowerCase()} ${product}s`,
    };
}
