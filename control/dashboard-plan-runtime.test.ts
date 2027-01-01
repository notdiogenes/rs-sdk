import { expect, spyOn, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { BotWorldState } from '../sdk/types';
import { parseSteps } from './dashboard-plan';
import { activity, isActivity, type ActivityId } from './dashboard-task-catalog';
import { barrowsBankObservation, supplyFinishRules } from './dashboard-supply-finish';
import { dashboardAudit } from './dashboard-audit';
import { readDashboardAudit } from './dashboard-audit-report';
import { createPlanManager, PlanEditConflict, prerequisiteState, type PlanBackend } from './dashboard-plan-runner';
import { dashboardCommands } from './dashboard-commands';
import { taskUpdateChannel } from './dashboard-task-update';
import * as builtInPolicy from './dashboard-worker-policy';
import type { WorkerRelease } from './dashboard-task-policy-contract';

const bot = 'Scout';
const originalRelease: WorkerRelease = { revision: 'runtime-original', value: builtInPolicy };
const laterRelease = { revision: 'unrelated-code-update', value: builtInPolicy };

async function until(check: () => boolean, waitMs = 8000) {
    const deadline = Date.now() + waitMs;
    while (!check()) {
        if (Date.now() >= deadline) throw new Error('Timed out waiting for the plan transition.');
        await Bun.sleep(20);
    }
}

function fixture() {
    const directory = mkdtempSync(join(process.cwd(), '.plan-runtime-test-'));
    const status: ReturnType<PlanBackend['status']> = { bot, tasks: [], client: null, task: null };
    const game = { tick: 0, inGame: true, player: { worldX: 3222, worldZ: 3222, level: 0 }, skills: [] } as unknown as BotWorldState;
    const settings = {
        safe: false, group: 'dedicated', fresh: true, release: originalRelease,
        savedJournal: undefined as BotWorldState['questJournal'],
        stopGate: undefined as Promise<void> | undefined,
        beforeStart: undefined as (() => Promise<void>) | undefined,
        completion: undefined as NonNullable<typeof status.lastTask>['completion'],
    };
    const started: Array<{ task: string; group: string; revision?: string; elapsedMs: number; pendingFoodReserve?: number }> = [];
    const messages: Array<{ type: string; id: string }> = [];
    const stateEvents: string[] = [];
    const channel = taskUpdateChannel(command => messages.push(command));
    let stopped = 0;
    let manualStops = 0;
    let stopping = false;
    let maskLastTask = false;
    let target: number | undefined;

    function end(extra: Partial<NonNullable<typeof status.lastTask>> = {}) {
        if (!status.task) return;
        const name = status.task.name;
        const runId = `run:${started.length}`;
        const { completion } = extra;
        const items = completion === 'bank-stock' ? isActivity(name) && activity(name).bankStockIds :
            completion && completion !== 'complete' && [supplyFinishRules[completion].item];
        const proof = items && { runId, items: [...items], observed: completion === 'bank-stock' ? target! : 0, at: Date.now() };
        status.lastTask = { name, runId, exitCode: 0, finishedAt: new Date().toISOString(), ...(proof && { proof }), ...extra };
        status.task = null;
    }

    async function stop(runtime: boolean) {
        if (!runtime) {
            manualStops++;
            maskLastTask = true;
        }
        if (stopping) throw new Error('Another demo command is in progress');
        stopped++;
        stopping = true;
        if (status.task) status.task.stopping = true;
        try {
            await settings.stopGate;
            end(runtime && settings.completion ? { completion: settings.completion } : { exitCode: 143 });
        } finally { stopping = false; }
    }

    const backend: PlanBackend = {
        status: () => maskLastTask ? { ...status, lastTask: null } : status,
        async prepare() { status.client = { startedAt: new Date().toISOString(), stopping: false }; },
        async observe() { game.tick++; return settings.fresh ? game : null; },
        readJournal: () => settings.savedJournal,
        async start(task, _skill, _target, _options, release) {
            expect(status.task).toBeNull();
            if (settings.beforeStart) await settings.beforeStart();
            started.push({ task, group: settings.group, revision: release?.revision, elapsedMs: manager.get(bot)!.elapsedMs,
                ...(_options?.pendingFoodReserve && { pendingFoodReserve: _options.pendingFoodReserve }) });
            status.task = { name: task, startedAt: new Date().toISOString(), stopping: false };
            status.lastTask = null;
            maskLastTask = false;
            target = _target;
            return `run:${started.length}`;
        },
        stop: () => stop(false),
        recordStateLoss: () => { stateEvents.push('lost'); },
        recordStateRecovery: () => { stateEvents.push('recovered'); },
        async stopForRuntimeMove(runId) {
            if (!status.task || runId !== `run:${started.length}`) return false;
            await stop(true);
            return true;
        },
        activeUpdate: () => status.task && !status.task.stopping
            ? { runId: `run:${started.length}`, ...channel.state() } : undefined,
        safeForUpdate: () => settings.safe,
        requestCheckpoint: (_run, id) => channel.request(id),
        commitCheckpoint: (_run, id) => channel.commit(id),
        cancelCheckpoint: () => channel.cancel(),
    };
    const open = () => createPlanManager(directory, async () => backend, {
        async load() { return settings.release; },
        current: () => builtInPolicy,
    });
    let manager = open();
    return {
        directory, status, game, backend, get manager() { return manager; }, started, settings, channel, messages, end, stateEvents,
        async reopen() {
            await manager.pause(bot);
            manager.close();
            manager = open();
        },
        stopped: () => stopped, manualStops: () => manualStops,
        async close() {
            settings.stopGate = undefined;
            await manager.pause(bot);
            manager.close();
            rmSync(directory, { recursive: true, force: true });
        },
    };
}

test('retains the running task through two minutes of packet silence and resumes on fresh state', async () => {
    const run = fixture();
    const realNow = Date.now;
    let offset = 0;
    const clock = spyOn(Date, 'now').mockImplementation(() => realNow() + offset);
    try {
        run.manager.start(bot, parseSteps([{ task: 'pickpocket-men', finish: { type: 'forever' } }]));
        await until(() => run.started.length === 1);
        run.settings.fresh = false;
        offset += 120_000;
        await until(() => run.stateEvents.includes('lost'));
        expect(run.manager.get(bot)?.status).toBe('running');
        expect(run.stopped()).toBe(0);
        expect(run.manager.get(bot)?.index).toBe(0);
        run.settings.fresh = true;
        await until(() => run.stateEvents.includes('recovered'));
        expect(run.started).toHaveLength(1);
        expect(run.manager.get(bot)?.elapsedMs).toBeLessThan(10_000);
    } finally {
        clock.mockRestore();
        await run.close();
    }
}, 16_000);

test('reconnects a closed client and relaunches the interrupted saved step', async () => {
    const run = fixture();
    try {
        run.manager.start(bot, parseSteps([{ task: 'pickpocket-men', finish: { type: 'forever' } }]));
        await until(() => run.started.length === 1);
        run.settings.fresh = false;
        run.status.client = null;
        run.end({ exitCode: 143 });
        await until(() => run.status.client !== null);
        expect(run.started).toHaveLength(1);
        run.settings.release = laterRelease;
        run.settings.fresh = true;
        await until(() => run.started.length === 2);
        expect(run.manager.get(bot)?.index).toBe(0);
        expect(run.started[1]?.revision).toBe('runtime-original');
        expect(run.stateEvents).toEqual(['lost', 'recovered']);
    } finally { await run.close(); }
}, 16_000);

test('a hot-loaded activity uses its release metadata for handoff and bank proof', async () => {
    const run = fixture();
    const baseTask = 'fletch-yew-strung-longbow-bank';
    const newTask = 'release-only-fletching' as typeof baseTask;
    const [baseStep] = parseSteps([{ task: baseTask, finish: { type: 'bank-stock', quantity: 25 } }]);
    const meta = activity(baseTask);
    run.game.skills = [{ name: 'Fletching', baseLevel: 99, level: 99, experience: 1 }];
    run.settings.safe = true;
    run.settings.release = { revision: 'new-catalog', value: {
        ...builtInPolicy,
        activity: task => task === newTask ? meta : activity(task),
        isActivity: (task): task is ActivityId => task === newTask || isActivity(task),
        evaluateStep(step, state, elapsedMs, baselines) {
            const decision = builtInPolicy.evaluateStep({ ...step, task: baseTask }, state, elapsedMs, baselines);
            return 'work' in decision ? { work: { ...decision.work, task: newTask } } : decision;
        },
    } };
    try {
        run.manager.start(bot, [{ ...baseStep!, task: newTask }]);
        await until(() => run.started.length === 1);
        const tick = run.game.tick;
        await until(() => run.game.tick > tick);
        expect(run.manager.get(bot)?.status).toBe('running');
        run.end({ completion: 'bank-stock', proof: {
            runId: 'run:1', at: Date.now(), observed: 25, items: [...meta.bankStockIds!],
        } });
        await until(() => run.manager.get(bot)?.status === 'complete');
        expect(run.manager.get(bot)?.lastFinished).toMatchObject({ task: newTask, observed: 25, runId: 'run:1' });
    } finally { await run.close(); }
}, 15_000);

test('saved shark routines resume the current cycle and stop after the requested cycles', async () => {
    const run = fixture();
    const steps = parseSteps([
        { task: 'fish-sharks-cook', finish: { type: 'bank-stock', quantity: 250 } },
        { task: 'pickpocket-men', finish: { type: 'shark-stock-low', quantity: 0 } },
    ]);
    const routine = { name: 'Sharks and pickpocketing', steps, repeat: { type: 'cycles', cycles: 2 } } as const;
    try {
        const saved = run.manager.saveRoutine(routine);
        run.manager.start(bot, [], undefined, saved);
        await until(() => run.started.length === 1);
        run.end({ completion: 'bank-stock' });
        await until(() => run.started.length === 2);
        run.end({ completion: 'shark-stock-low' });
        await until(() => run.started.length === 3);
        expect(run.manager.get(bot)).toMatchObject({ cycles: 1, index: 0 });

        await run.reopen();
        expect(run.manager.listRoutines()).toEqual([saved]);
        run.manager.resume(bot);
        await until(() => run.started.length === 4);
        run.end({ completion: 'bank-stock' });
        await until(() => run.started.length === 5);
        run.end({ completion: 'shark-stock-low' });
        await until(() => run.manager.get(bot)?.status === 'complete');
        expect(run.started.map(entry => entry.task)).toEqual([
            'fish-sharks-cook', 'pickpocket-men', 'fish-sharks-cook', 'fish-sharks-cook', 'pickpocket-men',
        ]);
        expect(run.manager.get(bot)).toMatchObject({ cycles: 2, index: 2, message: 'Completed 2 cycles.' });
    } finally { await run.close(); }
}, 30_000);

test('an updated routine changes the finish conditions and repeat rule for every linked bot', async () => {
    const run = fixture();
    const steps = parseSteps([
        { task: 'fish-sharks-cook', finish: { type: 'bank-stock', quantity: 250 } },
        { task: 'pickpocket-men', finish: { type: 'shark-stock-low', quantity: 0 } },
    ]);
    const updatedSteps = parseSteps([steps[0], { task: 'pickpocket-men', finish: { type: 'shark-stock-low', quantity: 5 } }]);
    try {
        const saved = run.manager.saveRoutine({ name: 'Shark supply', steps, repeat: { type: 'forever' } }, null);
        run.manager.start('Reserve', steps, saved.repeat);
        const reserve = (await run.manager.pause('Reserve'))!;
        run.manager.update('Reserve', [], reserve.revision, undefined, undefined, saved);
        run.manager.start('Independent', steps, saved.repeat);
        await run.manager.pause('Independent');
        const independent = run.manager.get('Independent');
        run.manager.start(bot, [], undefined, saved);
        await until(() => run.started.length === 1);

        const edited = run.manager.saveRoutine({ name: 'SHARK SUPPLY', steps: updatedSteps }, saved.revision);
        expect(edited.name).toBe(saved.name);
        expect(() => run.manager.saveRoutine(saved, saved.revision)).toThrow(PlanEditConflict);
        expect(() => run.manager.start('Stale', [], undefined, saved)).toThrow(PlanEditConflict);
        expect(run.manager.get('Independent')).toEqual(independent);
        expect(run.manager.get('Reserve')).toMatchObject({ status: 'paused', steps: updatedSteps, routine: { revision: edited.revision } });
        expect(run.manager.get('Reserve')?.repeat).toBeUndefined();
        await until(() => run.manager.get(bot)?.routine?.revision === edited.revision);
        expect(run.manager.get(bot)).toMatchObject({ status: 'running', index: 0, steps: updatedSteps });
        expect(run.manager.get(bot)?.repeat).toBeUndefined();
        expect(run.stopped()).toBe(0);

        run.end({ completion: 'bank-stock' });
        await until(() => run.started.length === 2);
        run.end({ completion: 'shark-stock-low' });
        await until(() => run.manager.get(bot)?.status === 'complete');
        expect(run.started.map(entry => entry.task)).toEqual(['fish-sharks-cook', 'pickpocket-men']);

        const repeating = run.manager.saveRoutine({ ...edited, repeat: { type: 'cycles', cycles: 3 } }, edited.revision);
        await run.reopen();
        expect(run.manager.get(bot)).toMatchObject({ status: 'paused', index: 0, routine: { revision: repeating.revision },
            repeat: { type: 'cycles', cycles: 3 } });
        expect(run.manager.get('Reserve')?.routine?.revision).toBe(repeating.revision);
        expect(run.manager.get('Independent')).toEqual(independent);
        expect(run.started).toHaveLength(2);
    } finally { await run.close(); }
}, 30_000);

test('an alternate bank finish requires the selected items and the current run’s evidence', async () => {
    const run = fixture();
    const steps = parseSteps(Array.from({ length: 2 }, () => ({ task: 'fish-sharks-cook', finish: { type: 'minutes', minutes: 30, version: 1,
        anyOf: [{ type: 'bank-stock', quantity: 250 }] } })));
    const proof = (runId: string, item: number) => ({ runId, items: [item], observed: 251, at: Date.now() });
    try {
        run.manager.start(bot, steps);
        await until(() => run.started.length === 1);
        run.end({ completion: 'bank-stock', proof: proof('run:1', 383) });
        await until(() => run.manager.get(bot)?.evidenceWait?.includes('verified completion') === true);
        expect(run.manager.get(bot)?.index).toBe(0);
        run.status.lastTask!.proof = proof('run:1', 385);
        await until(() => run.started.length === 2);
        expect(run.manager.get(bot)?.lastFinished).toMatchObject({ finish: { type: 'bank-stock', quantity: 250 }, observed: 251, runId: 'run:1' });
        run.end({ completion: 'bank-stock', proof: proof('run:1', 385) });
        await until(() => run.manager.get(bot)?.evidenceWait?.includes('verified completion') === true);
        expect(run.manager.get(bot)?.index).toBe(1);
        run.status.lastTask!.proof = proof('run:2', 385);
        await until(() => run.manager.get(bot)?.status === 'complete');
        expect(run.manager.get(bot)?.lastFinished).toMatchObject({ stepIndex: 1, runId: 'run:2' });
    } finally { await run.close(); }
}, 25_000);

test('a verified level finish waits for a safe handoff and saves the observed base level', async () => {
    const run = fixture();
    try {
        run.game.skills = [{ name: 'Thieving', baseLevel: 49, level: 50, experience: 1 }];
        run.manager.start(bot, parseSteps([{ task: 'pickpocket-men', finish: { type: 'level', skill: 'Thieving', level: 50, version: 1 } }]));
        await until(() => run.started.length === 1);
        run.game.skills[0]!.baseLevel = 50;
        await until(() => run.manager.get(bot)?.evidenceWait === 'Waiting for a safe handoff.');
        expect(run.manualStops()).toBe(0);
        run.settings.safe = true;
        await until(() => run.manager.get(bot)?.status === 'complete');
        expect(run.manager.get(bot)?.lastFinished).toMatchObject({ observed: 50, source: 'base level', runId: 'run:1' });
    } finally { await run.close(); }
}, 15_000);

test('a Law rune level finish keeps the task running at Draynor until the batch is deposited', async () => {
    const run = fixture();
    try {
        run.game.skills = [{ name: 'Runecraft', baseLevel: 54, level: 54, experience: 150000 }];
        run.game.inventory = [];
        run.settings.safe = true;
        run.manager.start(bot, parseSteps([{ task: 'craft-law-runes', finish: { type: 'level', skill: 'Runecraft', level: 55 } }]));
        await until(() => run.started.length === 1);

        run.game.skills[0]!.baseLevel = 55;
        Object.assign(run.game.player!, { worldX: 3092, worldZ: 3243 });
        run.game.inventory = [{ id: 563, count: 27 } as BotWorldState['inventory'][number]];
        const reachedBank = run.game.tick;
        await until(() => run.game.tick > reachedBank);
        expect(run.manualStops()).toBe(0);
        expect(run.status.task?.name).toBe('craft-law-runes');

        run.game.inventory = [];
        await until(() => run.manager.get(bot)?.status === 'complete');
        expect(run.manualStops()).toBe(1);
        expect(run.manager.get(bot)?.lastFinished).toMatchObject({ observed: 55, source: 'base level', runId: 'run:1' });
    } finally { await run.close(); }
}, 15_000);

test('an older worker boolean does not finish a step, and an edited level goal still needs a safe handoff', async () => {
    const run = fixture();
    run.settings.release = { revision: 'legacy', value: {
        ...builtInPolicy, evaluateFinish: undefined, evaluateStep: undefined, nextWork: () => null, finished: () => true,
    } };
    const steps = (level: number) => parseSteps([{ task: 'pickpocket-men', finish: { type: 'level', skill: 'Thieving', level } }]);
    run.game.skills = [{ name: 'Thieving', baseLevel: 49, level: 49, experience: 1 }];
    try {
        run.manager.start(bot, steps(50));
        await until(() => run.started.length === 1);
        const tick = run.game.tick;
        await until(() => run.game.tick > tick);
        expect(run.manager.get(bot)).toMatchObject({ index: 0, status: 'running' });
        const saved = run.manager.get(bot)!;
        run.manager.update(bot, steps(49), saved.revision);
        await until(() => run.manager.get(bot)?.evidenceWait === 'Waiting for a safe handoff.');
        expect(run.manualStops()).toBe(0);
        run.settings.safe = true;
        await until(() => run.manager.get(bot)?.status === 'complete');
        expect(run.manager.get(bot)?.lastFinished).toMatchObject({ observed: 49, finish: { type: 'level', level: 49 }, runId: 'run:1' });
    } finally { await run.close(); }
}, 16_000);

test('a repeat level goal waits for the current Agility lap to finish', async () => {
    const run = fixture();
    run.settings.safe = true;
    Object.assign(run.game.player!, { worldX: 2485, worldZ: 3420, level: 2 });
    try {
        run.manager.start(bot, parseSteps([{ task: 'train-agility-gnome', finish: { type: 'minutes', minutes: 30 } }]),
            { type: 'level', skill: 'Agility', level: 10 });
        await until(() => run.started.length === 1);
        run.game.skills = [{ name: 'Agility', baseLevel: 10, level: 10, experience: 1 }];
        await until(() => run.manager.get(bot)?.evidenceWait === 'Waiting for a safe handoff.');
        expect(run.manualStops()).toBe(0);
        Object.assign(run.game.player!, { worldX: 2484, worldZ: 3435, level: 0 });
        await until(() => run.manager.get(bot)?.status === 'complete');
        expect(run.manager.get(bot)?.message).toBe('Reached Agility 10.');
        expect(run.manualStops()).toBe(1);
    } finally { await run.close(); }
}, 15_000);

test('replays verified startup checks once after an audit write failure and an empty repeat cycle', async () => {
    const directory = mkdtempSync(join(process.cwd(), '.plan-outbox-test-'));
    const audit = dashboardAudit(directory);
    const reports = new Database(join(directory, 'activity-audit.sqlite'), { readonly: true });
    const readAudit = (params: Record<string, string>) => readDashboardAudit(reports, Date.now(), new URLSearchParams(params));
    const game = {
        tick: 0, inGame: true, player: { worldX: 3222, worldZ: 3222, level: 0 }, skills: [],
        bank: { isOpen: false, items: [{ id: 385, count: 900 }] },
        questJournal: { [activity('cooks-assistant').journal!]: 'complete' },
    } as unknown as BotWorldState;
    let bankReads = 0;
    let failAcknowledgement = true;
    const backend: PlanBackend = {
        status: () => ({ bot, tasks: [], client: { startedAt: new Date().toISOString(), stopping: false }, task: null }),
        async prepare() {},
        async observe() { game.tick++; return game; },
        bankNearby: () => true,
        async readBank() {
            bankReads++;
            return { ...game, bank: { ...game.bank, isOpen: true, items: [{ ...game.bank.items[0]!, count: 252 }] } };
        },
        async start() { throw new Error('Both goals are already met.'); },
        async stop() {},
    };
    const open = () => createPlanManager(directory, async () => backend, undefined, record => {
        audit.recordPlanFinish(record);
        if (failAcknowledgement) throw new Error('Simulated lost audit acknowledgement');
    });
    let manager = open();
    try {
        manager.start(bot, parseSteps([
            { task: 'fish-sharks-cook', finish: { type: 'bank-stock', quantity: 250 },
                requirements: [{ type: 'level', skill: 'Fishing', level: 99 }] },
            { task: 'cooks-assistant', finish: { type: 'complete' } },
        ]), { type: 'forever' });
        await until(() => manager.get(bot)?.status === 'blocked');
        const completed = manager.get(bot)?.lastFinished!;
        expect(completed).toMatchObject({ stepIndex: 1, observed: 'complete', preflight: true });
        expect(bankReads).toBe(1);

        manager.close();
        failAcknowledgement = false;
        manager = open();
        manager.restore();
        manager.resume(bot);
        await until(() => manager.get(bot)?.status === 'blocked');
        expect(manager.get(bot)?.lastFinished).toEqual(completed);
        const report = readAudit({ bot });
        const runs = report && 'runs' in report ? report.runs ?? [] : [];
        expect(runs).toMatchObject([{ task: 'cooks-assistant', status: 'plan-check' }, { task: 'fish-sharks-cook', status: 'plan-check' }]);
        expect(readAudit({ run: runs[1]!.id })).toMatchObject({
            events: [{ name: 'plan-check', data: { observed: 252, items: [385], stepIndex: 0 } }],
        });
        expect(readAudit({ mode: 'insights', bot })).toMatchObject({ sample: { runs: 0 } });
    } finally {
        await manager.pause(bot);
        manager.close();
        reports.close();
        audit.close();
        rmSync(directory, { recursive: true, force: true });
    }
}, 12_000);

test('a safe group move re-arms on reassignment and keeps task release and credited time', async () => {
    const run = fixture();
    try {
        run.manager.start(bot, parseSteps([{ task: 'pickpocket-men', finish: { type: 'minutes', minutes: 40 } }]));
        await until(() => run.started.length === 1);
        expect(run.manager.requestRuntimeMove(bot, 'run:1', 'safe', () => true)).toBe('next-launch');
        run.channel.receive({ type: 'fleet-update-supported' });
        const { index, revision } = run.manager.get(bot)!;
        expect(run.manager.requestRuntimeMove(bot, 'old-run', 'safe', () => true)).toBe('next-launch');

        run.settings.group = 'first';
        expect(run.manager.requestRuntimeMove(bot, 'run:1', 'safe', () => run.settings.group === 'first')).toBe('queued');
        await until(() => run.messages.length === 1);
        const oldId = run.messages[0]!.id;
        run.settings.group = 'second';
        expect(run.manager.requestRuntimeMove(bot, 'run:1', 'safe', () => run.settings.group === 'second')).toBe('queued');
        expect(run.messages[1]).toEqual({ type: 'fleet-update-cancel', id: oldId });
        await until(() => run.messages.length === 3);
        const id = run.messages[2]!.id;
        expect(id).not.toBe(oldId);
        expect(run.manager.requestRuntimeMove(bot, 'run:1', 'safe', () => run.settings.group === 'second')).toBe('queued');
        run.channel.receive({ type: 'fleet-update-ready', id });
        const previous = run.game.tick;
        await until(() => run.game.tick > previous);
        expect(run.messages).toHaveLength(3);
        expect(run.started).toHaveLength(1);
        expect(run.manager.activeUpdate(bot).waiting).toBe(false);

        run.settings.safe = true;
        await until(() => run.messages.length === 4);
        expect(run.messages[3]).toEqual({ type: 'fleet-update-commit', id });
        expect(run.manager.requestRuntimeMove(bot, 'run:1', 'immediate', () => run.settings.group === 'second')).toBe('queued');
        run.channel.receive({ type: 'fleet-update-accepted', id });
        run.settings.group = 'third';
        expect(run.manager.requestRuntimeMove(bot, 'run:1', 'immediate', () => run.settings.group === 'third')).toBe('queued');
        const elapsedMs = run.manager.get(bot)!.elapsedMs;
        run.settings.release = laterRelease;
        run.end({ updateId: id });
        expect(() => run.manager.update(bot,
            parseSteps([{ task: 'pickpocket-men', finish: { type: 'minutes', minutes: 41 } }]), revision)).toThrow('switching');
        await until(() => run.started.length === 2);
        expect(run.started[1]).toEqual({ task: 'pickpocket-men', group: 'third', revision: originalRelease.revision, elapsedMs });
        expect(run.manager.get(bot)).toMatchObject({ status: 'running', index, revision, elapsedMs });
        expect(run.messages).toHaveLength(4);
        expect(run.stopped()).toBe(0);
    } finally { await run.close(); }
}, 26_000);

test('a planned safe group move upgrades to immediate before the checkpoint commits', async () => {
    const run = fixture();
    const gate = Promise.withResolvers<void>();
    try {
        run.manager.start(bot, parseSteps([{ task: 'pickpocket-men', finish: { type: 'forever' } }]));
        await until(() => run.started.length === 1);
        run.channel.receive({ type: 'fleet-update-supported' });
        run.settings.group = 'new';
        const move = (mode: 'safe' | 'immediate') =>
            run.manager.requestRuntimeMove(bot, 'run:1', mode, () => run.settings.group === 'new');
        expect(move('safe')).toBe('queued');
        await until(() => run.messages.length === 1);
        const id = run.messages[0]!.id;
        run.channel.receive({ type: 'fleet-update-ready', id });
        run.settings.stopGate = gate.promise;
        expect(move('immediate')).toBe('relaunching');
        expect(run.messages).toEqual([
            { type: 'fleet-update-request', id },
            { type: 'fleet-update-cancel', id },
        ]);
        await until(() => run.stopped() === 1, 1000);
        expect(move('immediate')).toBe('relaunching');
        expect(move('safe')).toBe('relaunching');
        expect(run.started).toHaveLength(1);
        gate.resolve();
        await until(() => run.started.length === 2);
        expect(run.started[1]).toMatchObject({ task: 'pickpocket-men', group: 'new', revision: originalRelease.revision });
        expect(run.stopped()).toBe(1);
    } finally { gate.resolve(); await run.close(); }
}, 17_000);

test('an immediate group move stops without fresh or safe state and starts exactly one replacement', async () => {
    const run = fixture();
    const gate = Promise.withResolvers<void>();
    try {
        run.manager.start(bot, parseSteps([{ task: 'pickpocket-men', finish: { type: 'minutes', minutes: 40 } }]));
        await until(() => (run.manager.get(bot)?.elapsedMs ?? 0) > 0);
        const { index, revision, elapsedMs } = run.manager.get(bot)!;
        run.settings.fresh = false;
        run.settings.stopGate = gate.promise;
        run.settings.group = 'new';
        expect(run.manager.requestRuntimeMove(bot, 'run:1', 'immediate', () => true)).toBe('relaunching');
        await until(() => run.stopped() === 1, 1000);
        expect(run.started).toHaveLength(1);
        expect(run.messages).toEqual([]);
        gate.resolve();
        run.settings.stopGate = undefined;
        run.settings.release = laterRelease;
        await until(() => run.started.length === 2);
        expect(run.stopped()).toBe(1);
        expect(run.started[1]).toEqual({ task: 'pickpocket-men', group: 'new', revision: originalRelease.revision, elapsedMs });
        expect(run.manager.get(bot)).toMatchObject({ status: 'running', index, revision, elapsedMs });
    } finally { gate.resolve(); await run.close(); }
}, 17_000);

test('a natural completed step launches the next step in the selected group instead of relaunching old work', async () => {
    const run = fixture();
    run.game.skills = [{ name: 'Mining', baseLevel: 15, level: 15, experience: 2411 }];
    try {
        run.manager.start(bot, parseSteps([
            { task: 'mine-iron-bank', finish: { type: 'bank-stock', quantity: 20 } },
            { task: 'pickpocket-men', finish: { type: 'forever' } },
        ]));
        await until(() => run.started.length === 1);
        run.channel.receive({ type: 'fleet-update-supported' });
        run.settings.group = 'new';
        expect(run.manager.requestRuntimeMove(bot, 'run:1', 'safe', () => true)).toBe('queued');
        run.end({ completion: 'bank-stock' });
        expect(run.manager.requestRuntimeMove(bot, 'run:1', 'immediate', () => true)).toBe('next-launch');
        await until(() => run.started.length === 2);
        expect(run.started.map(({ task, group }) => [task, group])).toEqual([
            ['mine-iron-bank', 'dedicated'], ['pickpocket-men', 'new'],
        ]);
        expect(run.manager.get(bot)?.index).toBe(1);
        expect(run.stopped()).toBe(0);
    } finally { await run.close(); }
}, 14_000);

const bankPlan = () => parseSteps([
    { task: 'mine-iron-bank', finish: { type: 'bank-stock', quantity: 20 } },
    { task: 'pickpocket-men', finish: { type: 'forever' } },
]);

test('bank completion drained by an immediate runtime stop is visible and advances the plan', async () => {
    const run = fixture();
    run.game.skills = [{ name: 'Mining', baseLevel: 15, level: 15, experience: 2411 }];
    try {
        run.manager.start(bot, bankPlan());
        await until(() => run.started.length === 1);
        run.settings.completion = 'bank-stock';
        run.settings.group = 'new';
        expect(run.manager.requestRuntimeMove(bot, 'run:1', 'immediate', () => true)).toBe('relaunching');
        await until(() => run.started.length === 2);
        expect(run.started[1]).toMatchObject({ task: 'pickpocket-men', group: 'new' });
        expect(run.manager.get(bot)).toMatchObject({ status: 'running', index: 1 });
        expect(run.manualStops()).toBe(0);
    } finally { await run.close(); }
}, 14_000);

test('pause drains the in-flight runtime stop without a second stop or replaying completed work', async () => {
    const run = fixture();
    run.game.skills = [{ name: 'Mining', baseLevel: 15, level: 15, experience: 2411 }];
    const gate = Promise.withResolvers<void>();
    try {
        run.manager.start(bot, bankPlan());
        await until(() => run.started.length === 1);
        run.settings.completion = 'bank-stock';
        run.settings.group = 'new';
        run.settings.stopGate = gate.promise;
        expect(run.manager.requestRuntimeMove(bot, 'run:1', 'immediate', () => true)).toBe('relaunching');
        await until(() => run.stopped() > 0);
        const paused = run.manager.pause(bot);
        // Give the scheduler a chance to process the pause while stop is busy.
        await Bun.sleep(2600);
        expect(run.manualStops()).toBe(0);
        expect(run.started).toHaveLength(1);
        gate.resolve();
        expect(await paused).toMatchObject({ status: 'paused', index: 1 });
        expect(run.stopped()).toBe(1);
        expect(run.started).toHaveLength(1);
    } finally { gate.resolve(); await run.close(); }
}, 13_000);

test('a temporary command holds the plan at the accepted checkpoint and resumes its credited time and release', async () => {
    const run = fixture();
    const finishCommand = Promise.withResolvers<void>();
    const restartEntered = Promise.withResolvers<void>();
    const restartAllowed = Promise.withResolvers<void>();
    let commandStarted = false;
    let commandSettled = false;
    try {
        run.manager.start(bot, parseSteps([{ task: 'pickpocket-men', finish: { type: 'minutes', minutes: 30 } }]));
        await until(() => run.started.length === 1);
        run.channel.receive({ type: 'fleet-update-supported' });
        run.settings.safe = true;
        const command = run.manager.runCommand(bot, AbortSignal.timeout(20_000), async () => {
            commandStarted = true;
            await finishCommand.promise;
        }).then(() => { commandSettled = true; });
        await until(() => run.messages.length === 1);
        const id = run.messages[0]!.id;
        run.channel.receive({ type: 'fleet-update-ready', id });
        await until(() => run.messages.length === 2);
        expect(commandStarted).toBe(false);
        expect(run.messages[1]).toEqual({ type: 'fleet-update-commit', id });
        run.channel.receive({ type: 'fleet-update-accepted', id });
        const saved = run.manager.get(bot)!;
        run.settings.release = laterRelease;
        run.end({ updateId: id });
        await until(() => commandStarted);
        await Bun.sleep(2700);
        expect(run.started).toHaveLength(1);
        expect(run.manager.get(bot)).toMatchObject({ index: saved.index, revision: saved.revision, elapsedMs: saved.elapsedMs, status: 'running' });
        run.settings.beforeStart = () => {
            restartEntered.resolve();
            return restartAllowed.promise;
        };
        finishCommand.resolve();
        await restartEntered.promise;
        expect(commandSettled).toBe(false);
        restartAllowed.resolve();
        await command;
        expect(run.started).toHaveLength(2);
        expect(run.started[1]).toMatchObject({ task: 'pickpocket-men', revision: originalRelease.revision, elapsedMs: saved.elapsedMs });
    } finally {
        finishCommand.resolve();
        restartAllowed.resolve();
        await run.close();
    }
}, 22_000);

test('a saved plan yields once for a travel → trade sequence and resumes its original release after trade', async () => {
    const run = fixture();
    const finishTrade = Promise.withResolvers<void>();
    try {
        run.game.skills = ['Thieving', 'Hitpoints'].map(name => ({ name, baseLevel: 90, level: 90, experience: 5_346_332 }));
        run.manager.start(bot, parseSteps([{ task: 'pickpocket-heroes', finish: { type: 'minutes', minutes: 30 } }]));
        await until(() => run.started.length === 1);
        run.channel.receive({ type: 'fleet-update-supported' });
        run.settings.safe = true;
        const commands = dashboardCommands(run.directory);
        let traded = false;
        commands.submitSteps([
            { command: { action: 'travel', x: 3092, y: 3243 } },
            { command: { action: 'trade', partner: 'Second', items: [{ item: 'Coins', quantity: 100, noted: false }] } },
        ], [
            { name: bot, hold: (signal, execute, force) => run.manager.runCommand(bot, signal, execute, force) },
            { name: 'Second', hold: (_signal, execute) => execute() },
        ], async ({ command }) => {
            expect(run.status.task).toBeNull();
            expect(run.started).toHaveLength(1);
            if (command.action === 'travel') {
                Object.assign(run.game.player!, { worldX: command.x, worldZ: command.y });
            } else {
                expect(run.game.player).toMatchObject({ worldX: 3092, worldZ: 3243 });
                traded = true;
                await finishTrade.promise;
            }
            return { status: 'succeeded', message: 'Verified.' };
        }, { id: crypto.randomUUID(), position: 1, total: 2 });
        await until(() => run.messages.length === 1);
        const id = run.messages[0]!.id;
        run.channel.receive({ type: 'fleet-update-ready', id });
        await until(() => run.messages.length === 2);
        run.channel.receive({ type: 'fleet-update-accepted', id });
        const plan = run.manager.get(bot)!;
        run.settings.release = laterRelease;
        run.end({ updateId: id });
        await until(() => traded);
        expect(run.started).toHaveLength(1);
        expect(run.messages.map(message => message.type)).toEqual(['fleet-update-request', 'fleet-update-commit']);
        expect(commands.latest(bot)).toMatchObject({ status: 'running', sequence: { position: 2 } });
        finishTrade.resolve();
        await until(() => !commands.busy(bot));
        expect(run.started).toHaveLength(2);
        expect(run.started[1]).toMatchObject({ task: 'pickpocket-heroes', revision: originalRelease.revision, elapsedMs: plan.elapsedMs });
    } finally {
        finishTrade.resolve();
        await run.close();
    }
}, 22_000);

test('Run now cancels the checkpoint request, drains the exact child, and relaunches the prior step', async () => {
    const run = fixture();
    const stopGate = Promise.withResolvers<void>();
    const force = new AbortController();
    let ran = false;
    try {
        run.manager.start(bot, parseSteps([{ task: 'pickpocket-men', finish: { type: 'minutes', minutes: 30 } }]));
        await until(() => run.started.length === 1);
        run.channel.receive({ type: 'fleet-update-supported' });
        const command = run.manager.runCommand(bot, AbortSignal.timeout(20_000), async () => {
            expect(run.status.task).toBeNull();
            ran = true;
        }, force.signal);
        await until(() => run.messages.length === 1);
        const id = run.messages[0]!.id;
        run.channel.receive({ type: 'fleet-update-ready', id });
        run.settings.fresh = false;
        run.settings.stopGate = stopGate.promise;
        run.settings.release = laterRelease;
        force.abort();
        await until(() => run.stopped() === 1);
        expect(run.messages[1]).toEqual({ type: 'fleet-update-cancel', id });
        expect(ran).toBe(false);
        const elapsedMs = run.manager.get(bot)!.elapsedMs;
        stopGate.resolve();
        await command;
        expect(ran).toBe(true);
        await until(() => run.started.length === 2);
        expect(run.started[1]).toMatchObject({ task: 'pickpocket-men', revision: originalRelease.revision, elapsedMs });
        expect(run.manualStops()).toBe(0);
    } finally {
        stopGate.resolve();
        await run.close();
    }
}, 22_000);

test('immediate collection can interrupt a plan without checkpoint support', async () => {
    const run = fixture();
    try {
        run.manager.start(bot, parseSteps([{ task: 'pickpocket-men', finish: { type: 'minutes', minutes: 30 } }]));
        await until(() => run.started.length === 1);
        expect(() => run.manager.checkCommand(bot)).toThrow(PlanEditConflict);
        expect(() => run.manager.checkCommand(bot, true)).not.toThrow();
        const force = AbortSignal.abort();
        await run.manager.runCommand(bot, AbortSignal.timeout(20_000), async () => {
            expect(run.status.task).toBeNull();
            expect(run.stopped()).toBe(1);
        }, force);
        await until(() => run.started.length === 2);
        expect(run.started[1]).toMatchObject({ task: 'pickpocket-men', revision: originalRelease.revision });
        expect(run.messages).toHaveLength(0);
    } finally { await run.close(); }
}, 22_000);

test('a verified Coal Trucks arrival replaces only the held final activity under its original revision', async () => {
    const run = fixture();
    try {
        run.game.skills = [{ name: 'Mining', baseLevel: 80, level: 80, experience: 2_000_000 }];
        run.manager.start(bot, parseSteps([{ task: 'pickpocket-men', finish: { type: 'minutes', minutes: 30 } }]));
        await until(() => run.started.length === 1);
        const revision = run.manager.get(bot)!.revision;
        expect(() => run.manager.applyCoalArrival(bot, revision)).toThrow(PlanEditConflict);
        run.channel.receive({ type: 'fleet-update-supported' });
        run.settings.safe = true;
        const command = run.manager.runCommand(bot, AbortSignal.timeout(20_000), async () => {
            expect(() => run.manager.applyCoalArrival(bot, 'changed')).toThrow(PlanEditConflict);
            expect(run.manager.get(bot)!.steps[0]?.task).toBe('pickpocket-men');
            run.manager.applyCoalArrival(bot, revision);
            expect(() => run.manager.applyCoalArrival(bot, revision)).toThrow(PlanEditConflict);
        });
        await until(() => run.messages.length === 1);
        const id = run.messages[0]!.id;
        run.channel.receive({ type: 'fleet-update-ready', id });
        await until(() => run.messages.length === 2);
        run.channel.receive({ type: 'fleet-update-accepted', id });
        run.end({ updateId: id });
        await command;
        expect(run.started[1]?.task).toBe('mine-coal-bank');
        expect(run.manager.get(bot)?.steps[0]?.options).toEqual({ miningSite: 'Coal Trucks' });
    } finally { await run.close(); }
}, 25_000);

test('a combat reserve order survives plan pause and worker relaunch without replacing the combat step', async () => {
    const run = fixture();
    run.game.skills = ['Attack', 'Strength', 'Defence', 'Hitpoints'].map(name => ({ name, level: 99, baseLevel: 99, experience: 13034431 }));
    try {
        run.manager.start(bot, parseSteps([{ task: 'train-hill-giants', finish: { type: 'forever' } }]));
        await until(() => run.started.length === 1);
        run.status.task!.pendingFoodReserve = 250;
        await until(() => run.manager.get(bot)?.pendingFoodReserve?.target === 250);
        await run.manager.pause(bot);
        await run.manager.resume(bot);
        await until(() => run.started.length === 2);
        expect(run.started[1]).toMatchObject({ task: 'train-hill-giants', pendingFoodReserve: 250 });
        run.status.task!.pendingFoodReserve = 0;
        await until(() => run.manager.get(bot)?.pendingFoodReserve === undefined);
        expect(run.manager.get(bot)?.index).toBe(0);
    } finally { await run.close(); }
}, 20_000);


test('Fleet Desk advances High Alchemy only on current-run proof for either depleted input', async () => {
    const run = fixture();
    const steps = parseSteps(Array.from({ length: 2 }, () => ({
        task: 'high-alch-yew-longbows', finish: { type: 'alch-supplies-exhausted' },
    })));
    const proof = (runId: string, item: number) => ({ runId, items: [item], observed: 0, at: Date.now() });
    try {
        run.manager.start(bot, steps);
        await until(() => run.started.length === 1);
        run.end({ completion: 'alch-supplies-exhausted', proof: proof('run:1', 66) });
        await until(() => run.manager.get(bot)?.evidenceWait?.includes('verified completion') === true);
        expect(run.manager.get(bot)?.index).toBe(0);
        run.status.lastTask!.proof = proof('run:1', 855);
        await until(() => run.started.length === 2);
        run.end({ completion: 'alch-supplies-exhausted', proof: proof('run:2', 561) });
        await until(() => run.manager.get(bot)?.status === 'complete');
        expect(run.manager.get(bot)?.lastFinished).toMatchObject({ runId: 'run:2', observed: 0, items: [561] });
    } finally { await run.close(); }
}, 25_000);

test('switch from Heroes to the Knights routine preserves the Guild step and repeats on verified low shark stock', async () => {
    const run = fixture();
    run.game.skills = ['Thieving', 'Hitpoints', 'Cooking', 'Fishing'].map(name =>
        ({ name, baseLevel: 99, level: 99, experience: 998458 })) as BotWorldState['skills'];
    const fish = { task: 'fish-sharks-guild-cook', finish: { type: 'bank-stock', quantity: 2000 } };
    const finish = { type: 'shark-stock-low', quantity: 250 };
    const repeat = { type: 'forever' } as const;
    try {
        const old = run.manager.saveRoutine({ name: 'Fish Sharks & Pickpocket Heroes', repeat,
            steps: parseSteps([fish, { task: 'pickpocket-heroes', options: { banking: true }, finish }]) });
        const next = run.manager.saveRoutine({ name: 'Fish Sharks & Pickpocket Knights', repeat,
            steps: parseSteps([fish, { task: 'pickpocket-knights', options: { banking: true, coordinatePockets: true }, finish }]) });
        run.manager.start(bot, [], undefined, old);
        await until(() => run.started.length === 1);
        run.end({ completion: 'bank-stock' });
        await until(() => run.started.length === 2);
        run.manager.update(bot, [], run.manager.get(bot)!.revision, undefined, undefined, next);
        await until(() => run.started.length === 3);
        expect(run.manager.get(bot)).toMatchObject({ index: 1, routine: { name: next.name }, steps: next.steps });
        expect(run.manager.listRoutines()).toContainEqual(old);
        run.end({ completion: 'shark-stock-low' });
        await until(() => run.started.length === 4);
        expect(run.started.map(r => r.task)).toEqual([
            'fish-sharks-guild-cook', 'pickpocket-heroes', 'pickpocket-knights', 'fish-sharks-guild-cook',
        ]);
    } finally { await run.close(); }
}, 30_000);

function barrowsPlan() {
    const run = fixture();
    run.game.skills = ['Prayer', 'Magic'].map(name => ({ name, baseLevel: 99, level: 99, experience: 13034431 }));
    run.game.questJournal = { 8115: 'complete' };
    const steps = parseSteps([{ task: 'barrows', finish: { type: 'complete' } }]);
    const deposit = barrowsBankObservation({ kind: 'milestone', name: 'barrows-chest-banked',
        brothers: 6, potential: 1012, loot: { 995: 840, 565: 41 } })!;
    const proof = (runId: string) => ({ ...deposit, runId, at: Date.now() });
    return { run, steps, proof };
}

test('Barrows resolves the missing entry from this bot’s saved completion without changing the live frame', async () => {
    const { run, steps } = barrowsPlan();
    try {
        run.game.questJournal = { 7333: 'not-started' };
        run.settings.savedJournal = { 8115: 'complete', 7333: 'complete' };
        run.manager.start(bot, steps);
        await until(() => run.started.length === 1);
        expect(run.started[0]?.task).toBe('barrows');
        expect(run.game.questJournal).toEqual({ 7333: 'not-started' });
        expect(run.manager.get(bot)?.lastFinished).toBeUndefined();
    } finally { await run.close(); }
}, 15_000);

test('Barrows requires a new bank receipt and a matching launch for each repeat cycle', async () => {
    const { run, steps, proof } = barrowsPlan();
    try {
        run.manager.start(bot, steps, { type: 'cycles', cycles: 2 });
        await until(() => run.started.length === 1);
        expect(run.started[0]?.task).toBe('barrows');
        run.end({ completion: 'complete' });
        await until(() => run.manager.get(bot)?.evidenceWait?.includes('verified completion') === true);
        expect(run.manager.get(bot)?.lastFinished).toBeUndefined();
        run.status.lastTask!.proof = proof('run:1');
        await until(() => run.started.length === 2);
        expect(run.manager.get(bot)).toMatchObject({ cycles: 1, index: 0, lastFinished: { runId: 'run:1', observed: 1 } });
        run.end({ completion: 'complete', proof: proof('run:1') });
        await until(() => run.manager.get(bot)?.evidenceWait?.includes('verified completion') === true);
        expect(run.manager.get(bot)?.cycles).toBe(1);
        run.status.lastTask!.proof = proof('run:2');
        await until(() => run.manager.get(bot)?.status === 'complete');
        expect(run.started.map(s => s.task)).toEqual(['barrows', 'barrows']);
        expect(run.manager.get(bot)).toMatchObject({ cycles: 2, index: 1,
            lastFinished: { task: 'barrows', finish: { type: 'complete' }, source: 'verified Barrows chest deposit',
                runId: 'run:2', observed: 1, items: [565, 995] } });
    } finally { await run.close(); }
}, 25_000);

test('Barrows cannot advance on a failed exit even with the current bank receipt', async () => {
    const { run, steps, proof } = barrowsPlan();
    try {
        run.manager.start(bot, steps);
        await until(() => run.started.length === 1);
        run.end({ exitCode: 1, completion: 'complete', proof: proof('run:1') });
        await until(() => run.manager.get(bot)?.status === 'blocked');
        expect(run.manager.get(bot)?.index).toBe(0);
        expect(run.manager.get(bot)?.lastFinished).toBeUndefined();
    } finally { await run.close(); }
}, 12_000);

test('Barrows bank proof accepts the lockstep chest and rejects incomplete or malformed rewards', () => {
    // Seed 118505515, cycle one, recorded in control/bench/barrows-results.json.
    const receipt = { kind: 'milestone', name: 'barrows-chest-banked', brothers: 6,
        potential: 1012, loot: { 560: 78, 565: 43, 995: 2120, 4740: 36 } } as const;
    expect(barrowsBankObservation(receipt)).toEqual({ observed: 1, items: [560, 565, 995, 4740], barrows: receipt });
    for (const change of [
        { kind: 'task-event' }, { name: 'barrows-chest' }, { truncated: true },
        { brothers: 5 }, { potential: 1010 }, { loot: {} }, { loot: { 995: 0 } },
        { loot: { 995: -1 } }, { loot: { 995: 1.5 } }, { loot: { 4726: 2 } }, { loot: { 952: 1 } },
    ]) expect(barrowsBankObservation({ ...receipt, ...change })).toBeUndefined();
});

test('Barrows never replaces an explicit journal value or finishes Priest in Peril with cached data', () => {
    const barrows = parseSteps([{ task: 'barrows', finish: { type: 'complete' } }])[0]!;
    const priest = parseSteps([{ task: 'priest-in-peril', finish: { type: 'complete' } }])[0]!;
    const saved = { readJournal: () => ({ 8115: 'complete' as const }) };
    const absent = { tick: 1 } as BotWorldState;
    expect(prerequisiteState(barrows, absent, saved).questJournal).toEqual({ 8115: 'complete' });
    expect(prerequisiteState(priest, absent, saved)).toBe(absent);
    expect(prerequisiteState(barrows, absent, {})).toBe(absent);
    for (const progress of ['not-started', 'in-progress'] as const) {
        const live = { ...absent, questJournal: { 8115: progress } };
        expect(prerequisiteState(barrows, live, saved)).toBe(live);
        expect(prerequisiteState(barrows, absent, { readJournal: () => live.questJournal })).toBe(absent);
    }
});

test('supply heartbeat skips only steady polls and never completes a plan without the exit receipt', async () => {
    const run = fixture();
    const observe = spyOn(run.backend, 'observe');
    let beats = 0;
    run.backend.supplyHeartbeat = async () => {
        beats++;
        if (beats === 2) return run.game.tick; // A stuck feed requires a full read.
        if (beats === 3) run.end({ completion: 'shark-stock-low' });
        return run.game.tick + beats;
    };
    try {
        run.manager.start(bot, parseSteps([{ task: 'pickpocket-men', finish: { type: 'shark-stock-low', quantity: 50 } }]));
        await until(() => run.started.length === 1);
        const initial = observe.mock.calls.length;
        await until(() => beats === 1);
        expect(observe).toHaveBeenCalledTimes(initial);
        expect(run.manager.get(bot)?.status).toBe('running');
        await until(() => beats === 2);
        expect(observe).toHaveBeenCalledTimes(initial + 1);
        await until(() => run.manager.get(bot)?.status === 'complete');
        expect(observe).toHaveBeenCalledTimes(initial + 2);
        expect(run.manager.get(bot)?.lastFinished?.finish.type).toBe('shark-stock-low');
    } finally { await run.close(); }
}, 22_000);

test('a checkpoint request during a heartbeat gets a full read before proceeding', async () => {
    const run = fixture();
    const observe = spyOn(run.backend, 'observe');
    const poll = Promise.withResolvers<number>();
    let entered = false;
    run.backend.supplyHeartbeat = async () => { entered = true; return poll.promise; };
    try {
        run.manager.start(bot, parseSteps([{ task: 'pickpocket-men', finish: { type: 'shark-stock-low', quantity: 50 } }]));
        await until(() => entered);
        const initial = observe.mock.calls.length;
        run.channel.receive({ type: 'fleet-update-supported' });
        await run.manager.requestUpdate(bot, 0, run.manager.get(bot)!.revision, 'run:1', laterRelease, 'safe');
        poll.resolve(run.game.tick + 1);
        await until(() => run.messages.length === 1);
        expect(observe).toHaveBeenCalledTimes(initial + 1);
        expect(run.messages[0]?.type).toBe('fleet-update-request');
        expect(run.stopped()).toBe(0);
    } finally { poll.resolve(0); await run.close(); }
}, 20_000);

test('after three lightweight polls a continuing supply plan reads the full world again', async () => {
    const run = fixture();
    const observe = spyOn(run.backend, 'observe');
    let beats = 0;
    run.backend.supplyHeartbeat = async () => run.game.tick + ++beats;
    try {
        run.manager.start(bot, parseSteps([{ task: 'pickpocket-men', finish: { type: 'shark-stock-low', quantity: 50 } }]));
        await until(() => run.started.length === 1);
        const initial = observe.mock.calls.length;
        await until(() => observe.mock.calls.length > initial, 14_000);
        expect(beats).toBe(3);
        expect(run.manager.get(bot)?.status).toBe('running');
        expect(run.stopped()).toBe(0);
    } finally { await run.close(); }
}, 24_000);

test('reports a stalled initial game-state check and launches only after fresh ticks resume', async () => {
    const run = fixture();
    const realNow = Date.now;
    let offset = 0;
    const clock = spyOn(Date, 'now').mockImplementation(() => realNow() + offset);
    try {
        run.settings.fresh = false;
        run.manager.start(bot, parseSteps([{ task: 'pickpocket-men', finish: { type: 'forever' } }]));
        await until(() => !!run.manager.get(bot)?.evidenceWait);
        offset += 10_000;
        await until(() => run.stateEvents.includes('lost'));
        expect(run.started).toHaveLength(0);
        run.settings.fresh = true;
        await until(() => run.started.length === 1);
        expect(run.stateEvents).toEqual(['lost', 'recovered']);
    } finally {
        clock.mockRestore();
        await run.close();
    }
}, 16_000);

test('Resume retries client selection if the managed client exits while waiting for browser state', async () => {
    const run = fixture();
    try {
        run.settings.fresh = false;
        run.manager.start(bot, parseSteps([{ task: 'pickpocket-men', finish: { type: 'forever' } }]));
        await until(() => !!run.manager.get(bot)?.evidenceWait);
        run.status.client = null;
        await until(() => run.stateEvents.includes('lost') && !!run.status.client);
        expect(run.started).toHaveLength(0);
        run.settings.fresh = true;
        await until(() => run.started.length === 1);
        expect(run.manager.get(bot)?.status).toBe('running');
        expect(run.stateEvents).toEqual(['lost', 'recovered']);
    } finally { await run.close(); }
}, 16_000);
