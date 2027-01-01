import { adapterUpdateBlock } from './adapter-release';
import { explainWork, type ActivityExplanation } from './activity-explanations';
import { historyFor, upgradeHistory, startActivity, observeMilestones, finishRequirement, closeAction, collectEvents, type StepHistory, type HistoryReader } from './dashboard-milestones';
import { runProgress, type RunProgress } from './dashboard-run-progress';
import { startRequirement, reobserveReward, confirmRequirement, failPointSource, type ResolverProgress } from './resolver-progress';
import { randomUUID } from 'node:crypto';
import { Database } from 'bun:sqlite';
import { join } from 'node:path';
import type { BotWorldState } from '../sdk/types';
import type { ControllerStatus } from './dashboard-activity';
import { atFinishPoint, captureFinishBaselines, evaluateFinish, evaluateStep, finishConditionOf, finishEvidence,
    parseSteps, parsePlanRepeat, PlanConfigurationConflict, type ActivityRoutine, type FinishBaselines, type PlanRepeat,
    type RoutineLink, type Step, type VerifiedFinish, type Work } from './dashboard-plan';
import { activity, planCatalog, finishContract, type ActivityId, type ActivityOptions, type FinishCondition } from './dashboard-task-catalog';
import type { DashboardWorkerUpdates, WorkerRelease } from './dashboard-task-policy-contract';
import type { ActiveTaskUpdate } from './dashboard-task-update';
import type { MeleeGoal } from './melee-training';
import { barrowsBankObservation, isSupplyFinishType, supplyFinishItems, supplyFinishLimit, supplyFinishRules } from './dashboard-supply-finish';

export type Plan = {
    bot: string;
    steps: Step[];
    revision: string;
    index: number;
    elapsedMs: number;
    status: 'running' | 'paused' | 'blocked' | 'complete';
    work?: Work;
    resolution?: ResolverProgress;
    pendingFoodReserve?: { index: number; task: ActivityId; target: number };
    message?: string;
    repeat?: PlanRepeat;
    routine?: RoutineLink;
    cycles?: number;
    repeatElapsedMs?: number;
    cycleWorked?: boolean;
    lastFinished?: PlanFinishRecord;
    history?: Record<number, StepHistory>;
    emptyCycleFinish?: true;
    finishBaselines?: FinishBaselines;
    evidenceWait?: string;
};

export type PlanFinishRecord = {
    task: ActivityId; finish: FinishCondition; stepIndex: number; planRevision: string; runId?: string;
    bot?: string; preflight?: true;
    completionId?: string;
    observed?: number | string | Record<string, number>; items?: readonly number[]; source?: string; at: number;
};

export type PlanBackend = {
    status(): ControllerStatus;
    prepare(signal: AbortSignal): Promise<void>;
    observe(): Promise<BotWorldState | null>;
    supplyHeartbeat?(runId: string): Promise<number | undefined>;
    readJournal?(): BotWorldState['questJournal'];
    readBank?(signal: AbortSignal): Promise<BotWorldState | null>;
    start(task: ActivityId, skill?: string, bankTarget?: number, options?: ActivityOptions, release?: WorkerRelease,
        meleeGoal?: MeleeGoal, sharkStockLimit?: number): Promise<string | void>;
    stop(reason?: 'plan paused' | 'plan blocked'): Promise<void>;
    recordStateLoss?(lastLiveAgeMs: number): void;
    recordStateRecovery?(lastLiveAgeMs: number): void;
    stopForRuntimeMove?(runId: string): Promise<boolean>;
    activeUpdate?(): ActiveTaskUpdate | undefined;
    safeForUpdate?(): boolean;
    bankNearby?(): boolean;
    requestCheckpoint?(runId: string, id: string): boolean;
    commitCheckpoint?(runId: string, id: string): void;
    cancelCheckpoint?(runId: string): void;
};

// Use only this account's recorded prerequisite when absent. Never use it
// to infer that a quest activity, a reward, or the current cycle finished.
export function prerequisiteState(step: Step, state: BotWorldState, backend: Pick<PlanBackend, 'readJournal'>): BotWorldState {
    if (step.task !== 'barrows' || state.questJournal?.[8115] !== undefined ||
        backend.readJournal?.()?.[8115] !== 'complete') return state;
    return { ...state, questJournal: { ...state.questJournal, 8115: 'complete' } };
}

export class PlanEditConflict extends Error {}

type PendingTransition = {
    index: number;
    planRevision: string;
    runId: string;
    attempt?: string;
    applying?: boolean;
} & (
    | { kind: 'release'; mode: 'safe' | 'now'; release: WorkerRelease; reviewed?: Step }
    | { kind: 'runtime'; mode: 'safe' | 'immediate'; stillAssigned: () => boolean;
        stopped?: Promise<{ ok: true } | { ok: false; error: unknown }> }
    | { kind: 'command'; signal: AbortSignal; force?: AbortSignal; bankOnly?: true; run: () => Promise<void>;
        resolve: () => void; reject: (error: unknown) => void }
);
type PlanJob = {
    reading?: { step: Step; progress: RunProgress };
    plan: Plan;
    cancel: AbortController;
    done: Promise<void>;
    backend?: PlanBackend;
    pending?: PendingTransition;
    updateMessage?: string;
    agentHandoff?: boolean;
    commandActive?: boolean;
};

const initial = (bot: string, steps: Step[]): Plan => ({ bot, steps, revision: randomUUID(), index: 0, elapsedMs: 0, status: 'running' });
const interval = 2500;

function readPlan(data: string): Plan {
    const plan = JSON.parse(data) as Plan;
    // Pre-edit plans have no revision until their next structural change.
    plan.revision ??= 'legacy';
    return plan;
}

const sameOptions = (first?: ActivityOptions, second?: ActivityOptions) =>
    JSON.stringify(first ?? {}) === JSON.stringify(second ?? {});

function sameStep(first: Step | undefined, second: Step | undefined) {
    if (!first || !second) return first === second;
    return first.task === second.task && JSON.stringify(first.finish) === JSON.stringify(second.finish) &&
        JSON.stringify(first.requirements) === JSON.stringify(second.requirements) && sameOptions(first.options, second.options) &&
        (first.configurationVersion ?? 1) === (second.configurationVersion ?? 1);
}

const workSkill = (work: Work) => finishConditionOf(work.finish, 'level')?.skill;
function workMeleeGoal(work: Work): MeleeGoal | undefined {
    const goal = finishConditionOf(work.finish, 'melee-levels');
    return goal && { type: goal.type, levels: goal.levels, style: work.options?.meleeStyle ?? goal.style ?? 'Balanced' };
}
const workBankTarget = (work: Work) => finishConditionOf(work.finish, 'bank-stock')?.quantity;
const workSharkStockLimit = (work: Work) => finishConditionOf(work.finish, 'shark-stock-low')?.quantity;

function sameLaunch(first: Work, second: Work) {
    const { finishOnEssenceExhausted: _firstFinishOption, ...firstOptions } = first.options ?? {};
    const { finishOnEssenceExhausted: _secondFinishOption, ...secondOptions } = second.options ?? {};
    return first.task === second.task && workSkill(first) === workSkill(second) &&
        workBankTarget(first) === workBankTarget(second) && workSharkStockLimit(first) === workSharkStockLimit(second) &&
        JSON.stringify(workMeleeGoal(first)) === JSON.stringify(workMeleeGoal(second)) &&
        sameOptions(firstOptions, secondOptions);
}

function successfulExit(work: Work, status: ControllerStatus, runId?: string) {
    const exit = status.lastTask;
    if (!status.task && exit?.name === work.task && exit.exitCode === 0 && (!exit.runId || exit.runId === runId)) return exit;
}

function verifiedCompletion(work: Work, status: ControllerStatus, activityFor: typeof activity, runId?: string) {
    const exit = successfulExit(work, status, runId);
    const proof = exit?.proof;
    if (!exit?.completion || !proof || !runId || runId !== proof.runId || !Number.isFinite(proof.at) || proof.at <= 0 ||
        !Number.isSafeInteger(proof.observed) || proof.observed < 0) return;
    const condition = finishConditionOf(work.finish, exit.completion);
    if (!condition) return;
    if (condition.type === 'complete') {
        if (work.task !== 'barrows' || exit.runId !== runId) return;
        const deposit = barrowsBankObservation(proof.barrows);
        if (!deposit || deposit.observed !== proof.observed || deposit.items.length !== proof.items?.length ||
            !deposit.items.every(id => proof.items?.includes(id))) return;
        const verified = { ...finishEvidence(condition, deposit.observed, deposit.items), source: 'verified Barrows chest deposit' };
        return { verified, at: proof.at, runId };
    }
    if (condition.type === 'bank-stock') {
        const expected = activityFor(work.task).bankStockIds;
        if (proof.observed < condition.quantity || !expected?.length || expected.length !== proof.items?.length ||
            !expected.every(item => proof.items?.includes(item))) return;
    } else {
        if (proof.observed > supplyFinishLimit(condition) || proof.items?.length !== 1 || proof.items[0] === undefined ||
            !supplyFinishItems(condition.type).includes(proof.items[0])) return;
    }
    return { verified: finishEvidence(condition, proof.observed, proof.items), at: proof.at, runId };
}

function canHandoff(backend: PlanBackend, work: Work, state: BotWorldState, status: ControllerStatus, activityFor: typeof activity) {
    return !status.task || (!status.task.stopping && atFinishPoint(work, state, activityFor) && (backend.safeForUpdate?.() ?? true));
}

type StepCompletion = { verified: VerifiedFinish; at: number; runId?: string; preflight?: true };

function repeatGoalReached(plan: Plan, state: BotWorldState) {
    const repeat = plan.repeat;
    if (repeat?.type === 'cycles' && (plan.cycles ?? 0) >= repeat.cycles) return `Completed ${repeat.cycles} ${repeat.cycles === 1 ? 'cycle' : 'cycles'}.`;
    if (repeat?.type === 'minutes' && (plan.repeatElapsedMs ?? 0) >= repeat.minutes * 60_000) {
        return `Reached ${repeat.minutes} minutes of active time.`;
    }
    if (repeat?.type === 'level' && state.skills.some(skill => skill.name === repeat.skill && skill.baseLevel >= repeat.level)) {
        return `Reached ${repeat.skill} ${repeat.level}.`;
    }
}

function assignmentMatches(check: () => boolean) {
    try { return check(); }
    catch { return false; }
}

export function createPlanManager(directory: string, backendFor: (bot: string, signal: AbortSignal) => Promise<PlanBackend>,
    updates?: Pick<DashboardWorkerUpdates, 'load' | 'current' | 'changedPaths'>, reportFinish?: (record: PlanFinishRecord) => void, historyReader?: HistoryReader) {
    const db = new Database(join(directory, 'activity-plans.sqlite'), { create: true });
    db.exec('CREATE TABLE IF NOT EXISTS activity_plan (bot TEXT PRIMARY KEY COLLATE NOCASE, data TEXT NOT NULL)');
    db.exec('CREATE TABLE IF NOT EXISTS activity_routine (name TEXT PRIMARY KEY COLLATE NOCASE, data TEXT NOT NULL)');
    db.exec('CREATE TABLE IF NOT EXISTS activity_finish_outbox (id TEXT PRIMARY KEY, data TEXT NOT NULL)');
    const read = db.query<{ data: string }, [string]>('SELECT data FROM activity_plan WHERE bot = ?');
    const write = db.query('INSERT OR REPLACE INTO activity_plan (bot, data) VALUES (?, ?)');
    const remove = db.query('DELETE FROM activity_plan WHERE bot = ?');
    const routines = db.query<{ data: string }, []>('SELECT data FROM activity_routine ORDER BY name');
    const readRoutine = db.query<{ data: string }, [string]>('SELECT data FROM activity_routine WHERE name = ?');
    const writeRoutine = db.query('INSERT OR REPLACE INTO activity_routine (name, data) VALUES (?, ?)');
    function decodeRoutine(data: string): ActivityRoutine & RoutineLink {
        const routine = JSON.parse(data) as ActivityRoutine;
        return { ...routine, revision: routine.revision ?? 'legacy' };
    }
    const listRoutines = () => routines.all().map(({ data }) => decodeRoutine(data));
    const getRoutine = (name: string) => {
        const row = readRoutine.get(name);
        return row && decodeRoutine(row.data);
    };
    const jobs = new Map<string, PlanJob>();
    const list = () => db.query<{ data: string }, []>('SELECT data FROM activity_plan ORDER BY bot').all()
        .map(({ data }) => readPlan(data));
    const get = (bot: string): Plan | null => {
        const row = read.get(bot);
        return row ? readPlan(row.data) : null;
    };
    const save = (plan: Plan) => write.run(plan.bot, JSON.stringify(plan));
    function capture(plan: Plan, state?: BotWorldState) {
        if (!plan.steps[plan.index]) return;
        const history = plan.history?.[plan.index];
        let changed = false;
        try {
            if (historyReader && history?.cursor) changed = collectEvents(history, historyReader);
            if (state && observeMilestones(plan, state)) changed = true;
        } catch (error) {
            // History is descriptive. Never block a live activity on an audit read.
            console.error('Could not read plan milestones.', error);
        }
        if (changed) save(plan);
    }

    function retainHistory(plan: Plan, steps: Step[], removed = new Set<number>()) {
        if (!plan.history) return;
        const retained: Record<number, StepHistory> = {};
        let next = 0;
        for (const [index, step] of plan.steps.entries()) {
            if (removed.has(index)) continue;
            const row = plan.history[index];
            if (row && (sameStep(step, steps[next]) ||
                index === plan.index && step.task === steps[next]?.task)) retained[next] = row;
            next++;
        }
        return retained;
    }

    function saveRevision(plan: Plan) {
        plan.revision = randomUUID();
        save(plan);
    }

    function revisedRoutinePlan(plan: Plan, routine: ActivityRoutine & RoutineLink): Plan {
        const steps = routine.steps.map((step, index) => sameStep(plan.steps[index], step) ? plan.steps[index]! : step);
        const link = { name: routine.name, revision: routine.revision };
        const repeat = routine.repeat;
        const sameRepeat = JSON.stringify(repeat) === JSON.stringify(plan.repeat);
        const sameSequence = steps.length === plan.steps.length && steps.every((step, index) => step === plan.steps[index]);
        if (sameRepeat && sameSequence) return { ...plan, revision: randomUUID(), routine: link };

        // Retain the completed prefix and re-evaluate the first edited activity.
        const prefixChange = steps.findIndex((step, index) => index < plan.index && step !== plan.steps[index]);
        let index = prefixChange === -1 ? Math.min(plan.index, steps.length) : prefixChange;
        const sameRoutine = plan.routine?.name === routine.name;
        const cycles = sameRoutine && repeat ? plan.cycles : undefined;
        if (index === steps.length && repeat && (repeat.type !== 'cycles' || (cycles ?? 0) < repeat.cycles)) index = 0;
        const keepsActivity = index === plan.index && steps[index]?.task === plan.steps[plan.index]?.task;
        let status = plan.status;
        if (status !== 'running') {
            if (index >= steps.length) status = 'complete';
            else if (status === 'complete') status = 'paused';
        }
        const workedThisCycle = sameRoutine && plan.cycleWorked || keepsActivity && (status === 'running' && !!plan.work ||
            !plan.repeat && plan.index > 0);
        return {
            ...plan,
            steps, index, status, repeat, history: retainHistory(plan, steps),
            routine: link,
            revision: randomUUID(),
            elapsedMs: keepsActivity ? plan.elapsedMs : 0,
            resolution: keepsActivity ? plan.resolution : undefined,
            pendingFoodReserve: keepsActivity ? plan.pendingFoodReserve : undefined,
            finishBaselines: keepsActivity ? plan.finishBaselines : undefined,
            work: keepsActivity || status === 'running' ? plan.work : undefined,
            message: status === plan.status && steps[index] === plan.steps[plan.index] && sameRepeat ? plan.message : undefined,
            evidenceWait: keepsActivity ? plan.evidenceWait : undefined,
            cycles,
            repeatElapsedMs: sameRoutine && repeat ? plan.repeatElapsedMs : undefined,
            cycleWorked: repeat && workedThisCycle ? true : undefined,
        };
    }

    const saveRoutine = db.transaction((routine: ActivityRoutine, expectedRevision?: string | null): ActivityRoutine & RoutineLink => {
        const existing = getRoutine(routine.name);
        if (expectedRevision !== undefined && (existing?.revision ?? null) !== expectedRevision) {
            throw new PlanEditConflict('This routine changed. Reload it before saving your edits.');
        }
        if (existing && JSON.stringify(routine.repeat) === JSON.stringify(existing.repeat) &&
            routine.steps.length === existing.steps.length && routine.steps.every((step, index) => sameStep(step, existing.steps[index]))) {
            return existing;
        }
        const saved = { ...routine, name: existing?.name ?? routine.name,
            repeat: parsePlanRepeat(routine.repeat, routine.steps), revision: randomUUID() };
        writeRoutine.run(saved.name, JSON.stringify(saved));
        // The runner adopts the saved revision after any active transition drains.
        for (const plan of list()) {
            if (plan.routine?.name === saved.name && !jobs.has(plan.bot.toLowerCase())) save(revisedRoutinePlan(plan, saved));
        }
        return saved;
    }).immediate as (routine: ActivityRoutine, expectedRevision?: string | null) => ActivityRoutine & RoutineLink;

    function linkedRoutine(link: RoutineLink) {
        const routine = getRoutine(link.name);
        if (!routine || routine.revision !== link.revision) {
            throw new PlanEditConflict('This routine changed. Reload it before applying it.');
        }
        return routine;
    }

    function syncRoutine(plan: Plan) {
        if (!plan.routine) return;
        const routine = getRoutine(plan.routine.name);
        if (!routine || routine.revision === plan.routine.revision) return;
        const revised = revisedRoutinePlan(plan, routine);
        save(revised);
        Object.assign(plan, revised);
    }

    function auditFinish(record?: PlanFinishRecord) {
        if (!record || (!record.runId && !record.preflight) || record.observed === undefined || !record.source) return;
        reportFinish?.(record);
    }

    const enqueueFinish = db.query('INSERT INTO activity_finish_outbox (id, data) VALUES (?, ?)');
    const pendingFinishes = db.query<{ id: string; data: string }, []>('SELECT id, data FROM activity_finish_outbox ORDER BY rowid');
    const removeFinish = db.query('DELETE FROM activity_finish_outbox WHERE id = ?');
    let auditRetry: ReturnType<typeof setTimeout> | undefined;
    function flushFinishes() {
        if (!reportFinish) return;
        clearTimeout(auditRetry);
        auditRetry = undefined;
        let retry = false;
        for (const { id, data } of pendingFinishes.all()) {
            try {
                auditFinish(JSON.parse(data) as PlanFinishRecord);
                removeFinish.run(id);
            } catch (error) {
                retry = true;
                console.error('Could not audit a completed plan step.', error);
            }
        }
        if (retry) {
            auditRetry = setTimeout(flushFinishes, 30_000);
            auditRetry.unref();
        }
    }
    const saveAdvance = db.transaction((plan: Plan, record?: PlanFinishRecord) => {
        if (record) {
            const history = (plan.history ??= {})[record.stepIndex] ??= { rows: [] };
            closeAction(history);
            delete history.cursor;
            delete history.objective;
            delete history.parent;
            history.finish = record;
            history.completions = (history.completions ?? 0) + 1;
        }
        saveRevision(plan);
        if (reportFinish && record?.completionId && (record.runId || record.preflight)) {
            enqueueFinish.run(record.completionId, JSON.stringify(record));
        }
    });

    function advance(plan: Plan, completion: StepCompletion) {
        const completed = plan.steps[plan.index]!;
        const { verified: { condition, source, observed, items }, ...evidence } = completion;
        const record: PlanFinishRecord = { bot: plan.bot, task: completed.task, finish: condition, stepIndex: plan.index,
            planRevision: plan.revision, source, observed, items, completionId: randomUUID(), ...evidence };
        let next = plan.index + 1;
        const emptyCycle = !!plan.repeat && next === plan.steps.length && !plan.cycleWorked;
        if (plan.repeat && next === plan.steps.length) {
            if (emptyCycle) {
                const previous = plan.lastFinished;
                const alreadyRecorded = plan.emptyCycleFinish && previous?.stepIndex === plan.index && previous.task === completed.task &&
                    JSON.stringify(previous.finish) === JSON.stringify(condition);
                if (!alreadyRecorded) plan.lastFinished = record;
                plan.emptyCycleFinish = true;
                plan.status = 'blocked';
                plan.message = 'Every activity in this cycle was already complete. Edit the repeat goal or add an activity with work remaining.';
                plan.work = undefined;
                plan.evidenceWait = undefined;
                saveAdvance.immediate(plan, alreadyRecorded ? undefined : record);
                flushFinishes();
                return;
            }
            plan.cycles = (plan.cycles ?? 0) + 1;
            plan.cycleWorked = false;
            if (plan.repeat.type !== 'cycles' || plan.cycles < plan.repeat.cycles) next = 0;
        }
        plan.resolution = undefined;
        plan.pendingFoodReserve = undefined;
        plan.index = next;
        plan.elapsedMs = 0;
        plan.finishBaselines = undefined;
        plan.emptyCycleFinish = undefined;
        plan.work = undefined;
        plan.evidenceWait = undefined;
        plan.lastFinished = record;
        saveAdvance.immediate(plan, record);
        flushFinishes();
    }

    function advanceOnExit(plan: Plan, work: Work, status: ControllerStatus, activityFor: typeof activity, runId?: string) {
        if (work.inserted || plan.steps[plan.index]?.task !== work.task) return false;
        const completion = verifiedCompletion(work, status, activityFor, runId);
        if (!completion) return false;
        advance(plan, completion);
        return true;
    }

    function setEvidenceWait(plan: Plan, message?: string) {
        if (plan.evidenceWait === message) return;
        plan.evidenceWait = message;
        save(plan);
    }

    const active = (bot: string) => jobs.has(bot.toLowerCase()) || get(bot)?.status === 'running';

    function cancelPending(job: PlanJob) {
        if (job.pending) job.backend?.cancelCheckpoint?.(job.pending.runId);
        if (job.pending?.kind === 'command') {
            job.pending.reject(job.pending.signal.reason ?? new Error('The activity changed before it could yield to the command.'));
        }
        job.pending = undefined;
    }

    function checkpointClosing(job: PlanJob) {
        const attempt = job.pending?.attempt;
        if (!attempt) return false;
        const checkpoint = job.backend?.activeUpdate?.()?.checkpoint;
        const status = job.backend?.status();
        return checkpoint?.id === attempt && (checkpoint.phase === 'committed' || checkpoint.phase === 'accepted') ||
            !status?.task && status?.lastTask?.updateId === attempt;
    }

    function cancelSupersededRuntimeMove(job: PlanJob) {
        const { pending } = job;
        if (pending?.kind !== 'runtime' || pending.applying || assignmentMatches(pending.stillAssigned)) return;
        // A committed checkpoint may already have stopped the activity. Let
        // the replacement use the latest assignment at its own launch.
        if (!checkpointClosing(job)) cancelPending(job);
    }

    function requestUpdate(bot: string, index: number, planRevision: string, runId: string,
        release: WorkerRelease, mode: 'safe' | 'now', reviewed?: Step) {
        const backend = jobs.get(bot.toLowerCase())?.backend;
        const running = backend?.activeUpdate?.();
        if (running?.runId === runId && (running.placement?.mode === 'adapter' || running.placement?.restartRequired)) {
            // Re-read run, plan and pending state in queueUpdate after the asynchronous Git check.
            return adapterUpdateBlock(running, release, updates).then(async reason => {
                if (reason) throw new PlanEditConflict(reason);
                // A lightweight poll never authorizes a stop. Refresh before the
                // initial safety check as well as at the actual transition.
                if (mode === 'now' && backend?.supplyHeartbeat && !await backend.observe()) {
                    throw new PlanEditConflict('Wait for fresh game state before updating.');
                }
                queueUpdate(bot, index, planRevision, runId, release, mode, reviewed);
            });
        }
        queueUpdate(bot, index, planRevision, runId, release, mode, reviewed);
    }

    function queueUpdate(bot: string, index: number, planRevision: string, runId: string,
        release: WorkerRelease, mode: 'safe' | 'now', reviewed?: Step) {
        const job = jobs.get(bot.toLowerCase());
        const running = job?.backend?.activeUpdate?.();
        if (!job || job.plan.index !== index || job.plan.revision !== planRevision || job.cancel.signal.aborted || running?.runId !== runId) {
            throw new PlanEditConflict('The running activity changed. Reload updates before retrying.');
        }
        if (job.pending?.kind === 'command') throw new PlanEditConflict('A temporary command is active.');
        if (job.pending) throw new PlanEditConflict(job.pending.kind === 'runtime'
            ? 'A runtime move is already waiting for this activity.'
            : 'An update is already waiting for this activity.');
        const step = reviewed ?? job.plan.steps[index]!;
        const compatibility = release.value.checkStepCompatibility(step);
        if (compatibility.status === 'review') throw new PlanEditConflict(compatibility.reason);
        if (mode === 'safe' && !running.supported) {
            throw new PlanEditConflict('This run does not provide safe checkpoints. Pause it before reviewing settings or use Update now when available.');
        }
        if (mode === 'now' && !job.backend?.safeForUpdate?.()) {
            throw new PlanEditConflict('Wait for fresh game state outside combat with enough health and all game windows closed.');
        }
        job.pending = { kind: 'release', index, planRevision, runId, release, mode, reviewed };
        job.updateMessage = undefined;
    }

    function commandRun(bot: string, immediate = false) {
        const job = jobs.get(bot.toLowerCase());
        const running = job?.backend?.activeUpdate?.();
        if (!job || job.pending || job.commandActive || job.cancel.signal.aborted || !running ||
            (!running.supported && !(immediate && job.backend?.stopForRuntimeMove)) || !job.backend?.status().task) {
            throw new PlanEditConflict(`${bot} needs a running activity with an available safe checkpoint.`);
        }
        return { job, running };
    }

    async function runCommand(bot: string, signal: AbortSignal, run: () => Promise<void>, force?: AbortSignal, bankOnly?: true) {
        signal.throwIfAborted();
        const { job, running } = commandRun(bot, force?.aborted);
        const done = Promise.withResolvers<void>();
        job.commandActive = true;
        job.pending = { kind: 'command', runId: running.runId, index: job.plan.index, planRevision: job.plan.revision,
            signal, force, bankOnly, run, resolve: done.resolve, reject: done.reject };
        try { await done.promise; }
        finally { job.commandActive = false; }
    }

    function requestRuntimeMove(bot: string, runId: string, mode: 'safe' | 'immediate',
        stillAssigned: () => boolean): 'queued' | 'relaunching' | 'next-launch' {
        const job = jobs.get(bot.toLowerCase());
        const backend = job?.backend;
        if (!job || !backend || job.plan.status !== 'running' || job.cancel.signal.aborted ||
            !assignmentMatches(stillAssigned)) return 'next-launch';
        cancelSupersededRuntimeMove(job);
        const running = backend.activeUpdate?.();
        const isCurrentRun = running?.runId === runId && !!backend.status().task;
        const existing = job.pending;
        if (existing) {
            if (existing.kind !== 'runtime' || existing.runId !== runId) return 'next-launch';
            if (existing.mode === 'immediate') return isCurrentRun || existing.applying ? 'relaunching' : 'next-launch';
            if (existing.applying || checkpointClosing(job) || isCurrentRun && mode === 'safe') return 'queued';
        }
        if (!isCurrentRun) return 'next-launch';
        if (mode === 'safe' && (!running.supported || !backend.requestCheckpoint ||
            !backend.commitCheckpoint || !backend.safeForUpdate)) return 'next-launch';
        if (mode === 'immediate' && !backend.stopForRuntimeMove) return 'next-launch';

        if (existing) cancelPending(job);
        const pending: PendingTransition = {
            kind: 'runtime', mode, stillAssigned, runId, index: job.plan.index, planRevision: job.plan.revision,
        };
        job.pending = pending;
        if (mode === 'safe') return 'queued';

        pending.stopped = Promise.resolve().then(async () => {
            // The request deliberately does not wait for combat or a fresh snapshot.
            // If this run ended before the stop request was dispatched, there is
            // nothing to stop and ordinary plan completion can take over.
            if (job.cancel.signal.aborted || job.pending !== pending ||
                backend.activeUpdate?.()?.runId !== runId || !assignmentMatches(stillAssigned)) {
                if (job.pending === pending) job.pending = undefined;
            } else {
                pending.applying = true;
                if (!await backend.stopForRuntimeMove!(runId) && job.pending === pending) job.pending = undefined;
            }
        }).then(() => ({ ok: true as const }), error => ({ ok: false as const, error }));
        return 'relaunching';
    }

    function activeUpdate(bot: string) {
        const job = jobs.get(bot.toLowerCase());
        return {
            running: job?.backend?.activeUpdate?.(),
            waiting: job?.pending?.kind === 'release',
            ...(job?.pending?.kind === 'release' && { targetRevision: job.pending.release.revision }),
            message: job?.updateMessage,
        };
    }

    function cancelUpdate(bot: string, runId: string) {
        const job = jobs.get(bot.toLowerCase());
        if (job?.pending?.kind !== 'release' || job.pending.runId !== runId) throw new PlanEditConflict('This update is no longer pending.');
        const phase = job.backend?.activeUpdate?.()?.checkpoint?.phase;
        if (job.pending.applying || phase === 'committed' || phase === 'accepted' || checkpointClosing(job)) {
            throw new PlanEditConflict('The activity is already switching releases.');
        }
        cancelPending(job);
    }

    async function applyPending(job: PlanJob, backend: PlanBackend, status: ControllerStatus): Promise<PendingTransition | undefined> {
        cancelSupersededRuntimeMove(job);
        const { plan, pending } = job;
        if (!pending) return;
        if (pending.kind === 'command' && pending.signal.aborted && !checkpointClosing(job)) {
            cancelPending(job);
            return;
        }
        if (pending.kind === 'runtime' && pending.stopped) {
            const result = await pending.stopped;
            job.cancel.signal.throwIfAborted();
            if (!result.ok) throw result.error;
            if (job.pending !== pending) return;
            job.pending = undefined;
            return pending;
        }
        const running = backend.activeUpdate?.();
        if (plan.index !== pending.index || plan.revision !== pending.planRevision) {
            cancelPending(job);
            return;
        }
        if (!status.task && pending.attempt && status.lastTask?.updateId === pending.attempt && status.lastTask.exitCode === 0) {
            // The script verified the checkpoint again and exited voluntarily.
        } else if (running?.runId !== pending.runId) {
            cancelPending(job);
            return;
        } else if (pending.kind === 'command' && pending.force?.aborted && !checkpointClosing(job)) {
            backend.cancelCheckpoint?.(pending.runId);
            pending.applying = true;
            if (!await backend.stopForRuntimeMove?.(pending.runId)) {
                cancelPending(job);
                return;
            }
            job.cancel.signal.throwIfAborted();
        } else if (pending.kind === 'release' && pending.mode === 'now') {
            if (!backend.safeForUpdate?.()) {
                job.updateMessage = 'The bot is busy or needs recovery. Try again at a safe point.';
                cancelPending(job);
                return;
            }
            pending.applying = true;
            await backend.stop();
            job.cancel.signal.throwIfAborted();
            if (job.pending !== pending || plan.revision !== pending.planRevision) return;
        } else {
            const checkpoint = running.checkpoint;
            if (pending.kind === 'command' && pending.bankOnly && !backend.bankNearby?.()) {
                if (checkpoint && checkpoint.id === pending.attempt && !checkpointClosing(job)) {
                    backend.cancelCheckpoint?.(running.runId);
                }
                return;
            }
            if (!checkpoint) {
                const id = randomUUID();
                if (backend.requestCheckpoint?.(running.runId, id)) pending.attempt = id;
            } else if (checkpoint.id === pending.attempt && checkpoint.phase === 'ready' && backend.safeForUpdate?.()) {
                backend.commitCheckpoint?.(running.runId, checkpoint.id);
            }
            return;
        }
        if (pending.kind === 'release' && pending.reviewed) {
            const old = plan.steps[pending.index];
            plan.steps[pending.index] = pending.reviewed;
            if (old?.task !== pending.reviewed.task) plan.elapsedMs = 0;
            saveRevision(plan);
        }
        job.pending = undefined;
        return pending;
    }

    async function waitReady(backend: PlanBackend, signal: AbortSignal) {
        let tick: number | undefined;
        const started = Date.now();
        let reported = false;
        let reconnects = 0;
        for (;;) {
            signal.throwIfAborted();
            if (!backend.status().client) {
                if (reconnects++ >= 3) throw new Error('The game client repeatedly exited before it became ready.');
                // The old managed session may have been displaced by a browser
                // during Resume. Re-enter client selection rather than block.
                tick = undefined;
                if (!reported) backend.recordStateLoss?.(Date.now() - started);
                reported = true;
                await backend.prepare(signal);
            }
            const state = await backend.observe().catch(() => null);
            if (state?.player) {
                if (tick !== undefined && state.tick !== tick) {
                    if (reported) backend.recordStateRecovery?.(Date.now() - started);
                    return state;
                }
                tick = state.tick;
            }
            if (!reported && Date.now() - started >= 8_000) {
                backend.recordStateLoss?.(Date.now() - started);
                reported = true;
            }
            await Bun.sleep(interval);
        }
    }

    async function run(job: PlanJob) {
        const { plan } = job;
        const { signal } = job.cancel;
        let backend: PlanBackend | undefined;
        let owned = false;
        let launchedActivity = activity;
        let nextLaunch: { release?: WorkerRelease; continuation?: { step: Step; work: Work } } | undefined;
        let returningCommand: Extract<PendingTransition, { kind: 'command' }> | undefined;
        let completionReason: string | undefined;
        try {
            flushFinishes();
            backend = await backendFor(plan.bot, signal);
            job.backend = backend;
            signal.throwIfAborted();
            if (backend.status().task) throw new Error('Stop the current activity before running a plan.');
            await backend.prepare(signal);
            setEvidenceWait(plan, 'Waiting for fresh game state before starting the activity.');
            let state = await waitReady(backend, signal);
            let missingSince = 0;
            for (;;) {
                signal.throwIfAborted();
                syncRoutine(plan);
                if (plan.status === 'blocked' || plan.index >= plan.steps.length) break;
                let step = plan.steps[plan.index]!;
                let decision: ReturnType<typeof evaluateStep>;
                let release: WorkerRelease | undefined;
                try {
                    release = nextLaunch ? nextLaunch.release : await updates?.load();
                    signal.throwIfAborted();
                    const snapshot = await backend.observe().catch(() => null);
                    signal.throwIfAborted();
                    syncRoutine(plan);
                    if (step !== plan.steps[plan.index]) continue;
                    if (step.finish.version && release && release.value.finishRulesVersion !== step.finish.version) {
                        throw new PlanConfigurationConflict('The activity release does not support this finish rule version. Review Activity updates.');
                    }
                    if (snapshot?.player?.isDead || snapshot?.inGame === false) {
                        setEvidenceWait(plan, 'Waiting for a living player before resolving prerequisites.');
                        if (!backend.status().client) await backend.prepare(signal);
                        await Bun.sleep(interval);
                        continue;
                    }
                    if (snapshot?.player) {
                        state = snapshot;
                        completionReason = repeatGoalReached(plan, state);
                        if (completionReason) break;
                        let evidence = state;
                        if (finishConditionOf(step.finish, 'bank-stock') && !state.bank?.isOpen && backend.readBank && backend.bankNearby?.()) {
                            setEvidenceWait(plan, 'Checking the live bank total before starting the activity.');
                            const bank = await backend.readBank(signal);
                            const live = bank ?? await backend.observe();
                            if (!live?.player || live.player.isDead || live.inGame === false || live.player.lifeId !== state.player?.lifeId) {
                                throw new Error('Waiting for fresh game state after checking the bank.');
                            }
                            evidence = live;
                        }
                        signal.throwIfAborted();
                        syncRoutine(plan);
                        if (step !== plan.steps[plan.index]) continue;
                        plan.finishBaselines = captureFinishBaselines({ ...step, inserted: false }, evidence, plan.finishBaselines);
                        if (plan.resolution?.root !== step.task) plan.resolution = undefined;
                        capture(plan, evidence);
                        const resume = plan.resolution && reobserveReward(plan.resolution, evidence);
                        decision = (release?.value.evaluateStep ?? evaluateStep)(step, prerequisiteState(step, evidence, backend), plan.elapsedMs, plan.finishBaselines,
                            plan.resolution?.failed.map(f => f.task), resume);
                    } else {
                        const continuation = nextLaunch?.continuation;
                        if (continuation?.step !== step) {
                            setEvidenceWait(plan, 'Waiting for fresh game state before starting the activity.');
                            if (!backend.status().client) await backend.prepare(signal);
                            await Bun.sleep(interval);
                            continue;
                        }
                        // A forced move can resume the same launch while the client feed recovers.
                        decision = { work: continuation.work };
                    }
                    missingSince = 0;
                } catch (error) {
                    signal.throwIfAborted();
                    if (error instanceof Error && error.name === 'PlanConfigurationConflict') throw error;
                    setEvidenceWait(plan, error instanceof Error ? error.message : 'Waiting for evidence from the game client.');
                    missingSince ||= Date.now();
                    if (Date.now() - missingSince > 20_000 && (await backend.observe().catch(() => null))?.player) throw error;
                    await Bun.sleep(interval);
                    continue;
                }
                if ('completion' in decision) {
                    nextLaunch = undefined;
                    advance(plan, { verified: decision.completion, at: Date.now(), preflight: true });
                    continue;
                }
                let work = decision.work;
                setEvidenceWait(plan);
                job.reading = undefined;
                plan.work = work;
                if (work.inserted) plan.resolution = startRequirement(step, work, plan.resolution);
                save(plan);
                signal.throwIfAborted();
                if (backend.status().task) throw new Error('Stop the current activity before running a plan.');
                const launchedWork = { ...work };
                const launchedRelease = release;
                // Check handoff and completion against the catalog that launched this run.
                launchedActivity = launchedRelease?.value.activity ?? activity;
                let missedReading = false;
                const measure = !work.inserted && (work.finish.type === 'forever' || work.finish.type === 'complete')
                    ? runProgress(launchedActivity(work.task), state) : undefined;
                const pendingFood = plan.pendingFoodReserve;
                const launchOptions = pendingFood?.index === plan.index && pendingFood.task === work.task ? { ...work.options, pendingFoodReserve: pendingFood.target } : work.options;
                const runId = await backend.start(work.task, workSkill(work), workBankTarget(work), launchOptions,
                    release, workMeleeGoal(work), workSharkStockLimit(work)) ?? backend.activeUpdate?.()?.runId;
                nextLaunch = undefined;
                owned = true;
                if (historyReader && runId && plan.steps[plan.index]?.task === step.task) {
                    const history = historyFor(plan);
                    closeAction(history);
                    // A relaunch of the same route can spend time travelling before
                    // its next decision. Keep its last objective until that handoff.
                    if (work.inserted) {
                        delete history.objective;
                        delete history.parent;
                        startActivity(history,work.task,Date.now(),work.finish);
                    }
                    history.cursor = { run:runId, id:0 };
                    save(plan);
                }
                if (plan.repeat && !plan.cycleWorked) {
                    plan.cycleWorked = true;
                    save(plan);
                }
                returningCommand?.resolve();
                returningCommand = undefined;
                let lastLive = Date.now();
                let heartbeatCount = 0;
                let heartbeatTick: number | undefined;
                let reportedStateLoss = false;
                let previous = lastLive;
                let endedAt = 0;
                let missingFinishSince = 0;
                let missingEditSince = 0;
                let command: Extract<PendingTransition, { kind: 'command' }> | undefined;
                let finishing: { step: Step; completion: StepCompletion } | undefined;
                // A single supply condition needs a verified task exit. Between full
                // reads, verify gateway and client liveness without encoding the world.
                // Recheck plan ownership after I/O. Never use a heartbeat as proof.
                const steady = () => !job.pending && !job.commandActive && plan.steps[plan.index] === step &&
                    !plan.evidenceWait && !missedReading && !reportedStateLoss && !missingFinishSince &&
                    !work.inserted && isSupplyFinishType(work.finish.type) && !work.finish.anyOf?.length &&
                    (!plan.repeat || plan.repeat.type === 'forever' || plan.repeat.type === 'cycles') &&
                    backend?.activeUpdate?.()?.runId === runId;
                for (;;) {
                    signal.throwIfAborted();
                    await Bun.sleep(interval);
                    signal.throwIfAborted();
                    // Some backends refresh a shared state object in place.
                    const previousTick = heartbeatTick ?? state.tick;
                    if (runId && backend.supplyHeartbeat && heartbeatCount < 3 && steady()) {
                        const tick = await backend.supplyHeartbeat(runId).catch(() => undefined);
                        signal.throwIfAborted();
                        if (!job.pending && !job.commandActive) syncRoutine(plan);
                        if (tick !== undefined && tick > previousTick && steady()) {
                            capture(plan);
                            heartbeatCount++;
                            heartbeatTick = tick;
                            previous = lastLive = Date.now();
                            continue;
                        }
                    }
                    heartbeatTick = undefined;
                    const snapshot = await backend.observe().catch(() => null);
                    signal.throwIfAborted();
                    const now = Date.now();
                    heartbeatCount = 0;
                    let status = backend.status();
                    if (plan.steps[plan.index] === step) {
                        const observed = status.task?.name === work.task ? status.task.pendingFoodReserve :
                            status.lastTask?.runId === runId ? status.lastTask?.pendingFoodReserve : undefined;
                        if (observed !== undefined && Number.isSafeInteger(observed) && observed >= 0 && observed <= 100_000 &&
                            (observed === 0 ? !!plan.pendingFoodReserve : plan.pendingFoodReserve?.target !== observed || plan.pendingFoodReserve?.task !== work.task)) {
                            plan.pendingFoodReserve = observed ? { index: plan.index, task: work.task, target: observed } : undefined;
                            save(plan);
                        }
                    }
                    // Drain existing command and checkpoint transitions using the revision they acquired.
                    if (!job.pending && !job.commandActive) syncRoutine(plan);
                    const revised = plan.steps[plan.index];
                    if (!revised) break;
                    if (revised === step) capture(plan, snapshot ?? undefined);
                    if (!snapshot?.player) {
                        missedReading = true;
                        setEvidenceWait(plan, 'Waiting for fresh game state to verify the finish condition.');
                        cancelSupersededRuntimeMove(job);
                        const pending = job.pending;
                        if (pending?.kind === 'command' && pending.signal.aborted && !checkpointClosing(job)) cancelPending(job);
                        if ((pending?.kind === 'runtime' && pending.stopped || pending?.kind === 'command' && pending.force?.aborted ||
                            pending && pending.kind !== 'release' &&
                            !status.task && pending.attempt && status.lastTask?.updateId === pending.attempt)) {
                            const applied = await applyPending(job, backend, status);
                            if (applied) {
                                if (applied.kind === 'command') command = applied;
                                if (revised !== step || !advanceOnExit(plan, work, backend.status(), launchedActivity, runId)) {
                                    nextLaunch = { release: launchedRelease, continuation: { step, work } };
                                }
                                break;
                            }
                        }
                        previous = now;
                        if (!reportedStateLoss && (!status.client || now - lastLive > 25_000 ||
                            !status.task && status.lastTask?.name === work.task && status.lastTask.exitCode !== 0)) {
                            backend.recordStateLoss?.(now - lastLive);
                            reportedStateLoss = true;
                        }
                        if (!status.client && !status.task) {
                            // The transport actually closed. Retain this step and its elapsed time.
                            while (!backend.status().client) {
                                signal.throwIfAborted();
                                try { await backend.prepare(signal); }
                                catch {
                                    signal.throwIfAborted();
                                    await Bun.sleep(5_000);
                                }
                            }
                        }
                        continue;
                    }
                    if (measure && revised === step && status.task && !status.task.stopping)
                        job.reading = { step, progress: measure(snapshot, missedReading ? 0 : Math.max(0, now - previous), status.task.milestones) };
                    missedReading = false;
                    if (reportedStateLoss) backend.recordStateRecovery?.(now - lastLive);
                    state = snapshot;
                    lastLive = now;
                    if (revised !== step) {
                        let revision: ReturnType<typeof evaluateStep>;
                        let updatedRelease: WorkerRelease | undefined;
                        try {
                            updatedRelease = await updates?.load();
                            signal.throwIfAborted();
                            const latest = await backend.observe();
                            signal.throwIfAborted();
                            if (!latest?.player) throw new Error('Waiting for fresh game state to check the edited finish condition.');
                            state = latest;
                            status = backend.status();
                            if (!job.pending && !job.commandActive) syncRoutine(plan);
                            if (revised !== plan.steps[plan.index]) continue;
                            if (revised.finish.version && updatedRelease && updatedRelease.value.finishRulesVersion !== revised.finish.version) {
                                throw new PlanConfigurationConflict('The activity release does not support this finish rule version. Review Activity updates.');
                            }
                            plan.finishBaselines = captureFinishBaselines({ ...revised, inserted: false }, state, plan.finishBaselines);
                            revision = (updatedRelease?.value.evaluateStep ?? evaluateStep)(revised, prerequisiteState(revised, state, backend), plan.elapsedMs, plan.finishBaselines);
                            missingEditSince = 0;
                        } catch (error) {
                            signal.throwIfAborted();
                            if (error instanceof Error && error.name === 'PlanConfigurationConflict') throw error;
                            missingEditSince ||= now;
                            if (now - missingEditSince > 20_000) throw error;
                            previous = now;
                            continue;
                        }
                        if ('completion' in revision) {
                            const sameActivity = !work.inserted && work.task === revised.task;
                            if (canHandoff(backend, work, state, status, launchedActivity) && !checkpointClosing(job) &&
                                (!sameActivity || revision.completion.condition.type !== 'complete' || successfulExit(work, status, runId))) {
                                finishing = { step: revised, completion: { verified: revision.completion, at: now,
                                    ...(sameActivity ? { runId } : { preflight: true }) } };
                                break;
                            }
                            setEvidenceWait(plan, 'Waiting for a safe handoff.');
                        } else {
                            const replacement = revision.work;
                            if (!sameLaunch(launchedWork, replacement)) break;
                            if (!finishConditionOf(work.finish, 'minutes') || work.inserted) previous = now;
                            step = revised;
                            work = replacement;
                            release = updatedRelease;
                            plan.work = work;
                            save(plan);
                        }
                    }
                    const timedStep = !work.inserted && !!finishConditionOf(work.finish, 'minutes');
                    const timedRepeat = plan.repeat?.type === 'minutes';
                    if (status.task && !status.task.stopping && (timedStep || timedRepeat)) {
                        // Only charge intervals bounded by live game snapshots from this run.
                        const elapsed = Math.max(0, now - previous);
                        if (timedStep) plan.elapsedMs += elapsed;
                        if (timedRepeat) plan.repeatElapsedMs = (plan.repeatElapsedMs ?? 0) + elapsed;
                        save(plan);
                    }
                    previous = now;
                    const repeatDone = repeatGoalReached(plan, state);
                    const safe = canHandoff(backend, work, state, status, launchedActivity) && !checkpointClosing(job);
                    let done: VerifiedFinish | undefined;
                    try {
                        if (revised === step) {
                            done = (release?.value.evaluateFinish ?? evaluateFinish)(work, state, plan.elapsedMs,
                                work.inserted ? undefined : plan.finishBaselines);
                        }
                        missingFinishSince = 0;
                    } catch (error) {
                        missingFinishSince ||= now;
                        setEvidenceWait(plan, 'Waiting for evidence to verify the finish condition.');
                        if (now - missingFinishSince > 20_000) throw error;
                    }
                    const exit = status.lastTask;
                    const requiresExit = done?.condition.type === 'complete' ||
                        (launchedActivity(work.task).script === 'fish-sharks.ts' && done?.condition.type === 'level');
                    if (done && safe && (!requiresExit || successfulExit(work, status, runId))) {
                        if (work.inserted && plan.resolution) {
                            if (!work.pointRoute) {
                                confirmRequirement(plan.resolution, work.task, state);
                                finishRequirement(plan, work.task, now);
                            }
                            save(plan);
                        }
                        if (!work.inserted) finishing = { step, completion: { verified: done, at: now, runId } };
                        completionReason = repeatDone;
                        break;
                    }
                    if (repeatDone && safe) {
                        if (revised === step) advanceOnExit(plan, work, status, launchedActivity, runId);
                        completionReason = repeatDone;
                        break;
                    }
                    if (status.task && !missingFinishSince) {
                        setEvidenceWait(plan, done || repeatDone || revised !== step ? 'Waiting for a safe handoff.' : undefined);
                    }
                    if (revised === step && job.pending?.kind === 'runtime' && advanceOnExit(plan, work, status, launchedActivity, runId)) {
                        break;
                    }
                    const applied = await applyPending(job, backend, status);
                    if (applied) {
                        if (applied.kind === 'command') command = applied;
                        if (applied.kind === 'release' || revised !== step || !advanceOnExit(plan, work, backend.status(), launchedActivity, runId)) {
                            nextLaunch = applied.kind === 'release' ? { release: applied.release } :
                                { release: launchedRelease, continuation: { step, work } };
                        }
                        break;
                    }
                    if (!status.task) {
                        if (revised !== step) break;
                        if (advanceOnExit(plan, work, status, launchedActivity, runId)) break;
                        if (exit?.name === work.task && exit.exitCode !== 0) {
                            if (reportedStateLoss) {
                                nextLaunch = { release: launchedRelease, continuation: { step, work } };
                                break;
                            }
                            if (snapshot.tick === previousTick) continue;
                            const reason = `${(release?.value.activity ?? activity)(work.task).label} exited with code ${exit.exitCode}.`;
                            if (plan.resolution && failPointSource(plan.resolution, work, state, reason)) {
                                save(plan);
                                break;
                            }
                            throw new Error(reason);
                        }
                        if (exit?.name === work.task && exit.exitCode === 0) {
                            if (exit.completion && isSupplyFinishType(exit.completion) && !finishConditionOf(work.finish, exit.completion)) {
                                throw new Error(`${supplyFinishRules[exit.completion].supply} depleted before the selected finish condition.`);
                            }
                            if (work.task === 'smelt-mithril-falador' && !finishConditionOf(work.finish, 'bank-stock')) {
                                throw new Error('Mithril smelting used the available ore and coal before the selected finish condition.');
                            }
                        }
                        endedAt ||= now;
                        setEvidenceWait(plan, 'Waiting for the activity to report verified completion.');
                        if (now - endedAt > 7500) {
                            throw new Error(`${(release?.value.activity ?? activity)(work.task).label} exited before the finish condition was verified.`);
                        }
                    }
                    reportedStateLoss = false;
                }
                if (job.pending?.kind === 'runtime' && job.pending.stopped) {
                    const result = await job.pending.stopped;
                    if (!result.ok) throw result.error;
                }
                cancelPending(job);
                if (backend.status().task) await backend.stop();
                owned = false;
                if (plan.steps[plan.index] === step) capture(plan);
                if (finishing) {
                    syncRoutine(plan);
                    if (plan.steps[plan.index] === finishing.step) advance(plan, finishing.completion);
                }
                if (command) {
                    try {
                        signal.throwIfAborted();
                        command.signal.throwIfAborted();
                        await command.run();
                        returningCommand = command;
                    } catch (error) { command.reject(error); }
                    state = await backend.observe().catch(() => null) ?? state;
                }
                signal.throwIfAborted();
                plan.work = undefined;
                save(plan);
                if (completionReason) break;
            }
            if (plan.status !== 'blocked') {
                plan.status = 'complete';
                plan.evidenceWait = undefined;
                plan.message = completionReason ?? repeatGoalReached(plan, state);
                saveRevision(plan);
            }
            returningCommand?.resolve();
        } catch (error) {
            returningCommand?.reject(error);
            const moving = job.pending?.kind === 'runtime' && job.pending.stopped ? job.pending : undefined;
            if (moving?.stopped) {
                // A concurrent pause must drain the exact stop already in
                // progress before considering the ordinary stop path.
                const result = await moving.stopped;
                if (signal.aborted && result.ok && plan.index === moving.index && plan.work && backend) {
                    advanceOnExit(plan, plan.work, backend.status(), launchedActivity, moving.runId);
                }
            }
            cancelPending(job);
            if (!job.agentHandoff && owned && backend?.status().task) {
                try { await backend.stop(signal.aborted ? 'plan paused' : 'plan blocked'); }
                catch {
                    plan.status = 'blocked';
                    plan.message = 'The controller could not stop the active step. Check the running activity before resuming.';
                    saveRevision(plan);
                    return;
                }
            }
            capture(plan);
            plan.status = signal.aborted ? 'paused' : 'blocked';
            plan.evidenceWait = undefined;
            plan.message = signal.aborted ? undefined : error instanceof Error ? error.message : 'The plan stopped unexpectedly.';
            saveRevision(plan);
        }
    }

    function launch(plan: Plan) {
        const key = plan.bot.toLowerCase();
        const job: PlanJob = { plan, cancel: new AbortController(), done: Promise.resolve() };
        jobs.set(key, job);
        job.done = run(job).finally(() => {
            jobs.delete(key);
            syncRoutine(plan);
        });
        return plan;
    }

    function start(bot: string, steps: Step[], repeat?: PlanRepeat, link?: RoutineLink) {
        if (active(bot)) throw new Error('Pause the running plan before replacing it.');
        const routine = link && linkedRoutine(link);
        const plan = initial(bot, routine?.steps ?? steps);
        plan.repeat = routine ? routine.repeat : parsePlanRepeat(repeat, steps);
        if (routine) plan.routine = { name: routine.name, revision: routine.revision };
        save(plan);
        return launch(plan);
    }

    function resume(bot: string) {
        const plan = get(bot);
        if (!plan || !['paused', 'blocked'].includes(plan.status) || active(bot)) throw new Error('There is no paused or blocked plan to resume.');
        plan.status = 'running';
        plan.message = undefined;
        saveRevision(plan);
        return launch(plan);
    }

    function update(bot: string, steps: Step[], expectedRevision: string, removedCompletedIndexes: readonly number[] = [],
        repeat?: PlanRepeat | null, link?: RoutineLink) {
        const job = jobs.get(bot.toLowerCase());
        const plan = job?.plan ?? get(bot);
        if (job?.commandActive) throw new PlanEditConflict('A temporary command is active.');
        if (!plan || plan.revision !== expectedRevision || job?.cancel.signal.aborted) {
            throw new PlanEditConflict('The saved plan changed. Reload it before saving your edits.');
        }
        const checkpoint = job?.backend?.activeUpdate?.()?.checkpoint?.phase;
        if (job?.pending?.applying || checkpoint === 'committed' || checkpoint === 'accepted' || job && checkpointClosing(job)) {
            throw new PlanEditConflict('The activity is switching releases.');
        }
        if (link) {
            const routine = linkedRoutine(link);
            if (plan.routine?.name === routine.name && plan.routine.revision === routine.revision) return plan;
            const proposed = revisedRoutinePlan(plan, routine);
            save(proposed);
            if (job) cancelPending(job);
            Object.assign(plan, proposed);
            return plan;
        }
        const removed = new Set(removedCompletedIndexes);
        if (removed.size !== removedCompletedIndexes.length || removedCompletedIndexes.some(index =>
            !Number.isSafeInteger(index) || index < 0 || index >= plan.index)) {
            throw new PlanEditConflict('Choose completed activities to remove from this plan.');
        }
        const retained = removed.size ? plan.steps.filter((_, index) => !removed.has(index)) : plan.steps;
        const nextIndex = plan.index - removed.size;
        const nextRepeat = steps.length ? parsePlanRepeat(repeat === undefined ? plan.repeat : repeat, steps) : undefined;
        for (let index = 0; index < nextIndex; index++) {
            if (!sameStep(retained[index], steps[index])) {
                throw new PlanEditConflict('Completed activities cannot be changed.');
            }
        }
        if (!removed.size && JSON.stringify(plan.repeat) === JSON.stringify(nextRepeat) &&
            plan.steps.length === steps.length && steps.every((step, index) => sameStep(step, retained[index]))) return plan;

        const current = plan.steps[plan.index];
        const revised = steps[nextIndex];
        // Keep unchanged step objects so edits to the tail never re-evaluate
        // the prerequisites or launch arguments of the running child.
        const proposed: Plan = {
            ...plan,
            revision: randomUUID(),
            index: nextIndex,
            history: retainHistory(plan, steps, removed),
            steps: steps.map((step, index) => sameStep(step, retained[index]) ? retained[index]! : step),
            repeat: nextRepeat,
            pendingFoodReserve: current?.task === revised?.task && plan.pendingFoodReserve ?
                { ...plan.pendingFoodReserve, index: nextIndex } : undefined,
        };
        if (!nextRepeat || !plan.repeat) {
            proposed.cycles = undefined;
            proposed.repeatElapsedMs = undefined;
            proposed.cycleWorked = nextRepeat && job?.backend?.status().task ? true : undefined;
            proposed.resolution = undefined;
            proposed.lastFinished = undefined;
        }
        if (current?.task !== revised?.task) {
            proposed.elapsedMs = 0;
            proposed.finishBaselines = undefined;
        }
        if (!sameStep(current, revised)) {
            proposed.message = undefined;
            if (!job) proposed.work = undefined;
        }
        if (proposed.status !== 'running') {
            if (proposed.index === proposed.steps.length) proposed.status = 'complete';
            else if (proposed.status === 'complete') proposed.status = 'paused';
        }
        save(proposed);
        if (job) cancelPending(job);
        Object.assign(plan, proposed);
        return plan;
    }

    function checkCoalArrival(bot: string, revision: string) {
        const job = jobs.get(bot.toLowerCase());
        const plan = job?.plan;
        if (!job?.commandActive || job.cancel.signal.aborted || !plan || plan.revision !== revision ||
            plan.status !== 'running' || plan.repeat || plan.routine || plan.index !== plan.steps.length - 1) {
            throw new PlanEditConflict('Review the final activity again before switching to coal mining.');
        }
        return plan;
    }

    function applyCoalArrival(bot: string, revision: string) {
        const plan = checkCoalArrival(bot, revision);
        const steps = parseSteps([{ task: 'mine-coal-bank', options: { miningSite: 'Coal Trucks' }, finish: { type: 'forever' } }]);
        const next: Plan = { ...plan, steps: [...plan.steps.slice(0, plan.index), ...steps], elapsedMs: 0,
            finishBaselines: undefined, work: undefined, message: undefined, resolution: undefined, evidenceWait: undefined };
        next.history = retainHistory(plan, next.steps);
        saveRevision(next);
        Object.assign(plan, next);
    }

    function queueMining(bot: string, next: Step) {
        const job = jobs.get(bot.toLowerCase());
        const plan = job?.plan;
        if (job?.commandActive) throw new PlanEditConflict('A temporary command is active.');
        const step = plan?.steps[plan.index];
        if (!plan || plan.status !== 'running' || job?.cancel.signal.aborted ||
            plan.index !== plan.steps.length - 1 || step?.task !== 'craft-body-runes') {
            throw new Error('Mining can be queued after the current final runecrafting step.');
        }
        if (job?.pending?.kind === 'runtime' && (job.pending.applying || checkpointClosing(job))) {
            throw new PlanEditConflict('The activity is switching runtime groups.');
        }
        if (plan.steps.length >= 12 || (updates?.current().activity ?? activity)(next.task).category !== 'Mining') {
            throw new Error('Choose a mining activity to queue.');
        }
        const finish = { type: 'essence-exhausted' } as const;
        step.finish = finish;
        if (plan.work?.task === step.task) plan.work.finish = finish;
        plan.steps.push(next);
        saveRevision(plan);
        return plan;
    }

    async function pause(bot: string) {
        const job = jobs.get(bot.toLowerCase());
        if (!job) return get(bot);
        job.cancel.abort();
        await job.done;
        return get(bot);
    }

    async function handoffToAgent(bot: string) {
        const job = jobs.get(bot.toLowerCase());
        if (!job) return;
        if (job.cancel.signal.aborted || job.pending?.applying || job.pending?.kind === 'runtime' && job.pending.stopped || checkpointClosing(job)) {
            throw new PlanEditConflict('Wait for the current plan transition before taking agent control.');
        }
        job.agentHandoff = true;
        job.cancel.abort();
        await job.done;
    }

    async function clear(bot: string, expectedRevision: string) {
        const key = bot.toLowerCase();
        const job = jobs.get(key);
        const plan = job?.plan ?? get(bot);
        if (!plan || plan.revision !== expectedRevision || job?.cancel.signal.aborted) {
            throw new PlanEditConflict('The saved plan changed. Reload it before clearing it.');
        }
        if (job) {
            await pause(bot);
            if (job.plan.status !== 'paused' && job.plan.status !== 'complete') {
                throw new PlanEditConflict(job.plan.message ?? 'Could not stop the running plan.');
            }
            if (jobs.has(key) || get(bot)?.revision !== job.plan.revision) {
                throw new PlanEditConflict('The saved plan changed. Reload it before clearing it.');
            }
        }
        remove.run(bot);
        return null;
    }

    function restore(manualControlEnabled?: (bot: string) => boolean) {
        flushFinishes();
        for (const plan of list()) {
            if (!plan.lastFinished?.completionId) {
                try { auditFinish(plan.lastFinished); }
                catch (error) { console.error('Could not audit a completed plan step.', error); }
            }
            if (historyReader && !jobs.has(plan.bot.toLowerCase())) {
                try {
                    let changed = false;
                    for (const history of Object.values(plan.history ?? {}))
                        changed = upgradeHistory(history,historyReader,plan.bot) || changed;
                    if (changed) save(plan);
                } catch (error) { console.error('Could not upgrade plan milestones.', error); }
            }
            if (!jobs.has(plan.bot.toLowerCase())) syncRoutine(plan);
            if (plan.status !== 'running' || jobs.has(plan.bot.toLowerCase())) continue;
            if (!plan.history && plan.work && historyReader) {
                const prior = historyReader.previous(plan.bot, plan.work.task);
                if (prior) historyFor(plan).cursor = { run:prior, id:0 };
            }
            capture(plan);
            if (manualControlEnabled?.(plan.bot)) {
                plan.status = 'paused';
                plan.message = undefined;
                saveRevision(plan);
            } else launch(plan);
        }
    }

    // Attach live measurements only to the read model. Saved plans and revision checks stay unchanged.
    function readWithProgress(bot: string): (Plan & { explanation?: ActivityExplanation; progress?: RunProgress; questEvidence?: import('./quest-progress').QuestEvidence }) | null {
        const saved = get(bot);
        const reason = saved && explainWork(saved,planCatalog);
        const plan = saved && (historyReader?.quests || reason) ? {
            ...saved, ...(historyReader?.quests && {questEvidence:historyReader.quests(bot)}),
            ...(reason && {explanation:reason}),
        } : saved;
        const job = jobs.get(bot.toLowerCase());
        const reading = job?.reading;
        return plan && plan.status === 'running' && reading && job?.plan.revision === plan.revision &&
            job.plan.index === plan.index && reading.step === job.plan.steps[plan.index] && !job.commandActive
            ? { ...plan, progress: reading.progress } : plan;
    }

    return { get: readWithProgress, list, listRoutines, saveRoutine, finishRulesVersion: () => finishContract.version, routineLinks: () => true as const,
        active, activeUpdate, requestUpdate, requestRuntimeMove, cancelUpdate, start, resume, update, pause, handoffToAgent, clear, queueMining, restore,
        runCommand, checkCoalArrival, applyCoalArrival, checkCommand: (bot: string, immediate = false) => { commandRun(bot, immediate); },
        supportsCompletedRemoval: true as const, supportsFinishOnEssenceExhausted: true as const,
        close() { clearTimeout(auditRetry); db.close(); } };
}
