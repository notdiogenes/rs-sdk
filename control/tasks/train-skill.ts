import { runScript } from '../../sdk/runner';
import { activity, isActivity } from '../dashboard-task-catalog';
import { trainSkill } from './skill-training';
import { withTaskUpdateCheckpoints } from './update-checkpoint';

if (import.meta.main) {
    const task = process.env.RS_ACTIVITY;
    if (!isActivity(task) || activity(task).script !== 'train-skill.ts') throw new Error('Choose a skill training activity.');
    const skill = activity(task).trains?.[0];
    if (!skill || (process.env.RS_ACTIVITY_SKILL && skill !== process.env.RS_ACTIVITY_SKILL))
        throw new Error('Training activity and skill disagree.');
    const level = Number(process.env.RS_ACTIVITY_TRAINING_LEVEL);
    const result = await runScript(withTaskUpdateCheckpoints(async (ctx, checkpoint) => {
        await ctx.sdk.waitForReady();
        await trainSkill(ctx, task, skill, level, checkpoint);
    }), { printState: false });
    if (!result.success) process.exitCode = 1;
}
