import { adapter, startAdapterProfile, type AdapterSample } from '../../../gateway/adapter-profile.js';
import { fleetEncoder, type FleetDelta } from '../../../../sdk/fleet-telemetry.js';
import { openFleetGateway } from '../../../../control/fleet-gateway.js';
import { redactCredentials } from '../../../../sdk/redact.js';
import { OutdatedClientError } from './net/login-config.js';
import { readLiteRunnerOptions, startLiteRunner, type LiteGatewayRunner, type LiteRunnerMessage } from './runner.js';

type Start = { fleetDelta?: boolean; type: 'lite-start'; sessionId: string; bot: string; envFile: string; cacheDir?: string; gatewayDirect?: boolean; gatewayDir?: string };
type Stop = { type: 'lite-stop'; sessionId: string; force?: boolean };
type Send = { type: 'lite-send'; sessionId: string; message: unknown };
type HostMessage = { type: 'lite-ready' }
    | { type: 'lite-adapter'; profile: AdapterSample }
    | { type: 'lite-worker'; worker: { pid: number; startedAt: string } | null }
    | { type: 'lite-started'; sessionId: string }
    | { type: 'lite-ended'; sessionId: string; exitCode: number; error?: string; sessionEnd?: string }
    | { type: 'lite-message'; sessionId: string; message: LiteRunnerMessage | FleetDelta };

type Runner = Pick<LiteGatewayRunner, 'acceptInventoryCommand' | 'stop' | 'stopped'>;
type Launch = (...args: Parameters<typeof startLiteRunner>) => Promise<Runner>;
type Session = { bot: string; cancel: AbortController; starting: boolean; runner?: Runner; gateway?: ReturnType<typeof openFleetGateway> };

export function createLitePool(send: (message: HostMessage) => void, launch: Launch = startLiteRunner) {
    const sessions = new Map<string, Session>();
    let starts = Promise.resolve();
    let host: string | undefined;

    function finish(id: string, session: Session, exitCode: number, error?: string, sessionEnd?: string) {
        if (sessions.get(id) !== session) return;
        sessions.delete(id);
        session.gateway?.release();
        if (error) console.error(`[lite-pool] ${session.bot}: ${error}`);
        send({ type: 'lite-ended', sessionId: id, exitCode, error, ...(sessionEnd && { sessionEnd }) });
    }

    async function start(command: Start, session: Session) {
        const id = command.sessionId;
        if (sessions.get(id) !== session) return;
        session.starting = true;
        const signal = session.cancel.signal;
        try {
            const options = await readLiteRunnerOptions(command.envFile, command.cacheDir, command.gatewayDirect);
            signal.throwIfAborted();
            if (options.username.toLowerCase() !== session.bot) throw new Error('The Lite configuration belongs to a different bot');
            if (host && options.host !== host) throw new Error('A Lite runtime group must use one game server');
            const gateway = new URL(options.gatewayUrl);
            if (!['ws:', 'wss:'].includes(gateway.protocol) || gateway.hash) throw new Error('Invalid Lite gateway URL');
            host ??= options.host;
            if (command.gatewayDir) {
                const { registerFleetSession } = await import('../../../gateway/gateway.js');
                signal.throwIfAborted();
                const local = session.gateway = openFleetGateway(command.gatewayDir, options.username, options.password, registerFleetSession);
                options.gatewayUrl = local.gatewayUrl;
                options.gatewayPassword = local.gatewayPassword;
                options.gatewayDirect = false;
                if (process.env.RS_LITE_BACKEND === 'rust') options.stage = local.stage;
            }
            const preserveCache = [...sessions.values()].some(current => !!current.runner);
            const encode = command.fleetDelta && process.env.RS_LITE_BACKEND === 'rust' ? fleetEncoder() : undefined;
            const runner = await launch({ ...options, shareLocIndex: true, preserveCache, signal }, message => {
                if (sessions.get(id) === session && !signal.aborted) send({
                    type: 'lite-message', sessionId: id,
                    message: encode && message.type === 'fleet-state' ? encode(message) : message,
                });
            });
            session.runner = runner;
            if (signal.aborted) runner.stop();
            else {
                send({ type: 'lite-started', sessionId: id });
                send({ type: 'lite-message', sessionId: id, message: { type: 'inventory-ready' } });
            }
            void runner.stopped.then(end => {
                runner.stop();
                if (end.reason === 'stopped') return finish(id, session, 0);
                let detail = end.detail ?? '';
                for (const credential of [options.password, options.gatewayPassword]) {
                    if (credential) detail = detail.replaceAll(credential, '[REDACTED]');
                }
                detail = redactCredentials(detail).replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 240);
                const sessionEnd = detail ? `${end.reason}: ${detail}` : end.reason;
                finish(id, session, 1, `Lite game session ended (${end.reason})`, sessionEnd);
            });
        } catch (error) {
            if (signal.aborted) finish(id, session, 0);
            else finish(id, session, error instanceof OutdatedClientError ? 3 : 1,
                error instanceof Error ? error.message : 'Could not start the Lite game client');
        }
    }

    function stop(id: string, session: Session, force = false) {
        session.cancel.abort();
        if (session.runner) session.runner.stop();
        else if (force || !session.starting) finish(id, session, 0);
    }

    function accept(value: unknown) {
        const command = value as Partial<Start | Stop | Send> | null;
        if (!command || typeof command.sessionId !== 'string' || !command.sessionId) return;
        const id = command.sessionId;
        const current = sessions.get(id);
        if (command.type === 'lite-start') {
            if (current || typeof command.bot !== 'string' || typeof command.envFile !== 'string') return;
            const bot = command.bot.toLowerCase();
            if ([...sessions.values()].some(session => session.bot === bot)) {
                send({ type: 'lite-ended', sessionId: id, exitCode: 1, error: 'The bot already has a Lite session in this group' });
                return;
            }
            const session: Session = { bot, cancel: new AbortController(), starting: false };
            sessions.set(id, session);
            // Configuration tables are process-global. Serialize cold starts and CRC refreshes.
            const request: Start = {
                type: command.type, sessionId: id, bot: command.bot, envFile: command.envFile,
                cacheDir: command.cacheDir, gatewayDirect: command.gatewayDirect, gatewayDir: command.gatewayDir,
                fleetDelta: command.fleetDelta === true,
            };
            starts = starts.then(() => start(request, session));
        } else if (current && command.type === 'lite-stop') stop(id, current, command.force);
        else if (current && command.type === 'lite-send' && !current.cancel.signal.aborted) {
            current.runner?.acceptInventoryCommand(command.message);
        }
    }

    async function stopAll(): Promise<void> {
        const endings = [...sessions.values()].flatMap(session => session.runner ? [session.runner.stopped] : []);
        for (const [id, session] of sessions) stop(id, session, true);
        await Promise.allSettled([starts, ...endings]);
    }
    function ownsGateway(bot: string, url: string | undefined, key: string | undefined) {
        return !!url && !!key && [...sessions.values()].some(s => s.bot === bot.toLowerCase() && !s.cancel.signal.aborted &&
            s.gateway?.gatewayUrl === url && s.gateway.gatewayPassword === key);
    }
    return { accept, stopAll, ownsGateway };
}

if (import.meta.main) {
    if (!process.connected) throw new Error('The Lite pool needs a supervisor IPC connection');
    const send = (message: HostMessage) => {
        if (!process.connected) return;
        try {
            if (adapter && message.type === 'lite-message' &&
                (message.message.type === 'fleet-state' || message.message.type === 'fleet-delta')) {
                if (message.message.type === 'fleet-state') adapter.rosterFull++;
                else adapter.rosterDelta++;
                const start = performance.now();
                process.send?.(message);
                adapter.ipcMs += performance.now() - start;
            } else process.send?.(message);
        }
        catch { /* The supervisor closed IPC and will own the process exit. */ }
    };
    if (process.env.RS_LITE_BACKEND === 'rust') {
        startAdapterProfile(profile => send({ type: 'lite-adapter', profile }));
        const { monitorNativePool } = await import('./native-session.js');
        monitorNativePool(worker => send({ type: 'lite-worker', worker }));
    }
    const pool = createLitePool(send);
    const tasks = process.env.RS_LITE_BACKEND === 'rust' && process.env.RS_FLEET_SHARED_TASKS === '1'
        ? (await import('../../../../control/shared-tasks.js')).createSharedTasks(
            message => { if (process.connected) process.send?.(message); }, pool.ownsGateway)
        : undefined;
    if (tasks) (await import("../../../../control/shared-tasks.js")).routeTaskLogs();
    let stopping = false;
    const shutdown = () => {
        if (stopping) return;
        stopping = true;
        const limit = setTimeout(() => process.exit(0), 5000);
        tasks?.stopAll();
        void pool.stopAll().finally(() => { clearTimeout(limit); process.exit(0); });
    };
    process.on('message', value => { if (!tasks?.accept(value)) pool.accept(value); });
    process.once('disconnect', shutdown);
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
    send({ type: 'lite-ready' });
}
