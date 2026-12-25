import { taskEnv } from '../fleet-task';
import { runScript, type ScriptContext } from '../../sdk/runner';
import { reportTaskActivity } from '../dashboard-task-activity';
import { activity, isActivity } from '../dashboard-task-catalog';
import { isCraftingMethod } from '../crafting-selection';
import { fletchingSelection, isFletchingTask } from '../fletching-selection';
import { woodcuttingSelection } from '../woodcutting-routes';
import { createSupplyResolver } from './supply-requirements';
import { createArtisanTrainer } from './quests/artisan-training';
import { withTaskUpdateCheckpoints } from './update-checkpoint';

export async function runArtisanTraining(env: Readonly<Record<string, string | undefined>>, connection?: ScriptContext) {
    const task = env.RS_ACTIVITY;
    if (!isActivity(task) || activity(task).script !== 'train-artisan.ts') {
        throw new Error('Choose a Woodcutting, Fletching, Smithing, or Crafting activity as RS_ACTIVITY.');
    }

    const [skill] = activity(task).trains ?? [];
    const requestedSkill = env.RS_ACTIVITY_SKILL;
    const tickManipulation = env.RS_ACTIVITY_TICK_MANIPULATION === '1';
    if (requestedSkill && requestedSkill !== skill) {
        throw new Error(`${activity(task).label} cannot train ${requestedSkill}.`);
    }

    reportTaskActivity(`Connect to the game for ${skill} training`);
    return runScript(withTaskUpdateCheckpoints(async (ctx, checkpoint) => {
        await ctx.sdk.waitForReady();
        if (skill === 'Smithing') {
            // Inserted work carries its parent's reserve. Fleet Desk monitors direct training requests.
            const level = Number(env.RS_ACTIVITY_SMITHING_LEVEL || 99);
            const reserve = Number(env.RS_ACTIVITY_IRON_RESERVE || 0);
            return createSupplyResolver(ctx, { checkpoint, continuous: true }).trainSmithing(level, reserve);
        }
        const trainer = createArtisanTrainer(ctx, { checkpoint });
        // Fleet Desk monitors the finish condition for planned runs.
        const targetLevel = env.RS_PLANNED === '1' ? Infinity : 99;
        const quantity = env.RS_ACTIVITY_BANK_TARGET;
        const bankTarget = quantity ? Number(quantity) : undefined;
        switch (skill) {
            case 'Woodcutting': {
                return trainer.trainWoodcutting(bankTarget === undefined ? targetLevel : Infinity,
                    { ...woodcuttingSelection(task), tickManipulation }, bankTarget);
            }
            case 'Fletching':
                if (task !== 'train-fletching' && !isFletchingTask(task)) throw new Error('Choose a supported Fletching activity.');
                return trainer.trainFletching(bankTarget === undefined ? targetLevel : Infinity, { ...fletchingSelection(task), tickManipulation }, bankTarget);
            case 'Crafting':
                return trainer.trainStandaloneCrafting(bankTarget === undefined ? targetLevel : Infinity, isCraftingMethod(task) ? task : undefined, bankTarget);
            default: throw new Error('Unknown artisan training skill.');
        }
    }), { printState: false, connection });
}

export function runFleetTask(connection?: ScriptContext) {
    return runArtisanTraining(taskEnv(), connection);
}

if (import.meta.main) await runFleetTask();
