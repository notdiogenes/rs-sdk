// The plan manager owns the old task. Hold only the reply to the real recipe
// request so that cancellation and the next dispatch can be ordered by events.
import { existsSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import { abortable, executionContext } from '../../../../sdk/execution-context';
import { runScript } from '../../../../sdk/runner';
import { parseSteps } from '../../../dashboard-plan';
import { createPlanManager, type PlanBackend } from '../../../dashboard-plan-runner';
import { createArtisanTrainer } from '../../../tasks/quests/artisan-training';

const prefix = process.env.RS_BENCH_TRANSITION;
const scenario = process.env.RS_BENCH_PRIOR;
if (!prefix || !['H01', 'H02'].includes(scenario ?? '') ||
    !/^127\.0\.0\.1:\d+$/.test(process.env.SERVER ?? '') ||
    !/^ws:\/\/127\.0\.0\.1:\d+$/.test(process.env.GATEWAY_URL ?? '')) {
    throw Error('Use a disposable Falador transition fixture.');
}
const bot = process.env.BOT_USERNAME!;
const run = await runScript(async ctx => {
    const { sdk } = ctx;
    await sdk.waitForReady();
    const active = new AbortController();
    const held = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    let releaseTick: number | undefined;
    const use = sdk.sendUseItemOnItem.bind(sdk);
    sdk.sendUseItemOnItem = async (tool, log) => {
        const result = await use(tool, log);
        if (!result.success) throw Error(result.message);
        const menu = await sdk.waitForCondition(s => s.dialog.isOpen &&
            s.dialog.options.some(option => /arrow shafts/i.test(option.text)), 12_000);
        auditEvent('check', 'prior-held', {
            scenario, tick: menu.tick, pack: menu.inventory.length,
            options: menu.dialog.options.map(option => option.text), state: auditFrame(menu),
        });
        held.resolve();
        await release.promise;
        if (scenario === 'H02') {
            auditEvent('check', 'prior-delivered', {
                releaseTick, aborted: active.signal.aborted, connected: sdk.isConnected(), success: result.success,
            });
        }
        return result;
    };

    const status: ReturnType<PlanBackend['status']> = {
        bot, tasks: [], client: { startedAt: new Date().toISOString(), stopping: false }, task: null,
    };
    let work: Promise<void> | undefined;
    const backend: PlanBackend = {
        status: () => status,
        prepare: async () => { await sdk.waitForReady(); },
        observe: async () => sdk.getState() ?? null,
        async start(task) {
            if (task !== 'train-fletching' || work) throw Error('Unexpected prior plan launch');
            status.task = { name: task, startedAt: new Date().toISOString(), stopping: false };
            work = executionContext.run({ ...executionContext.getStore(), signal: active.signal },
                () => createArtisanTrainer(ctx).trainFletching(5));
            work.then(() => held.reject(Error('Prior task completed before stop')), held.reject);
            return 'prior-fletching';
        },
        async stop(reason) {
            if (reason !== 'plan paused' || !work || !status.task) throw Error('Unexpected prior stop');
            active.abort(new Error('Bench plan paused'));
            await abortable(work, active.signal).catch(error => {
                if (error !== active.signal.reason) throw error;
            });
            status.task = null;
        },
    };
    const manager = createPlanManager(dirname(prefix), async () => backend);
    try {
        manager.start(bot, parseSteps([{ task: 'train-fletching', finish: { type: 'forever' } }]));
        while (!work) {
            const plan = manager.get(bot);
            if (!plan || plan.status !== 'running') throw Error(plan?.message ?? 'Prior plan did not start');
            await Bun.sleep(50);
        }
        await held.promise;
        const paused = await manager.pause(bot);
        const state = sdk.getState();
        if (paused?.status !== 'paused' || !active.signal.aborted || status.task || !state?.dialog.isOpen) {
            throw Error('Plan did not yield the client with its production choice still open');
        }
        auditEvent('check', 'prior-stopped', {
            tick: state.tick, plan: paused.status, task: 'train-fletching', state: auditFrame(state),
        });
        if (scenario === 'H02') {
            while (!existsSync(prefix + '.release')) await Bun.sleep(25);
            releaseTick = Number(readFileSync(prefix + '.release', 'utf8'));
        }
        release.resolve();
        await work.catch(error => {
            if (error === active.signal.reason) return;
            if (scenario !== 'H02' || sdk.isConnected() || !/^Not connected/.test(error?.message)) throw error;
        });
    } finally {
        await manager.pause(bot);
        manager.close();
        release.resolve();
        sdk.sendUseItemOnItem = use;
    }
}, { printState: false, onDisconnect: scenario === 'H02' ? 'ignore' : 'error' });
if (!run.success) process.exitCode = 1;
