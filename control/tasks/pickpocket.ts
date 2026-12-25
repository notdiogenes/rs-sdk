import { taskEnv } from '../fleet-task';
import { auditEvent, auditOperation } from '../../sdk/audit-trace';
import { runScript, type ScriptContext } from '../../sdk/runner';
import { reportTaskActivity } from '../dashboard-task-activity';
import { adventure, type PickpocketTarget } from './adventure';
import { pocketOptions } from './pickpocket-timing';
import { leaveTutorial } from './tutorial';
import { withTaskUpdateCheckpoints } from './update-checkpoint';

export const targets: Record<string, PickpocketTarget> = {
    'pickpocket-men': 'men', 'pickpocket-guards': 'guards',
    'pickpocket-knights': 'knights', 'pickpocket-paladins': 'paladins',
    'pickpocket-heroes': 'heroes',
};
export async function runPickpocket(env: Readonly<Record<string, string | undefined>>, connection?: ScriptContext) {
    const target = targets[env.RS_ACTIVITY ?? ''];

    reportTaskActivity('Connecting to the game to start pickpocketing');
    const result = await runScript(withTaskUpdateCheckpoints(async (ctx, checkpoint) => {
        if (!target) throw new Error('Choose a supported pickpocket target.');
        await auditOperation('prepare-pickpocket-client', 'Wait for a live client and finish the required tutorial setup before choosing targets',
            { target, tutorialSetup: target === 'men' }, () => ctx.sdk.getState(),
            async () => {
                if (target === 'men') await leaveTutorial(ctx);
                else await ctx.sdk.waitForReady();
            }, () => ({ outcome: 'ready' }));
        const rawLimit = env.RS_ACTIVITY_SHARK_STOCK_LIMIT;
        const limit = rawLimit ? Number(rawLimit) : undefined;
        if (limit !== undefined && (!Number.isSafeInteger(limit) || limit < 0 || limit > 100_000)) throw new Error('Invalid shark stock threshold.');
        const bank = limit !== undefined || env.RS_ACTIVITY_PICKPOCKET_BANKING === '1';
        const stock = await adventure(ctx, checkpoint).pickpocket(target, bank, undefined, limit, undefined, pocketOptions(env));
        if (stock) auditEvent('milestone', 'pickpocket-shark-stock-low', { ...stock, limit });
    }), { printState: false, connection });

    return result;
}

export function runFleetTask(connection?: ScriptContext) {
    return runPickpocket(taskEnv(), connection);
}

if (import.meta.main) await runFleetTask();
