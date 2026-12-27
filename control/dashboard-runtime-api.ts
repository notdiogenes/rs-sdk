import type { createDashboardRuntime } from './dashboard-runtime';
import type { ActivityRoutine, PlanRepeat, RoutineLink, Step } from './dashboard-plan';
import type { RuntimeGroup } from './dashboard-runtime-groups';
import type { RelaunchMode } from './dashboard-worker-api';
import type { CommandSequence, CommandStep, FleetCommand } from './dashboard-commands';
import type { InventoryCommand } from '../sdk/inventory-command';
import { PlanEditConflict } from './dashboard-plan-runner';
import { decodeRequest, encodeResponse, fleetRuntimeProtocol, type RuntimeRequest } from './dashboard-runtime-transport';

type Execution = Awaited<ReturnType<typeof createDashboardRuntime>>['execution'];

export function dashboardRuntimeOperations(runtime: Execution) {
    const { botRoster, commands, controlMode, demo, diagnostics, monitor, plans, recordStats, runtimeGroups,
        sessions, standaloneUpdates, updateSource } = runtime;
    const { store } = runtimeGroups;
    const profileData = (profile: { name: string; directory: string }) => ({ name: profile.name, directory: profile.directory });
    async function profile(name: string) {
        const found = await runtime.botProfile(name);
        if (!found) throw new PlanEditConflict('Bot profile not found.');
        return found;
    }

    function checkPlanControl(bot: string, starting = false) {
        if (runtime.browsers?.switching(bot)) throw new PlanEditConflict('Wait for the browser handoff.');
        if (commands.busy(bot)) throw new PlanEditConflict('A temporary command is active.');
        const mode = controlMode.current(bot);
        if (starting && mode !== 'managed') {
            throw new PlanEditConflict(`Turn off ${mode === 'agent' ? 'Agent' : 'Manual'} control on the bot card before starting a plan.`);
        }
    }

    async function requireRelease(revision: string | undefined) {
        const release = await updateSource?.load();
        if (!release || release.revision !== revision) {
            throw new PlanEditConflict('The release changed. Reopen activity updates before retrying.');
        }
        return release;
    }

    return {
        findBot: async (name: string) => {
            const found = await runtime.botProfile(name);
            return found ? profileData(found) : null;
        },
        createBot: botRoster.create,
        registerBot: botRoster.register,
        invalidateSnapshot: runtime.invalidateSnapshot,
        snapshot: runtime.snapshot,
        monitor: monitor.read,
        monitorEvents: (since: number) => runtime.managedWorkers().flatMap(worker => worker.monitorTimeline(since)),
        diagnostics: diagnostics.read,
        botDiagnostics: runtime.botDiagnostics,
        bank: (bot: string) => {
            const { bank, skills, journal } = recordStats(bot);
            return { bank, skills, journal };
        },
        banks: recordStats.bankOverview,
        inventory: async (bot: string) => runtime.inventory(await profile(bot)),
        equipment: async (bot: string) => runtime.equipment(await profile(bot)),
        inventoryAction: async (bot: string, command: InventoryCommand) => {
            const apply = await runtime.inventoryController(await profile(bot));
            return encodeResponse(apply ? await apply(command) : Response.json({
                error: 'Inventory controls are unavailable for this game client.',
            }, { status: 409, headers: { 'Cache-Control': 'no-store' } }));
        },
        demoAllowed: (request: RuntimeRequest) => demo.allowed(decodeRequest(request)),
        demoProfile: demo.profile,
        demoCancelStart: demo.cancelStart,
        demoActivity: async (request: RuntimeRequest, route: string) => encodeResponse(await demo.handle(decodeRequest(request), route)),
        authenticate: (request: RuntimeRequest) => sessions.authenticate(decodeRequest(request)),
        session: async (request: RuntimeRequest, action: string, options?: { programmatic?: boolean }) =>
            encodeResponse(await sessions.handle(decodeRequest(request), action, options ?? undefined)),
        primaryActivity: async (request: RuntimeRequest, session?: string) =>
            encodeResponse(await runtime.handlePrimaryActivity(decodeRequest(request), session ?? undefined)),
        botActivity: async (request: RuntimeRequest, bot: string, session?: string) =>
            encodeResponse(await runtime.handleBotActivity(decodeRequest(request), bot, session ?? undefined)),
        plan: plans.get,
        listPlans: plans.list,
        planFinishRulesVersion: plans.finishRulesVersion,
        planRoutineLinks: plans.routineLinks,
        listActivityRoutines: plans.listRoutines,
        saveActivityRoutine: (routine: ActivityRoutine, expectedRevision?: string | null) => plans.saveRoutine(routine, expectedRevision),
        startPlan: async (bot: string, steps: Step[], repeat?: PlanRepeat, routine?: RoutineLink) => {
            await runtime.browsers?.prepareForWork(bot);
            checkPlanControl(bot, true);
            return plans.start(bot, steps, repeat, routine);
        },
        resumePlan: async (bot: string) => {
            const switching = runtime.browsers?.switching(bot);
            await runtime.browsers?.prepareForWork(bot);
            checkPlanControl(bot, true);
            const resumed = switching && plans.active(bot) && plans.get(bot);
            return resumed || plans.resume(bot);
        },
        pausePlan: (bot: string) => {
            checkPlanControl(bot);
            return plans.pause(bot);
        },
        clearPlan: (bot: string, revision: string) => {
            checkPlanControl(bot);
            return plans.clear(bot, revision);
        },
        updatePlan: (bot: string, steps: Step[], revision: string, removed?: readonly number[], repeat?: PlanRepeat | null, routine?: RoutineLink) => {
            checkPlanControl(bot);
            return plans.update(bot, steps, revision, removed ?? undefined, repeat, routine);
        },
        queueMining: (bot: string, step: Step) => {
            checkPlanControl(bot);
            return plans.queueMining(bot, step);
        },
        activeUpdate: plans.activeUpdate,
        requestUpdate: async (bot: string, index: number, planRevision: string, runId: string,
            revision: string | undefined, mode: 'safe' | 'now', reviewed?: Step) => {
            const release = await requireRelease(revision ?? undefined);
            return plans.requestUpdate(bot, index, planRevision, runId, release, mode, reviewed ?? undefined);
        },
        cancelUpdate: plans.cancelUpdate,
        policyRevision: async () => (await updateSource?.load())?.revision,
        standaloneUpdates: standaloneUpdates.list,
        requestStandaloneUpdate: async (runId: string, revision: string | undefined, mode: 'safe' | 'now') =>
            standaloneUpdates.request(runId, await requireRelease(revision ?? undefined), mode),
        cancelStandaloneUpdate: standaloneUpdates.cancel,
        command: commands.latest,
        commands: commands.list,
        dailyCommands: () => true,
        itemCommands: () => true,
        immediateCollection: () => true,
        itemMetadata: commands.itemMetadata,
        commandBusy: commands.busy,
        runCommandNow: commands.runNow,
        editCommandStep: commands.editStep,
        stopCommand: commands.stop,
        submitCommand: async (bot: string, command: FleetCommand) => commands.submit(await profile(bot), command),
        submitCommandSequence: async (bot: string, steps: [CommandStep, ...CommandStep[]], sequence: CommandSequence) =>
            commands.submitSteps(await profile(bot), steps, sequence),
        submitCollectionNow: commands.submitCollectionNow,
        submitBankDeposit: async (bot: string, command: FleetCommand) => {
            if (command.action !== 'deposit') throw new Error('Only a deposit can wait for a bank.');
            return commands.submit(await profile(bot), command, true);
        },
        submitBankWithdrawal: async (bot: string, command: FleetCommand) => {
            if (command.action !== 'withdraw') throw new Error('Only a withdrawal can use this bank handoff.');
            return commands.submit(await profile(bot), command, true);
        },
        browserModule: runtime.browsers?.module,
        browserControl: runtime.browsers?.request,
        controlMode: controlMode.current,
        setControlMode: async (bot: string, mode: Parameters<typeof controlMode.set>[1], expected: Parameters<typeof controlMode.set>[2]) =>
            controlMode.set(await profile(bot), mode, expected),
        agentActivity: async (request: RuntimeRequest, bot: string, session?: string) =>
            encodeResponse(await controlMode.activity(decodeRequest(request), await profile(bot), session ?? undefined)),
        groups: store.list,
        configuredGroups: store.listConfigured,
        createGroup: store.create,
        createGroupWithMembers: store.createWithMembers,
        editGroupWithMembers: store.editWithMembers,
        assignGroup: store.assign,
        groupAssignment: store.assignment,
        groupMembers: async () => (await runtimeGroups.members()).map(profileData),
        refreshGroup: runtimeGroups.refreshGroup,
        groupState: async (bot: string) => runtimeGroups.state(await profile(bot)),
        relaunchForGroup: async (bot: string, target: RuntimeGroup | null, mode: RelaunchMode) =>
            runtimeGroups.relaunch(await profile(bot), target, mode),
        offline: async (bot: string) => runtimeGroups.offline(await profile(bot)),
    };
}

export type RuntimeOperations = ReturnType<typeof dashboardRuntimeOperations>;

export function dashboardRuntimeHandler(operations: RuntimeOperations) {
    return async (request: Request) => {
        const { pathname } = new URL(request.url);
        if (pathname === '/health' && request.method === 'GET') {
            return Response.json({ protocol: fleetRuntimeProtocol, pid: process.pid });
        }
        if (pathname !== '/rpc' || request.method !== 'POST') return new Response(null, { status: 404 });
        const call = await request.json().catch(() => null);
        if (call?.protocol !== fleetRuntimeProtocol || typeof call.operation !== 'string' ||
            !Object.hasOwn(operations, call.operation) || !Array.isArray(call.args) ||
            call.args.some((arg: unknown) => !arg || typeof arg !== 'object' || Array.isArray(arg))) {
            return Response.json({ error: 'Incompatible Fleet Desk runtime operation.' }, { status: 400 });
        }
        const operation = operations[call.operation as keyof RuntimeOperations] as (...args: unknown[]) => unknown;
        try {
            return Response.json({ value: await operation(...call.args.map((arg: { value?: unknown }) => arg.value)) });
        } catch (error) {
            const name = error instanceof PlanEditConflict ? 'PlanEditConflict' : error instanceof Error ? error.name : 'Error';
            return Response.json({ name, error: error instanceof Error ? error.message : 'Fleet Desk runtime operation failed.' }, { status: 409 });
        }
    };
}
