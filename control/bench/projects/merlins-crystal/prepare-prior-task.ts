import { existsSync, readFileSync } from 'node:fs';
import { createArtisanTrainer } from '../../../tasks/quests/artisan-training';
import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import { abortable, executionContext } from '../../../../sdk/execution-context';
import { BotSDK } from '../../../../sdk';
import { runScript } from '../../../../sdk/runner';
import type { ActionResult, BotAction } from '../../../../sdk/types';

const prefix = process.env.RS_MERLINS_PREP_SIGNALS;
const scenario = process.env.RS_MERLINS_PREP_PRIOR_TASK;
if (!prefix || (scenario !== 'H01' && scenario !== 'H02')) throw new Error('Missing preparation task-switch fixture.');

async function signal(path: string) {
    const end = performance.now() + 45_000;
    while (!existsSync(path)) {
        if (performance.now() >= end) throw new Error('Timed out waiting for the preparation task-switch signal.');
        await Bun.sleep(25);
    }
}

const run = await runScript(async ctx => {
    const { sdk } = ctx;
    await sdk.waitForReady();
    const training = new AbortController();
    const hooks = BotSDK.prototype as unknown as {
        sendAction(this: BotSDK, action: BotAction): Promise<ActionResult>;
    };
    const send = hooks.sendAction;
    const observed = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    let releaseTick: number | undefined;
    hooks.sendAction = async function (action) {
        if (action.type !== 'useItemOnItem') return send.call(this, action);
        const before = this.getState();
        const result = await send.call(this, action);
        if (!result.success) throw new Error(result.message);
        const menu = await this.waitForCondition(state =>
            state.dialog.options.some(option => /arrow shafts/i.test(option.text)), 5_000);
        auditEvent('check', 'merlins-crystal-preparation-prior-held', {
            scenario, before: auditFrame(before), menu: auditFrame(menu), options: menu.dialog.options.map(option => option.text),
            action: action.type, dispatchSuccessful: result.success, pack: menu.inventory.length,
        });
        observed.resolve();
        await release.promise;
        if (scenario === 'H02') {
            auditEvent('check', 'merlins-crystal-preparation-prior-delivered', {
                state: auditFrame(this.getState()), releaseTick, priorConnected: this.isConnected(),
                priorAborted: training.signal.aborted, dispatchSuccessful: result.success,
            });
        }
        return result;
    };
    try {
        const trainer = createArtisanTrainer(ctx);
        const work = executionContext.run({ ...executionContext.getStore(), signal: training.signal },
            () => trainer.trainFletching(5));
        const stopped = abortable(work, training.signal).then(
            () => { throw new Error('The previous task completed before cancellation.'); },
            error => {
                if (!training.signal.aborted) throw error;
                auditEvent('check', 'merlins-crystal-preparation-prior-stopped', { state: auditFrame(sdk.getState()), cancelled: true });
            },
        );
        await Promise.race([observed.promise, stopped]);
        await signal(`${prefix}.cancel`);
        training.abort(new Error('The local bench replaced the previous production task.'));
        await stopped;
        if (scenario === 'H02') {
            const path = `${prefix}.release`;
            await signal(path);
            releaseTick = Number(readFileSync(path, 'utf8'));
        }
        release.resolve();
        await work.catch(error => {
            if (error === training.signal.reason) return;
            // The gateway preempts the cancelled controller's connection when the quest joins.
            if (scenario !== 'H02' || sdk.isConnected() || !/^Not connected/.test(error?.message)) throw error;
        });
    } finally {
        hooks.sendAction = send;
    }
}, { printState: false, onDisconnect: scenario === 'H02' ? 'ignore' : 'error' });

if (!run.success) process.exitCode = 1;
