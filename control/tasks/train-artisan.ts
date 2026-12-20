import { runScript } from '../../sdk/runner';
import { reportTaskActivity } from '../dashboard-task-activity';
import { activity, isActivity } from '../dashboard-task-catalog';
import { isCraftingMethod } from '../crafting-selection';
import { fletchingSelection, isFletchingTask } from '../fletching-selection';
import { woodcuttingSelection } from '../woodcutting-routes';
import { createSupplyResolver } from './supply-requirements';
import { createArtisanTrainer } from './quests/artisan-training';
import { withTaskUpdateCheckpoints } from './update-checkpoint';

const task = process.env.RS_ACTIVITY;
if (!isActivity(task) || activity(task).script !== 'train-artisan.ts') {
    throw new Error('Choose a Woodcutting, Fletching, Smithing, or Crafting activity as RS_ACTIVITY.');
}

const [skill] = activity(task).trains ?? [];
const requestedSkill = process.env.RS_ACTIVITY_SKILL;
const tickManipulation = process.env.RS_ACTIVITY_TICK_MANIPULATION === '1';
if (requestedSkill && requestedSkill !== skill) {
    throw new Error(`${activity(task).label} cannot train ${requestedSkill}.`);
}

reportTaskActivity(`Connect to the game for ${skill} training`);
const result = await runScript(withTaskUpdateCheckpoints(async (ctx, checkpoint) => {
    await ctx.sdk.waitForReady();
    if (skill === 'Smithing') {
        // As with the other artisan providers, Fleet Desk stops at the requested base level.
        return createSupplyResolver(ctx, { checkpoint, continuous: true }).trainSmithing(99);
    }
    const trainer = createArtisanTrainer(ctx, { checkpoint });
    // Fleet Desk monitors the finish condition for planned runs.
    const targetLevel = process.env.RS_PLANNED === '1' ? Infinity : 99;
    const quantity = process.env.RS_ACTIVITY_BANK_TARGET;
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
}), { printState: false });

if (!result.success) process.exitCode = 1;
