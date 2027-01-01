import { handleBrowser, type BrowserService } from './dashboard-browser-api';
import { fleetPositions } from './dashboard-fleet-positions';
import { randomBytes } from 'node:crypto';
import { readingBatch, readingVersion } from './dashboard-reading-batch';
import { needsSupplies } from './progression-spec';
import { supplyFinishItems, supplyFinishRules, type SupplyFinishType } from './dashboard-supply-finish';
import type { BankSnapshot } from './dashboard-fleet-stats';
import { checkStepCompatibility, parsePlanRepeat, parseSteps, type ActivityRoutine, type RoutineLink, type Step } from './dashboard-plan';
import { handleActivityUpdates, type ActivityUpdateSource, type StandaloneUpdates } from './dashboard-activity-updates';
import { controllerProgression } from './controller-progression';
import { finishContract, planCatalog, trainingSkills } from './dashboard-task-catalog';
import type { dashboardDemo } from './dashboard-demo';
import type { dashboardRuntimeGroups, RuntimeGroup } from './dashboard-runtime-groups';
import type { dashboardDiagnostics } from './dashboard-diagnostics';
import type { dashboardFleetStats } from './dashboard-fleet-stats';
import type { createDashboardMonitor } from './dashboard-monitor';
import type { createPlanManager } from './dashboard-plan-runner';
import type { dashboardQuestPoints } from './dashboard-quests';
import type { dashboardRoster } from './dashboard-roster';
import type { dashboardSessions } from './dashboard-session';
import type { ManagedProfile, Snapshot } from './dashboard-runtime';
import { isControlMode, type ControlMode } from './dashboard-control-mode';
import { hostedBotName } from './hosted-bot';
import type { PlayerState } from '../sdk/types';
import type { InventoryCommand, parseInventoryCommand } from '../sdk/inventory-command';
import { collectionDelivery, isBankCommand, parseFleetCommand, type BankCommand, type CommandRecord, type FleetCommand } from './dashboard-commands';
import { maxCommandSteps, type CommandStep, type BankQueueRecord } from './dashboard-deferred-deposits';
import { fitsCommandLimit } from './dashboard-item-orders';

type BotWorker = ReturnType<typeof dashboardDemo>;
export type RelaunchMode = 'safe' | 'immediate';
export type RuntimeRelaunchResult = {
    bot: string;
    status: 'queued' | 'assigned' | 'relaunching' | 'failed';
    message?: string;
};

type Awaitable<T> = T | Promise<T>;
type RuntimeMethod<F> = F extends (...args: infer P) => infer R ? (...args: P) => Awaitable<Awaited<R>> : F;
export type RuntimeMethods<T> = { [K in keyof T]: RuntimeMethod<T[K]> };

export type DashboardWorkerApiRuntime = {
    barrowsDiagnostic?(profile: ManagedProfile): Promise<object>;
    browsers?: BrowserService;
    botProfile(name: string): Promise<ManagedProfile | null>;
    botRoster: Pick<ReturnType<typeof dashboardRoster>, 'create'> & Partial<Pick<ReturnType<typeof dashboardRoster>, 'register'>>;
    plans: RuntimeMethods<Pick<ReturnType<typeof createPlanManager>, 'get' | 'list' | 'pause' | 'resume' | 'start' | 'update' | 'queueMining' |
        'activeUpdate' | 'requestUpdate' | 'cancelUpdate'> &
        Partial<Pick<ReturnType<typeof createPlanManager>, 'clear' | 'supportsCompletedRemoval' | 'supportsFinishOnEssenceExhausted'>>> & {
            listRoutines?(): Awaitable<ActivityRoutine[] | undefined>;
            saveRoutine?(routine: ActivityRoutine, expectedRevision?: string | null): Awaitable<ActivityRoutine>;
            finishRulesVersion?(): Awaitable<number | undefined>;
            routineLinks?(): Awaitable<true | undefined>;
        };
    controlMode?: {
        current(bot: string): Awaitable<ControlMode>;
        set(profile: ManagedProfile, mode: ControlMode, expected: ControlMode): Promise<void>;
        activity(request: Request, profile: ManagedProfile, session?: string): Promise<Response>;
    };
    updateSource?: ActivityUpdateSource;
    commands?: {
        supportsTravel?: true;
        itemMetadata?: typeof import('./dashboard-command-actions').itemMetadata;
        supportsItemCommands?: () => Awaitable<boolean>;
        supportsDailyCommands?: () => Awaitable<boolean>;
        supportsImmediateCollection?: () => Awaitable<boolean>;
        submitCollectionNow?(bot: string, steps: [CommandStep, ...CommandStep[]]): Promise<CommandRecord>;
        latest(bot: string): Awaitable<BankQueueRecord | null>;
        busy(bot: string): Awaitable<boolean>;
        list?(): Awaitable<{ bot: string; command: BankQueueRecord }[]>;
        runNow?(bot: string, id: string): Awaitable<CommandRecord>;
        editStep?(bot: string, id: string, position: number, command: FleetCommand, revision?: string): Awaitable<CommandRecord>;
        stop?(bot: string, id: string): Awaitable<CommandRecord>;
        submit(profile: ManagedProfile, command: FleetCommand): Promise<CommandRecord>;
        queueAtBank?(bot: string, command: BankCommand): Promise<BankQueueRecord>;
        queueSequence?(bot: string, steps: CommandStep[]): Promise<BankQueueRecord>;
        cancelQueued?(bot: string, id: string): Awaitable<CommandRecord>;
    };
    standaloneUpdates?: StandaloneUpdates;
    runtimeGroups?: {
        store: RuntimeMethods<Pick<ReturnType<typeof dashboardRuntimeGroups>, 'list' | 'create' | 'assignment' | 'assign'> &
            Partial<Pick<ReturnType<typeof dashboardRuntimeGroups>, 'listConfigured' | 'createWithMembers' | 'editWithMembers' | 'supportsRustLite'>>>;
        members?(): Promise<ManagedProfile[]>;
        relaunch?(profile: ManagedProfile, target: RuntimeGroup | null, mode: RelaunchMode): Promise<RuntimeRelaunchResult>;
        refreshGroup?(group: RuntimeGroup): Awaitable<void>;
        state(profile: ManagedProfile): Promise<{ online: boolean; activeGroupId: string | null; activeBackend?: 'bun' | 'rust'; activeTaskGroupId?: string | null }>;
        offline(profile: ManagedProfile): Promise<void>;
    };
    invalidateSnapshot(): Awaitable<void>;
    isPlanEditConflict(error: unknown): boolean;
    demo: Pick<BotWorker, 'allowed' | 'cancelStart' | 'handle' | 'profile'>;
    sessions: ReturnType<typeof dashboardSessions>;
    snapshot(after?: number, fresh?: boolean): Promise<Snapshot>;
    monitor: RuntimeMethods<Pick<ReturnType<typeof createDashboardMonitor>, 'read'>>;
    managedWorkers(): RuntimeMethods<Pick<BotWorker, 'monitorTimeline'>>[];
    inventory(profile: ManagedProfile): Promise<object>;
    equipment(profile: ManagedProfile): Promise<object>;
    inventoryController(profile: ManagedProfile): Promise<((command: InventoryCommand) => Promise<Response>) | undefined>;
    parseInventoryCommand: typeof parseInventoryCommand;
    recordStats: ((bot: string) => Awaitable<Pick<ReturnType<ReturnType<typeof dashboardFleetStats>>, 'bank'> &
        Partial<Pick<ReturnType<ReturnType<typeof dashboardFleetStats>>, 'skills' | 'journal'>>>) &
        RuntimeMethods<Pick<ReturnType<typeof dashboardFleetStats>, 'bankOverview'>>;
    botDiagnostics(name: string): Promise<unknown>;
    diagnostics: RuntimeMethods<Pick<ReturnType<typeof dashboardDiagnostics>, 'read'>>;
    dashboardQuestPoints: typeof dashboardQuestPoints;
    handlePrimaryActivity(request: Request, session?: string): Promise<Response>;
    handleBotActivity(request: Request, name: string, session?: string): Promise<Response>;
};

async function handleRuntimeGroups(request: Request, bot: string | null, session: string | undefined,
    { demo, botProfile, runtimeGroups, invalidateSnapshot }: DashboardWorkerApiRuntime) {
    const headers = { 'Cache-Control': 'no-store', ...(session ? { 'Set-Cookie': session } : {}) };
    const reply = (value: object, status = 200) => Response.json(value, { status, headers });
    if (!session && !await demo.allowed(request)) return reply({ error: 'Sign in to manage runtime groups.' }, 401);
    if (!runtimeGroups) return reply({ error: 'Restart the Fleet Desk worker from Updates to enable runtime groups.' }, 503);
    if (request.method !== 'GET' && request.method !== 'POST') {
        return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, POST' } });
    }
    const profile = bot && await botProfile(bot);
    if (!profile) return reply({ error: 'Bot profile not found.' }, 404);
    const { store } = runtimeGroups;
    const relaunch = runtimeGroups.relaunch;
    const canSelectRustLite = store.supportsRustLite === true;
    const canApplyAssignment = typeof relaunch === 'function';
    let state = await runtimeGroups.state(profile);
    const canConfigureGroups = !!(runtimeGroups.members && runtimeGroups.relaunch &&
        store.listConfigured && store.createWithMembers && store.editWithMembers);
    const members = canConfigureGroups ? await runtimeGroups.members!() : [];
    let created: RuntimeGroup | undefined;
    let edited: RuntimeGroup | undefined;
    let relaunches: RuntimeRelaunchResult[] | undefined;
    if (request.method === 'POST') {
        if (request.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
            return reply({ error: 'Send the runtime group command as JSON.' }, 415);
        }
        const body = await request.json().catch(() => null);
        if (body?.action === 'create' || body?.action === 'edit') {
            if (body.backend !== undefined && body.backend !== 'bun' && body.backend !== 'rust') {
                return reply({ error: 'Choose Bun or Rust as the Lite client.' }, 400);
            }
            if (body.backend === 'rust' && !canSelectRustLite) {
                return reply({ error: 'Restart the Fleet Desk worker from Updates to enable Rust Lite groups.' }, 503);
            }
        }
        const mode = body?.relaunch === undefined ? 'safe' : body.relaunch;
        if (['assign', 'edit', 'create'].includes(body?.action) && mode !== 'safe' && mode !== 'immediate') {
            return reply({ error: 'Choose a supported relaunch mode.' }, 400);
        }
        async function schedule(member: ManagedProfile, group: RuntimeGroup | null): Promise<RuntimeRelaunchResult> {
            try {
                return await relaunch!(member, group, mode);
            } catch (error) {
                return { bot: member.name, status: 'failed', message: error instanceof Error ? error.message : 'Could not schedule the relaunch.' };
            }
        }
        if (body?.action === 'offline') {
            try {
                await runtimeGroups.offline(profile);
                state = { online: false, activeGroupId: null };
            }
            catch (error) { return reply({ error: error instanceof Error ? error.message : 'Could not take this bot offline.' }, 409); }
        } else if (body?.action === 'edit' || (body?.action === 'create' && ('bots' in body || 'relaunch' in body))) {
            if (!canConfigureGroups) return reply({ error: 'Restart the Fleet Desk worker to configure group members and relaunch tasks.' }, 503);
            if (!Array.isArray(body.bots)) {
                return reply({ error: 'Select the bots for this group.' }, 400);
            }
            const roster = new Map(members.map(member => [member.name.toLowerCase(), member]));
            const names = new Set<string>();
            for (const input of body.bots) {
                const name = typeof input === 'string' && roster.get(input.toLowerCase())?.name;
                if (!name || names.has(name)) return reply({ error: 'Choose each bot once from the current roster.' }, 400);
                names.add(name);
            }
            let affected: { bot: string; group: RuntimeGroup | null }[];
            try {
                if (body.action === 'create') {
                    const group = await store.createWithMembers!(body.name, body.mode, [...names], body.backend);
                    created = group;
                    affected = [...names].map(bot => ({ bot, group }));
                } else {
                    const result = await store.editWithMembers!(body.groupId, body.expectedRevision, body.name, body.mode, [...names], body.backend);
                    edited = result.group;
                    affected = result.affected;
                    await runtimeGroups.refreshGroup?.(edited);
                }
            } catch (error) {
                return reply({ error: error instanceof Error ? error.message : 'Could not save the group.' },
                    error instanceof Error && error.name === 'RuntimeGroupConflict' ? 409 : 400);
            }
            // All assignments commit together. Each running bot then schedules its own handoff.
            relaunches = await Promise.all(affected.map(({ bot, group }): RuntimeRelaunchResult | Promise<RuntimeRelaunchResult> => {
                const member = roster.get(bot.toLowerCase());
                return member ? schedule(member, group) : { bot, status: 'assigned', message: 'No managed bot to relaunch.' };
            }));
        } else {
            try {
                if (body?.action === 'create') created = await store.create(body.name, body.mode, body.backend);
                else if (body?.action === 'assign') {
                    if (!canApplyAssignment && body.relaunch !== undefined) {
                        return reply({ error: 'Restart the Fleet Desk worker to switch a running bot to its assigned group.' }, 503);
                    }
                    await store.assign(profile.name, body.groupId);
                    if (canApplyAssignment) relaunches = [await schedule(profile, await store.assignment(profile.name))];
                }
                else return reply({ error: 'Unknown runtime group command.' }, 400);
            } catch (error) {
                return reply({ error: error instanceof Error ? error.message : 'Invalid runtime group.' }, 400);
            }
        }
        await invalidateSnapshot();
    }
    const assignment = await store.assignment(profile.name);
    const groupId = assignment?.id ?? null;
    const desiredTaskGroupId = assignment?.mode === 'client-and-task' ? groupId : null;
    const pending = state.online && (state.activeGroupId !== groupId || (state.activeBackend ?? 'bun') !== (assignment?.backend ?? 'bun') ||
        (state.activeTaskGroupId !== undefined && state.activeTaskGroupId !== desiredTaskGroupId));
    return reply({ groups: await (canConfigureGroups ? store.listConfigured!() : store.list()), groupId, ...state, pending,
        members: members.map(({ name }) => ({ name })), canConfigureGroups, canApplyAssignment, canSelectRustLite, created, edited, relaunches }, created ? 201 : 200);
}

// The catalog is immutable within the worker and depends only on supported
// features. Routines and capability flags remain live on every batch.
const catalogs = new Map<string, typeof planCatalog>();
const catalogVersions = new WeakMap<object,string>();
function catalogReadingVersion(catalog:unknown) {
    if (!catalog || typeof catalog !== 'object') return readingVersion(catalog);
    let version = catalogVersions.get(catalog);
    if (!version) { version = readingVersion(catalog); catalogVersions.set(catalog,version); }
    return version;
}
async function planReadingMetadata({plans, botRoster}: Pick<DashboardWorkerApiRuntime,'plans'|'botRoster'>) {
    const [routines, finishVersion, routineLinks] = await Promise.all([
        plans.listRoutines?.(), plans.finishRulesVersion?.(), plans.routineLinks?.(),
    ]);
    const sharedFinish = finishVersion === finishContract.version;
    const canFinishOnEssenceExhausted = plans.supportsFinishOnEssenceExhausted === true;
    const key = JSON.stringify([!!routines, sharedFinish, canFinishOnEssenceExhausted]);
    let catalog = catalogs.get(key);
    if (!catalog) {
        catalog = planCatalog.map(entry => ({ ...entry,
            options: entry.options?.filter(option => (canFinishOnEssenceExhausted || option.id !== 'finishOnEssenceExhausted') &&
                (sharedFinish || option.id !== 'meleeStyle' && option.id !== 'allowedRangedAmmo')),
            finishModes: routines ? entry.finishModes : entry.finishModes.filter(mode => mode !== 'shark-stock-low'),
        }));
        catalogs.set(key,catalog);
    }
    return { catalog, skills:trainingSkills, routines, routineLinks,
        finishContract:sharedFinish ? finishContract : undefined,
        canRemoveCompleted:plans.supportsCompletedRemoval === true, canRegisterExisting:typeof botRoster.register === 'function',
        canFinishOnEssenceExhausted, canClearPlan:typeof plans.clear === 'function' };
}

async function accountPlanReading(name:string, {plans,controlMode}:Pick<DashboardWorkerApiRuntime,'plans'|'controlMode'>,
    observed?: Awaited<ReturnType<DashboardWorkerApiRuntime['recordStats']>>) {
    const [plan, mode] = await Promise.all([plans.get(name), controlMode?.current(name)]);
    const bank = observed?.bank;
    return {plan, progression:plan && controllerProgression(plan.steps,observed?.skills ?? undefined,bank?.items),
        sharkBank:bank?.items ? {count:bank.items.find(item => item.id === 385)?.count ?? 0,at:bank.at} : undefined,
        observed:observed && {levels:observed.skills?.levels, quests:observed.journal?.progress,
            experience:observed.skills?.experience, carried:observed.skills?.carried, at:observed.skills?.at},
        manualControl:mode ? mode !== 'managed' : undefined, controlMode:mode ?? undefined};
}

function withReadingSprites<T extends object|null>(value:T):T {
    if (!value || !('items' in value) || !Array.isArray(value.items)) return value;
    return {...value,items:value.items.map(item => ({...item,
        spriteUrl:Number.isInteger(item.id) && item.id >= 0 && item.id <= 999999
            ? 'https://rs-sdk.maxbittker.com/sprite/item/' + item.id + '.png' : null}))};
}

// Plan views need counts for their declared targets. Keep full bank
// contents only for the supply route planner and the item workspace.
const bankTargets = new Map(planCatalog.map(meta => [meta.id,meta.bankStockIds ?? []]));
function planBank(bank:BankSnapshot|null, plan:Awaited<ReturnType<DashboardWorkerApiRuntime['plans']['get']>>|null|undefined, supplies:boolean) {
    if (!bank?.items || supplies) return bank;
    const ids = new Set((Object.keys(supplyFinishRules) as SupplyFinishType[]).flatMap(supplyFinishItems));
    for (const step of plan?.steps ?? []) for (const id of bankTargets.get(step.task) ?? []) ids.add(id);
    return {...bank,items:bank.items.filter(item => ids.has(item.id))};
}

async function handleFleetReadings(request:Request, session:string|undefined, runtime:DashboardWorkerApiRuntime) {
    const headers = {'Cache-Control':'no-store', ...(session ? {'Set-Cookie':session} : {})};
    const reply = (data:object,status=200) => Response.json(data,{status,headers});
    if (request.method !== 'GET') return reply({error:'Read-only fleet snapshots.'},405);
    if (!session) return reply({error:'Sign in to read fleet snapshots.'},401);
    const query = new URL(request.url).searchParams;
    const scope = query.get('scope');
    if (scope !== 'plans' && scope !== 'items') return reply({error:'Choose plans or items.'},400);
    const names = [...new Set(query.getAll('bot'))];
    let known:Record<string,string>;
    try {
        known = JSON.parse(query.get('known') || '{}');
        if (!known || Array.isArray(known) || typeof known !== 'object') throw Error();
    } catch { return reply({error:'Invalid reading versions.'},400); }
    const {recordStats,inventory,equipment,botProfile} = runtime;
    const metadataRead = scope === 'plans' ? planReadingMetadata(runtime) :
        handleCommand(new Request('http://fleet-supervisor/bots/activity?view=command&itemMetadata=1'),null,session,runtime)
            .then(async response => { if (!response.ok) throw Error('Item capabilities unavailable.'); return response.json(); });
    const batchRead = readingBatch(names,known,async name => {
        const profile = await botProfile(name);
        if (!profile) return null;
        const stats = await Promise.resolve().then(() => recordStats(profile.name)).catch(() => undefined);
        const reading = scope === 'plans' ? await accountPlanReading(profile.name,runtime,stats) : undefined;
        const supplies = scope === 'items' || (needsSupplies(reading?.plan?.steps[reading.plan.index]) && !reading?.plan?.work?.inserted);
        const [pack,gear] = supplies ? await Promise.all([
            inventory(profile).catch(() => null), equipment(profile).catch(() => null),
        ]) : [null,null];
        return {data:reading, bank:scope === 'items' ? withReadingSprites(stats?.bank ?? null) : planBank(stats?.bank ?? null,reading?.plan ?? null,supplies),
            pack:withReadingSprites(pack),gear:withReadingSprites(gear)};
    });
    const [metadata,batch] = await Promise.all([metadataRead,batchRead]);
    const {catalog:availableCatalog,...shared} = metadata;
    const catalog = availableCatalog ?? null;
    const catalogVersion = catalogReadingVersion(catalog);
    const sharedVersion = readingVersion(shared);
    return reply({...batch,catalogVersion,sharedVersion,
        ...(query.get('catalog') !== catalogVersion && {catalog}),
        ...(query.get('shared') !== sharedVersion && {shared})});
}

async function handlePlan(request: Request, name: string | null, session: string | undefined,
    { demo, botProfile, botRoster, plans, invalidateSnapshot, isPlanEditConflict, updateSource, runtimeGroups, controlMode,
        commands, recordStats }: DashboardWorkerApiRuntime) {
    const headers = { 'Cache-Control': 'no-store', ...(session ? { 'Set-Cookie': session } : {}) };
    const reply = (body: object, status = 200) => Response.json(body, { status, headers });
    const canRemoveCompleted = plans.supportsCompletedRemoval === true;
    const canFinishOnEssenceExhausted = plans.supportsFinishOnEssenceExhausted === true;
    if (!session && !await demo.allowed(request)) return reply({ error: 'Sign in to manage activity plans.' }, 401);
    if (request.method === 'GET') {
        const profile = name === null ? null : await botProfile(name);
        if (name !== null && !profile) return reply({ error: 'Bot profile not found.' }, 404);
        const shared = await planReadingMetadata({plans, botRoster});
        const observed = profile && await Promise.resolve().then(() => recordStats?.(profile.name)).catch(() => undefined);
        const reading = profile ? await accountPlanReading(profile.name, {plans, controlMode}, observed || undefined) : {plan:null};
        return reply({ ...shared, ...reading, runtimeGroups: name === null ? await runtimeGroups?.store.list() : undefined });
    }
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, POST' } });
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return reply({ error: 'Invalid activity plan.' }, 400);
    let routineLink: RoutineLink | undefined;
    if (body.routine !== undefined || body.expectedRoutineRevision !== undefined) {
        if (!await plans.routineLinks?.()) return reply({ error: 'Restart the Fleet Desk runtime to link activity routines.' }, 503);
        if (body.routine !== undefined) {
            const { name, revision } = body.routine ?? {};
            if (typeof name !== 'string' || !name.trim() || name.length > 64 || typeof revision !== 'string' || !revision ||
                !['create', 'start', 'update'].includes(body.action) || body.reviewedStep !== undefined ||
                body.removedCompletedIndexes !== undefined) {
                return reply({ error: 'Choose a saved routine to apply.' }, 400);
            }
            routineLink = { name, revision };
        }
        if (body.expectedRoutineRevision !== undefined && body.expectedRoutineRevision !== null &&
            (typeof body.expectedRoutineRevision !== 'string' || !body.expectedRoutineRevision)) {
            return reply({ error: 'Reload the saved routine before updating it.' }, 400);
        }
    }
    if (Array.isArray(body.steps) && body.steps.some((step: Partial<Step> | null) => step?.finish?.version !== undefined ||
        step?.finish?.anyOf !== undefined || step?.options?.meleeStyle !== undefined || step?.options?.allowedRangedAmmo !== undefined) &&
        await plans.finishRulesVersion?.() !== finishContract.version) {
        return reply({ error: 'Restart the Fleet Desk runtime to enable the shared finish rules.' }, 503);
    }
    if (!canFinishOnEssenceExhausted && Array.isArray(body.steps) &&
        body.steps.some((step: Partial<Step> | null) => step?.options?.finishOnEssenceExhausted === true)) {
        return reply({ error: 'Restart the Fleet Desk worker from Updates to enable finishing on essence exhaustion.' }, 503);
    }
    if ((body.action === 'save-routine' || body.repeat != null || Array.isArray(body.steps) &&
        body.steps.some((step: Partial<Step> | null) => step?.finish?.type === 'shark-stock-low')) && !await plans.listRoutines?.()) {
        return reply({ error: 'Restart the Fleet Desk runtime to use activity routines or finish on low shark stock.' }, 503);
    }
    if (body.action === 'save-routine') {
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        if (!plans.saveRoutine) return reply({ error: 'Saving routines is unavailable on this worker.' }, 503);
        if (!name || name.length > 64) return reply({ error: 'Use a routine name between 1 and 64 characters.' }, 400);
        try {
            const steps = parseSteps(body.steps);
            const repeat = parsePlanRepeat(body.repeat, steps);
            const routine = await plans.saveRoutine({ name, steps, repeat }, body.expectedRoutineRevision);
            await invalidateSnapshot();
            return reply({ routine, routines: await plans.listRoutines?.() });
        } catch (error) {
            return reply({ error: error instanceof Error ? error.message : 'Could not save the routine.' }, isPlanEditConflict(error) ? 409 : 400);
        }
    }
    if (name === null) {
        const registering = body.action === 'register';
        if (!registering && body.action !== 'create') return reply({ error: 'Choose a bot to manage.' }, 400);
        if (registering && !session) return reply({ error: 'Sign in to Fleet Desk to register an existing bot.' }, 401);
        if (registering && !botRoster.register) {
            return reply({ error: 'Restart the Fleet Desk worker from Updates to enable registration.' }, 503);
        }
        const groupId = body.groupId ?? null;
        if (groupId !== null) {
            if (!runtimeGroups) return reply({ code: 'runtime-group-unavailable', error: 'This worker does not support runtime groups.' }, 503);
            if (typeof groupId !== 'string' || !(await runtimeGroups.store.list()).some(group => group.id === groupId)) {
                return reply({ code: 'runtime-group-unavailable', error: 'Choose an available runtime group.' }, 400);
            }
        }
        const requested = typeof body.name === 'string' ? body.name.trim() : '';
        if (!registering && body.name !== undefined && (typeof body.name !== 'string' || (requested && !hostedBotName.test(requested)))) {
            return reply({ error: 'Use up to 12 letters, digits, or spaces, or leave the name blank.' }, 400);
        }
        const spacedName = requested.includes(' ');
        if (spacedName && !botRoster.register) {
            return reply({ error: 'Restart the Fleet Desk worker from Updates to create a bot with spaces in its name.' }, 503);
        }
        let profile: ManagedProfile | undefined;
        let placementSaved = false;
        try {
            const steps = registering ? undefined : routineLink ? [] : parseSteps(body.steps);
            const repeat = steps && !routineLink ? parsePlanRepeat(body.repeat, steps) : undefined;
            if (routineLink) {
                const { name, revision } = routineLink;
                if (!(await plans.listRoutines?.())?.some(routine => routine.name === name && routine.revision === revision)) {
                    return reply({ error: 'This routine changed. Reload it before applying it.' }, 409);
                }
            }
            const reservedName = (await demo.profile())?.name;
            if (registering) profile = await botRoster.register!(body.name, body.password, reservedName);
            // The live worker already saves spaced names through registration.
            else if (spacedName) profile = await botRoster.register!(requested, randomBytes(6).toString('hex'), reservedName);
            else profile = await botRoster.create(body.name, reservedName);

            // Persist placement before the first plan can acquire a client, including its tutorial step.
            await runtimeGroups?.store.assign(profile.name, groupId);
            placementSaved = true;
            const plan = steps && await plans.start(profile.name, steps, repeat, routineLink);
            await invalidateSnapshot();
            return registering ? reply({ bot: profile.name }, 201) : reply({ bot: profile.name, plan, canRemoveCompleted }, 202);
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Could not complete the request.';
            if (profile) {
                await invalidateSnapshot();
                const recovery = placementSaved ? 'Open its activity plan to start it.' : 'Open Runtime group on its card to assign it.';
                return reply({ bot: profile.name, profileCreated: true,
                    error: `${profile.name} was added to the fleet. ${message} ${recovery}` }, 409);
            }
            return reply({ error: message }, 400);
        }
    }
    const profile = await botProfile(name);
    if (!profile) return reply({ error: 'Bot profile not found.' }, 404);
    if (await commands?.busy(profile.name)) return reply({ error: 'A temporary command is active.' }, 409);
    try {
        let plan;
        const mode = await controlMode?.current(profile.name) ?? 'managed';
        if ((body.action === 'start' || body.action === 'resume') && mode !== 'managed') {
            return reply({ error: `Turn off ${mode === 'agent' ? 'Agent' : 'Manual'} control on the bot card before starting a plan.` }, 409);
        }
        if (body.action === 'pause') plan = await plans.pause(profile.name);
        else if (body.action === 'resume') plan = await plans.resume(profile.name);
        else if (body.action === 'start') {
            const steps = routineLink ? [] : parseSteps(body.steps);
            plan = await plans.start(profile.name, steps, routineLink ? undefined : parsePlanRepeat(body.repeat, steps), routineLink);
        }
        else if (body.action === 'clear') {
            if (!plans.clear) return reply({ error: 'Restart the Fleet Desk worker from Updates to clear plans.' }, 503);
            if (typeof body.expectedRevision !== 'string' || !body.expectedRevision) {
                return reply({ error: 'Reload the current plan before clearing it.' }, 400);
            }
            plan = await plans.clear(profile.name, body.expectedRevision);
        } else if (body.action === 'update') {
            if (typeof body.expectedRevision !== 'string' || !body.expectedRevision) {
                return reply({ error: 'Reload the current plan before saving changes.' }, 400);
            }
            const saved = await plans.get(profile.name);
            if (!saved || saved.revision !== body.expectedRevision) {
                return reply({ error: 'The saved plan changed. Reload it before saving your edits.' }, 409);
            }
            if (routineLink) {
                plan = await plans.update(profile.name, [], saved.revision, undefined, undefined, routineLink);
            } else if (body.reviewedStep !== undefined) {
                if (body.removedCompletedIndexes !== undefined) {
                    return reply({ error: 'Save the reviewed settings before removing completed activities.' }, 400);
                }
                const index = body.reviewedStep;
                if (!Number.isSafeInteger(index) || index < saved.index || index >= saved.steps.length) {
                    return reply({ error: 'Choose an unfinished step to review.' }, 400);
                }
                const release = await updateSource?.load();
                if (body.reviewedRevision && release?.revision !== body.reviewedRevision) {
                    return reply({ error: 'The release changed. Reopen activity updates before reviewing this step.' }, 409);
                }
                const reviewed = parseSteps([body.steps?.[index]])[0]!;
                const steps = saved.steps.map((step, i) => i === index ? reviewed : step);
                checkPlanOrder(steps);
                parsePlanRepeat(saved.repeat, steps);
                const active = (await plans.activeUpdate(profile.name)).running;
                if (active && index === saved.index && saved.status === 'running') {
                    if (!release) return reply({ error: 'Activity updates are unavailable on this worker.' }, 503);
                    await plans.requestUpdate(profile.name, index, saved.revision, active.runId, release, 'safe', reviewed);
                    return reply({ bot: profile.name, plan: saved, canRemoveCompleted, awaitingCheckpoint: true }, 202);
                }
                plan = await plans.update(profile.name, steps, saved.revision);
            } else {
                const removed = body.removedCompletedIndexes === undefined ? [] : body.removedCompletedIndexes;
                if (!Array.isArray(removed) || removed.length > saved.index) {
                    return reply({ error: 'Choose completed activities to remove from this plan.' }, 400);
                }
                if (removed.length && !canRemoveCompleted) {
                    return reply({ error: 'Restart the Fleet Desk worker to enable completed activity removal.' }, 503);
                }
                const indexes = new Set(removed);
                const retained = saved.steps.filter((_, index) => !indexes.has(index));
                const allowEmpty = saved.status === 'complete' && removed.length > 0;
                const steps = editSteps(body.steps, retained, allowEmpty);
                const repeat = body.repeat === undefined ? undefined : parsePlanRepeat(body.repeat, steps) ?? null;
                plan = await plans.update(profile.name, steps, saved.revision, removed, repeat);
            }
        } else if (body.action === 'queue-mining') plan = await plans.queueMining(profile.name, parseSteps([body.step])[0]!);
        else return reply({ error: 'Choose start, update, pause, resume, clear, or queue mining.' }, 400);
        await invalidateSnapshot();
        return reply({ bot: profile.name, plan, canRemoveCompleted }, ['pause', 'update', 'clear'].includes(body.action) ? 200 : 202);
    } catch (error) {
        return reply({ error: error instanceof Error ? error.message : 'Could not update the plan.' },
            isPlanEditConflict(error) ? 409 : 400);
    }
}

async function handleControlMode(request: Request, bot: string | null, session: string | undefined, view: string,
    { demo, botProfile, controlMode, isPlanEditConflict }: DashboardWorkerApiRuntime) {
    const headers = { 'Cache-Control': 'no-store', ...(session ? { 'Set-Cookie': session } : {}) };
    const reply = (body: object, status = 200) => Response.json(body, { status, headers });
    if (!session && !await demo.allowed(request)) return reply({ error: 'Sign in to manage bot control.' }, 401);
    if (request.method !== 'GET' && request.method !== 'POST') {
        return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, POST' } });
    }
    if (!controlMode) return reply({ error: 'Restart the Fleet Desk worker from Updates to use bot control.' }, 503);
    try {
        const profile = bot && await botProfile(bot);
        if (!profile) return reply({ error: 'Bot profile not found.' }, 404);
        if (view === 'agent-activity') {
            const response = await controlMode.activity(request, profile, session);
            if (session) response.headers.set('Set-Cookie', session);
            return response;
        }
        const legacy = view === 'manual-control';
        if (request.method === 'POST') {
            if (request.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
                return reply({ error: 'Send the control mode setting as JSON.' }, 415);
            }
            const body = await request.json().catch(() => null);
            if (legacy) {
                if (typeof body?.enabled !== 'boolean') return reply({ error: 'Choose whether to enable Manual control.' }, 400);
                const current = await controlMode.current(profile.name);
                if (current === 'agent') return reply({ error: 'Change Agent control on the bot card.' }, 409);
                await controlMode.set(profile, body.enabled ? 'manual' : 'managed', current);
            } else {
                if (!isControlMode(body?.mode) || !isControlMode(body?.expectedMode)) {
                    return reply({ error: 'Send a valid control mode and expected current mode.' }, 400);
                }
                await controlMode.set(profile, body.mode, body.expectedMode);
            }
        }
        const mode = await controlMode.current(profile.name);
        return reply({ bot: profile.name, manualControl: mode !== 'managed', ...(!legacy && { controlMode: mode }) });
    } catch (error) {
        return isPlanEditConflict(error) && error instanceof Error ? reply({ error: error.message }, 409)
            : reply({ error: error instanceof Error && view === 'agent-activity' ? error.message : 'Bot control is temporarily unavailable.' }, 503);
    }
}

function checkPlanOrder(steps: Step[]) {
    if (steps.some((step, index) => step.finish.type === 'forever' && index !== steps.length - 1)) {
        throw new Error('An indefinite grind must be the final activity.');
    }
}

async function handleCommand(request: Request, bot: string | null, session: string | undefined,
    { demo, botProfile, commands }: DashboardWorkerApiRuntime) {
    const headers = { 'Cache-Control': 'no-store', ...(session ? { 'Set-Cookie': session } : {}) };
    const reply = (body: object, status = 200) => Response.json(body, { status, headers });
    if (request.method !== 'GET' && request.method !== 'POST') {
        return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, POST' } });
    }
    if (!session && !await demo.allowed(request)) return reply({ error: 'Sign in to send temporary commands.' }, 401);
    if (!commands) return reply({ error: 'Restart the Fleet Desk worker from Updates to enable temporary commands.' }, 503);
    const capabilities = { canRunNow: !!commands.runNow, canEditCommand: !!commands.editStep, canStopCommand: !!commands.stop,
        canUseDailyCommands: await commands.supportsDailyCommands?.() === true,
        canTravel: commands.supportsTravel === true, canQueueAtBank: !!commands.queueAtBank,
        maxCommandSteps: commands.queueSequence ? maxCommandSteps : 0 };
    if (request.method === 'GET' && new URL(request.url).searchParams.has('itemMetadata')) {
        if (!session) return reply({ error: 'Sign in to manage items.' }, 401);
        const enabled = await commands.supportsItemCommands?.() === true;
        return reply({ ...capabilities, canUseItemCommands: enabled, canRunCollectionNow: !!commands.submitCollectionNow && await commands.supportsImmediateCollection?.() === true, catalog: enabled ? await commands.itemMetadata?.() : null });
    }
    if (request.method === 'GET' && bot === null) {
        return commands.list ? reply({ commands: await commands.list(), ...capabilities })
            : reply({ error: 'Restart the Fleet Desk worker from Updates to monitor commands.' }, 503);
    }
    const profile = bot && await botProfile(bot);
    if (!profile) return reply({ error: 'Bot profile not found.' }, 404);
    if (request.method === 'GET') return reply({ command: await commands.latest(profile.name), ...capabilities });
    if (request.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
        return reply({ error: 'Send the temporary command as JSON.' }, 415);
    }
    const body = await request.json().catch(() => null);
    const entries = ['sequence', 'collect-now'].includes(body?.action) && Array.isArray(body.steps) ? body.steps :
        [body?.action === 'edit-command-step' ? body.command : body];
    if (entries.some((entry: any) => entry?.transfer !== undefined)) {
        const catalog = session && await commands.itemMetadata?.();
        if (!catalog || !catalog.transfers) {
            return reply({ error: 'Sign in and update the bot runtime before using Transfers.' }, 503);
        }
        if (!catalog.deliveryRules && entries.some((entry: any) =>
            entry?.transfer?.destination === 'here' && (entry.transfer.reserve !== undefined || entry.transfer.target !== undefined))) {
            return reply({ error: 'Update the bot runtime before using delivery with reserves or targets.' }, 503);
        }
        if (!catalog.deliverHere && entries.some((entry: any) => entry?.transfer?.destination === 'here')) {
            return reply({ error: 'Update the bot runtime before using Deliver to.' }, 503);
        }
    }
    if (entries.some((entry: any) => ['equip', 'unequip', 'drop', 'eat', 'visit-bank'].includes(entry?.action)) &&
        (!session || !await commands.supportsItemCommands?.())) {
        return reply({ error: 'Sign in and update the bot runtime before using item commands.' }, 503);
    }
    if (!capabilities.canUseDailyCommands && entries.some((entry: any) => entry?.bankTransfer || entry?.coalPlanRevision)) {
        return reply({ error: 'Update the bot runtime before using bank transfers or arrival activities.' }, 503);
    }
    if (body?.action === 'edit-command-step' || body?.action === 'stop-command') {
        if (typeof body.commandId !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(body.commandId)) {
            return reply({ error: 'Choose an issued command.' }, 400);
        }
        try {
            if (body.action === 'stop-command') {
                if (!commands.stop) return reply({ error: 'Stopping commands is unavailable on this supervisor.' }, 503);
                return reply({ command: await commands.stop(profile.name, body.commandId) }, 202);
            }
            if (!commands.editStep) return reply({ error: 'Editing commands is unavailable on this supervisor.' }, 503);
            const command = parseFleetCommand(body.command);
            // The active or deferred queue checks the position against its actual steps.
            if (!command || !Number.isSafeInteger(body.position) || body.position < 1 ||
                (body.revision !== undefined && typeof body.revision !== 'string')) {
                return reply({ error: 'Check the action settings.' }, 400);
            }
            return reply({ command: await commands.editStep(profile.name, body.commandId, body.position, command, body.revision) });
        } catch (error) {
            return reply({ error: error instanceof Error ? error.message : 'The command could not be updated.' }, 409);
        }
    }
    if (body?.action === 'collect-now') {
        if (!session || !commands.submitCollectionNow || !await commands.supportsImmediateCollection?.()) {
            return reply({ error: 'Sign in and update the bot runtime before running a collection now.' }, 503);
        }
        if (!Array.isArray(body.steps) || !body.steps.length || !fitsCommandLimit(body.steps, maxCommandSteps)) {
            return reply({ error: 'Choose one or more distinct workers for a single collection.' }, 400);
        }
        const steps: CommandStep[] = [];
        for (const entry of body.steps) {
            const command = parseFleetCommand(entry);
            if (!command || command.action !== 'trade' || entry.queueAtBank ||
                command.partner.toLowerCase() === profile.name.toLowerCase() || !await botProfile(command.partner)) {
                return reply({ error: 'Choose eligible managed collection workers.' }, 400);
            }
            steps.push({ command });
        }
        if (!collectionDelivery(steps)) return reply({ error: 'Run now requires a single delivery collection with distinct workers.' }, 400);
        try { return reply({ command: await commands.submitCollectionNow(profile.name, steps as [CommandStep, ...CommandStep[]]) }, 202); }
        catch (error) { return reply({ error: error instanceof Error ? error.message : 'Could not start the collection.' }, 409); }
    }
    if (body?.action === 'sequence') {
        if (!commands.queueSequence) return reply({ error: 'Action sequences are unavailable on this supervisor.' }, 503);
        if (!Array.isArray(body.steps) || body.steps.length < 2 || !fitsCommandLimit(body.steps, maxCommandSteps)) {
            return reply({ error: `Choose 2 to ${maxCommandSteps} actions or a single collection.` }, 400);
        }
        const steps: CommandStep[] = [];
        for (const entry of body.steps) {
            const command = parseFleetCommand(entry);
            if (!command || (entry.queueAtBank === true && !isBankCommand(command))) {
                return reply({ error: `Check the settings for action ${steps.length + 1}.` }, 400);
            }
            if (command.action === 'trade' && (command.partner.toLowerCase() === profile.name.toLowerCase() || (!command.manualRecipient && !await botProfile(command.partner)))) {
                return reply({ error: `Choose a different eligible player for action ${steps.length + 1}.` }, 400);
            }
            steps.push({ command, ...(entry.queueAtBank === true && { waitForBank: true }) });
        }
        try { return reply({ command: await commands.queueSequence(profile.name, steps) }, 202); }
        catch (error) { return reply({ error: error instanceof Error ? error.message : 'Could not queue the sequence.' }, 409); }
    }
    if (body?.action === 'cancel-queued') {
        if (!commands.cancelQueued || typeof body.commandId !== 'string') return reply({ error: 'Choose a queued command.' }, 400);
        try { return reply({ command: await commands.cancelQueued(profile.name, body.commandId) }); }
        catch (error) { return reply({ error: error instanceof Error ? error.message : 'Could not cancel the command.' }, 409); }
    }
    if (body?.action === 'run-now') {
        if (!commands.runNow) return reply({ error: 'Restart the Fleet Desk worker from Updates to run commands immediately.' }, 503);
        if (typeof body.commandId !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(body.commandId)) {
            return reply({ error: 'Choose a waiting temporary command.' }, 400);
        }
        try { return reply({ command: await commands.runNow(profile.name, body.commandId) }, 202); }
        catch (error) { return reply({ error: error instanceof Error ? error.message : 'The command could not be interrupted.' }, 409); }
    }
    const command = parseFleetCommand(body);
    if (!command) return reply({ error: body?.action === 'travel' ? 'Enter valid whole-number X and Y coordinates or choose a bank preset.'
        : 'Choose a command and enter valid item quantities.' }, 400);
    if (command.action === 'travel' && !capabilities.canTravel) {
        return reply({ error: 'Restart the Fleet Desk worker from Updates to enable travel commands.' }, 503);
    }
    try {
        if (body.queueAtBank === true) {
            if (!isBankCommand(command)) return reply({ error: 'Only deposits and withdrawals can wait for a bank.' }, 400);
            if (!commands.queueAtBank) return reply({ error: 'Queued bank actions are unavailable on this supervisor.' }, 503);
            return reply({ command: await commands.queueAtBank(profile.name, command) }, 202);
        }
        return reply({ command: await commands.submit(profile, command) }, 202);
    }
    catch (error) { return reply({ error: error instanceof Error ? error.message : 'The command could not be queued.' }, 409); }
}

function editSteps(value: unknown, saved: Step[], allowEmpty = false) {
    if (!Array.isArray(value) || (!allowEmpty && !value.length) || value.length > 12) throw new Error('Add between 1 and 12 activities.');
    const existing = new Map(saved.map(step => [JSON.stringify(step), step]));
    const result = value.map((entry, index) => {
        const unchanged = existing.get(JSON.stringify(entry));
        if (unchanged) return unchanged;
        const before = saved[index];
        if (before && entry?.task === before.task && checkStepCompatibility(before).status === 'review') {
            throw new Error('Open Activity updates to review the changed settings for this step.');
        }
        return parseSteps([entry])[0]!;
    });
    checkPlanOrder(result);
    return result;
}

export async function handleWorkerRequest(request: Request, runtime: DashboardWorkerApiRuntime) {
    const { botProfile, demo, sessions, snapshot, monitor, managedWorkers, inventory, inventoryController, equipment,
        botDiagnostics, diagnostics, dashboardQuestPoints, recordStats, parseInventoryCommand,
        handlePrimaryActivity, handleBotActivity } = runtime;
    const { pathname, searchParams } = new URL(request.url);
    if (pathname === '/internal/fleet-snapshot' && request.method === 'GET') {
        const requestedAfter = searchParams.get('after');
        const after = requestedAfter && /^\d{13}$/.test(requestedAfter) ? Number(requestedAfter) : undefined;
        return Response.json(await snapshot(after, searchParams.get('fresh') === '1'));
    }
    if (pathname === '/internal/travel-state' && request.method === 'GET') {
        // The web service authenticates the picker. Keep item and journal
        // data on the private socket, and never take control of the client.
        const name = searchParams.get('bot');
        const profile = name && await botProfile(name);
        if (!profile) return Response.json({ error: 'Bot profile not found.' }, { status: 404 });
        const report = await botDiagnostics(profile.name) as {
            reading?: { game?: { availability: string; player?: { x: number; z: number; plane: number; spellbook?: PlayerState['spellbook'] } } };
        } | null;
        const game = report?.reading?.game;
        const player = game?.availability === 'live' && game.player;
        if (!player || ![player.x, player.z, player.plane].every(Number.isSafeInteger)) return Response.json({ from: null });
        const from = { x: player.x, z: player.z, level: player.plane };
        if (!searchParams.has('gear')) return Response.json({ from });
        const [pack, worn, stats] = await Promise.all([inventory(profile), equipment(profile), recordStats(profile.name)]);
        return Response.json({ from, pack, worn, spellbook: player.spellbook, levels: stats.skills?.levels, journal: stats.journal?.progress });
    }
    if (pathname === '/internal/audit-access') {
        if (request.method === 'POST') return sessions.handle(request, 'login', { programmatic: true });
        if (request.method !== 'GET') return new Response(null, { status: 405 });
        const session = await sessions.authenticate(request).catch(() => undefined);
        if (!session && !await demo.allowed(request)) {
            return Response.json({ error: 'Sign in to view audit history.' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
        }
        return new Response(null, { status: 204, headers: session ? { 'Set-Cookie': session } : undefined });
    }
    if (pathname === '/bots/activity') {
        const demoRoute = searchParams.get('demo');
        if (demoRoute !== null) {
            if (request.method === 'POST' && runtime.commands && await demo.allowed(request)) {
                const profile = await demo.profile();
                if (profile && await runtime.commands.busy(profile.name)) return Response.json({ error: 'A temporary command is active.' }, { status: 409 });
            }
            if (request.method === 'POST' && (demoRoute === 'task/stop' || demoRoute === 'client/stop') &&
                await demo.allowed(request)) await demo.cancelStart();
            return demo.handle(request, demoRoute);
        }
        const action = searchParams.get('session');
        if (action) return sessions.handle(request, action);
        const session = await sessions.authenticate(request).catch(() => undefined);
        const view = searchParams.get('view');
        const bot = searchParams.get('bot');
        if (view === 'browser') return handleBrowser(request, session, runtime.browsers);
        if (view === 'fleet-positions') {
            const headers = { 'Cache-Control': 'no-store' };
            if (request.method !== 'GET') return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET' } });
            if (!session) return Response.json({ error: 'Sign in to see fleet positions.' }, { status: 401, headers });
            return Response.json(await fleetPositions(runtime), { headers: { ...headers, 'Set-Cookie': session } });
        }
        if (view === 'fleet-readings') {
            try { return await handleFleetReadings(request,session,runtime); }
            catch { return Response.json({error:'Fleet readings are temporarily unavailable.'},{status:503}); }
        }
        if (view === 'command') return handleCommand(request, bot, session, runtime);
        if (view === 'manual-control' || view === 'control-mode' || view === 'agent-activity') {
            return handleControlMode(request, bot, session, view, runtime);
        }
        if (view === 'runtime-groups') {
            try { return await handleRuntimeGroups(request, bot, session, runtime); }
            catch { return Response.json({ error: 'Runtime groups are temporarily unavailable.' },
                { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
        }
        if (view === 'updates') {
            if (!session && !await demo.allowed(request)) {
                return Response.json({ error: 'Sign in to manage activity updates.' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
            }
            return handleActivityUpdates(request, runtime.plans, runtime.updateSource, session, runtime.standaloneUpdates);
        }
        if (view === 'monitor') {
            const headers: Record<string, string> = { 'Cache-Control': 'no-store' };
            if (request.method !== 'GET') return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET' } });
            if (!session && !await demo.allowed(request)) {
                return Response.json({ error: 'Sign in to view the resource monitor.' }, { status: 401, headers });
            }
            if (session) headers['Set-Cookie'] = session;
            const requestedWindow = searchParams.get('window') ?? '30';
            if (!['30', '300', '3600'].includes(requestedWindow)) {
                return Response.json({ error: 'Use a window of 30, 300, or 3600 seconds.' }, { status: 400, headers });
            }
            const seconds = Number(requestedWindow);
            const reading = await monitor.read(seconds, searchParams.get('traces') === '1');
            const end = reading.sampledAt ?? Date.now();
            const events = (await Promise.all(managedWorkers().map(worker => worker.monitorTimeline(end - seconds * 1000)))).flat()
                .filter(event => event.at <= end)
                .sort((a, b) => a.at - b.at);
            return Response.json({ ...reading, events }, { headers });
        }
        if (view === 'plan') {
            try { return await handlePlan(request, bot, session, runtime); }
            catch { return Response.json({ error: 'Activity plans are temporarily unavailable.' }, { status: 503 }); }
        }
        if (view === 'inventory') {
            const headers: Record<string, string> = { 'Cache-Control': 'no-store' };
            const reply = (data: object, status = 200) => Response.json(data, { status, headers });
            if (request.method !== 'GET' && request.method !== 'POST') {
                return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, POST' } });
            }
            if (!session) return reply({ error: 'Sign in to use the backpack.' }, 401);
            headers['Set-Cookie'] = session;
            try {
                const profile = bot && await botProfile(bot);
                if (!profile) return reply({ error: 'Bot profile not found.' }, 404);
                if (request.method === 'GET') return reply(await inventory(profile));
                if (request.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
                    return reply({ error: 'Send an inventory action as JSON.' }, 415);
                }
                const command = parseInventoryCommand(await request.json().catch(() => null));
                if (!command) return reply({ error: 'Invalid inventory action.' }, 400);
                const control = await inventoryController(profile);
                if (!control) return reply({ error: 'Inventory controls are unavailable for this game client.' }, 409);
                const response = await control(command);
                response.headers.set('Set-Cookie', session);
                return response;
            } catch {
                return reply({ error: request.method === 'POST'
                    ? 'The inventory action could not be confirmed. Check the inventory before retrying.'
                    : 'Current inventory is temporarily unavailable.' }, 503);
            }
        }
        if (view === 'equipment') {
            const headers = { 'Cache-Control': 'no-store' };
            if (request.method !== 'GET') return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET' } });
            if (!session) return Response.json({ error: 'Sign in to view worn equipment.' }, { status: 401, headers });
            const authenticated = { ...headers, 'Set-Cookie': session };
            try {
                const profile = bot && await botProfile(bot);
                if (!profile) return Response.json({ error: 'Bot profile not found.' }, { status: 404, headers: authenticated });
                return Response.json(await equipment(profile), { headers: authenticated });
            } catch {
                return Response.json({ error: 'Worn equipment is temporarily unavailable.' }, { status: 503, headers: authenticated });
            }
        }
        if (view === 'bank' || view === 'banks') {
            const headers = { 'Cache-Control': 'no-store' };
            if (request.method !== 'GET') return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET' } });
            if (!session) return Response.json({ error: 'Sign in to view bank snapshots.' }, { status: 401, headers });
            const authenticated = { ...headers, 'Set-Cookie': session };
            try {
                if (view === 'banks') return Response.json(await recordStats.bankOverview(), { headers: authenticated });
                const profile = bot && await botProfile(bot);
                if (!profile) return Response.json({ error: 'Bot profile not found.' }, { status: 404, headers: authenticated });
                const { bank } = await recordStats(profile.name);
                return Response.json({ bot: profile.name, bank }, { headers: authenticated });
            } catch {
                return Response.json({ error: 'Bank snapshots are temporarily unavailable.' }, { status: 503, headers: authenticated });
            }
        }
        if (view === 'diagnostics' && bot !== null) {
            const headers: Record<string, string> = { 'Cache-Control': 'no-store' };
            if (request.method !== 'GET') return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET' } });
            if (!session && !await demo.allowed(request)) {
                return Response.json({ error: 'Sign in to view diagnostics.' }, { status: 401, headers });
            }
            if (session) headers['Set-Cookie'] = session;
            try {
                if (searchParams.get('check') === 'barrows' && runtime.barrowsDiagnostic) {
                    const profile = await botProfile(bot);
                    if (!profile) return Response.json({ error: 'Bot profile not found.' }, { status: 404, headers });
                    return Response.json({ bot: profile.name, barrows: await runtime.barrowsDiagnostic(profile) }, { headers });
                }
                const report = await botDiagnostics(bot);
                return report ? Response.json(report, { headers })
                    : Response.json({ error: 'Bot profile not found.' }, { status: 404, headers });
            } catch {
                return Response.json({ error: 'Diagnostics are temporarily unavailable.' }, { status: 503, headers });
            }
        }
        if (view === 'diagnostics' || view === 'fleet-data' || view === 'quests') {
            const headers = { 'Cache-Control': 'no-store' };
            if (request.method !== 'GET') return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET' } });
            if (!session) return Response.json({ error: 'Sign in to view this dashboard data.' }, { status: 401, headers });
            try {
                const current = await snapshot();
                const payload = view === 'diagnostics' ? await diagnostics.read() : view === 'quests'
                    ? {
                        scores: await dashboardQuestPoints(current.bots.map(({ name, stats }) => ({ name, score: stats?.journal?.score }))),
                        journals: Object.fromEntries(current.bots.map(({ name, stats }) => [name, stats?.journal ?? null])),
                    }
                    : current.bots.map(({ name, stats }) => {
                        const bank = stats?.bank;
                        return {
                            name, skills: stats?.skills, xpGained: stats?.xpGained,
                            bank: bank && { at: bank.at, stacks: bank.stacks, coins: bank.coins },
                        };
                    });
                return Response.json(payload, { headers: { ...headers, 'Set-Cookie': session } });
            } catch {
                return Response.json({ error: 'Dashboard data is temporarily unavailable.' }, { status: 503, headers });
            }
        }
        const response = bot === null ? await handlePrimaryActivity(request, session)
            : await handleBotActivity(request, bot, session);
        if (session) response.headers.set('Set-Cookie', session);
        return response;
    }
    return new Response(null, { status: 404 });
}
