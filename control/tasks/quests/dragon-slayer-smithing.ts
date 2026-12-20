import { gatherOre } from '../gather-ore';
import { doFaladorFurnaceAction } from '../falador-steel-cannonballs';
import { auditEvent, auditOperation } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { reportTaskActivity } from '../../dashboard-task-activity';
import { nextRequirement, type RequirementSource } from '../../requirements';
import { carriedMiningPickaxe, createSupplyResolver } from '../supply-requirements';
import { questSkill } from './quest-combat';
import { continueDialog, itemNamed, prepareQuestStep, questPhase, readQuest, walk, type QuestContext } from './shared';

const faladorBank = [2947, 3368] as const;
const westVarrockBank = [3185, 3435] as const;
const doricAnvil = [2951, 3451] as const;
const varrockAnvil = [3187, 3424] as const;
const canUseDoricAnvil = (ctx: QuestContext) => readQuest(ctx, 7336) === 'complete';
const stock = { copper: 'Copper ore', tin: 'Tin ore', iron: 'Iron ore', coal: 'Coal' } as const;
type Ore = keyof typeof stock;

const keep = /^(?:crandor map|map part|maze key|dragonfire shield|hammer|plank|nails|.*pickaxe|.* bar|.* ore|coal|coins)$/i;
const keepForSteel = /^(?:crandor map|map part|maze key|dragonfire shield|hammer|plank|nails|.*pickaxe|steel bar|iron ore|coal|coins)$/i;

function count({ sdk }: QuestContext, name: string) {
    return sdk.countInventoryItems(itemNamed(name));
}

// Training at this stage must keep the map, ship parts and hammer in the
// backpack. The shared gatherer can work without depositing the quest kit.
export async function collectShipOre(ctx: QuestContext, ore: Ore, amount: number) {
    if (count(ctx, stock[ore]) >= amount) return;
    reportTaskActivity(`Mining ${stock[ore].toLowerCase()} for Dragon Slayer Smithing`);
    await gatherOre(ctx, ore, amount, () => ctx.sdk.getInventory().length >= 28, {
        preferredArea: faladorBank, avoidCombat: true,
    });
    if (count(ctx, stock[ore]) < amount) throw new Error('No space for ' + stock[ore] + ' in the ship kit.');
}

async function smeltSteel(ctx: QuestContext, target: number) {
    const life = ctx.sdk.getState()?.player?.lifeId;
    while (count(ctx, 'Steel bar') < target) {
        await doFaladorFurnaceAction(ctx, 'steel', life);
    }
}

async function smithAvailable(ctx: QuestContext, metal: 'Bronze' | 'Iron' | 'Steel', product: string, enough: () => boolean) {
    const name = metal + ' bar';
    if (!count(ctx, name) || enough()) return;
    const useDoric = canUseDoricAnvil(ctx);
    const anvil = useDoric ? doricAnvil : varrockAnvil;
    reportTaskActivity(`Smithing ${product === 'steel nails' ? product : product + 's'} at ${useDoric ? "Doric's anvil" : 'the west Varrock anvil'}`);
    await walk(ctx, anvil[0], anvil[1], 1);
    let misses = 0;
    while (count(ctx, name) && !enough()) {
        await ctx.sdk.waitForTicks(2);
        if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx);
        const before = count(ctx, name);
        const result = await auditOperation('dragon-slayer-smith-ship-supply', 'Work a bar at the anvil',
            { metal, product, smithing: questSkill(ctx, 'Smithing') }, () => ctx.sdk.getState(),
            () => ctx.bot.smithAtAnvil(product, { barPattern: itemNamed(name) }), action => ({
                outcome: count(ctx, name) < before ? 'complete' : 'unconfirmed', message: action.message,
                reason: action.reason, remainingBars: count(ctx, name), smithing: questSkill(ctx, 'Smithing'),
                dialogOptions: ctx.sdk.getDialog()?.options.map(option => option.text),
            }));
        if (count(ctx, name) < before) misses = 0;
        else if (++misses >= 3 || result.reason === 'no_bars' || result.reason === 'level_too_low') {
            throw new Error(`Could not smith ${product}: ${result.message}`);
        }
    }
    await ctx.sdk.waitForTicks(2);
    if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx);
}

type ShipNeed = 'nails' | 'smithing' | 'training-bank' | 'steel' | 'steel-bank' | 'iron' | 'coal' |
    'iron-mining' | 'coal-mining' | 'pickaxe';
type ShipSource = RequirementSource<ShipNeed, () => Promise<void>>;

export async function makeShipNails(ctx: QuestContext) {
    const { sdk } = ctx;
    const needed = () => Math.max(0, 12 - count(ctx, 'Nails'));
    if (!needed()) return;
    questPhase('dragon-slayer-smith-ship-nails', 'Preparing to smith steel nails for the Lady Lumbridge');
    const qualified = () => questSkill(ctx, 'Smithing') >= 34;
    const bars = () => Math.ceil(needed() / 2);
    const missingSteel = () => Math.max(0, bars() - count(ctx, 'Steel bar'));
    const missingIron = () => Math.max(0, missingSteel() - count(ctx, stock.iron));
    const missingCoal = () => Math.max(0, 2 * missingSteel() - count(ctx, stock.coal));
    const mining = () => questSkill(ctx, 'Mining');
    const pick = () => {
        const state = sdk.getState();
        return !!state && !!carriedMiningPickaxe(state);
    };
    const resolver = createSupplyResolver(ctx, {
        withdraw: (items, slots, withdrawAny, visit) =>
            prepareQuestStep(ctx, { ...visit, slots, keep, withdraw: items, withdrawAny, bank: 'nearest' }),
    });
    const trainingStockChecked = new Set<string>();
    const trainingMetal = () => questSkill(ctx, 'Smithing') >= 15 ? 'Iron bar' : 'Bronze bar';
    let steelBankChecked = false;
    const checks: Record<ShipNeed, () => boolean> = {
        nails: () => !needed(),
        smithing: qualified,
        'training-bank': () => trainingStockChecked.has(trainingMetal()),
        steel: () => !missingSteel(),
        'steel-bank': () => steelBankChecked || !missingIron() && !missingCoal(),
        iron: () => !missingIron(),
        coal: () => !missingCoal(),
        'iron-mining': () => mining() >= 15,
        'coal-mining': () => mining() >= 30,
        pickaxe: pick,
    };
    async function bankTrainingBars() {
        const withdraw = [{ name: 'Bronze bar', count: 8 }];
        if (questSkill(ctx, 'Smithing') >= 15) withdraw.unshift({ name: 'Iron bar', count: 8 });
        await prepareQuestStep(ctx, {
            bank: canUseDoricAnvil(ctx) ? faladorBank : westVarrockBank, slots: 8 * withdraw.length, keep, withdraw,
        });
        for (const bar of withdraw) trainingStockChecked.add(bar.name);
    }

    async function trainSmithing() {
        const before = sdk.getSkill('Smithing')?.experience ?? 0;
        if (questSkill(ctx, 'Smithing') >= 15 && count(ctx, 'Iron bar')) {
            await smithAvailable(ctx, 'Iron', 'iron dagger', qualified);
        } else {
            if (!count(ctx, 'Bronze bar')) await resolver.ensureBronzeBar(9);
            await smithAvailable(ctx, 'Bronze', 'bronze dagger', qualified);
        }
        const after = sdk.getSkill('Smithing')?.experience ?? 0;
        auditEvent('check', 'dragon-slayer-smithing-progress', {
            outcome: after > before ? 'complete' : 'unconfirmed', before, after, level: questSkill(ctx, 'Smithing'),
        });
        if (after <= before) throw new Error('No Smithing XP was observed while preparing Dragon Slayer nails');
    }

    async function bankSteelIngredients() {
        await prepareQuestStep(ctx, { bank: faladorBank, slots: missingIron() + missingCoal(), keep: keepForSteel, withdraw: [
            { name: 'Iron ore', count: missingSteel() }, { name: 'Coal', count: 2 * missingSteel() },
        ] });
        steelBankChecked = true;
    }

    async function trainMining(target: number) {
        while (mining() < target) {
            throwIfExecutionAborted();
            if (sdk.getInventory().length === 28) {
                await prepareQuestStep(ctx, { bank: faladorBank, slots: 8, keep: keepForSteel });
            }
            const before = sdk.getSkill('Mining')?.experience ?? 0;
            await collectShipOre(ctx, 'copper', count(ctx, 'Copper ore') + 1);
            if ((sdk.getSkill('Mining')?.experience ?? 0) <= before) throw new Error('Mining did not award XP during ore preparation');
        }
    }

    async function mineSteelIngredient(ore: 'iron' | 'coal') {
        await prepareQuestStep(ctx, { bank: faladorBank, slots: missingIron() + missingCoal(), keep: keepForSteel });
        await collectShipOre(ctx, ore, missingSteel() * (ore === 'coal' ? 2 : 1));
    }

    function sources(goal: ShipNeed): ShipSource[] {
        switch (goal) {
            case 'nails': return [{
                id: 'smith-nails', requires: ['smithing', 'steel'],
                work: () => smithAvailable(ctx, 'Steel', 'steel nails', checks.nails),
            }];
            case 'smithing': {
                const hasBars = count(ctx, 'Bronze bar') || questSkill(ctx, 'Smithing') >= 15 && count(ctx, 'Iron bar');
                return [{
                    id: hasBars ? 'smith-carried-bars' : 'source-training-bars',
                    requires: hasBars ? [] : ['training-bank'], work: trainSmithing,
                }];
            }
            case 'training-bank': return [{ id: 'withdraw-training-bars', work: bankTrainingBars }];
            case 'steel': return [{
                id: 'smelt-steel', requires: ['steel-bank', 'coal', 'iron'], work: () => smeltSteel(ctx, bars()),
            }];
            case 'steel-bank': return [{ id: 'withdraw-steel-ingredients', work: bankSteelIngredients }];
            case 'iron': return [{
                id: 'mine-iron', requires: ['iron-mining', 'pickaxe'],
                work: () => mineSteelIngredient('iron'),
            }];
            case 'coal': return [{
                id: 'mine-coal', requires: ['coal-mining', 'pickaxe'],
                work: () => mineSteelIngredient('coal'),
            }];
            case 'iron-mining': return [{ id: 'train-mining-for-iron', requires: ['pickaxe'], work: () => trainMining(15) }];
            case 'coal-mining': return [{ id: 'train-mining-for-coal', requires: ['pickaxe'], work: () => trainMining(30) }];
            case 'pickaxe': return [{ id: 'resolve-mining-pickaxe', work: async () => { await resolver.ensureMiningPickaxe(); } }];
        }
    }

    while (needed()) {
        throwIfExecutionAborted();
        const step = nextRequirement<ShipNeed, ShipSource>('nails', { key: goal => goal, met: goal => checks[goal](), sources });
        if (!step) throw new Error(`Could not resolve the remaining ${needed()} steel nails.`);
        auditEvent('decision', 'dragon-slayer-ship-nails-source', { path: step.path });
        await step.source.work();
        if (step.goal !== 'smithing' && !checks[step.goal]()) throw new Error(`Could not verify ship nail requirement: ${step.goal}.`);
    }
}
