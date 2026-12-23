import { bowString, fletchingKnife, cutProductName, fletchingSelection, fletchingStages, fletchingStringingRecipe, isFletchingTask,
    minimumFletchingLevel, type FletchingSelection } from './fletching-selection';
import { automaticWoodcuttingTrees, woodcuttingSelection, woodcuttingTrees, type WoodcuttingTree } from './woodcutting-routes';

type Levels = { Fletching?: number; Woodcutting?: number };
type Bank = readonly { id: number; count: number }[] | undefined;
const stock = (bank: Bank, ...items: [number, string][]) => bank &&
    'Last bank reading · ' + items.map(([id, name]) =>
        name + ' × ' + (bank.find(item => item.id === id)?.count ?? 0).toLocaleString('en-US')).join(' · ');
const verb = (mode: string) => mode === 'bank' ? 'Bank' : 'Drop';
const logs = (tree: WoodcuttingTree) => tree === 'normal' ? 'regular logs' : woodcuttingTrees[tree].label.toLowerCase() + ' logs';
const range = (skill: string, from: number, until: number) => `${skill} ${from} → ${until}`;

function cuttingSteps(tree: WoodcuttingTree | 'auto', mode: string, target: number, current?: number, bank?: Bank) {
    const options = tree === 'auto' ? automaticWoodcuttingTrees : [tree];
    return options.flatMap((species, i) => {
        const { level, log } = woodcuttingTrees[species];
        const next = options[i + 1];
        const until = next ? Math.min(woodcuttingTrees[next].level, target) : target;
        const from = Math.max(current ?? 1, level);
        if (from >= until) return [];
        return [{ key: 'chop-' + species, image: log, title: `Chop ${logs(species)}`, detail: range('Woodcutting', from, until),
            explanation: { decision: `${woodcuttingTrees[species].label} trees · Woodcutting ${level} · ${verb(mode)} ${logs(species)}`,
                quantity: stock(bank, [log, logs(species)]) } }];
    });
}

function bowSteps(selection: FletchingSelection, target: number, current?: number, bank?: Bank) {
    return fletchingStages(selection, target).flatMap(({ tree, product, item, level, until }) => {
        const from = Math.max(level, current ?? 1);
        if (from >= until) return [];
        return [{ key: 'cut-' + item, image: item, title: 'Make ' + cutProductName(tree, product),
            detail: range('Fletching', from, until), explanation: {
                purpose: `Preferred recipe at Fletching ${level} · ${fletchingKnife.name} + ${logs(tree)}`,
                quantity: stock(bank, [woodcuttingTrees[tree].log, logs(tree)]),
            } }];
    });
}

// Enrich existing level rows in place so a forecast can never award progress
// or create a second finish condition. The controller owns the active status.
export function artisanProgression(task: string, target: number, levels: Levels, bank?: Bank) {
    if (task === 'train-woodcutting' || task === 'train-woodcutting-drop' || /^chop-\w+-(bank|drop)$/.test(task)) {
        const { tree, mode } = woodcuttingSelection(task);
        const unlock = tree === 'auto' ? 1 : woodcuttingTrees[tree].level;
        return { skill: 'Woodcutting', unlock, prep: cuttingSteps('auto', mode, unlock, levels.Woodcutting, bank),
            rows: cuttingSteps(tree, mode, target, levels.Woodcutting, bank) };
    }
    if (task !== 'train-fletching' && !isFletchingTask(task)) return;
    const selection = fletchingSelection(task);
    const { tree, mode } = selection;
    const recipe = fletchingStringingRecipe(selection);
    const unlock = minimumFletchingLevel(selection);
    const prep = bowSteps({ tree: 'auto', product: 'auto', mode }, unlock, levels.Fletching, bank);
    const rows = bowSteps(selection, target, levels.Fletching, bank);
    if (recipe && Math.max(unlock, levels.Fletching ?? 1) < target) {
        const bows = cutProductName(recipe.tree, recipe.cut);
        rows.push({ key: 'string-' + recipe.item, image: recipe.item,
            title: `String and ${verb(mode).toLowerCase()} ${bows}`,
            detail: range('Fletching', Math.max(unlock, levels.Fletching ?? 1), target),
            explanation: {
                purpose: `Fletching ${recipe.level} · unstrung ${bows} + ${bowString.name.toLowerCase()}`,
                quantity: stock(bank, [recipe.unstrung, 'unstrung ' + bows], [bowString.id, 'bow strings']),
            } });
    }
    const wood = tree !== 'auto' ? woodcuttingTrees[tree].level : 1;
    const source = tree !== 'auto' && wood > 1 ? {
        level: wood, title: `Woodcutting ${wood} for ${logs(tree)}`,
        explanation: {
            purpose: `Gathering ${logs(tree)} for ${recipe ? cutProductName(tree, recipe.cut) : 'Fletching'} requires Woodcutting ${wood}.`,
            quantity: stock(bank, [woodcuttingTrees[tree].log, logs(tree)]),
        },
        children: cuttingSteps('auto', mode, wood, levels.Woodcutting, bank),
    } : undefined;
    return { skill: 'Fletching', unlock, prep, source, rows };
}
