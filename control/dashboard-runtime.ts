import { stat } from 'node:fs/promises';
import { fleetHealth } from './fleet-health';
import { browserBundle } from './dashboard-browser-bundle';
import { browserHandoffs } from './dashboard-browser-runtime';
import { dirname, join } from 'node:path';
import { hostedBotName, hostedBotState, isFreshBotState } from './hosted-bot';
import { barrowsDiagnostic } from './dashboard-barrows';
import { controllerRequest, dashboardActivity, handleActivity, type ControllerStatus } from './dashboard-activity';
import { dashboardSessions } from './dashboard-session';
import { dashboardDiagnostics } from './dashboard-diagnostics';
import { createDashboardMonitor } from './dashboard-monitor';
import { dashboardStateReader, fleetAvailability, type FleetStateReading } from './dashboard-live-state';
import { inventoryActionResponse, inventoryItems } from './dashboard-inventory';
import { parseInventoryCommand, type InventoryCommand } from '../sdk/inventory-command';
import { activityObservation, dashboardLastActivity } from './dashboard-last-activity';
import type { BotObservation, LastActivity } from './dashboard-last-activity';
import type { FleetStateFrame } from '../sdk/fleet-telemetry';
import { dashboardFleetStats } from './dashboard-fleet-stats';
import { dashboardQuestPoints } from './dashboard-quests';
import { dashboardAudit } from './dashboard-audit';
import { dashboardDemo, isBundledTask, type DashboardPathfinding, type DashboardRuntimePlacement } from './dashboard-demo';
import { activity, isActivity, parseActivityOptions } from './dashboard-task-catalog';
import type { DashboardWorkerApiRuntime, RelaunchMode, RuntimeRelaunchResult } from './dashboard-worker-api';
import type { DashboardWorkerUpdates } from './dashboard-task-policy-contract';
import { createPlanManager, PlanEditConflict, type Plan } from './dashboard-plan-runner';
import { dashboardRuntimeGroups, type RuntimeGroup } from './dashboard-runtime-groups';
import { createDashboardRuntimePools } from './dashboard-runtime-pools';
import { dashboardRoster, type BotProfile } from './dashboard-roster';
import { dashboardControlModes, type ControlMode } from './dashboard-control-mode';
import { dashboardCommands, independentTransfers, parallelCollectionDelivery, type CommandExecution, type CommandSequence, type CommandStep, type FleetCommand } from './dashboard-commands';
import { executeFleetCommand, collectionDeliveryTarget, collectionDeliveryLocation, itemMetadata, type TradeTile } from './dashboard-command-actions';
import { abortable } from '../sdk/execution-context';
import { sharedDeliveryLocator } from './dashboard-delivery-follow';
import type { DashboardGameServer } from './dashboard-game-server';
import { getPlayerLocations, playerLocationFromSnapshot } from '../sdk/player-locations';

export type Bot = {
    name: string;
    status: 'Online' | 'Offline' | 'Unknown';
    activity: string;
    location?: string;
    worldPresence?: 'Online' | 'Offline' | 'Unknown';
    worldLocation?: string;
    worldSampledAt?: number;
    lastActivity: LastActivity | null;
    stats?: ReturnType<ReturnType<typeof dashboardFleetStats>>;
    heartbeat?: number;
    inCombat?: boolean;
    manualControl?: true;
    controlMode?: ControlMode;
    clientLocation?: string;
    browserProblem?: string;
    control?: ControlActivity;
    plan?: Pick<Plan, 'index' | 'status' | 'message'> & { length: number; label?: string; routineName?: string };
};
export type ControlActivity = {
    bot: string;
    label?: string;
    running: boolean;
    startedAt?: string;
    transitioning?: boolean;
    failed?: boolean;
    waiting?: string;
};
export type Snapshot = { plannerStatus?: string; bots: Bot[]; checkedAt: string; supportsManualControl?: true; supportsAgentControl?: true; supportsTemporaryCommands?: true };
export type ManagedProfile = BotProfile & { worker?: ReturnType<typeof dashboardDemo> };
type PrimaryFleet = { status: ControllerStatus; frame?: FleetStateFrame };

export async function createDashboardRuntime(botsDir: string, configDir: string, pathfinding?: DashboardPathfinding,
    updates?: DashboardWorkerUpdates, gameServer?: DashboardGameServer) {
    const token = (await Bun.file(join(configDir, 'token')).text()).trim();
    if (!/^[a-f0-9]{64}$/.test(token)) throw new Error('Invalid control API token');
    const runtimeDir = join(dirname(configDir), 'rs-sdk-public-status');
    const diagnostics = dashboardDiagnostics(runtimeDir);
    const audit = dashboardAudit(runtimeDir);
    const git = Bun.spawnSync(['git', 'rev-parse', 'HEAD'], { cwd: import.meta.dir, stderr: 'ignore' });
    const revision = git.success ? git.stdout.toString().trim() : undefined;
    const recordStats = dashboardFleetStats(runtimeDir);
    const groupStore = dashboardRuntimeGroups(runtimeDir);
    const controlModes = dashboardControlModes(join(runtimeDir, 'manual-control.sqlite'));
    const commands = dashboardCommands(runtimeDir);
    const manualControlEnabled = (bot: string) => controlModes.current(bot) !== 'managed';
    const pools = createDashboardRuntimePools({
        runtimeRevision: revision,
        dependencies: join(dirname(botsDir), 'server/webclient/node_modules'),
        configDir, nativeCacheDir: join(runtimeDir, 'native-lite-cache'),
    });
    const runtime: DashboardRuntimePlacement = {
        browserAttached: bot => browsers.attached(bot),
        browserOpening: bot => browsers.opening(bot),
        readJournal: bot => {
            try { return recordStats(bot).journal?.progress; }
            catch { return undefined; }
        },
        browserDetached: bot => browsers.cancel(bot),
        pools, assignment: groupStore.assignment, controlMode: controlModes.current,
        monitorSample: () => monitor.latest(),
        gameServer,
    };
    const takingOffline = new Set<string>();
    const botCommands = new Map<string, Promise<void>>();

    async function sequenceCommand<T>(name: string, run: () => Promise<T>) {
        const key = name.toLowerCase();
        const result = (botCommands.get(key) ?? Promise.resolve()).then(run);
        const settled = result.then(() => {}, () => {});
        botCommands.set(key, settled);
        try { return await result; }
        finally { if (botCommands.get(key) === settled) botCommands.delete(key); }
    }

    const demo = dashboardDemo(runtimeDir, botsDir, configDir, token, recordStats.recordBank, undefined, audit, revision, pathfinding, updates, runtime);
    const rosterControllers = new Map<string, ReturnType<typeof dashboardDemo>>();
    const managedWorkers = () => [demo, ...rosterControllers.values()];
    const health = fleetHealth();
    const pending = join(dirname(configDir), 'rs-sdk-github-sync', 'pending');
    const monitor = createDashboardMonitor(() => {
        const processes = managedWorkers().flatMap(worker => worker.monitoredProcesses());
        processes.push(...pools.monitoredProcesses());
        const shared = pathfinding?.monitoredProcess?.();
        if (shared) processes.push(shared);
        const toolkit = pathfinding?.toolkit?.monitoredProcess();
        if (toolkit) processes.push(toolkit);
        return processes;
    }, () => managedWorkers().reduce((count, worker) => count + worker.livePlannerWorkers(),
        // The compatibility search runs in a thread. Count the worker without adding a second PID.
        pathfinding?.toolkit?.monitoredProcess() || pathfinding?.toolkit?.compatibilityActive() ? 1 : 0), health.sample);
    const botRoster = dashboardRoster(botsDir, runtimeDir);
    const plans = createPlanManager(runtimeDir, planBackend, updates, audit.recordPlanFinish, audit.history);
    const recordActivity = dashboardLastActivity(runtimeDir);
    const readState = dashboardStateReader(runtimeDir);
    const sessions = dashboardSessions(runtimeDir, async () => {
        const site = await Bun.file('/etc/nginx/sites-enabled/rs-sdk-control-hostname').text();
        const host = /^\s*server_name\s+([0-9]+-[0-9]+-[0-9]+-[0-9]+\.sslip\.io);/m.exec(site)?.[1];
        if (!host) throw new Error('The managed HTTPS hostname is unavailable.');
        return `https://${host}`;
    }, join(import.meta.dir, 'dashboard-enrollment.json'));

    const refreshSeconds = 15;
    let cached: Snapshot | undefined;
    let expiresAt = 0;
    let refreshing: Promise<Snapshot> | undefined;
    let sampleTimer: ReturnType<typeof setTimeout>;
    let readingPrimary: Promise<PrimaryFleet | null> | undefined;

    async function primaryStatus(): Promise<ControllerStatus> {
        const response = await controllerRequest('/v1/status', `Bearer ${token}`, undefined, AbortSignal.timeout(3000));
        if (!response.ok) throw new Error('The primary controller is unavailable');
        return response.json() as Promise<ControllerStatus>;
    }

    function primaryFleet() {
        return readingPrimary ??= (async () => {
            const response = await controllerRequest('/v1/status?fleet=1', `Bearer ${token}`, undefined, AbortSignal.timeout(3000));
            if (!response.ok) return null;
            const { fleetState, ...status } = await response.json() as ControllerStatus & { fleetState?: FleetStateFrame };
            return { status, frame: fleetState };
        })().catch(() => null).finally(() => { readingPrimary = undefined; });
    }

    function readBotState(profile: ManagedProfile, primary: PrimaryFleet | null, local = profile.worker?.fleetState()) {
        const frame = local ?? (primary?.status.bot === profile.name ? primary.frame : undefined);
        const managed = profile.worker?.status(profile.name).client ||
            (primary?.status.bot === profile.name && primary.status.client);
        // An abandoned local gateway route must not hide an external browser
        // from discovery when no managed client owns the account.
        return readState(profile.name, profile.directory, frame, profile.worker?.isBrowser() || (!managed && !frame));
    }

    function controlActivity({ bot, task, starting, startError, lastTask, startingAgentRun, agentStartError }:
        ReturnType<typeof dashboardActivity>): ControlActivity | undefined {
        if (typeof bot !== 'string' || !hostedBotName.test(bot)) return;
        if (!task?.agentRun && typeof task?.name === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(task.name)) {
            const label = task.activity ?? task.name.replaceAll('-', ' ');
            return {
                bot, label: task.stopping ? `Stopping ${label}` : label, running: true,
                startedAt: task.startedAt, transitioning: task.stopping,
                waiting: task.recovery ? `Recovering HP · resumes at ${task.recovery.resumeAt} HP` : undefined,
            };
        }
        if (starting && !startingAgentRun) return { bot, label: `Starting ${starting.replaceAll('-', ' ')}`, running: true, transitioning: true };
        if (startError && !agentStartError) return { bot, label: 'Activity could not start', running: false, failed: true };
        if (lastTask && !lastTask.agentRun && lastTask.exitCode !== 0) {
            return { bot, label: 'Last activity exited with an error', running: false, failed: true };
        }
        return { bot, running: false };
    }

    async function botProfile(name: string) {
        if (!hostedBotName.test(name)) return null;
        const demoProfile = await demo.profile().catch(() => null);
        if (demoProfile?.name.toLowerCase() === name.toLowerCase()) {
            return { name: demoProfile.name, directory: demoProfile.directory, worker: demo };
        }
        const profile = (await botRoster.list()).find(entry => entry.name.toLowerCase() === name.toLowerCase());
        return profile ? { ...profile, worker: rosterControllers.get(profile.name.toLowerCase()) } : null;
    }

    function getWorker(profile: BotProfile) {
        const key = profile.name.toLowerCase();
        let worker = rosterControllers.get(key);
        if (!worker) {
            worker = dashboardDemo(runtimeDir, botsDir, configDir, token, recordStats.recordBank, profile, audit, revision, pathfinding, updates, runtime);
            rosterControllers.set(key, worker);
        }
        return worker;
    }

    const browsers = browserHandoffs({
        databasePath: join(runtimeDir, 'browser-handoffs.sqlite'),
        plans, profile: botProfile, worker: profile => profile.worker ?? getWorker(profile),
        blocked: bot => manualControlEnabled(bot) || commands.busy(bot) || takingOffline.has(bot),
        primary: async profile => releaseIdlePrimary(profile, await primaryStatus(), AbortSignal.timeout(30_000)),
        sequence: sequenceCommand, invalidate: () => { expiresAt = 0; },
        async launch(worker, bot, task) {
            const response = await worker.handleActivity(new Request('http://fleet-supervisor/bots/activity', {
                method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: JSON.stringify({ action: 'start', bot, task }),
            }), token, undefined, bot, manualControlEnabled);
            if (!response.ok) throw new Error('Could not resume the browser activity.');
        },
    });

    function submitCommand(profile: ManagedProfile, command: FleetCommand, bankOnly?: true) {
        return submitCommandSteps(profile, [{ command, waitForBank: bankOnly }]);
    }

    async function submitCommandSteps(profile: ManagedProfile, steps: [CommandStep, ...CommandStep[]], sequence?: CommandSequence, immediate = false) {
        const partners = new Map<string, ManagedProfile>();
        const manualPartners = new Set<string>();
        for (const { command } of steps) {
            if (command.action !== 'trade') continue;
            const key = command.partner.toLowerCase();
            if (key === profile.name.toLowerCase()) throw new PlanEditConflict('Choose a different player as the trade recipient.');
            // Explicit manual recipients are never reserved, connected, or controlled.
            if (command.manualRecipient) {
                if (partners.has(key)) throw new PlanEditConflict('Use one recipient control mode per action sequence.');
                manualPartners.add(key);
                continue;
            }
            if (manualPartners.has(key)) throw new PlanEditConflict('Use one recipient control mode per action sequence.');
            if (partners.has(key)) continue;
            const partner = await botProfile(command.partner);
            if (!partner || key === profile.name.toLowerCase()) {
                throw new PlanEditConflict('Choose a different Fleet Desk bot as the trade recipient.');
            }
            partners.set(key, partner);
        }
        const primary = await primaryStatus().catch(() => null);
        const browserBots = new Set<string>();
        const resolveParticipant = (entry: ManagedProfile, primary: ControllerStatus | null, forcing = immediate) => {
            const { name } = entry;
            const worker = entry.worker ?? getWorker(entry);
            if (worker.isBrowser()) browserBots.add(name);
            else browserBots.delete(name);
            const controller = plans.active(name) ? plans : worker.status(name).task ? worker : undefined;
            if (controller) {
                controller.checkCommand(name, forcing);
                return { name, idle: false, hold: (signal: AbortSignal, run: () => Promise<void>, force: AbortSignal) =>
                    controller.runCommand(name, signal, run, force, name === profile.name ? steps[0].waitForBank : undefined) };
            }
            const remote = primary?.bot?.toLowerCase() === name.toLowerCase() ? dashboardActivity(primary) : undefined;
            if (remote?.task || remote?.starting || remote?.client?.stopping) {
                throw new Error(name + ' has an activity or client operation in progress on the primary controller.');
            }
            worker.checkIdleCommand(name);
            return { name, idle: true, hold: (signal: AbortSignal, run: () => Promise<void>, _force: AbortSignal) =>
                worker.runIdleCommand(name, signal, external => {
                    if (external) browserBots.add(name);
                    else browserBots.delete(name);
                    return run();
                }, !!remote?.client) };
        };
        const participant = (entry: ManagedProfile, reservation: symbol) => {
            const { name } = entry;
            if (browsers.switching(name, reservation) || manualControlEnabled(name) || takingOffline.has(name) || commands.busy(name) || botCommands.has(name.toLowerCase())) {
                throw new PlanEditConflict(name + ' is already under another command or control mode.');
            }
            try {
                const checked = resolveParticipant(entry, primary);
                if (!sequence || !independentTransfers(steps)) return checked;
                // A reserved donor may complete its activity or advance its plan
                // before its turn. Re-evaluate the controller on actual acquisition.
                return { ...checked, hold: async (signal: AbortSignal, run: () => Promise<void>, force: AbortSignal) => {
                    signal.throwIfAborted();
                    const now = await primaryStatus().catch(() => null);
                    const current = resolveParticipant(entry, now, force.aborted);
                    await current.hold(signal, run, force);
                } };
            } catch (error) {
                throw new PlanEditConflict(error instanceof Error ? error.message : name + ' is not available for commands.');
            }
        };
        // Reserve each bot once, but pure transfer queues acquire partners
        // only when needed. Collection donors share fresh owner observations;
        // each trade reconnects to the owner serially and follows its live state.
        let deliveryTarget: Promise<TradeTile> | undefined;
        const target = (signal?: AbortSignal) => deliveryTarget ??= collectionDeliveryTarget(profile, steps.flatMap(({ command }) =>
            command.action === 'trade' ? command.items : []), browserBots.has(profile.name) ? undefined : runtimeDir, signal);
        const locate = sharedDeliveryLocator(() => collectionDeliveryLocation(profile, browserBots.has(profile.name) ? undefined : runtimeDir));
        async function planner(execution: CommandExecution, bankOnly?: true) {
            if (bankOnly || !pathfinding) return null;
            execution.log('Checking that the shared pathfinder is ready.');
            await abortable(pathfinding.ensureReady(), execution.signal);
            return await abortable(pathfinding.toolkit?.socketFor(revision).catch(error => {
                console.error('[fleet-toolkit-planner] Could not compare command and planner releases.', error);
                return undefined;
            }) ?? Promise.resolve(undefined), execution.signal) ?? null;
        }
        const prepare = sequence && parallelCollectionDelivery(steps) ? async (step: CommandStep, execution: CommandExecution) => {
            const command = step.command;
            if (command.action !== 'trade' || command.transfer?.reserve === undefined) throw new Error('Expected a collection delivery.');
            const partner = partners.get(command.partner.toLowerCase())!;
            await abortable(target(execution.signal), execution.signal);
            const toolkitPlannerSocket = await planner(execution);
            return executeFleetCommand({ action: 'withdraw', items: command.items }, [partner], execution, {
                pathfindingSocket: pathfinding?.socket, toolkitPlannerSocket, runtimeDir, browserBots,
                deliveryPreparation: { locate, reserve: command.transfer.reserve },
            });
        } : undefined;
        const participants = [profile, ...partners.values()];
        return browsers.withCommand(participants.map(entry => entry.name), reservation => commands.submitSteps(steps,
            [participant(profile, reservation), ...Array.from(partners.values(), entry => participant(entry, reservation))], async (step, execution) => {
            let command = step.command;
            const profiles: [ManagedProfile, ...ManagedProfile[]] = [profile];
            if (command.action === 'trade' && !command.manualRecipient) {
                const partner = partners.get(command.partner.toLowerCase())!;
                profiles.push(partner);
                command = { ...command, partner: partner.name };
                if (execution.preparedDelivery && command.transfer) {
                    // The donor already withdrew the exact reviewed amount
                    // under its reserve rule. Never withdraw it a second time.
                    command = { ...command, transfer: { ...command.transfer, source: 'pack' } };
                }
            }
            const bankOnly = step.waitForBank;
            const toolkitPlannerSocket = await planner(execution, bankOnly);
            const arrival = command.action === 'travel' && command.coalPlanRevision;
            if (arrival) plans.checkCoalArrival(profile.name, arrival);
            const travelStats = command.action === 'travel' ? recordStats(profile.name) : undefined;
            const result = await executeFleetCommand(command, profiles, execution, {
                pathfindingSocket: pathfinding?.socket, toolkitPlannerSocket, bankOnly, runtimeDir, browserBots,
                recordBank: recordStats.recordBank,
                expectedDelivery: execution.preparedDelivery ? await target(execution.signal) : undefined,
                travelStock: travelStats?.bank?.items, travelJournal: travelStats?.journal?.progress,
            });
            if (arrival && result.status === 'succeeded') {
                try {
                    execution.signal?.throwIfAborted();
                    plans.applyCoalArrival(profile.name, arrival);
                    return { ...result, message: result.message + ' Switched to mining and banking coal at Coal Trucks.' };
                } catch {
                    return { status: 'failed' as const, message: result.message + ' Arrived, but the plan could not be switched. Check the saved plan.' };
                }
            }
            return result;
        }, sequence, prepare, immediate));
    }

    async function releaseIdlePrimary(profile: BotProfile, primary: ControllerStatus | null, signal: AbortSignal) {
        signal.throwIfAborted();
        if (primary?.bot?.toLowerCase() === profile.name.toLowerCase()) {
            const primaryActivity = dashboardActivity(primary);
            if (primaryActivity.task || primaryActivity.starting || primary.client?.stopping) {
                throw new Error('Stop the current activity before running a plan.');
            }
            if (primary.client) {
                const response = await controllerRequest('/v1/client/stop', `Bearer ${token}`, {});
                if (!response.ok) throw new Error('Could not release the idle primary client.');
                const deadline = Date.now() + 25_000;
                while (Date.now() < deadline) {
                    signal.throwIfAborted();
                    const sample = await hostedBotState(profile.name, profile.directory, false, runtimeDir);
                    if (!sample?.state?.inGame || sample.botStatus === 'dead' || sample.botStatus === 'stale' || !isFreshBotState(sample.stateAge)) break;
                    await Bun.sleep(1000);
                }
            }
        }
    }

    async function planBackend(name: string, signal: AbortSignal) {
        const profile = await botProfile(name);
        if (!profile) throw new Error('Bot profile not found.');
        if (takingOffline.has(profile.name)) throw new Error('This bot is being taken offline.');
        if (manualControlEnabled(profile.name)) throw new Error('This bot is under Manual control.');
        await releaseIdlePrimary(profile, await primaryStatus().catch(() => null), signal);
        signal.throwIfAborted();
        const worker = profile.worker ?? getWorker(profile);
        if (workerStatus(profile.name, worker)?.starting) throw new Error('Wait for the existing activity to finish starting.');
        return worker.planBackend(profile.name, () => recordStats(profile.name).journal?.progress);
    }

    function workerStatus(name: string, worker?: ReturnType<typeof dashboardDemo>) {
        return worker?.dashboardActivity(worker.status(name));
    }

    function usesPrimary(name: string, primary: ControllerStatus | null, worker?: ReturnType<typeof dashboardDemo>) {
        if (primary?.bot?.toLowerCase() !== name.toLowerCase()) return false;
        const secondary = workerStatus(name, worker);
        return !!primary.client || !!dashboardActivity(primary).starting || (!secondary?.client && !secondary?.starting);
    }

    async function botActivityRequest(request: Request, name: string, session?: string) {
        const reply = (body: object, status: number) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
        if (!session && !await demo.allowed(request)) return reply({ error: 'Unauthorized' }, 401);
        try {
            const profile = await botProfile(name);
            if (!profile) return reply({ error: 'Bot profile not found.' }, 404);
            const body = request.method === 'POST' ? await request.clone().json().catch(() => null) : null;
            if (body?.action === 'start') await browsers.prepareForWork(profile.name, true);
            if (request.method === 'POST' && browsers.switching(profile.name)) return reply({ error: 'Wait for the browser handoff.' }, 409);
            if (request.method === 'POST' && commands.busy(profile.name)) return reply({ error: 'A temporary command is active.' }, 409);
            if (controlModes.current(profile.name) === 'agent' && request.method === 'POST') {
                return reply({ error: 'Manage this activity through Agent control.' }, 409);
            }
            if (body?.action === 'start' && manualControlEnabled(profile.name)) {
                return reply({ error: 'Turn off Manual control on the bot card before starting an activity.' }, 409);
            }
            const primary = await primaryStatus();
            const isPrimary = primary.bot?.toLowerCase() === profile.name.toLowerCase();
            const primaryActive = isPrimary && (primary.client || dashboardActivity(primary).starting);
            if (body?.action && plans.active(profile.name)) {
                if (body.action === 'stop') {
                    await plans.pause(profile.name);
                    expiresAt = 0;
                    return reply({ ok: true }, 200);
                }
                return reply({ error: 'Pause the running plan before starting another activity.' }, 409);
            }
            const starting = body?.action === 'start';
            const catalogTask = starting && (updates?.current().isActivity ?? isBundledTask)(body.task);
            const bundled = catalogTask && !primary.tasks.includes(body.task);
            // A custom primary-controller script has its own allowlist and launch directory.
            const primaryOnly = starting && isPrimary && !catalogTask && primary.tasks.includes(body.task);
            const grouped = !primaryOnly && !!groupStore.assignment(profile.name);
            if (grouped && body?.action === 'start' && primaryActive) {
                try { await releaseIdlePrimary(profile, primary, request.signal); }
                catch (error) { return reply({ error: error instanceof Error ? error.message : 'The primary client is busy.' }, 409); }
            } else if (primaryActive && bundled) {
                return reply({ error: 'Stop the primary game client before starting this bundled activity.' }, 409);
            }
            if (isPrimary && !bundled && (!grouped || (primaryActive && body?.action !== 'start')) && usesPrimary(profile.name, primary, profile.worker)) {
                const response = await handleActivity(request, token, session, primary.bot ?? undefined, manualControlEnabled);
                if (!primaryActive && request.method === 'GET' && response.ok) {
                    const status = await response.json();
                    const tasks = profile.worker?.status(profile.name).tasks ?? demo.status(null).tasks;
                    return reply({ ...status, tasks: [...new Set([...status.tasks, ...tasks])] }, 200);
                }
                return response;
            }
            const worker = profile.worker ?? getWorker(profile);
            return worker.handleActivity(request, token, session, profile.name, manualControlEnabled);
        } catch {
            return reply({ error: 'The bot controller is temporarily unavailable.' }, 503);
        }
    }

    function handleBotActivity(request: Request, name: string, session?: string) {
        const run = () => botActivityRequest(request, name, session);
        return request.method === 'POST' ? sequenceCommand(name, run) : run();
    }

    async function handleAgentActivity(request: Request, profile: ManagedProfile, session?: string) {
        const run = async () => {
            const reply = (error: string, status: number) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
            const blocked = (bot: string) => controlModes.current(bot) !== 'agent';
            if (blocked(profile.name)) return reply('Enable Agent control on the bot card first.', 409);
            const body = request.method === 'POST' ? await request.clone().json().catch(() => null) : null;
            if (request.method === 'POST' && body?.action !== 'stop') {
                const known = ((await updates?.load())?.value.isActivity ?? isBundledTask)(body?.task);
                if (body?.action !== 'start' || !known) {
                    return reply('Choose a configured activity.', 400);
                }
                if (body.options !== undefined) {
                    if (!isActivity(body.task)) return reply('Activity options require a compatible Fleet Desk worker.', 409);
                    try { parseActivityOptions(body.task, body.options); }
                    catch (error) { return reply(error instanceof Error ? error.message : 'Invalid activity options.', 400); }
                }
                if (plans.active(profile.name)) return reply('Pause the saved plan before starting an agent activity.', 409);
                await releaseIdlePrimary(profile, await primaryStatus().catch(() => null), request.signal);
            }
            const worker = profile.worker ?? getWorker(profile);
            return worker.handleActivity(request, token, session, profile.name, blocked, true);
        };
        return request.method === 'POST' ? sequenceCommand(profile.name, run) : run();
    }

    async function runtimeMembers() {
        const [profiles, demoProfile] = await Promise.all([botRoster.list(), demo.profile().catch(() => null)]);
        const members = new Map<string, ManagedProfile>(profiles.map(profile => [profile.name.toLowerCase(), profile]));
        if (demoProfile) members.set(demoProfile.name.toLowerCase(), { ...demoProfile, worker: demo });
        return [...members.values()].sort((a, b) => a.name.localeCompare(b.name));
    }

    function relaunchForGroup(profile: ManagedProfile, target: RuntimeGroup | null, mode: RelaunchMode): Promise<RuntimeRelaunchResult> {
        const bot = profile.name;
        return sequenceCommand(bot, async (): Promise<RuntimeRelaunchResult> => {
            const stillAssigned = () => {
                const current = groupStore.assignment(bot);
                return !manualControlEnabled(bot) && current?.id === target?.id && current?.mode === target?.mode &&
                    (current?.backend ?? 'bun') === (target?.backend ?? 'bun');
            };
            const worker = profile.worker ?? rosterControllers.get(bot.toLowerCase());
            if (commands.busy(bot)) return { bot, status: 'assigned', message: 'Applies at the next launch after the temporary command.' };
            const planRun = plans.activeUpdate(bot).running;
            const run = planRun ?? worker?.standaloneActivity()?.running;
            if (manualControlEnabled(bot)) return { bot, status: 'assigned', message: 'Applies after Manual control is turned off and an activity starts.' };
            if (!stillAssigned()) return { bot, status: 'assigned', message: 'A newer assignment took precedence.' };
            if (!run || !worker) {
                return { bot, status: 'assigned', message: 'Applies at the next managed task launch.' };
            }

            const desiredSdk = target?.mode === 'client-and-task' ? target.id : null;
            if (worker.activeGroupId() === (target?.id ?? null) && worker.activeBackend() === (target?.backend ?? 'bun') && worker.runtimeTaskGroupId() === desiredSdk) {
                return { bot, status: 'assigned', message: 'Already running with these settings.' };
            }
            const status = planRun ? plans.requestRuntimeMove(bot, run.runId, mode, stillAssigned)
                : await worker.requestStandaloneRelaunch(run.runId, mode, stillAssigned);
            if (status === 'next-launch') {
                return { bot, status: 'assigned', message: 'Applies at the next task launch. The current run has no available handoff.' };
            }
            return { bot, status };
        });
    }

    async function runtimeState(profile: ManagedProfile) {
        if (manualControlEnabled(profile.name)) return { online: false, activeGroupId: null };
        const worker = profile.worker ?? rosterControllers.get(profile.name.toLowerCase());
        if (worker?.status(profile.name).client || workerStatus(profile.name, worker)?.starting) {
            return { online: true, activeGroupId: worker?.activeGroupId() ?? null, activeBackend: worker?.activeBackend(), activeTaskGroupId: worker?.runtimeTaskGroupId() };
        }
        const primary = await primaryStatus();
        const online = primary?.bot?.toLowerCase() === profile.name.toLowerCase() &&
            !!(primary?.client || (primary && dashboardActivity(primary).starting));
        return { online, activeGroupId: null };
    }

    async function takeOffline(profile: ManagedProfile) {
        if (commands.busy(profile.name)) throw new PlanEditConflict('A temporary command is active.');
        if (manualControlEnabled(profile.name)) throw new Error('This bot is under Manual control.');
        browsers.cancel(profile.name);
        takingOffline.add(profile.name);
        try {
            const worker = profile.worker ?? rosterControllers.get(profile.name.toLowerCase());
            const hadManagedClient = !!worker?.status(profile.name).client || !!workerStatus(profile.name, worker)?.starting;
            // Fence an in-flight group migration while pause waits for the plan runner to settle.
            const stopped = await Promise.allSettled([
                worker?.takeOffline(),
                plans.active(profile.name) ? plans.pause(profile.name) : undefined,
            ]);
            for (const result of stopped) if (result.status === 'rejected') throw result.reason;
            if (hadManagedClient) return;
            const primary = await primaryStatus();
            if (primary?.bot?.toLowerCase() === profile.name.toLowerCase() &&
                (primary.client || dashboardActivity(primary).starting)) {
                const stop = new Request('http://fleet-supervisor/bots/activity', {
                    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ bot: primary.bot, action: 'stop' }),
                });
                if (!(await handleActivity(stop, token, undefined, primary.bot)).ok ||
                    !(await controllerRequest('/v1/client/stop', `Bearer ${token}`, {})).ok) {
                    throw new Error('Could not release the primary game client.');
                }
            }
        } finally { takingOffline.delete(profile.name); }
    }

    function setControlMode(profile: ManagedProfile, mode: ControlMode, expected: ControlMode) {
        const bot = profile.name;
        return sequenceCommand(bot, async () => {
            if (commands.busy(bot)) throw new PlanEditConflict('A temporary command is active.');
            if (browsers.switching(bot)) throw new PlanEditConflict('Wait for the browser handoff.');
            const current = controlModes.current(bot);
            if (current !== expected) throw new PlanEditConflict('The control mode changed. Refresh Fleet Desk and try again.');
            if (mode === current) return;
            const worker = profile.worker ?? rosterControllers.get(bot.toLowerCase());
            const status = workerStatus(bot, worker);
            if (current === 'agent' && (status?.startingAgentRun || status?.task?.agentRun)) {
                throw new PlanEditConflict('Stop the agent activity before changing control mode.');
            }
            if (mode === 'agent' && status?.starting && !status.task) {
                throw new PlanEditConflict('Wait for the activity to start before taking agent control.');
            }
            controlModes.set(bot, mode);
            try {
                if (mode === 'agent') {
                    if (current === 'managed') await plans.handoffToAgent(bot);
                    worker?.handoffToAgent(bot);
                } else if (current === 'managed' && mode === 'manual' && plans.active(bot)) {
                    const plan = await plans.pause(bot);
                    if (plan && plan.status !== 'paused' && plan.status !== 'complete') {
                        throw new PlanEditConflict(plan.message ?? 'Could not pause the running plan.');
                    }
                }
            } catch (error) {
                controlModes.set(bot, current);
                throw error;
            }
        });
    }

    async function inventoryController(profile: ManagedProfile, status?: ControllerStatus | null) {
        if (commands.busy(profile.name)) return undefined;
        const local = profile.worker?.inventoryClient();
        const localProcess = local?.process;
        if (local && localProcess) return (command: InventoryCommand) => sequenceCommand(profile.name, async () => {
            if (commands.busy(profile.name)) return Response.json({ error: 'A temporary command is active.' }, { status: 409 });
            return inventoryActionResponse(await local.inventory.send(localProcess, command));
        });
        const primary = status === undefined ? await primaryStatus().catch(() => null) : status;
        if (primary?.bot !== profile.name || !primary.client?.inventoryActions || primary.client.stopping) return undefined;
        return (command: InventoryCommand) =>
            controllerRequest('/v1/inventory/action', `Bearer ${token}`, { bot: profile.name, ...command });
    }

    async function inventory(profile: ManagedProfile) {
        const local = profile.worker?.fleetState();
        const primary = local ? undefined : await primaryFleet();
        const result = await readBotState(profile, primary ?? null, local);
        const empty = { bot: profile.name, items: [] };
        const availability = fleetAvailability(result);
        if (availability !== 'live' || !result?.state) return { ...empty, availability };
        return {
            bot: profile.name, availability, capturedAt: Date.now() - result.stateAge,
            controls: Boolean(await inventoryController(profile, primary === undefined ? undefined : primary?.status ?? null)),
            items: inventoryItems(result.state.inventory),
        };
    }

    async function equipment(profile: ManagedProfile) {
        const local = profile.worker?.fleetState();
        const primary = local ? null : await primaryFleet();
        let reading = await readBotState(profile, primary, local);
        const frame = local ?? (primary?.status.bot === profile.name ? primary.frame : undefined);
        if (frame && fleetAvailability(reading) === 'live' && !Array.isArray(reading?.state?.equipment)) {
            // Clients started before equipment was added to fleet telemetry may still publish full gateway state.
            const gateway = await readState(profile.name, profile.directory).catch(() => null);
            if (fleetAvailability(gateway) === 'live') reading = gateway;
        }
        const availability = fleetAvailability(reading);
        if (availability !== 'live') return { bot: profile.name, availability, items: [] };
        if (!reading || !Array.isArray(reading.state?.equipment)) {
            return { bot: profile.name, availability: 'unavailable', items: [] };
        }
        return {
            bot: profile.name, availability, capturedAt: Date.now() - reading.stateAge,
            items: reading.state.equipment.map(({ id, slot, name, count }) => ({ id, slot, name, count })),
        };
    }

    async function botDiagnostics(name: string) {
        const profile = await botProfile(name);
        if (!profile) return null;
        const sampled = await primaryFleet();
        const primary = sampled?.status;
        const result = await readBotState(profile, sampled).catch(() => undefined);
        const worker = profile.worker;
        const isPrimary = primary && usesPrimary(profile.name, primary, worker);
        const controller = isPrimary ? dashboardActivity(primary)
            : workerStatus(profile.name, worker) ??
                { bot: profile.name, tasks: [], client: null, task: null, startError: null, starting: null };
        const historical = isPrimary ? diagnostics.read() : null;
        const primaryHistory = historical?.reading?.controller?.bot === primary?.bot ? historical : null;
        const state = result?.state;
        const player = state?.player;
        const availability = fleetAvailability(result);
        const { lastActivity, movedAt, gainedXpAt, inventoryChangedAt } = recordActivity(profile.name);
        return {
            reading: {
                bot: profile.name, checkedAt: new Date().toISOString(), controller,
                runtimeRevision: revision,
                packetEvidence: worker?.packetEvidence(),
                manualControl: manualControlEnabled(profile.name), controlMode: controlModes.current(profile.name),
                game: {
                    availability, stateAgeMs: Number.isFinite(result?.stateAge) ? result?.stateAge : null,
                    tick: state?.tick,
                    questPoints: state?.questPoints,
                    player: player ? {
                        x: player.worldX, z: player.worldZ, plane: player.level,
                        spellbook: 'spellbook' in player ? player.spellbook : undefined,
                        hp: player.hp, maxHp: player.maxHp, inCombat: player.combat?.inCombat,
                    } : undefined,
                },
                movedAt: movedAt ?? primaryHistory?.reading?.movedAt ?? null,
                gainedXpAt: gainedXpAt ?? primaryHistory?.reading?.gainedXpAt ?? null,
                inventoryChangedAt, lastActivity,
            },
            history: primaryHistory?.history ?? worker?.recentEvents() ?? [],
            commandEvents: commands.recentEvents(profile.name),
        };
    }

    function botStatus(name: string, result: FleetStateReading | null | undefined, control?: ControlActivity): Bot {
        const plan = plans.get(name);
        const work = plan?.work ?? plan?.steps[plan.index];
        const planLabel = work && (updates?.current().activity ?? activity)(work.task)?.label;
        const summary = plan ? {
            index: plan.index, length: plan.steps.length, status: plan.status, message: plan.message, label: planLabel,
            routineName: plan.routine?.name,
        } : undefined;
        if (plan?.status === 'running' && !control?.running) {
            control = { bot: name, label: planLabel ?? 'Starting plan', running: true, transitioning: true };
        } else if (plan?.status === 'blocked' && !control?.running) {
            control = { bot: name, label: 'Plan blocked', running: false, failed: true };
        }
        const task = control?.label;
        const row = (fields: Omit<Bot, 'name' | 'lastActivity' | 'stats'>, observation?: BotObservation,
            state?: NonNullable<FleetStateReading['state']>): Bot => {
            let lastActivity = null;
            let stats;
            try { lastActivity = recordActivity(name, observation).lastActivity; } catch { /* Show the other status fields. */ }
            try { stats = recordStats(name, state, fields.heartbeat); } catch { /* Show the other status fields. */ }
            return { name, ...fields, lastActivity, stats, control, plan: summary };
        };
        const availability = fleetAvailability(result);
        if (availability === 'offline') return row({ status: 'Offline', activity: task ?? '—' });
        if (availability === 'live' && result?.state?.player) {
            const player = result.state.player;
            const { worldX, worldZ, level } = player;
            const plane = Number.isInteger(level) && level >= 0 && level <= 3 ? level : null;
            const hasPosition = Number.isSafeInteger(worldX) && Number.isSafeInteger(worldZ);
            const location = hasPosition
                ? `X ${worldX}, Z ${worldZ}${plane === null ? '' : ` · Plane ${plane}`}` : undefined;
            return row({
                status: 'Online', location, heartbeat: Date.now() - result.stateAge,
                inCombat: player.combat?.inCombat,
                activity: task ?? (player.combat?.inCombat ? 'In combat' : 'No activity reported'),
            }, activityObservation(result.state), result.state);
        }
        return row({ status: 'Unknown', activity: task ?? '—' });
    }

    async function collect(): Promise<Snapshot> {
        const [profiles, sampled, demoProfile, world] = await Promise.all([
            botRoster.list(), primaryFleet(), demo.profile().catch(() => null), gameServer ? getPlayerLocations() : Promise.resolve(null),
        ]);
        const primary = sampled?.status;
        const roster = new Map<string, BotProfile>(profiles.map(profile => [profile.name.toLowerCase(), profile]));
        if (demoProfile) roster.set(demoProfile.name.toLowerCase(), demoProfile);
        const sorted = [...roster.values()].sort((a, b) => a.name.localeCompare(b.name));
        const readings = await Promise.all(sorted.map(async profile => {
            const worker = demoProfile?.name === profile.name ? demo : rosterControllers.get(profile.name.toLowerCase());
            const controller = primary && usesPrimary(profile.name, primary, worker) ? dashboardActivity(primary)
                : workerStatus(profile.name, worker);
            const result = await readBotState({ ...profile, worker }, sampled).catch(() => undefined);
            if (sampled && !controller?.client && !controller?.task && !controller?.starting &&
                !worker?.fleetState() && fleetAvailability(result) === 'live') {
                await browsers.discover(profile.name).catch(() => {
                    console.error('Could not attach the external client for', profile.name);
                });
            }
            return { bot: botStatus(profile.name, result, controller && controlActivity(controller)), result };
        }));
        const primaryReading = readings.find(({ bot }) => bot.name === primary?.bot);
        try { diagnostics.observe(primary ?? null, primaryReading?.result); }
        catch { console.error('Could not save dashboard diagnostics'); }
        return { bots: readings.map(({ bot }): Bot => {
            if (!gameServer) return bot;
            const observed = playerLocationFromSnapshot(world, bot.name);
            if (observed.status === 'unknown') return { ...bot, worldPresence: 'Unknown' };
            if (observed.status === 'offline') return { ...bot, worldPresence: 'Offline', worldSampledAt: observed.sampledAt };
            const { x, z, level } = observed.position;
            return { ...bot, worldPresence: 'Online', worldSampledAt: observed.sampledAt,
                worldLocation: `X ${x}, Z ${z} · Plane ${level}` };
        }), checkedAt: new Date().toISOString() };
    }

    async function snapshot(after?: number): Promise<Snapshot> {
        const now = Date.now();
        // The dashboard clock shows whole seconds. A refresh must advance the displayed second.
        const minimum = after === undefined ? 0 : Math.floor(Math.min(now, after) / 1000) * 1000 + 1000;
        if (minimum > now) await Bun.sleep(minimum - now);
        const result = cached && Date.now() < expiresAt && Date.parse(cached.checkedAt) >= minimum ? cached : await refreshSnapshot();
        return { ...result, plannerStatus: [health.status(), pathfinding?.toolkit?.status?.()].filter(Boolean).join(' · '), supportsManualControl: true, supportsAgentControl: true, supportsTemporaryCommands: true, bots: result.bots.map((bot): Bot => {
            const controlMode = controlModes.current(bot.name);
            return controlMode === 'managed' ? { ...bot, clientLocation: browsers.location(bot.name), browserProblem: browsers.problem(bot.name) } : {
                ...bot, controlMode, manualControl: true, status: 'Offline', activity: '—',
                location: undefined, heartbeat: undefined, inCombat: undefined, control: undefined,
            };
        }) };
    }

    function refreshSnapshot() {
        return refreshing ??= collect().then(async result => {
            const active = result.bots.filter(bot => controlModes.current(bot.name) === 'managed' && bot.control?.running);
            health.roster(active.length, active.filter(bot => bot.status !== 'Online').length,
                await stat(pending).then(info => info.mtimeMs, () => undefined), Date.now());
            cached = result;
            expiresAt = Date.now() + refreshSeconds * 1000;
            return result;
        }).finally(() => {
            refreshing = undefined;
            clearTimeout(sampleTimer);
            sampleTimer = setTimeout(collectInBackground, refreshSeconds * 1000);
            sampleTimer.unref();
        });
    }

    const collectInBackground = () => void refreshSnapshot().catch(() => console.error('Dashboard bot sample failed'));
    collectInBackground();
    monitor.start();
    await pathfinding?.toolkit?.prepare(health.overloaded);
    // Restore persisted browser ownership before plans select a client.
    await browsers.check();
    plans.restore(manualControlEnabled);
    function pruneAudit(retries = 4) {
        if (retries && health.deferMaintenance()) {
            setTimeout(() => pruneAudit(retries - 1), 15_000).unref();
            return;
        }
        try { audit.prune(); } catch { console.error('Activity audit retention check failed'); }
    }
    setInterval(() => pruneAudit(), 15 * 60_000).unref();

    const commandOperations = { itemMetadata, supportsItemCommands: () => true, supportsDailyCommands: () => true, supportsImmediateCollection: () => true,
        submitCollectionNow: async (bot: string, steps: [CommandStep, ...CommandStep[]]) => {
            const profile = await botProfile(bot);
            if (!profile) throw new PlanEditConflict('Bot profile not found.');
            return submitCommandSteps(profile, steps, steps.length > 1 ? { id: crypto.randomUUID(), position: 1, total: steps.length } : undefined, true);
        }, supportsTravel: true as const, latest: commands.latest, busy: commands.busy, list: commands.list,
        runNow: commands.runNow, submit: submitCommand, submitSteps: submitCommandSteps, editStep: commands.editStep,
        stop: commands.stopCommand };
    const apiRuntime = {
        barrowsDiagnostic: barrowsDiagnostic(runtimeDir),
        browsers: { ...browsers, module: browserBundle() },
        runtimeGroups: {
            store: groupStore,
            members: runtimeMembers,
            relaunch: relaunchForGroup,
            refreshGroup: pools.refreshGroup,
            state: runtimeState,
            offline: profile => sequenceCommand(profile.name, () => takeOffline(profile)),
        },
        controlMode: { current: controlModes.current, set: setControlMode, activity: handleAgentActivity },
        commands: commandOperations,
        botProfile, botRoster, plans, demo, sessions, monitor, inventory, inventoryController, equipment,
        managedWorkers: () => [...managedWorkers(), ...(pathfinding?.toolkit ? [pathfinding.toolkit] : [])],
        parseInventoryCommand, recordStats, botDiagnostics, diagnostics, dashboardQuestPoints, handleBotActivity, updateSource: updates,
        standaloneUpdates: {
            list: () => managedWorkers().flatMap(worker => {
                const active = worker.standaloneActivity();
                return active && !manualControlEnabled(active.bot) ? [active] : [];
            }),
            request: async (runId, release, mode) => {
                const worker = managedWorkers().find(worker => {
                    const active = worker.standaloneActivity();
                    return active?.running.runId === runId && !manualControlEnabled(active.bot);
                });
                if (!worker) throw new PlanEditConflict('The running activity changed.');
                await worker.requestStandaloneUpdate(runId, release, mode);
            },
            cancel: runId => {
                const worker = managedWorkers().find(worker => worker.standaloneActivity()?.running.runId === runId);
                if (!worker) throw new PlanEditConflict('The running activity changed.');
                worker.cancelStandaloneUpdate(runId);
            },
        },
        invalidateSnapshot: () => { expiresAt = 0; },
        isPlanEditConflict: error => error instanceof PlanEditConflict,
        snapshot(after, fresh) {
            return snapshot(fresh && cached ? Date.parse(cached.checkedAt) : after);
        },
        handlePrimaryActivity: (request, session) => handleActivity(request, token, session, undefined, manualControlEnabled),
    } satisfies DashboardWorkerApiRuntime;

    return { runtimeDir, execution: apiRuntime };
}
