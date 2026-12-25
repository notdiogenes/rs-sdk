import { acceptsAdapterRelease, type AdapterCheck } from './adapter-compatibility';
import { format } from 'node:util';
import { abortable, executionContext, type ExecutionContext } from '../sdk/execution-context';
import type { FleetTask } from './fleet-task';
import { activity, isActivity } from './dashboard-task-catalog';
import { sharedEntry, taskControlDirectory, type TaskBinding } from './shared-entry';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { offerLocalFrames } from '../sdk/local-sdk-frames';

type TaskEnv = Record<string, string | undefined>;
type Start = { type: 'sdk-start'; sessionId: string; bot: string; script: string; env: TaskEnv; cwd?: string; binding?: TaskBinding; adapterCheck?: AdapterCheck };
type Command = Start | { type: 'sdk-stop'; sessionId: string; force?: boolean } |
    { type: 'sdk-message'; sessionId: string; message: unknown };
type Slot = {
    bot: string;
    stop: (force: boolean) => void;
    deliver: (value: unknown) => void;
};
type Run = (entry: NonNullable<ReturnType<typeof sharedEntry>>, channel: NonNullable<ExecutionContext['fleet']>) => Promise<void>;

// Run in the pinned module's async context. The enclosing adapter scope
// still owns stdout, the gateway mailbox and the cancellation signal.
export function runPinnedActivity(entry: Parameters<Run>[0], scope: ExecutionContext) {
    return executionContext.run(scope, () => run(entry, scope.fleet!));
}

// This module is imported from the selected immutable snapshot. Resolve the
// task relative to that snapshot and independently verify the activity ID.
export async function loadFleetTask(id: string | undefined, entry: string): Promise<FleetTask> {
    if (!isActivity(id) || activity(id).script !== entry) throw new Error('Activity and pinned task script disagree');
    const task = await import(pathToFileURL(join(import.meta.dir, 'tasks', entry)).href);
    if (typeof task.runFleetTask !== 'function') throw new Error(entry + ' must export runFleetTask');
    return task.runFleetTask;
}

async function run(entry: Parameters<Run>[0], channel: Parameters<Run>[1]) {
    const { env } = channel;
    const start = entry === 'bench' ? undefined : await abortable(loadFleetTask(env.RS_ACTIVITY, entry));
    const { BotSDK } = await import('../sdk/index');
    const { BotActions } = await import('../sdk/actions');
    const sdk = new BotSDK({
        botUsername: env.BOT_USERNAME!, password: env.PASSWORD!, gatewayUrl: env.GATEWAY_URL,
        pathfindingSocket: env.RS_PATHFINDING_SOCKET, autoReconnect: start?.reconnect ?? false, autoLaunchBrowser: false,
        showChat: entry === 'bench' || env.SHOW_CHAT?.toLowerCase() !== 'false',
    });
    try {
        await abortable(sdk.connect());
        const bot = new BotActions(sdk);
        if (!start) {
            const { runActivity } = await import('./bench/active-fleet-worker');
            return await abortable(runActivity(sdk, bot, channel));
        }
        const { requireLiveClient } = await import('../sdk/runner');
        await requireLiveClient(sdk, env.BOT_USERNAME!, env.SERVER);
        const result = await abortable(start({ sdk, bot }));
        if (!result.success) throw result.error ?? new Error('Shared task failed');
    } finally {
        await sdk.disconnect();
    }
}

// Install only in a dedicated Lite child. Adapter logs outside a task scope
// continue to go to their original destinations.
export function routeTaskLogs() {
    for (const level of ['log', 'warn', 'error'] as const) {
        const original = console[level].bind(console);
        console[level] = (...args: unknown[]) => {
            const scope = executionContext.getStore();
            if (scope?.fleet && scope.log) scope.log(level, args);
            else original(...args);
        };
    }
}

export function createSharedTasks(post: (message: object) => void,
    owns: (bot: string, url?: string, key?: string) => boolean, execute: Run = run) {
    const slots = new Map<string, Slot>();
    const npcClaims = new Map<string, AbortSignal>();
    function start({ sessionId, bot, script, env, cwd, binding, adapterCheck }: Start) {
        if (slots.has(sessionId)) return;
        // Only the pool sends the revision pair, never the activity environment.
        const runtime = process.env.RS_FLEET_RUNTIME_REVISION;
        const revision = adapterCheck?.task ?? runtime;
        const configDir = process.env.RS_CONTROL_CONFIG_DIR;
        const entry = sharedEntry(script, env, revision, configDir, binding);
        if ((adapterCheck && !acceptsAdapterRelease(adapterCheck, runtime, revision)) || !entry || !bot || env.BOT_USERNAME?.toLowerCase() !== bot.toLowerCase() ||
            !owns(bot, env.GATEWAY_URL, env.PASSWORD) ||
            [...slots.values()].some(slot => slot.bot === bot.toLowerCase())) {
            post({ type: 'sdk-ended', sessionId, exitCode: 1, error: 'Invalid shared task or inactive local gateway' });
            return;
        }

        const controller = new AbortController();
        const listeners = new Set<(value: unknown) => void>();
        let code = 0;
        let output = '';
        let timer: ReturnType<typeof setTimeout> | undefined;
        const flush = () => {
            clearTimeout(timer);
            timer = undefined;
            if (output) post({ type: 'sdk-stdout', sessionId, chunk: output });
            output = '';
        };
        const scope: ExecutionContext = {
            signal: controller.signal,
            toolkitPlannerSocket: env.RS_TOOLKIT_PLANNER_SOCKET,
            log(level, args) {
                if (slots.get(sessionId) !== slot) return;
                const chunk = format(...args) + '\n';
                if (level !== 'log') {
                    flush();
                    post({ type: 'sdk-stderr', sessionId, chunk });
                    return;
                }
                output += chunk;
                if (output.length >= 32768) flush();
                else timer ??= setTimeout(flush, 8);
            },
            fleet: {
                env, cwd, npcClaims, offerFrames: offerLocalFrames,
                send(message) {
                    if (slots.get(sessionId) !== slot || controller.signal.aborted) return false;
                    flush();
                    post({ type: 'sdk-message', sessionId, message });
                    return true;
                },
                subscribe(listener) {
                    listeners.add(listener);
                    return () => listeners.delete(listener);
                },
            },
        };
        const slot: Slot = {
            bot: bot.toLowerCase(),
            stop(force) {
                code = force ? 137 : 143;
                controller.abort();
            },
            deliver(value) {
                if (!controller.signal.aborted) executionContext.run(scope, () => {
                    for (const listener of listeners) listener(value);
                });
            },
        };
        slots.set(sessionId, slot);
        post({ type: 'sdk-started', sessionId });
        void executionContext.run(scope, async () => {
            try {
                const control = taskControlDirectory(script, revision, configDir)!;
                if (control === import.meta.dir) {
                    await abortable(execute(entry, scope.fleet!));
                } else {
                    const moduleURL = pathToFileURL(join(control, 'shared-tasks.ts')).href;
                    const pinned: typeof import('./shared-tasks') = await abortable(import(moduleURL));
                    controller.signal.throwIfAborted();
                    await abortable(pinned.runPinnedActivity(entry, scope));
                }
            } catch (error) {
                if (!controller.signal.aborted) {
                    code = 1;
                    scope.log!('error', [error instanceof Error ? error.stack ?? error.message : String(error)]);
                }
            } finally {
                controller.abort();
                listeners.clear();
                flush();
                slots.delete(sessionId);
                post({ type: 'sdk-ended', sessionId, exitCode: code });
            }
        });
    }
    return {
        accept(value: unknown) {
            const cmd = value as Command | null;
            if (!cmd || typeof cmd.sessionId !== 'string') return false;
            if (cmd.type === 'sdk-start') start(cmd);
            else if (cmd.type === 'sdk-stop') slots.get(cmd.sessionId)?.stop(!!cmd.force);
            else if (cmd.type === 'sdk-message') slots.get(cmd.sessionId)?.deliver(cmd.message);
            else return false;
            return true;
        },
        stopAll() { for (const slot of slots.values()) slot.stop(true); },
    };
}
