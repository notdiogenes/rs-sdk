import { taskEnv } from '../fleet-task';
import { runScript, type ScriptContext } from '../../sdk/runner';
import { activity, isActivity } from '../dashboard-task-catalog';
import { trainSkill } from './skill-training';
import { withTaskUpdateCheckpoints } from './update-checkpoint';

export function runFleetTask(connection?: ScriptContext) {
    const env = taskEnv();
    const task = env.RS_ACTIVITY;
    if (!isActivity(task) || activity(task).script !== 'train-skill.ts') throw new Error('Choose a skill training activity.');
    const skill = activity(task).trains?.[0];
    if (!skill || (env.RS_ACTIVITY_SKILL && skill !== env.RS_ACTIVITY_SKILL))
        throw new Error('Training activity and skill disagree.');
    const level = Number(env.RS_ACTIVITY_TRAINING_LEVEL);
    return runScript(withTaskUpdateCheckpoints(async (ctx, checkpoint) => {
        await ctx.sdk.waitForReady();
        await trainSkill(ctx, task, skill, level, checkpoint);
    }), { connection, printState: false });
}

if (import.meta.main) await runFleetTask();
