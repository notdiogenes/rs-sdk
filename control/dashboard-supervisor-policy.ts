import { parseInventoryCommand } from '../sdk/inventory-command';
import { dirname } from 'node:path';
import { browserBundle } from './dashboard-browser-bundle';
import { barrowsDiagnostic } from './dashboard-barrows';
import { dashboardQuestPoints } from './dashboard-quests';
import { handleWorkerRequest, type DashboardWorkerApiRuntime } from './dashboard-worker-api';
import { deferredDeposits } from './dashboard-deferred-deposits';
import { memoryReport } from './dashboard-memory';
import { readMonitorFilesystem } from './dashboard-monitor';
import { measureStorage, storageReport, storageRoots } from './dashboard-storage';
import { awsMetricsStore } from './dashboard-aws-metrics';
import { taskSnapshotCache } from './dashboard-revisions';
import { decodeResponse, encodeRequest, fleetRuntimeProtocol, type RuntimeCall } from './dashboard-runtime-transport';

export { fleetSupervisorPolicyVersion as supervisorPolicyVersion } from './dashboard-runtime-transport';
export const runtimeProtocol = fleetRuntimeProtocol;

export function createSupervisorHandler(call: RuntimeCall, updateSource: NonNullable<DashboardWorkerApiRuntime['updateSource']>,
    stateDir?: string, aws = stateDir ? awsMetricsStore(stateDir) : undefined) {
    const deposits = stateDir ? deferredDeposits(stateDir, call) : undefined;
    const memory = memoryReport();
    // The supervisor reloads on each compatible release. Its temporary policy
    // module is unlinked after import, so locate the checkout via the service entry.
    // Keep game ownership in the runtime, but never use its process-lifetime JS cache.
    const browserModule = browserBundle(undefined, undefined, {
        directory: dirname(Bun.main),
        revision: process.env.FLEET_SUPERVISOR_BUILD || process.env.RS_FLEET_SUPERVISOR_REVISION,
    });
    const storage = stateDir ? storageReport(async () => measureStorage(await storageRoots(stateDir))) : undefined;
    const runtime = {
        barrowsDiagnostic: barrowsDiagnostic(stateDir),
        browsers: {
            request: (bot, session, body) => call('browserControl', bot, session, body),
            module: browserModule,
        },
        botProfile: name => call('findBot', name),
        botRoster: {
            create: (name, reserved) => call('createBot', name, reserved),
            register: (name, password, reserved) => call('registerBot', name, password, reserved),
        },
        plans: {
            get: bot => call('plan', bot),
            list: () => call('listPlans'),
            async finishRulesVersion() {
                try { return await call('planFinishRulesVersion'); }
                catch (error) {
                    if (!(error instanceof Error) || error.message !== 'Incompatible Fleet Desk runtime operation.') throw error;
                }
            },
            async routineLinks() {
                try { return await call('planRoutineLinks'); }
                catch (error) {
                    if (!(error instanceof Error) || error.message !== 'Incompatible Fleet Desk runtime operation.') throw error;
                }
            },
            async listRoutines() {
                try { return await call('listActivityRoutines'); }
                catch (error) {
                    // The supervisor can load this release before the runtime is restarted.
                    if (!(error instanceof Error) || error.message !== 'Incompatible Fleet Desk runtime operation.') throw error;
                }
            },
            saveRoutine: (routine, revision) => call('saveActivityRoutine', routine, revision),
            start: (bot, steps, repeat, routine) => call('startPlan', bot, steps, repeat, routine),
            pause: bot => call('pausePlan', bot),
            resume: bot => call('resumePlan', bot),
            clear: (bot, revision) => call('clearPlan', bot, revision),
            update: (bot, steps, revision, removed, repeat, routine) =>
                call('updatePlan', bot, steps, revision, removed, repeat, routine),
            queueMining: (bot, step) => call('queueMining', bot, step),
            activeUpdate: bot => call('activeUpdate', bot),
            requestUpdate: (bot, index, planRevision, runId, release, mode, reviewed) =>
                call('requestUpdate', bot, index, planRevision, runId, release.revision, mode, reviewed),
            cancelUpdate: (bot, runId) => call('cancelUpdate', bot, runId),
            supportsCompletedRemoval: true,
            supportsFinishOnEssenceExhausted: true,
        },
        updateSource,
        standaloneUpdates: {
            list: () => call('standaloneUpdates'),
            request: (runId, release, mode) => call('requestStandaloneUpdate', runId, release.revision, mode),
            cancel: runId => call('cancelStandaloneUpdate', runId),
        },
        commands: {
            supportsTravel: true,
            itemMetadata: () => call('itemMetadata'),
            supportsItemCommands: async () => {
                try { return await call('itemCommands') === true; }
                catch { return false; }
            },
            supportsDailyCommands: async () => {
                try { return await call('dailyCommands') === true; }
                catch { return false; }
            },
            supportsImmediateCollection: async () => {
                try { return await call('immediateCollection') === true; }
                catch { return false; }
            },
            submitCollectionNow: async (bot, steps) => {
                for (const name of [bot, ...steps.flatMap(({ command }) => command.action === 'trade' ? [command.partner] : [])]) {
                    if (deposits?.pending(name)) throw new Error(name + ' already has queued actions.');
                }
                return call('submitCollectionNow', bot, steps);
            },
            latest: async bot => {
                const command = await call('command', bot);
                return deposits ? deposits.latest(bot, command) : command;
            },
            busy: bot => call('commandBusy', bot),
            list: async () => {
                const commands = await call('commands');
                return deposits ? deposits.merge(commands) : commands;
            },
            runNow: (bot, id) => call('runCommandNow', bot, id),
            async editStep(bot, id, position, command, revision) {
                if ((await call('command', bot))?.id === id || !deposits) return call('editCommandStep', bot, id, position, command, revision);
                return deposits.editStep(bot, id, position, command, revision);
            },
            async stop(bot, id) {
                if ((await call('command', bot))?.id === id || !deposits) return call('stopCommand', bot, id);
                return deposits.stop(bot, id);
            },
            submit: async (profile, command) => {
                if (deposits?.pending(profile.name)) {
                    throw new Error('Cancel the queued actions before sending a new command.');
                }
                return call('submitCommand', profile.name, command);
            },
            queueAtBank: deposits?.enqueue,
            queueSequence: deposits?.enqueueSequence,
            cancelQueued: deposits?.cancel,
        },
        controlMode: {
            current: bot => call('controlMode', bot),
            set: (profile, mode, expected) => call('setControlMode', profile.name, mode, expected),
            activity: async (request, profile, session) =>
                decodeResponse(await call('agentActivity', await encodeRequest(request), profile.name, session)),
        },
        runtimeGroups: {
            store: {
                list: () => call('groups'),
                listConfigured: () => call('configuredGroups'),
                create: (name, mode, backend) => call('createGroup', name, mode, backend),
                createWithMembers: (name, mode, members, backend) => call('createGroupWithMembers', name, mode, members, backend),
                editWithMembers: (id, revision, name, mode, members, backend) =>
                    call('editGroupWithMembers', id, revision, name, mode, members, backend),
                assignment: bot => call('groupAssignment', bot),
                assign: (bot, id) => call('assignGroup', bot, id),
                supportsRustLite: true,
            },
            members: () => call('groupMembers'),
            relaunch: (profile, target, mode) => call('relaunchForGroup', profile.name, target, mode),
            refreshGroup: group => call('refreshGroup', group),
            state: profile => call('groupState', profile.name),
            offline: profile => call('offline', profile.name),
        },
        demo: {
            allowed: async request => call('demoAllowed', await encodeRequest(request, false)),
            profile: () => call('demoProfile'),
            cancelStart: () => call('demoCancelStart'),
            handle: async (request, route) => decodeResponse(await call('demoActivity', await encodeRequest(request), route)),
        },
        sessions: {
            authenticate: async request => call('authenticate', await encodeRequest(request, false)),
            handle: async (request, action, options) =>
                decodeResponse(await call('session', await encodeRequest(request), action, options)),
        },
        invalidateSnapshot: () => call('invalidateSnapshot'),
        isPlanEditConflict: error => error instanceof Error && error.name === 'PlanEditConflict',
        snapshot: (after, fresh) => call('snapshot', after, fresh),
        monitor: {
            async read(seconds, includeSpikes) {
                const [reading, runtime, state, cache] = await Promise.all([
                    call('monitor', seconds, includeSpikes),
                    readMonitorFilesystem('/run/rs-sdk-fleet-runtime'),
                    stateDir ? readMonitorFilesystem(stateDir) : null,
                    stateDir ? readMonitorFilesystem(taskSnapshotCache(stateDir)) : null,
                ]);
                const supervisor = { pid: process.pid, rssBytes: process.memoryUsage().rss };
                return { ...reading, supervisor, storage: { runtime, state, cache } };
            },
        },
        managedWorkers: () => [{ monitorTimeline: since => call('monitorEvents', since) }],
        inventory: profile => call('inventory', profile.name),
        equipment: profile => call('equipment', profile.name),
        inventoryController: async profile => async command =>
            decodeResponse(await call('inventoryAction', profile.name, command)),
        parseInventoryCommand,
        recordStats: Object.assign((bot: string) => call('bank', bot), { bankOverview: () => call('banks') }),
        botDiagnostics: name => call('botDiagnostics', name),
        diagnostics: { read: () => call('diagnostics') },
        dashboardQuestPoints,
        handlePrimaryActivity: async (request, session) =>
            decodeResponse(await call('primaryActivity', await encodeRequest(request), session)),
        handleBotActivity: async (request, bot, session) =>
            decodeResponse(await call('botActivity', await encodeRequest(request), bot, session)),
    } satisfies DashboardWorkerApiRuntime;

    async function poll() {
        // AWS polling is independent of the UI and does not block command queues.
        void aws?.poll(() => call('monitor', 300, false));
        await deposits?.poll();
    }
    async function handle(request: Request) {
        const url = new URL(request.url);
        if (url.pathname === '/bots/activity' && ['memory-report', 'supervisor-memory'].includes(url.searchParams.get('view') ?? ''))
            return memory(request, runtime.sessions.authenticate);
        if (storage && url.pathname === '/bots/activity' && url.searchParams.get('view') === 'storage-report')
            return storage(request, runtime.sessions.authenticate);
        if (url.pathname === '/bots/activity' && url.searchParams.get('view') === 'aws-metrics') {
            const headers = { 'Cache-Control': 'no-store' };
            if (request.method !== 'GET') return new Response(null, { status: 405, headers });
            const session = await runtime.sessions.authenticate(request).catch(() => undefined);
            if (!session) return Response.json({ error: 'Sign in to view AWS metrics.' }, { status: 401, headers });
            const hours = Number(url.searchParams.get('hours') ?? 6);
            if (![1, 6, 24, 168, 2160].includes(hours))
                return Response.json({ error: 'Unsupported AWS history window.' }, { status: 400, headers });
            try { return Response.json(aws?.report(hours) ?? { status: 'not-configured', rows: [] }, { headers }); }
            catch { return Response.json({ status: 'unavailable', rows: [] }, { headers, status: 503 }); }
        }
        return handleWorkerRequest(request, runtime);
    }
    return Object.assign(handle, { poll });
}
