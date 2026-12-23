import { randomUUID } from 'node:crypto';
import type { BotAction, BotWorldState } from '#/bot/types.js';
import type { ActionResult } from '#/bot/ActionExecutor.js';
import type { FleetBankFrame } from '../../../../sdk/fleet-telemetry';
import { loginJitterMs } from './LoginBackoff.js';
import { DEFAULT_RSA_EXPONENT, DEFAULT_RSA_MODULUS, OutdatedClientError } from './net/login-config.js';
import type { RunnerSession } from './runner.js';
import type { SessionEnd, SessionOptions } from './session.js';
import { NativeWorker, type NativeWorkerProcess } from './NativeWorker.js';
import { prepareNativeCache } from './native-cache.js';
import { nativeChat, chatForAction } from './native-chat.js';

let pool: NativeWorker | undefined;
let reportProcess: ((worker: NativeWorkerProcess | null) => void) | undefined;
export function monitorNativePool(report: NonNullable<typeof reportProcess>): void {
    reportProcess = report;
}
export async function startNativeSession(
    opts: SessionOptions,
    worker = pool ??= new NativeWorker(undefined, reportProcess),
    prepare = prepareNativeCache,
    chatFor = nativeChat,
): Promise<RunnerSession> {
    opts.signal?.throwIfAborted();
    const secured = opts.secured ?? !(opts.host.startsWith('localhost') || opts.host.startsWith('127.') || opts.host.startsWith('[::1]'));
    const origin = `${secured ? 'https' : 'http'}://${opts.host}`;
    const prepared = await prepare(origin, process.env.RS_LITE_RUST_CACHE_DIR || opts.cacheDir, opts.members, opts.signal);
    const delay = loginJitterMs(opts.loginJitterMs ?? Number(process.env.LITE_LOGIN_JITTER_MS ?? (secured ? 5000 : 0)));
    if (delay) await Bun.sleep(delay);
    opts.signal?.throwIfAborted();

    const filter = await chatFor(prepared.cacheDir, opts.profanityFilter ?? true);
    opts.signal?.throwIfAborted();
    const account = randomUUID();
    let latest: BotWorldState | null = null;
    let chatCache: { raw: BotWorldState['gameMessages']; indices: number[]; filtered: BotWorldState['gameMessages'] } | undefined;
    let bank: FleetBankFrame['items'] | undefined;
    let onTick: ((tick?: number) => void) | null = null;
    let onBank: ((items: FleetBankFrame['items']) => void) | undefined;
    let ended = false;
    let closing = false;
    const { promise: stopped, resolve: done } = Promise.withResolvers<SessionEnd>();
    const finish = (end: SessionEnd) => {
        if (ended) return;
        ended = true;
        worker.forget(account);
        opts.signal?.removeEventListener('abort', stop);
        done(end);
        opts.onEnd?.(end);
    };
    const stop = () => {
        if (ended || closing) return;
        closing = true;
        // Register the close command before releasing the slot. The worker orders commands by id.
        void worker.request('close', { account }, 5000).then(
            () => finish({ reason: 'stopped' }), () => finish({ reason: 'disconnected' }));
    };
    worker.listen(account, event => {
        if (event.event === 'end') finish(closing ? { reason: 'stopped' }
            : { reason: event.reason, ...(typeof event.detail === 'string' && { detail: event.detail }) });
        else if (event.event === 'profile') {
            const { ticks, intervalMs, cpuPercent, cpuMsPerTick,
                packets, readAttempts, skippedReads, stateCpuMs, peakStateMs, peakStateTick, measuredAt, endTick, stages } = event;
            opts.onProfile?.({ type: 'lite-profile', ticks, intervalMs, cpuPercent, cpuMsPerTick,
                packets, readAttempts, skippedReads, stateCpuMs, peakStateMs, peakStateTick, measuredAt, endTick, stages });
        } else if (event.event === 'transport') {
            const { packetAgeMs, binaryAgeMs, pongAgeMs } = event;
            opts.onTransport?.({ type: 'fleet-transport', at: Date.now(), probe: account, packetAgeMs, binaryAgeMs, pongAgeMs });
        } else if (event.event === 'tick') {
            // The worker marks packed user chat only. Scripted NPC/player speech
            // and system messages may carry the same chat type and bypass filtering.
            latest = event.state;
            if (event.filterChat?.length) {
                const indices = event.filterChat, raw = latest.gameMessages;
                if (!chatCache || raw !== chatCache.raw || indices.length !== chatCache.indices.length ||
                    indices.some((slot, i) => slot !== chatCache!.indices[i])) {
                    const filtered = raw.slice();
                    for (const i of indices) {
                        const message = raw[i];
                        if (message) filtered[i] = { ...message, text: filter(message.text) };
                    }
                    chatCache = { raw, indices, filtered };
                }
                latest = { ...latest, gameMessages: chatCache.filtered };
            }
            onTick?.(latest.tick);
        } else {
            bank = event.items;
            onBank?.(bank);
        }
    });
    opts.signal?.addEventListener('abort', stop, { once: true });
    try {
        const login = worker.request('open', {
            account, username: opts.username, password: opts.password, host: opts.host, secured,
            cacheDir: prepared.cacheDir, members: opts.members ?? true,
            maxMessageLength: opts.maxMessageLength ?? 400, profanityFilter: opts.profanityFilter ?? true,
            modulus: process.env.LOGIN_RSAN || DEFAULT_RSA_MODULUS, exponent: process.env.LOGIN_RSAE || DEFAULT_RSA_EXPONENT,
        }, 90_000);
        const reply = await Promise.race([login, stopped.then(() => {
            opts.signal?.throwIfAborted();
            throw new Error('Native Lite game session ended during login');
        })]);
        if (!reply.ok) {
            if (reply.kind === 'outdated') throw new OutdatedClientError(origin, null);
            throw new Error(reply.error || 'Native Lite login failed');
        }
        opts.signal?.throwIfAborted();
    } catch (error) {
        stop();
        throw error;
    }

    const action = (value: BotAction): Promise<ActionResult> => {
        if (ended) return Promise.resolve({ success: false, message: 'Native game session closed', reason: 'disconnected' });
        return worker.request('action', { account, action: chatForAction(value, opts.maxMessageLength ?? 400, filter) }).then(reply => {
            if (reply.ok && typeof reply.result?.success === 'boolean') return reply.result;
            return { success: false, message: reply.error || 'Native Lite action failed', reason: 'execution_error' };
        }, () => ({ success: false, message: 'Native Lite worker unavailable', reason: 'disconnected' }));
    };
    return {
        stopped, stop, asynchronousActions: true,
        client: {
            collectBotState: () => latest,
            executeBotAction: action,
            getCredentials: () => ({ username: opts.username, password: opts.password }),
            getMaxMessageLength: () => opts.maxMessageLength ?? 400,
            findNpcIndexByExactName: (name: string) => latest?.nearbyNpcs.find(npc => npc.name.toLowerCase() === name.toLowerCase())?.index,
            interactNpc: (npcIndex: number, optionIndex: number) => action({ type: 'interactNpc', npcIndex, optionIndex, reason: 'runner-fast KBD' }),
            setOnBankUpdateCallback(cb) {
                onBank = cb;
                if (bank) cb(bank);
            },
            setOnGameTickCallback(cb) {
                onTick = cb;
                if (latest) cb?.(latest.tick);
            },
        },
    };
}
