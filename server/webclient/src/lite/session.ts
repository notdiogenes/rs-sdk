// One bot session: bootstrap the cache, log in, and pump game packets.
//
// The 20ms client clock drives animations, keepalives, and idle detection.
// Sessions can also wake their packet decoder as soon as socket data arrives.
//
// Death policy. A session that ends never resumes itself - reconnecting is the
// caller's call, because it owns whatever state was mid-flight. What this file
// guarantees is that an ending is always *noticed*: every exit resolves `stopped`
// (and calls `onEnd`) with a reason, including the two that used to be silent -
// a remote hang-up, which leaves `available` at 0 forever, and a socket that goes
// quiet without closing. A single bad packet is not an ending; see handlePacket.

import './dom-shim.js';
import { loginJitterMs } from './LoginBackoff.js';

import { invalidateCache, loadCache } from './cache.js';
import { CLIENT_VERSION, GameConnection, LoginError, OutdatedClientError } from './net/GameConnection.js';
import { LiteClient } from './LiteClient.js';
import { LocIndex } from './world/LocIndex.js';
import { ClientProt } from '#/io/ClientProt.js';

const LOOP_MS = 20;
/** Engine drops a socket after TIMEOUT_NO_RESPONSE; NO_TIMEOUT keeps it alive. */
const KEEPALIVE_CYCLES = 50;
/**
 * The engine writes PLAYER_INFO to every logged-in player every tick
 * (NetworkPlayer.updatePlayers), so a socket that has gone this long without a
 * single byte is dead even if no FIN ever arrived - a half-open connection that
 * a NAT dropped looks exactly like a healthy idle one otherwise.
 */
const IDLE_CYCLES = 3000; // ~60s, i.e. ~200 missed server ticks
let sharedLocIndex: { key: string; value: WeakRef<LocIndex> } | undefined;

export interface SessionOptions {
    /** Spread remote fleet starts over 5s by default; 0 disables the delay. */
    loginJitterMs?: number;
    host: string;
    username: string;
    password: string;
    secured?: boolean;
    cacheDir?: string;
    members?: boolean;
    maxMessageLength?: number;
    /** Local chat censoring, enabled by default. */
    profanityFilter?: boolean;
    /** Reuse the immutable world index in a host that serializes startup. */
    shareLocIndex?: boolean;
    /** Keep static cache tables in place while another session is using them. */
    preserveCache?: boolean;
    /** Wake the Bun packet decoder when game socket data arrives. */
    socketWakeup?: boolean;
    /** Timestamp game WebSocket messages for NPC appearance diagnostics. */
    npcAppearanceTiming?: boolean;
    /** Abort a login or stop it before it opens a game connection. */
    signal?: AbortSignal;
    quiet?: boolean;
    /**
     * Called exactly once when the packet loop ends, whatever the cause. Fires
     * before `stopped` resolves, so a supervisor can re-login straight away.
     */
    onEnd?(end: SessionEnd): void;
}

/**
 * Why a session ended. Only 'stopped' is us asking; everything else is a bot
 * that has left the game and will not come back on its own.
 */
export type SessionEndReason =
    /** stop() was called. */
    | 'stopped'
    /** The server sent LOGOUT (death of the account's session, world shutdown, ...). */
    | 'logged-out'
    /** The socket is gone. */
    | 'disconnected'
    /** The socket is nominally open but the server stopped talking. */
    | 'idle'
    /** The packet loop threw: stream desync, or handlers failing in a burst. */
    | 'error';

export interface SessionEnd {
    reason: SessionEndReason;
    /** Set when reason === 'error'. */
    error?: unknown;
}

export interface LiteSession {
    client: LiteClient;
    stop(): void;
    stopped: Promise<SessionEnd>;
}

/** The server's game revision from /api/version, or null if it doesn't say (older server, network). */
async function fetchServerRevision(origin: string): Promise<number | null> {
    try {
        const res = await fetch(`${origin}/api/version`, { signal: AbortSignal.timeout(5000) });
        if (!res.ok) {
            return null;
        }
        const body = (await res.json()) as { revision?: unknown };
        return typeof body.revision === 'number' ? body.revision : null;
    } catch {
        return null;
    }
}

export async function startSession(opts: SessionOptions): Promise<LiteSession> {
    opts.signal?.throwIfAborted();
    const secured = opts.secured ?? !(opts.host.startsWith('localhost') || opts.host.startsWith('127.'));
    const origin = `${secured ? 'https' : 'http'}://${opts.host}`;
    const cacheDir = opts.cacheDir ?? `${process.env.HOME}/.cache/rs-sdk-lite`;

    // Fail with the fix, not a decode error or an opaque login response 6, when the server
    // has moved to another revision. Servers without /api/version skip the check.
    const serverRevision = await fetchServerRevision(origin);
    opts.signal?.throwIfAborted();
    if (serverRevision !== null && serverRevision !== CLIENT_VERSION) {
        throw new OutdatedClientError(origin, serverRevision);
    }

    const loadLocIndex = async (versionlistCrc: number) => {
        const key = `${origin}/${versionlistCrc}`;
        if (opts.shareLocIndex && sharedLocIndex?.key === key) {
            const index = sharedLocIndex.value.deref();
            if (index) return index;
        }
        const index = await LocIndex.load({ origin, cacheDir, versionlistCrc, quiet: opts.quiet });
        if (opts.shareLocIndex) sharedLocIndex = { key, value: new WeakRef(index) };
        return index;
    };
    let { checksums } = await loadCache({ origin, cacheDir, members: opts.members, quiet: opts.quiet });
    opts.signal?.throwIfAborted();
    let locIndex = await loadLocIndex(checksums[5]);

    const connect = async () => {
        await Bun.sleep(loginJitterMs(opts.loginJitterMs ?? Number(process.env.LITE_LOGIN_JITTER_MS ?? (secured ? 5000 : 0))));
        opts.signal?.throwIfAborted();
        return GameConnection.connect({
            host: opts.host,
            secured,
            username: opts.username,
            password: opts.password,
            checksums,
            signal: opts.signal,
        });
    };

    let connection: GameConnection;
    try {
        connection = await connect();
    } catch (err) {
        // Login response 6 from a long-lived process usually means the server's
        // content was redeployed under us and the memoized CRCs are stale, not
        // that this build is actually out of date. Re-fetch /crc once and retry;
        // if the checksums come back unchanged the mismatch is real, so rethrow.
        if (!(err instanceof LoginError) || err.code !== 6 || opts.preserveCache) {
            throw err;
        }
        const stale = checksums;
        invalidateCache();
        ({ checksums } = await loadCache({ origin, cacheDir, members: opts.members, quiet: opts.quiet }));
        if (checksums.every((crc, i) => crc === stale[i])) {
            // still refused with fresh CRCs: the revision is the likely cause unless the
            // server confirmed it matches
            throw serverRevision === null ? new OutdatedClientError(origin, null) : err;
        }
        console.error(`[lite] ${opts.username}: stale archive CRCs after server redeploy, re-fetched /crc and retrying login`);
        opts.signal?.throwIfAborted();
        locIndex = await loadLocIndex(checksums[5]);
        connection = await connect();
    }

    if (opts.signal?.aborted) {
        connection.close();
        opts.signal.throwIfAborted();
    }

    if (opts.npcAppearanceTiming) connection.stream.enableReceiveTiming();
    const client = new LiteClient({
        connection,
        locIndex,
        username: opts.username,
        password: opts.password,
        maxMessageLength: opts.maxMessageLength,
        profanityFilter: opts.profanityFilter,
    });

    return { client, ...startLitePacketLoop(client, connection, opts) };
}

type PacketLoopClient = Pick<LiteClient,
    'isLoggedOut' | 'isInGame' | 'pumpPackets' | 'writeOpcode' | 'flush' | 'tickCycle' | 'packetsReceived'>;
type PacketLoopConnection = { stream: Pick<GameConnection['stream'], 'setOnReadable'>; close(): void };

export function startLitePacketLoop(client: PacketLoopClient, connection: PacketLoopConnection,
    { username, onEnd, socketWakeup }: Pick<SessionOptions, 'username' | 'onEnd' | 'socketWakeup'>): Pick<LiteSession, 'stop' | 'stopped'> {
    let running = true;
    let cycles = 0;
    let idle = 0;
    let seenPackets = 0;
    let resolveStopped: (end: SessionEnd) => void;
    const stopped = new Promise<SessionEnd>(resolve => {
        resolveStopped = resolve;
    });

    let dataReady = false;
    let resumeLoop: (() => void) | undefined;
    if (socketWakeup) {
        connection.stream.setOnReadable(() => {
            dataReady = true;
            resumeLoop?.();
        });
    }

    const loop = async (): Promise<void> => {
        let end: SessionEnd = { reason: 'stopped' };
        let nextCycleAt = performance.now();

        while (running) {
            if (client.isLoggedOut()) {
                end = { reason: 'logged-out' };
                break;
            }
            if (!client.isInGame()) {
                end = { reason: 'disconnected' };
                break;
            }

            const runCycle = !socketWakeup || performance.now() >= nextCycleAt;
            try {
                dataReady = false;
                // Both the timer and the socket only wake this loop. A split
                // packet keeps its framing and cipher state between drains.
                await client.pumpPackets();
                if (!running) break;

                if (runCycle) {
                    if (++cycles % KEEPALIVE_CYCLES === 0) {
                        client.writeOpcode(ClientProt.NO_TIMEOUT);
                    }
                    client.flush();
                    client.tickCycle();
                    nextCycleAt = performance.now() + LOOP_MS;
                }
            } catch (err) {
                if (!running) {
                    break;
                }
                // Individual bad packets are contained in handlePacket, so a throw
                // that reaches here is the stream or the socket, not one handler.
                end = client.isInGame() ? { reason: 'error', error: err } : { reason: 'disconnected' };
                break;
            }

            if (client.packetsReceived !== seenPackets) {
                seenPackets = client.packetsReceived;
                idle = 0;
            } else if (runCycle && ++idle > IDLE_CYCLES) {
                end = { reason: 'idle' };
                break;
            }

            if (!socketWakeup) {
                await Bun.sleep(LOOP_MS);
            } else if (!dataReady) {
                await new Promise<void>(resolve => {
                    const resume = () => {
                        clearTimeout(timer);
                        resumeLoop = undefined;
                        resolve();
                    };
                    const timer = setTimeout(resume, Math.max(0, Math.ceil(nextCycleAt - performance.now())));
                    resumeLoop = resume;
                });
            }
        }

        if (socketWakeup) connection.stream.setOnReadable(null);
        connection.close();
        // Say so on the way out: a bot that dies quietly in a fleet just looks idle.
        if (end.reason !== 'stopped') {
            console.error(`[lite] ${username}: session ended (${end.reason})`, end.error ?? '');
        }
        try {
            onEnd?.(end);
        } catch (err) {
            console.error(`[lite] ${username}: onEnd handler threw:`, err);
        }
        resolveStopped(end);
    };

    void loop();

    return {
        stop(): void {
            running = false;
            resumeLoop?.();
            connection.close();
        },
        stopped
    };
}
