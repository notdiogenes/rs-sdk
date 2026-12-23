import { cutProductName, fletchingSelection, fletchingStages, fletchingStringingRecipe, isFletchingTask,
    minimumFletchingLevel, type FletchingSelection } from './fletching-selection';
import { automaticWoodcuttingTrees, woodcuttingSelection, woodcuttingTrees, type WoodcuttingTree } from './woodcutting-routes';

type Levels = { Fletching?: number; Woodcutting?: number };
const verb = (mode: string) => mode === 'bank' ? 'Bank' : 'Drop';
const logs = (tree: WoodcuttingTree) => tree === 'normal' ? 'regular logs' : woodcuttingTrees[tree].label.toLowerCase() + ' logs';
const range = (skill: string, from: number, until: number) => `${skill} ${from} → ${until}`;

function cuttingSteps(tree: WoodcuttingTree | 'auto', mode: string, target: number, current?: number) {
    const options = tree === 'auto' ? automaticWoodcuttingTrees : [tree];
    return options.flatMap((species, i) => {
        const { level, log } = woodcuttingTrees[species];
        const next = options[i + 1];
        const until = next ? Math.min(woodcuttingTrees[next].level, target) : target;
        const from = Math.max(current ?? 1, level);
        if (from >= until) return [];
        return [{ key: 'chop-' + species, image: log, title: `Chop ${logs(species)}`, detail: range('Woodcutting', from, until),
            explanation: { decision: `${verb(mode)} the logs when the backpack fills. Grove selection accounts for tree count, travel${mode === 'bank' ? ' and the trip to the bank' : ''}.` } }];
    });
}

function bowSteps(selection: FletchingSelection, target: number, current?: number) {
    return fletchingStages(selection, target).flatMap(({ tree, product, item, level, until }) => {
        const from = Math.max(level, current ?? 1);
        if (from >= until) return [];
        return [{ key: 'cut-' + item, image: item, title: 'Make ' + cutProductName(tree, product),
            detail: range('Fletching', from, until), explanation: {
                purpose: `Use a knife on ${logs(tree)}. ${verb(selection.mode)} the finished products.`,
                decision: `Use eligible logs from the backpack and bank first. Cutting ${logs(tree)} requires Woodcutting ${woodcuttingTrees[tree].level}.`,
            } }];
    });
}

// Enrich existing level rows in place so a forecast can never award progress
// or create a second finish condition. The controller owns the active status.
export function artisanProgression(task: string, target: number, levels: Levels) {
    if (task === 'train-woodcutting' || task === 'train-woodcutting-drop' || /^chop-\w+-(bank|drop)$/.test(task)) {
        const { tree, mode } = woodcuttingSelection(task);
        const unlock = tree === 'auto' ? 1 : woodcuttingTrees[tree].level;
        return { skill: 'Woodcutting', unlock, prep: cuttingSteps('auto', mode, unlock, levels.Woodcutting),
            rows: cuttingSteps(tree, mode, target, levels.Woodcutting) };
    }
    if (task !== 'train-fletching' && !isFletchingTask(task)) return;
    const selection = fletchingSelection(task);
    const { tree, mode } = selection;
    const recipe = fletchingStringingRecipe(selection);
    const unlock = minimumFletchingLevel(selection);
    const prep = bowSteps({ tree: 'auto', product: 'auto', mode }, unlock, levels.Fletching);
    const rows = bowSteps(selection, target, levels.Fletching);
    if (recipe) {
        const bows = cutProductName(recipe.tree, recipe.cut);
        rows.push({ key: 'string-' + recipe.item, image: recipe.item,
            title: `String and ${verb(mode).toLowerCase()} ${bows}`,
            detail: range('Fletching', Math.max(unlock, levels.Fletching ?? 1), target),
            explanation: {
                purpose: `Use one bow string per bow from the backpack or bank. String matching unstrung bows first.`,
                decision: `When those run out, cut ${logs(recipe.tree)} into ${bows} with a knife, then string them.`,
            } });
    }
    const wood = tree !== 'auto' ? woodcuttingTrees[tree].level : 1;
    const source = tree !== 'auto' && wood > 1 ? {
        level: wood, title: `Woodcutting ${wood} for ${logs(tree)}`,
        explanation: {
            purpose: `Only chop when the backpack and bank have no ${recipe ? 'matching unstrung bows or ' : ''}${logs(tree)} left.`,
            decision: `Chopping earns Woodcutting XP. This activity ends at Fletching ${target}.`,
        },
        children: cuttingSteps('auto', mode, wood, levels.Woodcutting),
    } : undefined;
    return { skill: 'Fletching', unlock, prep, source, rows };
}
