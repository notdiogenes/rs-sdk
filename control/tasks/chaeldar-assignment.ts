import { runScript, type ScriptContext } from '../../sdk/runner';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { reportTaskActivity } from '../dashboard-task-activity';
import { inspectSlayerAssignment } from './inspect-slayer-assignment';
import { talk, walk } from './quests/shared';

export async function chaeldarAssignment(ctx: ScriptContext) {
    const { sdk } = ctx;
    await sdk.waitForReady();
    const s = sdk.getState();
    if (!s?.inGame || !s.player || s.player.isDead || s.player.combat.inCombat || sdk.getStateAge() > 10000 ||
        s.player.level !== 0 || s.player.worldX < 2368 || s.player.worldX >= 2496 ||
        s.player.worldZ < 4416 || s.player.worldZ >= 4480 || s.player.hp < 65)
        throw new Error('A fresh, healthy, out-of-combat player in Zanaris is required');
    const prior = await inspectSlayerAssignment(ctx);
    if (prior.remaining) {
        auditEvent('milestone', 'existing-slayer-assignment', { ...prior, state: auditFrame(sdk.getState()) });
        return;
    }
    reportTaskActivity('Requesting a Slayer assignment from Chaeldar');
    await walk(ctx, 2444, 4431, 3);
    await talk(ctx, /^chaeldar$/i, [/i need another assignment/i, /okay, great/i]);
    const assigned = await inspectSlayerAssignment(ctx);
    if (!assigned.remaining || !assigned.target) throw new Error('Chaeldar did not assign a task');
    auditEvent('milestone', 'chaeldar-assignment', { ...assigned, state: auditFrame(sdk.getState()) });
    console.log('Chaeldar assignment:', JSON.stringify(assigned));
    await walk(ctx, 2384, 4458, 2);
}

export function runFleetTask(connection?: ScriptContext) {
    return runScript(chaeldarAssignment, { connection, printState: false });
}

if (import.meta.main) await runFleetTask();
