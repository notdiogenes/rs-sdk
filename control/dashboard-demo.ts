import { adapterUpdateBlock, checkAdapterRelease, snapshotProtocol } from './adapter-release';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createDashboardActivity, type ControllerStatus } from './dashboard-activity';
import { inventoryControls } from './dashboard-inventory';
import { observeBrowserBank } from './dashboard-browser-bank';
import { browserLoginGraceMs, browserWorkGraceMs, dashboardClientFeed, fleetAvailability, newerBrowserState, preferBrowserState, localGatewayActive } from './dashboard-live-state';
import type { dashboardFleetStats } from './dashboard-fleet-stats';
import { readFleetGateway } from './fleet-gateway';
import { botCredentials, gatewayCredentials, hostedBotState, isFreshBotState } from './hosted-bot';
import { encodeQuestCompletions } from './quest-prerequisite';
import type { BotProfile } from './dashboard-roster';
import { auditPrefix } from '../sdk/audit-trace';
import type { DashboardAudit } from './dashboard-audit';
import type { MonitorProcess, MonitorSample } from './dashboard-monitor';
import { taskActivityLabel } from './dashboard-task-activity';
import { activity, activityIds, activityOptionsFor, isActivity, type ActivityId, type ActivityOptions } from './dashboard-task-catalog';
import { bankStockObservation, barrowsBankObservation, isSupplyFinishType, supplyFinishObservation } from './dashboard-supply-finish';
import { taskEnvironment } from './dashboard-task-policy';
import type { DashboardWorkerUpdates, WorkerRelease } from './dashboard-task-policy-contract';
import { taskUpdateChannel } from './dashboard-task-update';
import { isSafeTaskUpdateState } from './task-update-safety';
import { nearbyCommandBank } from './bank-locations';
import type { BotWorldState } from '../sdk/types';
import { BotSDK } from '../sdk/index';
import { BotActions } from '../sdk/actions';
import { abortable, executionContext } from '../sdk/execution-context';
import type { MeleeGoal } from './melee-training';
import type { Step } from './dashboard-plan';
import type { RuntimeGroup } from './dashboard-runtime-groups';
import type { DashboardRuntimePools, RuntimeProcess, RuntimeTaskProcess } from './dashboard-runtime-pools';
import type { ControlMode } from './dashboard-control-mode';
import type { DashboardGameServer } from './dashboard-game-server';

const taskName = 'pickpocket-men';
export const isBundledTask = isActivity;
type DemoTaskName = ActivityId;
const activityLabels: Record<string, string> = {
    'training-hitpoints': 'Training Hitpoints to 60',
    'hitpoints-goal-reached': 'Preparing to pickpocket',
    'travelling-to-ardougne': 'Travelling to East Ardougne',
};
const targetLabels: Record<string, string> = {
    Guard: 'Pickpocketing Guards',
    'Knight of Ardougne': 'Pickpocketing Ardougne Knights',
    Paladin: 'Pickpocketing Paladins',
    Hero: 'Pickpocketing Heroes',
};
const digest = (value: string) => createHash('sha256').update(value).digest();
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

type Process = { bot: string; process: RuntimeProcess; startedAt: string; stopping?: boolean };
type ManagedClient = Omit<Process, 'process'> & {
    // Browser clients have no child process. Detaching must never kill a player-owned window.
    process?: RuntimeProcess;
    browser?: true;
    bankObserver?: ReturnType<typeof observeBrowserBank>;
    inventory: ReturnType<typeof inventoryControls>;
    feed: ReturnType<typeof dashboardClientFeed>;
    sender?: Awaited<ReturnType<DashboardGameServer['sample']>>;
    settled?: Promise<void>;
};
type Event = { id: number; at: string; stage: string; [key: string]: unknown };
type Exit = { at: string; exitCode: number };
type Task = Process & {
    auditId?: string;
    plannerId?: number;
    agentRun?: boolean;
    name: DemoTaskName;
    definition: ReturnType<typeof activity>;
    activity: string;
    recovery?: { since: string; resumeAt: number };
    finishedScript?: boolean;
    milestones?: string[];
    pendingFoodReserve?: number;
    completion?: NonNullable<ControllerStatus['lastTask']>['completion'];
    proof?: NonNullable<ControllerStatus['lastTask']>['proof'];
    bankTarget?: number;
    sharkStockLimit?: number;
    settled?: Promise<void>;
    runId: string;
    revision?: string;
    script: string;
    update: ReturnType<typeof taskUpdateChannel>;
    standalone?: Step;
    skill?: string;
    release?: WorkerRelease;
};

async function stopProcess(handle: Process | ManagedClient | undefined, signal: 'SIGINT' | 'SIGTERM') {
    if (!handle?.process || handle.process.exitCode !== null) return;
    let escalation: ReturnType<typeof setTimeout> | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    if (!handle.stopping || handle.process.groupId) {
        handle.stopping = true;
        handle.process.kill(signal);
        escalation = setTimeout(() => handle.process?.kill('SIGKILL'), 4000);
    }
    try {
        if (handle.process.groupId) {
            await Promise.race([handle.process.exited, new Promise<never>((_resolve, reject) => {
                timeout = setTimeout(() => reject(new Error('The runtime group did not confirm this bot stopped.')), 8000);
            })]);
        } else {
            await handle.process.exited;
        }
    } finally {
        clearTimeout(escalation);
        clearTimeout(timeout);
    }
}

export type DashboardPathfinding = {
    socket: string;
    ensureReady(): Promise<void>;
    monitoredProcess?(): MonitorProcess | null;
    toolkit?: ReturnType<typeof import('./dashboard-toolkit-planner').dashboardToolkitPlanner>;
};

export type DashboardRuntimePlacement = {
    pools: DashboardRuntimePools;
    assignment(bot: string): RuntimeGroup | null;
    controlMode?(bot: string): ControlMode;
    browserAttached?(bot: string): void;
    browserOpening?(bot: string): boolean;
    readJournal?(bot: string): BotWorldState['questJournal'];
    browserDetached?(bot: string): void;
    monitorSample?(): MonitorSample | undefined;
    gameServer?: DashboardGameServer;
};

export function dashboardDemo(runtimeDir: string, botsDir: string, configDir: string, token: string,
    recordBank: ReturnType<typeof dashboardFleetStats>['recordBank'], roster?: BotProfile, audit?: DashboardAudit, revision?: string,
    pathfinding?: DashboardPathfinding, updates?: DashboardWorkerUpdates, runtime?: DashboardRuntimePlacement) {
    const writableDir = roster ? join(runtimeDir, 'managed-bots', roster.name) : join(runtimeDir, 'pickpocket-demo');
    const workingDir = roster?.directory ?? writableDir;
    const envFile = join(workingDir, 'bot.env');
    const webclient = join(import.meta.dir, '../server/webclient');
    const dependencies = join(dirname(botsDir), 'server/webclient/node_modules');
    const ownerKey = digest(`Bearer ${token}`);
    const delegatedKey = Bun.file(join(configDir, 'caller.sha256'));
    const events: Event[] = [];
    const monitorEvents: Array<{ at: number; bot: string; label: string }> = [];
    const plannerEvents: Array<{ at: number; bot: string; label: string; kind: 'planner-start' }> = [];
    let nextEventId = 1;
    let client: ManagedClient | undefined;
    let task: Task | undefined;
    let clientExit: Exit | null = null;
    let browserTakeoverUntil = 0;
    let explicitVpsStartedAt = 0;
    let taskExit: (Exit & { name: DemoTaskName; runId: string; completion?: Task['completion']; proof?: Task['proof'];
        updateId?: string; agentRun?: boolean; browserTask?: boolean; pendingFoodReserve?: number }) | null = null;
    let busy = false;
    let taskStopped = false;
    let startingPlanTask = false;
    let commandInProgress = false;
    let standaloneUpdate: { targetRevision?: string; runId: string; switching: boolean; cancelled: boolean; stillAssigned?: () => boolean } | undefined;
    let clientEpoch = 0;
    let offlining: Promise<void> | undefined;

    function milestone(running: Task, label: string) {
        const list = running.milestones ??= [];
        const text = label.trim().slice(0, 72);
        if (text && !list.includes(text) && list.length < 32) list.push(text);
    }

    function event(stage: string, data: Record<string, unknown> = {}) {
        events.push({ ...data, stage, id: nextEventId++, at: new Date().toISOString() });
        if (events.length > 200) events.shift();
    }

    function packetEvidence(running = client) {
        const transport = running?.feed.transport();
        return {
            receiver: transport && { at: transport.at, packetAgeMs: transport.packetAgeMs,
                binaryAgeMs: transport.binaryAgeMs, pongAgeMs: transport.pongAgeMs },
            sender: running?.sender,
            world: runtime?.gameServer?.world(),
        };
    }

    function clientEvidence(running = client) {
        const frame = running?.feed.state();
        return {
            clientPid: running?.process?.pid, clientBackend: running?.process?.backend,
            runtimeGroup: running?.process?.groupId, clientStopping: running?.stopping === true,
            feedTick: frame?.state.tick, feedAgeMs: frame && Math.max(0, Date.now() - frame.at),
            packetEvidence: packetEvidence(running),
        };
    }

    function workerEvent(name: string, data: Record<string, unknown>, running = task) {
        event(name, data);
        if (running?.auditId) {
            try { audit?.append(running.auditId, { kind: 'worker', name, ...data }); }
            catch { event('worker-audit-write-failed', { name }); }
        }
    }

    async function consumeTaskEvents(stream: ReadableStream<Uint8Array>, running: Task) {
        const prefix = '[pickpocket-demo] ';
        let buffer = '';
        const reader = stream.pipeThrough(new TextDecoderStream()).getReader();
        while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            const lines = (buffer + value).split('\n');
            buffer = (lines.pop() ?? '').slice(0, 32_768);
            const entries: Parameters<DashboardAudit['append']>[1][] = [];
            for (const line of lines) {
                if (line.startsWith(auditPrefix)) {
                    if (running.auditId) {
                        try {
                            const entry = JSON.parse(line.slice(auditPrefix.length));
                            if (entry.name === 'combat-food-reserve-requested' && entry.kind === 'decision' &&
                                Number.isSafeInteger(entry.target) && entry.target >= 1 && entry.target <= 100_000)
                                running.pendingFoodReserve = entry.target;
                            if (entry.name === 'combat-food-reserve-ready' && entry.kind === 'milestone' &&
                                entry.target === running.pendingFoodReserve && entry.banked >= entry.target)
                                running.pendingFoodReserve = 0;
                            if (entry.kind === 'task-event' && Number.isSafeInteger(entry.plannerId)) {
                                const started = entry.name === 'toolkit-planner-cold-started';
                                if (started) {
                                    running.plannerId = entry.plannerId;
                                    const now = Date.now();
                                    const at = Number.isFinite(entry.observedAt) && entry.observedAt <= now
                                        && entry.observedAt >= Date.parse(running.startedAt) - 5000 ? entry.observedAt : now;
                                    plannerEvents.push({ at, bot: running.bot, label: 'Cold route planner start', kind: 'planner-start' });
                                    if (plannerEvents.length > 1200) plannerEvents.shift();
                                } else if (entry.name === 'toolkit-planner-stopped' && running.plannerId === entry.plannerId) {
                                    delete running.plannerId;
                                }
                                if (started || entry.name === 'toolkit-planner-cold-finished') {
                                    const sample = runtime?.monitorSample?.();
                                    entries.push({
                                        ...entry, pid: running.process.pid, runId: running.runId, revision: running.revision,
                                        hostSample: sample?.host && { at: sample.at, ...sample.host },
                                    });
                                    continue;
                                }
                            }
                            if (running.definition.category === 'Quests' && entry.kind === 'milestone') {
                                if (entry.name === 'quest-ground-item-picked' && typeof entry.item === 'string')
                                    milestone(running, 'Collected ' + entry.item);
                                if (entry.name === 'dragon-slayer-maze-door-passed' && typeof entry.target === 'string')
                                    milestone(running, 'Passed ' + entry.target);
                                if (entry.name === 'heroes-accepted') milestone(running, 'Quest accepted');
                            }
                            if (entry.kind === 'milestone' && entry.name === 'script-finish' && entry.outcome === 'complete') {
                                running.finishedScript = true;
                            }
                            if (running.name === 'barrows') {
                                const observation = barrowsBankObservation(entry);
                                if (observation) {
                                    milestone(running, 'Banked a full Barrows chest');
                                    running.completion = 'complete';
                                    running.proof = { runId: running.runId, at: Date.now(), ...observation };
                                }
                            }
                            for (const type of running.definition.finishModes ?? []) {
                                if (!isSupplyFinishType(type)) continue;
                                const observation = supplyFinishObservation(type, entry, running.sharkStockLimit);
                                if (!observation) continue;
                                running.completion = type;
                                running.proof = { runId: running.runId, at: Date.now(), ...observation };
                            }
                            if (running.bankTarget !== undefined) {
                                const observation = bankStockObservation(entry, running.bankTarget, running.definition.bankStockIds);
                                if (observation) {
                                    running.completion = 'bank-stock';
                                    running.proof = { runId: running.runId, at: Date.now(), ...observation };
                                }
                            }
                            const label = taskActivityLabel(entry);
                            if (label && monitorEvents.at(-1)?.label !== label) {
                                monitorEvents.push({ at: Date.now(), bot: running.bot, label });
                                if (monitorEvents.length > 1200) monitorEvents.shift();
                            }
                            entries.push(entry);
                        }
                        catch { /* Malformed task output cannot interrupt its stream. */ }
                    }
                    continue;
                }
                if (!line.startsWith(prefix)) continue;
                try {
                    const { stage, ...fields } = JSON.parse(line.slice(prefix.length));
                    if (typeof stage !== 'string' || !/^[a-z-]+$/.test(stage)) continue;
                    const label = stage === 'pickpocket-target' && typeof fields.npc === 'string'
                        ? targetLabels[fields.npc] : activityLabels[stage];
                    if (label) running.activity = label;
                    if (stage === 'recovering') {
                        const resumeAt = typeof fields.minimum === 'number' ? fields.minimum : 6;
                        running.recovery = { since: new Date().toISOString(), resumeAt };
                    } else if (stage === 'recovered') {
                        running.recovery = undefined;
                    }
                    if (stage === 'quest-ingredient' && typeof fields.item === 'string')
                        milestone(running, 'Collected ' + fields.item);
                    event(stage, fields);
                    if (running.auditId) {
                        const kind = stage === 'quest-failed' ? 'failure'
                            : stage === 'quest-complete' || stage === 'quest-ingredient' ? 'milestone' : 'task-event';
                        // Keep the audit whitelist narrow. SDK action and snapshot
                        // events already contain the matching structured state.
                        const { error, reason, item, npc, success, hp, quest, count } = fields;
                        entries.push({ kind, name: stage, error, reason, item, npc, success, hp, quest, count });
                    }
                } catch { /* Only the bundled task's structured messages are returned. */ }
            }
            if (running.auditId && audit && entries.length) {
                try { audit.appendBatch(running.auditId, entries); }
                catch {
                    // Isolate a malformed entry without losing the rest of the chunk.
                    for (const entry of entries) {
                        try { audit.append(running.auditId, entry); } catch { /* Keep draining stdout. */ }
                    }
                }
            }
        }
    }

    async function consumeTaskErrors(stream: ReadableStream<Uint8Array>) {
        let buffer = '';
        let message: string | undefined;
        const stack: string[] = [];
        const reader = stream.pipeThrough(new TextDecoderStream()).getReader();
        while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            process.stderr.write(value);
            const lines = (buffer + value).split('\n');
            buffer = (lines.pop() ?? '').slice(0, 2048);
            for (const line of lines) {
                if (!message && /^(?:error:|(?:Syntax|Type|Reference|Range)Error:)/i.test(line.trim())) message = line.trim();
                if (stack.length < 6 && /^\s+at\s/.test(line)) stack.push(line);
            }
        }
        return { message, stack };
    }

    async function allowed(request: Request) {
        const offered = request.headers.get('Authorization') ?? '';
        if (!/^Bearer [a-f0-9]{64}$/.test(offered)) return false;
        const key = digest(offered);
        if (timingSafeEqual(key, ownerKey)) return true;
        const delegated = await delegatedKey.text().catch(() => '');
        return /^[a-f0-9]{64}$/.test(delegated.trim()) && timingSafeEqual(key, Buffer.from(delegated.trim(), 'hex'));
    }

    async function storedBot() {
        if (!await Bun.file(envFile).exists()) return null;
        if (roster) return roster.name;
        const name = /^BOT_USERNAME=(Lumb[a-f0-9]{7})$/m.exec(await Bun.file(envFile).text())?.[1];
        if (!name) throw new Error('Invalid demo bot configuration');
        return name;
    }

    async function provisionBot() {
        const existing = await storedBot();
        if (existing) return existing;
        if (roster) throw new Error('The bot profile is missing');
        const name = 'Lumb' + randomBytes(4).toString('hex').slice(0, 7);
        const password = randomBytes(6).toString('hex');
        await mkdir(workingDir, { recursive: true, mode: 0o700 });
        await writeFile(envFile, `BOT_USERNAME=${name}\nPASSWORD=${password}\nSERVER=rs-sdk.maxbittker.com\nSHOW_CHAT=false\n`, {
            mode: 0o600, flag: 'wx',
        });
        event('provisioned', { bot: name });
        return name;
    }

    async function stopTask(source: string) {
        const stopping = task;
        if (!stopping) return;
        if (!stopping.stopping && stopping.process.exitCode === null) {
            workerEvent('task-stop-requested', { source, signal: 'SIGTERM', ...clientEvidence() }, stopping);
        }
        await stopProcess(stopping, 'SIGTERM');
        await stopping.settled;
    }

    function canLaunch(bot: string, agentRun = false) {
        return (runtime?.controlMode?.(bot) ?? 'managed') === (agentRun ? 'agent' : 'managed');
    }

    function startClient(bot: string, group = runtime?.assignment(bot) ?? null, agentRun = false) {
        if (!canLaunch(bot, agentRun)) throw new Error('This bot’s control mode does not allow this launch.');
        const inventory = inventoryControls();
        const feed = dashboardClientFeed((items, at) => recordBank(bot, items, at));
        let pendingSample = false;
        const receive = (message: unknown) => {
            inventory.receive(message);
            feed.receive(message);
            const transport = feed.transport();
            if (message === transport && transport && runtime?.gameServer && !pendingSample) {
                pendingSample = true;
                void runtime.gameServer.sample(transport.probe).then(sample => { running.sender = sample; })
                    .finally(() => { pendingSample = false; });
            }
        };
        const cacheDir = join(writableDir, 'cache');
        const child: RuntimeProcess = group && runtime ? runtime.pools.startLite(group, { bot, envFile, cacheDir, receive,
            gatewayDir: agentRun || process.env.RS_FLEET_GATEWAY === 'hosted' ? undefined : runtimeDir })
            : Bun.spawn([process.execPath, '--no-env-file', join(webclient, 'src/lite/runner.ts'), bot], {
            cwd: webclient,
            stdin: 'ignore', stdout: 'inherit', stderr: 'inherit',
            ipc: receive,
            env: {
                ...process.env, GATEWAY_DIRECT: 'false', NODE_PATH: dependencies, RS_LITE_BOT_ENV: envFile,
                RS_LITE_CACHE_DIR: cacheDir,
            },
        });
        const running: ManagedClient = { bot, process: child, startedAt: new Date().toISOString(), inventory, feed };
        client = running;
        clientExit = null;
        event('client-started', { bot, pid: child.pid });
        running.settled = child.exited.then(async exitCode => {
            inventory.disconnect();
            clientExit = { exitCode, at: new Date().toISOString() };
            // A server logout can be the player's browser taking over the account.
            // Do not immediately fight its login with another VPS client.
            if (client === running && !running.stopping && child.exitDetail?.includes('logged-out')) {
                browserTakeoverUntil = Date.now() + browserLoginGraceMs;
            }
            workerEvent('client-exited', { exitCode, detail: child.exitDetail, ...clientEvidence(running) });
            try { if (client === running) await stopTask('client exit'); }
            finally { if (client === running) client = undefined; }
        }).catch(() => { event('client-observer-failed'); });
        return running;
    }

    async function attachBrowser(bot: string) {
        if (client || task || offlining || !canLaunch(bot)) throw new Error('The bot is busy.');
        const epoch = clientEpoch;
        await mkdir(writableDir, { recursive: true, mode: 0o700 });
        if (epoch !== clientEpoch || client || task || offlining || !canLaunch(bot)) throw new Error('The bot changed during browser login.');
        const attached: ManagedClient = { bot, browser: true, startedAt: new Date().toISOString(), inventory: inventoryControls(),
            feed: dashboardClientFeed((items, at) => recordBank(bot, items, at)) };
        client = attached;
        attached.bankObserver = observeBrowserBank(
            () => gatewayCredentials(bot, workingDir),
            (items, at) => { if (client === attached) recordBank(bot, items, at); });
        clientExit = null;
        event('browser-attached', { bot });
        runtime?.browserAttached?.(bot);
    }

    function takeOffline() {
        if (offlining) return offlining;
        clientEpoch++;
        if (standaloneUpdate) {
            standaloneUpdate.cancelled = true;
            task?.update.cancel();
        }
        if (task) taskStopped = true;
        // Publish the barrier before waiting for the asynchronous start job.
        // Its launch checks can then abort without waiting for this operation.
        offlining = Promise.resolve().then(async () => {
            await actions.cancelStart();
            const stopping = client;
            try { await stopTask('client taken offline'); }
            finally {
                await stopProcess(stopping, 'SIGINT');
                await stopping?.settled;
                if (stopping?.browser && client === stopping) {
                    stopping.bankObserver?.stop();
                    client = undefined;
                    event('browser-detached', { bot: stopping.bot });
                }
            }
        }).finally(() => { offlining = undefined; });
        return offlining;
    }

    function requireCurrentClient(active: ManagedClient | undefined, epoch: number): asserts active is ManagedClient {
        if (!active || client !== active || active.stopping || (active.process && active.process.exitCode !== null) || offlining || epoch !== clientEpoch) {
            throw new Error('The managed client stopped before the activity could start.');
        }
    }

    function matchesRuntime(handle: ManagedClient, group: RuntimeGroup | null) {
        return handle.browser || (handle.process?.groupId ?? null) === (group?.id ?? null)
            && (handle.process?.backend ?? 'bun') === (group?.backend ?? 'bun');
    }

    async function clientForTask(bot: string, active: ManagedClient, group: RuntimeGroup | null, epoch: number,
        checkLaunch?: () => void, followAssignment = false, agentRun = false) {
        if (!canLaunch(bot, agentRun)) throw new Error('This bot’s control mode does not allow this launch.');
        requireCurrentClient(active, epoch);
        while (!matchesRuntime(active, group)) {
            if (task) throw new Error('The current activity has not stopped yet.');
            await stopProcess(active, 'SIGINT');
            await active.settled;
            checkLaunch?.();
            if (offlining || epoch !== clientEpoch || client || task) {
                throw new Error('The managed client changed while moving to its runtime group.');
            }
            if (followAssignment) group = runtime?.assignment(bot) ?? null;
            active = startClient(bot, group, agentRun);
            const deadline = Date.now() + 75_000;
            let tick: number | undefined;
            for (;;) {
                checkLaunch?.();
                requireCurrentClient(active, epoch);
                if (followAssignment) {
                    group = runtime?.assignment(bot) ?? null;
                    if (!matchesRuntime(active, group)) break;
                }
                const frame = active.feed.state();
                if (frame?.state.inGame && frame.state.player && isFreshBotState(Date.now() - frame.at)) {
                    if (tick !== undefined && frame.state.tick !== tick) return active;
                    tick = frame.state.tick;
                }
                if (!followAssignment && Date.now() >= deadline) {
                    await stopProcess(active, 'SIGINT');
                    await active.settled;
                    throw new Error('The new runtime group did not publish a live game session.');
                }
                await Bun.sleep(250);
            }
        }
        return active;
    }

    async function startTask(bot: string, name: DemoTaskName, {
        planned = false, priestComplete = false, skill, bankTarget, sharkStockLimit, meleeGoal, options, release, checkLaunch, followAssignment = false, agentRun = false,
    }: {
        planned?: boolean; priestComplete?: boolean; skill?: string; bankTarget?: number; sharkStockLimit?: number; meleeGoal?: MeleeGoal; options?: ActivityOptions;
        release?: WorkerRelease; checkLaunch?: () => void; followAssignment?: boolean; agentRun?: boolean;
    }) {
        const activeClient = client;
        const epoch = clientEpoch;
        await pathfinding?.ensureReady();
        const credentials = await gatewayCredentials(bot, workingDir);
        const selected = release ?? await updates?.load();
        const definition = (selected?.value.activity ?? activity)(name);
        const pinned = await updates?.pinTask(selected?.revision, definition.script);
        const script = pinned?.path ?? join(import.meta.dir, 'tasks', definition.script);
        let auditId: string | undefined;
        let child: RuntimeTaskProcess;
        const launchRevision = pinned?.revision ?? selected?.revision ?? revision;
        const update = taskUpdateChannel(command => child.send(command));
        try {
            const scriptSha = pinned?.sha ?? (audit ? await Bun.file(script).arrayBuffer()
                .then(bytes => createHash('sha256').update(new Uint8Array(bytes)).digest('hex')).catch(() => null) : null);
            const adapterCheck = await checkAdapterRelease(updates, revision, launchRevision);
            const toolkitSocket = await pathfinding?.toolkit?.socketFor(launchRevision).catch(error => {
                console.error('[fleet-toolkit-planner] Could not compare task and planner releases. Using the pinned task planner.', error);
                return undefined;
            });
            checkLaunch?.();
            let group = runtime?.assignment(bot) ?? null;
            requireCurrentClient(activeClient, epoch);
            let placedClient = activeClient;
            do {
                placedClient = await clientForTask(bot, placedClient, group, epoch, checkLaunch, followAssignment, agentRun);
                checkLaunch?.();
                requireCurrentClient(placedClient, epoch);
                if (followAssignment) group = runtime?.assignment(bot) ?? null;
            } while (!matchesRuntime(placedClient, group));
            if (!canLaunch(bot, agentRun)) throw new Error('This bot’s control mode does not allow this launch.');
            // Resolve after clientForTask: a handoff can start a new pool and rotate the session key.
            const local = placedClient.browser ? undefined : readFleetGateway(runtimeDir, bot, credentials.password);
            auditId = audit?.begin(bot, name, launchRevision ?? null, scriptSha, [credentials.password, token, ...(local ? [local.password] : [])]);
            const activityEnv = (selected?.value.taskEnvironment ?? taskEnvironment)(skill, bankTarget, options, meleeGoal, sharkStockLimit);
            const env = {
                ...process.env, ...activityEnv, BOT_USERNAME: credentials.username, PASSWORD: local?.password ?? credentials.password,
                ...(local && { GATEWAY_URL: local.gatewayUrl }),
                ...(placedClient.browser && { GATEWAY_URL: credentials.gatewayUrl }),
                SERVER: 'rs-sdk.maxbittker.com', SHOW_CHAT: 'false', GATEWAY_DIRECT: 'false',
                ...(pathfinding && { RS_PATHFINDING_SOCKET: pathfinding.socket }),
                ...(pathfinding?.toolkit && { RS_TOOLKIT_PLANNER_SOCKET: toolkitSocket, RS_FLEET_SHARED_PLANNER: '1' }),
                RS_FLEET_COMPLETED_QUESTS: encodeQuestCompletions(runtime?.readJournal?.(bot)),
                RS_BARROWS_PRIEST_COMPLETED: planned && name === 'barrows' && priestComplete ? '1' : '0',
                RS_ACTIVITY: name, RS_FLEET_LOADOUT: agentRun ? '0' : '1', RS_ACTIVITY_AUDIT: auditId ? '1' : '0', RS_PLANNED: planned ? '1' : '0',
            };
            child = group?.mode === 'client-and-task' && runtime
                ? runtime.pools.startSdk(group, { bot, script, cwd: writableDir, env, pinned, adapterCheck,
                    binding: { id: name, script: definition.script }, browser: placedClient.browser, receive: update.receive })
                : Bun.spawn([process.execPath, '--no-env-file', script], {
                cwd: writableDir,
                stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
                ipc: update.receive,
                env,
            });
        } catch (error) {
            await pinned?.release().catch(() => { event('task-release-cleanup-failed'); });
            if (auditId) {
                audit?.append(auditId, { kind: 'failure', name: 'spawn', message: error instanceof Error ? error.message : String(error) });
                audit?.finish(auditId, 1, false);
            }
            throw error;
        }
        const running: Task = {
            pendingFoodReserve: options?.pendingFoodReserve,
            bot, auditId, process: child, startedAt: new Date().toISOString(), name, definition, activity: definition.label,
            bankTarget, sharkStockLimit, skill, release: selected,
            runId: auditId ?? randomUUID(), revision: launchRevision, script: definition.script, update, agentRun: agentRun || undefined,
            standalone: planned || agentRun ? undefined : {
                task: name, finish: { type: definition.usage === 'once' || name === 'barrows' ? 'complete' : 'forever' },
                requirements: [], options, configurationVersion: definition.settingsVersion ?? 1,
            },
        };
        task = running;
        taskExit = null;
        taskStopped = false;
        const launchDetails = { pid: child.pid, ...(pathfinding && { pathfinding: 'shared' }) };
        event('task-started', { task: name, ...launchDetails });
        if (auditId) audit?.append(auditId, { kind: 'worker', name: 'task-started', ...launchDetails, planned, skill, options, agentRun: agentRun || undefined });
        const readEvents = consumeTaskEvents(child.stdout, running).catch(() => { event('task-event-reader-failed'); });
        const readErrors = child.stderr && consumeTaskErrors(child.stderr).catch(() => { event('task-error-reader-failed'); });
        running.settled = child.exited.then(async exitCode => {
            const evidence = clientEvidence();
            const errorOutput = await readErrors;
            await readEvents;
            const checkpoint = running.update.state().checkpoint;
            const updateId = exitCode === 0 && checkpoint?.phase === 'accepted' ? checkpoint.id : undefined;
            taskExit = { name, exitCode, at: new Date().toISOString(), completion: running.completion, proof: running.proof,
                runId: running.runId, updateId, pendingFoodReserve: running.pendingFoodReserve, agentRun: running.agentRun, browserTask: !!running.standalone && activeClient.browser };
            if (task === running) task = undefined;
            event('task-exited', { exitCode, detail: running.process.exitDetail, ...evidence });
            if (auditId) {
                if (exitCode !== 0 && errorOutput?.message) audit?.append(auditId, { kind: 'failure', name: 'runtime-stderr', ...errorOutput });
                audit?.append(auditId, { kind: 'worker', name: 'task-exited', exitCode, stopped: running.stopping, updateId,
                    detail: running.process.exitDetail, ...evidence });
                audit?.finish(auditId, exitCode, !!running.stopping || !!updateId);
            }
        }).catch(() => { event('task-observer-failed'); }).finally(async () => {
            await pinned?.release().catch(() => { event('task-release-cleanup-failed'); });
        });
        return running.runId;
    }

    async function state(bot: string | null, allowUnregistered = false) {
        const sample = bot && await hostedBotState(bot, workingDir, allowUnregistered, client?.browser ? undefined : runtimeDir);
        if (!sample || !sample.state?.inGame || !sample.state.player || sample.botStatus === 'dead') {
            return { bot, availability: 'offline' as const };
        }
        const { player, skills, nearbyNpcs, inventory, gameMessages, opFeedback, tick, revision } = sample.state;
        return {
            bot, availability: sample.botStatus !== 'stale' && isFreshBotState(sample.stateAge) ? 'live' as const : 'stale' as const,
            stateAgeMs: sample.stateAge, tick, revision,
            player: { x: player.worldX, z: player.worldZ, plane: player.level, hp: player.hp, maxHp: player.maxHp, dead: player.isDead },
            thieving: skills.find(skill => skill.name === 'Thieving') ?? null,
            hitpoints: skills.find(skill => skill.name === 'Hitpoints') ?? null,
            melee: skills.filter(skill => /^(Attack|Strength|Defence)$/.test(skill.name)),
            targets: nearbyNpcs.filter(npc => /^(Chicken|Cow(?: Calf)?|Guard|Knight of Ardougne|Paladin|Hero)$/i.test(npc.name))
                .slice(0, 12).map(({ name, index, x, z, distance, reachable, inCombat }) =>
                    ({ name, index, x, z, distance, reachable, inCombat })),
            coins: inventory.filter(item => item.id === 995).reduce((count, item) => count + item.count, 0),
            men: nearbyNpcs.filter(npc => /^man$/i.test(npc.name)).slice(0, 12).map(npc => ({
                index: npc.index, x: npc.x, z: npc.z, distance: npc.distance,
                reachable: npc.reachable, options: npc.optionsWithIndex,
            })),
            feedback: gameMessages.filter(message => message.type === 0 &&
                /pick.*pocket|man's pocket|caught|stunned|reach that/i.test(message.text))
                .slice(-12).map(({ tick, text }) => ({ tick, text })),
            opFeedback,
        };
    }

    function status(bot: string | null): ControllerStatus {
        return {
            bot, tasks: updates?.current().activityIds ?? activityIds,
            client: client ? { startedAt: client.startedAt, stopping: Boolean(client.stopping) } : null,
            task: task ? { name: task.name, startedAt: task.startedAt, stopping: Boolean(task.stopping), activity: task.activity, recovery: task.recovery,
                agentRun: task.agentRun, milestones: task.milestones, pendingFoodReserve: task.pendingFoodReserve } : null,
            lastTask: taskExit && !taskStopped ? { name: taskExit.name, exitCode: taskExit.exitCode,
                finishedAt: taskExit.at, completion: taskExit.completion, proof: taskExit.proof,
                runId: taskExit.runId, pendingFoodReserve: taskExit.pendingFoodReserve, updateId: taskExit.updateId, agentRun: taskExit.agentRun } : null,
        };
    }

    const currentBrowser = () => !!client?.browser;

    async function handle(request: Request, route: string, forDashboard = false, agentRun = false, stopSource = 'operator request') {
        const reading = route === 'status' || route === 'state' || route === 'events';
        if (!reading && !['client/start', 'client/stop', 'task/start', 'task/stop'].includes(route)) {
            return json({ error: 'Unknown demo route' }, 404);
        }
        if (!await allowed(request)) return json({ error: 'Unauthorized' }, 401);
        const method = reading ? 'GET' : 'POST';
        if (request.method !== method) return new Response(null, { status: 405, headers: { Allow: method } });
        if (reading) {
            try {
                const bot = await storedBot();
                if (route === 'events') return json({ bot, events });
                if (route === 'state') return json(await state(bot));
                const current = status(bot);
                if (forDashboard) return json(current);
                return json({
                    ...current, taskName,
                    client: client ? { ...current.client, pid: client.process?.pid } : null,
                    task: task ? { ...current.task, pid: task.process.pid } : null,
                    clientExit, taskExit,
                });
            } catch {
                return json({ error: 'Demo credentials or game gateway state are unavailable' }, 503);
            }
        }
        const stoppingRuntimeMove = standaloneUpdate?.stillAssigned && (route === 'client/stop' || route === 'task/stop');
        if (busy || commandInProgress || startingPlanTask || (standaloneUpdate?.switching && !stoppingRuntimeMove)) return json({ error: 'Another demo command is in progress' }, 409);
        busy = true;
        try {
            if (route === 'client/start') {
                if (client || task || offlining) return json({ error: 'The demo client or task is already running' }, 409);
                const epoch = clientEpoch;
                const bot = await provisionBot();
                if (!canLaunch(bot, agentRun)) return json({ error: 'This bot’s control mode does not allow this launch.' }, 409);
                await botCredentials(bot, workingDir);
                const browserFirst = !agentRun && !!runtime?.browserAttached;
                const grace = runtime?.browserOpening?.(bot) ? browserLoginGraceMs
                    : Math.max(browserWorkGraceMs, browserTakeoverUntil - Date.now());
                const browserState = browserFirst
                    ? await abortable(preferBrowserState(() => hostedBotState(bot, workingDir, !!roster?.created), Bun.sleep, grace), request.signal)
                    : undefined;
                request.signal.throwIfAborted();
                if (currentBrowser() && !offlining && epoch === clientEpoch && canLaunch(bot, agentRun)) return json({ bot, phase: 'browser' }, 202);
                if (client || task || offlining || epoch !== clientEpoch) return json({ error: 'The bot changed clients during startup.' }, 409);
                const live = browserFirst ? fleetAvailability(browserState) === 'live'
                    : roster && (await state(bot, roster.created)).availability === 'live';
                if (live) {
                    if (!agentRun && runtime?.browserAttached && !offlining && epoch === clientEpoch) {
                        try { await attachBrowser(bot); }
                        catch (error) {
                            if (!currentBrowser() || offlining || epoch !== clientEpoch) throw error;
                        }
                        event('client-selection', { bot, selected: 'browser', gateway: fleetAvailability(browserState), graceMs: grace });
                        return json({ bot, phase: 'browser' }, 202);
                    }
                    return json({ error: 'This bot already has a live game client outside Fleet desk.' }, 409);
                }
                await mkdir(writableDir, { recursive: true, mode: 0o700 });
                request.signal.throwIfAborted();
                if (currentBrowser() && !offlining && epoch === clientEpoch && canLaunch(bot, agentRun)) return json({ bot, phase: 'browser' }, 202);
                if (client || task || offlining || epoch !== clientEpoch) return json({ error: 'The bot changed clients during startup.' }, 409);
                startClient(bot, undefined, agentRun);
                if (browserFirst) event('client-selection', { bot, selected: 'VPS', gateway: fleetAvailability(browserState), graceMs: grace });
                return json({ bot, phase: 'starting' }, 202);
            }
            if (route === 'task/start') {
                const body = await request.json().catch(() => null);
                const name = body?.task;
                const release = await updates?.load();
                if (!(release?.value.isActivity ?? isBundledTask)(name)) {
                    return json({ error: 'Unknown demo task' }, 400);
                }
                const bot = await storedBot();
                if (bot && !canLaunch(bot, agentRun)) return json({ error: 'This bot’s control mode does not allow this launch.' }, 409);
                const activeClient = client;
                if (!bot || !activeClient || task || (await state(bot)).availability !== 'live' ||
                    client !== activeClient || activeClient.stopping || (activeClient.process && activeClient.process.exitCode !== null)) {
                    return json({ error: 'Start the demo client and wait for live state before starting a task' }, 409);
                }
                const options = agentRun && body.options ? activityOptionsFor(name, body.options) : undefined;
                await startTask(bot, name, { release, agentRun, options });
                return json({ bot, task: name, phase: 'starting' }, 202);
            }
            if (route === 'client/stop') {
                await takeOffline();
                return json({ ok: true });
            }
            if (standaloneUpdate) {
                standaloneUpdate.cancelled = true;
                task?.update.cancel();
            }
            taskStopped = true;
            await stopTask(stopSource);
            return json({ ok: true });
        } catch {
            event('command-failed', { route });
            return json({ error: 'Demo command failed on the host' }, 503);
        } finally {
            busy = false;
        }
    }

    async function planCommand(bot: string, route: 'client/start' | 'task/stop', allowOffline = false, stopSource = 'plan transition', signal?: AbortSignal) {
        if (allowOffline && !client) return;
        const request = new Request('http://127.0.0.1/' + route, {
            headers: { Authorization: `Bearer ${token}` }, method: 'POST', signal,
        });
        const response = await handle(request, route, true, false, stopSource);
        if (!response.ok) {
            const body = await response.json().catch(() => ({}));
            throw new Error(body.error ?? `Control command for ${bot} failed.`);
        }
    }

    const taskUpdateInfo = (running: Task) => ({
        runId: running.runId, revision: running.revision, script: running.script, activity: running.name,
        placement: running.process.placement, snapshotProtocol, ...running.update.state(),
    });

    function standaloneActivity() {
        if (!task?.standalone || task.stopping) return;
        return {
            bot: task.bot, step: task.standalone, running: taskUpdateInfo(task),
            waiting: standaloneUpdate?.runId === task.runId,
            targetRevision: standaloneUpdate?.runId === task.runId ? standaloneUpdate.targetRevision : undefined,
        };
    }

    function handoffToAgent(bot: string) {
        if (standaloneUpdate?.switching) throw new Error('Wait for the current activity transition before taking agent control.');
        if (task?.bot !== bot || task.agentRun) return;
        if (standaloneUpdate) {
            standaloneUpdate.cancelled = true;
            task.update.cancel();
        }
        task.agentRun = true;
        task.standalone = undefined;
        if (task.auditId) audit?.append(task.auditId, { kind: 'worker', name: 'task-agent-control' });
    }

    function cancelStandaloneUpdate(runId: string) {
        const pending = standaloneUpdate;
        if (!pending || pending.runId !== runId || pending.switching) throw new Error('This update can no longer be cancelled.');
        pending.cancelled = true;
        task?.update.cancel();
    }

    async function requestStandaloneUpdate(runId: string, release: WorkerRelease, mode: 'safe' | 'now') {
        const running = task;
        const activeClient = client;
        if (!running?.standalone || running.runId !== runId || !activeClient || busy || commandInProgress || standaloneUpdate) {
            throw new Error('The running activity changed. Reload updates before retrying.');
        }
        const block = await adapterUpdateBlock(taskUpdateInfo(running), release, updates);
        if (block) throw new Error(block);
        const compatibility = release.value.checkStepCompatibility(running.standalone);
        if (compatibility.status === 'review') throw new Error(compatibility.reason);
        if (mode === 'safe' && !running.update.state().supported) throw new Error('This run does not provide safe checkpoints.');
        if (mode === 'now' && !await safeForStandaloneUpdate(running)) {
            throw new Error('Wait for fresh game state outside combat with enough health and all game windows closed.');
        }
        if (task !== running || client !== activeClient || busy || commandInProgress || standaloneUpdate) throw new Error('The running activity changed.');
        scheduleStandaloneSwitch(running, activeClient, mode, compatibility.step.options, release);
    }

    async function standaloneUpdateSample(running: Task) {
        const sample = await hostedBotState(running.bot, workingDir, false, client?.browser ? undefined : runtimeDir);
        return sample?.botStatus !== 'dead' && sample?.botStatus !== 'stale' ? sample : undefined;
    }

    async function safeForStandaloneUpdate(running: Task) {
        const sample = await standaloneUpdateSample(running);
        return isSafeTaskUpdateState(sample?.state, sample?.stateAge ?? Infinity);
    }

    function commandActivity(bot: string, immediate = false) {
        if (!client || client.stopping || !task?.standalone || task.bot !== bot || task.stopping ||
            (!immediate && !task.update.state().supported) || busy || offlining || commandInProgress || standaloneUpdate) {
            throw new Error(`${bot} needs a running activity with an available safe checkpoint.`);
        }
        return { running: task, activeClient: client, options: task.standalone.options };
    }

    function checkIdleCommand(bot: string) {
        if (!canLaunch(bot) || busy || offlining || commandInProgress || startingPlanTask || standaloneUpdate ||
            task || (client && (client.stopping || (client.process && client.process.exitCode !== null))) || actions.dashboardActivity(status(bot)).starting) {
            throw new Error(`${bot} has an activity or client operation in progress.`);
        }
    }

    async function runIdleCommand(bot: string, signal: AbortSignal, run: (external: boolean) => Promise<void>, primaryClient: boolean) {
        signal.throwIfAborted();
        checkIdleCommand(bot);
        commandInProgress = true;
        const epoch = clientEpoch;
        let temporary: ManagedClient | undefined;
        try {
            if ((!client || client.browser) && !primaryClient) {
                // Queued commands may acquire the bot long after reservation.
                const previous = client;
                const sample = await abortable(preferBrowserState(() => hostedBotState(bot, workingDir, !!roster?.created)), signal);
                signal.throwIfAborted();
                if (offlining || epoch !== clientEpoch || previous !== client) throw new Error(`${bot} changed clients.`);
                if (fleetAvailability(sample) === 'live') {
                    if (!client && runtime?.browserAttached) await attachBrowser(bot);
                    return await run(true);
                }
                if (client?.browser) {
                    client.bankObserver?.stop();
                    client = undefined;
                    event('browser-detached', { bot });
                    runtime?.browserDetached?.(bot);
                }
                await mkdir(writableDir, { recursive: true, mode: 0o700 });
                signal.throwIfAborted();
                if (offlining || epoch !== clientEpoch) throw new Error(`${bot} is being taken offline.`);
                temporary = startClient(bot);
            }
            if (temporary) {
                const deadline = Date.now() + 75_000;
                let tick: number | undefined;
                for (;;) {
                    signal.throwIfAborted();
                    requireCurrentClient(temporary, epoch);
                    const frame = temporary.feed.state();
                    if (frame?.state.inGame && frame.state.player && isFreshBotState(Date.now() - frame.at)) {
                        if (tick !== undefined && frame.state.tick !== tick) break;
                        tick = frame.state.tick;
                    }
                    if (Date.now() >= deadline) throw new Error(`${bot} did not finish logging in for the command.`);
                    await Bun.sleep(250);
                }
            }
            signal.throwIfAborted();
            await run(!!client?.browser);
        } finally {
            try {
                if (temporary) {
                    await stopProcess(temporary, 'SIGINT');
                    await temporary.settled;
                }
            } finally { commandInProgress = false; }
        }
    }

    async function runCommand(bot: string, signal: AbortSignal, run: () => Promise<void>, force?: AbortSignal, bankOnly?: true) {
        signal.throwIfAborted();
        const { running, activeClient, options } = commandActivity(bot, force?.aborted);
        const id = randomUUID();
        commandInProgress = true;
        let interrupted = false;
        try {
            while (task === running && client === activeClient) {
                const checkpoint = running.update.state().checkpoint;
                if (checkpoint?.phase !== 'committed' && checkpoint?.phase !== 'accepted') {
                    signal.throwIfAborted();
                    if (force?.aborted) {
                        running.update.cancel();
                        if (!running.finishedScript && !running.completion) await stopTask('temporary command');
                        await running.settled;
                        interrupted = !running.finishedScript && !running.completion;
                        break;
                    }
                }
                // A ready checkpoint holds the activity still until we commit or cancel it.
                if (bankOnly && checkpoint?.phase !== 'committed' && checkpoint?.phase !== 'accepted') {
                    const sample = await standaloneUpdateSample(running).catch(() => undefined);
                    if (!sample || !isFreshBotState(sample.stateAge) || !nearbyCommandBank(sample.state)) {
                        if (checkpoint?.id === id) running.update.cancel();
                        await Bun.sleep(500);
                        continue;
                    }
                }
                if (!checkpoint) {
                    if (!signal.aborted && task === running && client === activeClient) running.update.request(id);
                } else if (checkpoint.id === id && checkpoint.phase === 'ready' && await safeForStandaloneUpdate(running).catch(() => false) &&
                    !signal.aborted && !force?.aborted && task === running && client === activeClient && running.process.exitCode === null) {
                    running.update.commit(id);
                }
                await Bun.sleep(500);
            }
            if (task || client !== activeClient || !interrupted && taskExit?.updateId !== id) {
                throw new Error(`${bot}'s activity ended before it could yield to the command.`);
            }
            try {
                signal.throwIfAborted();
                await run();
            } finally {
                if (client !== activeClient || client.stopping || task || offlining) {
                    throw new Error(`${bot}'s client changed before the prior activity could resume.`);
                }
                await startTask(bot, running.name, { options, skill: running.skill, bankTarget: running.bankTarget, release: running.release });
            }
        } finally {
            running.update.cancel();
            commandInProgress = false;
        }
    }

    function requestStandaloneRelaunch(runId: string, mode: 'safe' | 'immediate', stillAssigned: () => boolean): 'queued' | 'relaunching' | 'next-launch' {
        if (busy || offlining || commandInProgress || startingPlanTask || !stillAssigned()) return 'next-launch';
        const pending = standaloneUpdate;
        if (pending && (pending.runId !== runId || !pending.stillAssigned || pending.cancelled)) return 'next-launch';
        if (pending?.switching) return 'relaunching';
        const running = task;
        if (!running?.standalone || running.runId !== runId || !client || running.process.exitCode !== null ||
            running.stopping || running.finishedScript || running.completion) return 'next-launch';
        if (pending) {
            // Reapplying the same placement must keep the existing checkpoint,
            // including a ready one waiting for a fresh safe game frame.
            if (mode === 'safe' && pending.stillAssigned?.()) return 'queued';
            pending.cancelled = true;
            running.update.cancel();
            standaloneUpdate = undefined;
        }
        if (mode === 'safe' && !running.update.state().supported) return 'next-launch';
        scheduleStandaloneSwitch(running, client, mode === 'safe' ? 'safe' : 'now', running.standalone.options, running.release, stillAssigned);
        return mode === 'safe' ? 'queued' : 'relaunching';
    }

    function scheduleStandaloneSwitch(running: Task, activeClient: ManagedClient, mode: 'safe' | 'now',
        options: ActivityOptions | undefined, release: WorkerRelease | undefined, stillAssigned?: () => boolean) {
        const pending = standaloneUpdate = { targetRevision: stillAssigned ? undefined : release?.revision, runId: running.runId, switching: mode === 'now', cancelled: false, stillAssigned };
        const stillWanted = () => !pending.cancelled && !offlining;
        const checkLaunch = () => {
            if (!stillWanted() || busy || startingPlanTask || task) throw new Error('The requested task relaunch was superseded.');
        };
        void (async () => {
            let attempt: string | undefined;
            if (mode === 'now') {
                await stopTask(stillAssigned ? 'runtime group change' : 'activity update');
                // A task may flush its completion evidence while stopping. A
                // SIGTERM handler is also allowed to exit cleanly, so exit code
                // zero alone cannot distinguish the two.
                if (stillAssigned && (running.finishedScript || running.completion)) return;
            } else {
                while (stillWanted() && client === activeClient) {
                    if (task !== running) {
                        if (!attempt || taskExit?.updateId !== attempt) return;
                        break;
                    }
                    const checkpoint = running.update.state().checkpoint;
                    // A live assignment may be replaced until the script commits
                    // to exit. After that boundary this operation owns the replay.
                    if (stillAssigned && !stillAssigned() && checkpoint?.phase !== 'committed' &&
                        checkpoint?.phase !== 'accepted') return;
                    if (!checkpoint) {
                        const id = randomUUID();
                        if (running.update.request(id)) attempt = id;
                        pending.switching = false;
                    } else if (checkpoint.phase === 'ready' &&
                        await safeForStandaloneUpdate(running).catch(() => false) &&
                        stillWanted() && (!stillAssigned || stillAssigned()) && task === running && running.process.exitCode === null) {
                        pending.switching = true;
                        running.update.commit(checkpoint.id);
                    }
                    await Bun.sleep(500);
                }
            }
            if (!stillWanted() || client !== activeClient || task || busy || startingPlanTask) return;
            pending.switching = true;
            await startTask(running.bot, running.name, { skill: running.skill, bankTarget: running.bankTarget,
                options, release, checkLaunch, followAssignment: !!stillAssigned });
        })().catch(error => {
            if (stillWanted()) event(stillAssigned ? 'runtime-relaunch-failed' : 'task-update-failed', {
                message: error instanceof Error ? error.message : String(error),
            });
        }).finally(() => {
            if (standaloneUpdate === pending) {
                running.update.cancel();
                standaloneUpdate = undefined;
            }
        });
    }

    async function preferBrowserOverIdleManaged(bot: string, signal: AbortSignal) {
        const previous = client;
        if (!runtime?.browserAttached || !previous?.process?.groupId || process.env.RS_FLEET_GATEWAY === 'hosted' ||
            previous.stopping || task || busy || offlining ||
            Date.now() - explicitVpsStartedAt < browserLoginGraceMs) return;
        const epoch = clientEpoch;
        const { password } = await botCredentials(bot, workingDir);
        if (!readFleetGateway(runtimeDir, bot, password)) return;
        const sample = () => hostedBotState(bot, workingDir, !!roster?.created).catch(() => undefined);
        const first = await abortable(sample(), signal);
        if (!newerBrowserState(first, previous.startedAt)) return;
        // Require an advancing hosted tick when replacing a known local client.
        // This avoids mistaking a fading frame from the previous window for a takeover.
        await abortable(Bun.sleep(1000), signal);
        const next = await abortable(sample(), signal);
        signal.throwIfAborted();
        if (!newerBrowserState(next, previous.startedAt) || next?.state?.tick === first?.state?.tick ||
            client !== previous || task || busy || offlining || epoch !== clientEpoch || !canLaunch(bot)) return;
        busy = true;
        try {
            await stopProcess(previous, 'SIGINT');
            await previous.settled;
            signal.throwIfAborted();
            if (offlining || epoch !== clientEpoch || !canLaunch(bot)) throw new Error('The bot changed during browser takeover.');
            if (!client) await attachBrowser(bot);
            if (client?.browser) event('client-selection', { bot, selected: 'browser', gateway: 'live', source: 'idle managed takeover' });
        } finally { busy = false; }
    }

    function planBackend(bot: string, readJournal?: () => BotWorldState['questJournal']) {
        let observation: { state: BotWorldState; at: number } | undefined;
        let gatewayEvidence: { gateway: string; gatewayRoute?: string; gatewayTick?: number; gatewayAgeMs?: number } = { gateway: 'not sampled' };
        return {
            status: () => status(bot),
            readJournal,
            async prepare(signal: AbortSignal) {
                const previous = client;
                if (previous?.process && previous.process.exitCode !== null) {
                    await abortable(previous.settled ?? Promise.resolve(), signal);
                } else {
                    await preferBrowserOverIdleManaged(bot, signal);
                }
                for (let attempt = 0; !client; attempt++) {
                    signal.throwIfAborted();
                    try { await planCommand(bot, 'client/start', false, 'plan transition', signal); }
                    catch (error) {
                        signal.throwIfAborted();
                        if (currentBrowser()) return;
                        // A service reload can leave one last fresh gateway sample.
                        if (attempt >= 3 || !(error instanceof Error) || !error.message.includes('outside Fleet desk')) throw error;
                        await Bun.sleep(4000);
                    }
                }
            },
            async supplyHeartbeat(runId: string) {
                const active = client;
                const running = task;
                if (!active || active.browser || active.stopping || active.process?.exitCode !== null ||
                    !running || running.runId !== runId || running.stopping || running.process.placement?.mode !== 'adapter') return;
                if (!await localGatewayActive(bot, workingDir, runtimeDir)) return;
                if (active !== client || active.stopping || active.process.exitCode !== null || running !== task ||
                    running.stopping || running.finishedScript || running.completion || running.process.exitCode !== null) return;
                const frame = active.feed.state();
                if (!frame?.state.inGame || !frame.state.player || !Number.isSafeInteger(frame.state.tick)) return;
                const age = Date.now() - frame.at;
                if (age >= 0 && age <= 2000) return frame.state.tick;
            },
            async observe() {
                const observedClient = client;
                const gatewayRoute = observedClient?.browser ? 'hosted browser' : 'managed';
                const sample = await hostedBotState(bot, workingDir, false, observedClient?.browser ? undefined : runtimeDir).catch(error => {
                    gatewayEvidence = { gateway: 'request failed', gatewayRoute };
                    throw error;
                });
                gatewayEvidence = {
                    gateway: sample ? fleetAvailability(sample) : 'no state returned', gatewayRoute,
                    gatewayTick: sample?.state?.tick, gatewayAgeMs: Number.isFinite(sample?.stateAge) ? sample?.stateAge : undefined,
                };
                if (!client || client !== observedClient || client.stopping || (client.process && client.process.exitCode !== null) || !sample?.state?.inGame ||
                    sample.botStatus === 'dead' || sample.botStatus === 'stale' || !isFreshBotState(sample.stateAge)) {
                    observation = undefined;
                    return null;
                }
                observation = { state: sample.state, at: Date.now() - sample.stateAge };
                if (observedClient?.browser && sample.state.player && sample.state.bank?.isOpen && Array.isArray(sample.state.bank.items)) {
                    try { recordBank(bot, sample.state.bank.items, observation.at); }
                    catch { console.error('Could not save the browser bank snapshot'); }
                }
                return sample.state;
            },
            async readBank(signal: AbortSignal) {
                const activeClient = client;
                if (!activeClient || activeClient.stopping || (activeClient.process && activeClient.process.exitCode !== null) ||
                    task || busy || commandInProgress || startingPlanTask || offlining || !canLaunch(bot)) {
                    throw new Error('Waiting for the managed client to read the bank total.');
                }
                startingPlanTask = true;
                let sdk: BotSDK | undefined;
                let opened = false;
                try {
                    const { username, password, gatewayUrl } = await gatewayCredentials(bot, workingDir, activeClient.browser ? undefined : runtimeDir);
                    const session = sdk = new BotSDK({ botUsername: username, password, gatewayUrl,
                        connectionMode: 'control', autoLaunchBrowser: false, autoReconnect: false, showChat: false,
                        connectTimeout: 5_000, readyTimeout: 5_000 });
                    return await executionContext.run({ signal }, async () => {
                        signal.throwIfAborted();
                        await abortable(session.connect());
                        const tick = session.getState()?.tick;
                        const live = await session.waitForCondition(state => state.tick !== tick && state.inGame && !!state.player, 3_000);
                        if (client !== activeClient || offlining || !canLaunch(bot)) throw new Error('The managed client changed while checking the bank.');
                        if (live.bank.isOpen && isFreshBotState(session.getStateAge())) return live;
                        const target = nearbyCommandBank(live);
                        if (!target || !isSafeTaskUpdateState(live, session.getStateAge())) return null;
                        const sent = target.kind === 'loc'
                            ? await session.sendInteractLoc(target.loc.x, target.loc.z, target.loc.id, target.opIndex)
                            : await session.sendInteractNpc(target.npc.index, target.opIndex);
                        if (!sent.success) throw new Error('Could not open the nearby bank to verify the total.');
                        opened = true;
                        return session.waitForCondition(state => state.bank.isOpen && state.inGame && !!state.player, 4_000);
                    });
                } finally {
                    try {
                        if (sdk && opened && sdk.getState()?.bank.isOpen) {
                            const result = await new BotActions(sdk).closeBank(2_000);
                            if (!result.success) throw new Error('Could not close the bank after checking the total.');
                        }
                    } finally {
                        try { await sdk?.disconnect(); }
                        finally { startingPlanTask = false; }
                    }
                }
            },
            async start(name: ActivityId, skill?: string, bankTarget?: number, options?: ActivityOptions, release?: WorkerRelease,
                meleeGoal?: MeleeGoal, sharkStockLimit?: number) {
                if (!client || task || busy || startingPlanTask) throw new Error('The managed client is busy.');
                if (standaloneUpdate?.stillAssigned) standaloneUpdate.cancelled = true;
                startingPlanTask = true;
                try { return await startTask(bot, name, { planned: true, skill, bankTarget, sharkStockLimit, meleeGoal, options, release,
                    priestComplete: name === 'barrows' && (observation?.state.questJournal?.[8115] ?? readJournal?.()?.[8115]) === 'complete',
                    followAssignment: true }); }
                finally { startingPlanTask = false; }
            },
            stop: (reason?: 'plan paused' | 'plan blocked') => planCommand(bot, 'task/stop', true, reason),
            recordStateLoss(lastLiveAgeMs: number) {
                workerEvent('plan-state-lost', { lastLiveAgeMs, ...gatewayEvidence, ...clientEvidence() });
            },
            recordStateRecovery(lastLiveAgeMs: number) {
                workerEvent('plan-state-recovered', { lastLiveAgeMs, ...gatewayEvidence, ...clientEvidence() });
            },
            async stopForRuntimeMove(runId: string) {
                const running = task;
                if (!running || running.runId !== runId || running.standalone || taskStopped || offlining || running.stopping) {
                    return false;
                }
                // An internal placement change must preserve the real exit and
                // any final bank/essence proof flushed by this exact run. The
                // ordinary operator Stop path intentionally masks lastTask.
                if (!running.completion && !running.finishedScript) await stopTask('runtime group change');
                await running.settled;
                return true;
            },
            activeUpdate: () => task && !task.stopping ? taskUpdateInfo(task) : undefined,
            safeForUpdate: () => observation ? isSafeTaskUpdateState(observation.state, Date.now() - observation.at) : false,
            bankNearby: () => !!observation && isFreshBotState(Date.now() - observation.at) && !!nearbyCommandBank(observation.state),
            requestCheckpoint: (runId: string, id: string) => task?.runId === runId && task.update.request(id),
            commitCheckpoint: (runId: string, id: string) => { if (task?.runId === runId) task.update.commit(id); },
            cancelCheckpoint: (runId: string) => { if (task?.runId === runId) task.update.cancel(); },
        };
    }

    async function profile() {
        const name = await storedBot();
        return name ? {
            name,
            directory: workingDir,
            activity: task?.process.exitCode === null ? task.activity : undefined,
        } : null;
    }

    function recentEvents() {
        return events.slice(-20).reverse().map(entry => {
            const { at, stage } = entry;
            let message = stage.replaceAll('-', ' ');
            const hp = typeof entry.hp === 'number' ? ` at ${entry.hp} HP` : '';
            if (stage === 'recovering') {
                const target = typeof entry.minimum === 'number' ? entry.minimum : 6;
                message = `Waiting for HP recovery${hp}. Resume at ${target} HP.`;
            } else if (stage === 'recovered') {
                message = `HP recovered${hp}`;
            } else if (stage === 'pickpocket' && typeof entry.npc === 'string') {
                const outcome = entry.success === true ? 'success'
                    : typeof entry.reason === 'string' ? entry.reason : 'failed';
                message = `Pickpocket ${entry.npc} · ${outcome}${hp}`;
            } else if (stage === 'food-restock' && typeof entry.item === 'string' && typeof entry.bought === 'number') {
                message = `Bought ${entry.bought} × ${entry.item}`;
            } else if (stage === 'quest-failed' && typeof entry.error === 'string') {
                message = 'Quest stopped · ' + entry.error.slice(0, 320);
            } else if (stage === 'quest-ingredient' && typeof entry.item === 'string') {
                message = 'Collected ' + entry.item;
            } else if (stage === 'client-selection') {
                message = 'Client selected · ' + entry.selected + ' · hosted SDK: ' + entry.gateway;
            } else if (stage.endsWith('-exited') && typeof entry.exitCode === 'number') {
                message += ` · code ${entry.exitCode}`;
                if (typeof entry.detail === 'string') message += ` · ${entry.detail}`;
            } else if (stage === 'task-stop-requested' && typeof entry.source === 'string') {
                message = `Task stop requested · SIGTERM · ${entry.source}`;
            } else if (stage === 'plan-state-lost' || stage === 'plan-state-recovered') {
                message = `Plan ${stage === 'plan-state-lost' ? 'lost' : 'recovered'} live state · gateway: ${entry.gateway}`;
                if (typeof entry.gatewayRoute === 'string') message += ` · route: ${entry.gatewayRoute}`;
                if (typeof entry.gatewayAgeMs === 'number') message += ` (${entry.gatewayAgeMs} ms old)`;
                if (typeof entry.gatewayTick === 'number') message += ` · gateway tick ${entry.gatewayTick}`;
                if (typeof entry.lastLiveAgeMs === 'number') message += ` · no usable state for ${entry.lastLiveAgeMs} ms`;
            }
            if (stage === 'plan-state-lost' || stage === 'plan-state-recovered' || stage === 'client-exited' || stage === 'task-exited') {
                if (typeof entry.feedTick === 'number') message += ` · local tick ${entry.feedTick}`;
                if (typeof entry.feedAgeMs === 'number') message += ` (${entry.feedAgeMs} ms old)`;
                if (typeof entry.clientPid === 'number') message += ` · client PID ${entry.clientPid}`;
                const packets = entry.packetEvidence as ReturnType<typeof packetEvidence> | undefined;
                if (packets?.receiver) {
                    message += ` · packet age ${packets.receiver.packetAgeMs} ms at sample`;
                    if (packets.receiver.binaryAgeMs !== null) message += ` · binary frame age ${packets.receiver.binaryAgeMs} ms`;
                    if (packets.receiver.pongAgeMs !== null) message += ` · Pong age ${packets.receiver.pongAgeMs} ms`;
                }
                if (packets?.world?.tick !== undefined) message += ` · world feed tick ${packets.world.tick}`;
                if (packets?.sender?.status === 'sampled') {
                    message += ` · engine tick ${packets.sender.tick}, ${packets.sender.accepted} sends accepted, ` +
                        `${packets.sender.queued} queued, ${packets.sender.dropped} dropped`;
                } else if (packets?.sender) message += ` · sender: ${packets.sender.status}`;
            }
            return { at, message };
        });
    }

    const actions = createDashboardActivity((path, authorization, payload, signal, agentRun) =>
        handle(new Request('http://127.0.0.1' + path, {
            headers: { Authorization: authorization },
            method: payload ? 'POST' : 'GET',
            body: payload && JSON.stringify(payload),
            signal,
        }), path.slice('/v1/'.length), true, agentRun));

    function inventoryClient() {
        return client && !client.stopping && client.inventory.available() ? client : undefined;
    }

    function fleetState() {
        return client && !client.stopping && client.process?.exitCode === null ? client.feed.state() : undefined;
    }

    function monitoredProcesses(): MonitorProcess[] {
        const handles = [['client', client], ['task', task]] as const;
        return handles.flatMap(([kind, handle]) => handle?.process?.exitCode === null
            && !handle.process.groupId
            ? [{ kind, bot: handle.bot, pid: handle.process.pid, startedAt: handle.startedAt,
                ...(kind === 'task' && { workers: [{ bot: handle.bot,
                    placement: { mode: 'dedicated' as const, reason: 'Dedicated task', runtime: revision, task: task?.revision } }] }) }]
            : []);
    }

    function monitorTimeline(since: number) {
        return [...monitorEvents.filter(event => event.at >= since), ...plannerEvents.filter(event => event.at >= since)];
    }

    return {
        interruptedBrowserTask: () => client?.browser && !task && !taskStopped && taskExit?.exitCode &&
            taskExit.browserTask && Date.now() - Date.parse(taskExit.at) < 30_000 ? taskExit.name : undefined,
        attachBrowser, isBrowser: () => !!client?.browser,
        async startVps(bot: string, replaceExternal: boolean) {
            if (!replaceExternal) return planCommand(bot, 'client/start');
            checkIdleCommand(bot);
            if (client) throw new Error('Another game client is already active.');
            browserTakeoverUntil = 0;
            explicitVpsStartedAt = Date.now();
            startClient(bot);
        },
        handle, profile, status, allowed, recentEvents, planBackend, inventoryClient, fleetState, packetEvidence,
        runtimeTaskGroupId: () => task?.process.exitCode === null ? task.process.groupId ?? null : undefined,
        livePlannerWorkers: () => task?.process.exitCode === null && task.plannerId !== undefined ? 1 : 0,
        activeBackend: () => client?.process?.backend ?? 'bun',
        activeGroupId: () => client?.process?.exitCode === null ? client.process.groupId ?? null : null,
        takeOffline, handoffToAgent, runCommand, checkCommand: (bot: string, immediate = false) => { commandActivity(bot, immediate); },
        checkIdleCommand, runIdleCommand,
        monitoredProcesses, monitorTimeline, standaloneActivity, requestStandaloneRelaunch, requestStandaloneUpdate, cancelStandaloneUpdate, ...actions,
    };
}
