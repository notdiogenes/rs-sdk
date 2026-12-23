import { adapter } from '../../../gateway/adapter-profile.js';
import { expandRows } from '../../../../sdk/state-stream.js';
import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import type { BotWorldState } from '#/bot/types.js';
import type { ActionResult } from '#/bot/ActionExecutor.js';
import type { FleetBankFrame, FleetTransportFrame } from '../../../../sdk/fleet-telemetry';
import type { SessionEndReason } from './session.js';

export type NativeProfile = { type: 'lite-profile'; ticks: number; intervalMs: number; cpuPercent: number; cpuMsPerTick: number;
    packets?: number; readAttempts?: number; skippedReads?: number; stateCpuMs?: number; peakStateMs?: number; peakStateTick?: number;
    measuredAt?: number; endTick?: number; stages?: Record<string, { cpuMs: number; wallMs: number }>; };
type NativeEvent =
    | ({ event: 'profile'; account: string } & Omit<NativeProfile, 'type'>)
    | { event: 'tick'; account: string; state: BotWorldState; filterChat?: number[] }
    | { event: 'bank'; account: string; items: FleetBankFrame['items'] }
    | ({ event: 'transport'; account: string } & Pick<FleetTransportFrame, 'packetAgeMs' | 'binaryAgeMs' | 'pongAgeMs'>)
    | { event: 'end'; account: string; reason: SessionEndReason; detail?: string };

type Reply = { id: number; ok: boolean; result?: ActionResult; error?: string; kind?: string };
type Pending = { resolve: (reply: Reply) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> };

export const nativeExecutable = fileURLToPath(new URL('../../../lite-rust/target/release/lite-client-rust', import.meta.url));

function matchesSourceTree(binary: string, tree: string): boolean {
    if (!existsSync(binary)) return false;
    const probe = spawnSync(binary, ['--source-tree'], { encoding: 'utf8', timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'] });
    return probe.status === 0 && probe.stdout.trim() === tree;
}

export function selectNativeRelease(repo: string, config: string, tree: string, platform = `${process.platform}-${process.arch}`): string {
    const installed = join(config, 'lite-releases', tree, 'lite-client-rust');
    if (matchesSourceTree(installed, tree)) return installed;
    if (platform === 'linux-x64') {
        const directory = join(repo, 'server/vendor/native-lite');
        const binary = join(directory, platform, 'lite-client-rust');
        try {
            const manifest = JSON.parse(readFileSync(join(directory, 'manifest.json'), 'utf8'));
            const expected = manifest.sha256?.[platform];
            if (manifest.sourceTree === tree && typeof expected === 'string' && /^[a-f0-9]{64}$/.test(expected)
                && createHash('sha256').update(readFileSync(binary)).digest('hex') === expected
                && matchesSourceTree(binary, tree)) return binary;
        } catch {
            // Older checkouts and source-only distributions can still supply a local build.
        }
    }
    const local = join(repo, 'server/lite-rust/target/release/lite-client-rust');
    if (matchesSourceTree(local, tree)) return local;
    throw new Error('No matching native Lite release. Install it with bash control/install-native-lite.sh');
}

/** Resolve once for the whole pool. The installed release follows the exact native Git tree. */
function defaultCommand(): string[] {
    if (process.env.RS_LITE_RUST_BIN) return [process.env.RS_LITE_RUST_BIN, '--worker'];
    const root = fileURLToPath(new URL('../../../../', import.meta.url));
    const version = spawnSync('git', ['-C', root, 'rev-parse', '--verify', 'HEAD:server/lite-rust'],
        { encoding: 'utf8', timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'] });
    const tree = version.stdout?.trim();
    if (version.status === 0 && tree && /^[a-f0-9]{40,64}$/.test(tree)) {
        const config = process.env.RS_CONTROL_CONFIG_DIR || join(homedir(), '.config/rs-sdk-control');
        return [selectNativeRelease(root, config, tree), '--worker'];
    }
    if (!existsSync(nativeExecutable)) throw new Error('Native Lite executable missing; build the release or set RS_LITE_RUST_BIN');
    return [nativeExecutable, '--worker'];
}

/** A pool owns one worker process. Account tokens distinguish successive logins of the same bot. */
export type NativeWorkerProcess = { pid: number; startedAt: string };
export class NativeWorker {
    private child?: ChildProcessWithoutNullStreams;
    private nextId = 0;
    private pending = new Map<number, Pending>();
    private listeners = new Map<string, (event: NativeEvent) => void>();
    private previous = new Map<string, BotWorldState>();

    constructor(private readonly command = defaultCommand(), private readonly onProcess?: (worker: NativeWorkerProcess | null) => void) {}

    listen(account: string, receive: (event: NativeEvent) => void): void {
        this.listeners.set(account, receive);
    }

    forget(account: string): void {
        this.listeners.delete(account);
        this.previous.delete(account);
    }

    private ensureStarted(): ChildProcessWithoutNullStreams {
        if (this.child) return this.child;
        const [file, ...args] = this.command;
        const child = spawn(file, args, { stdio: 'pipe', env: { ...process.env, RS_LITE_ROW_PATCHES: '1', RS_LITE_PARTIAL_ROWS: '1' } });
        this.child = child;
        if (child.pid) this.onProcess?.({ pid: child.pid, startedAt: new Date().toISOString() });
        const kill = () => child.kill();
        process.once('exit', kill);
        const finish = (detail: string) => {
            process.off('exit', kill);
            if (this.child !== child) return;
            this.child = undefined;
            this.onProcess?.(null);
            for (const request of this.pending.values()) {
                clearTimeout(request.timer);
                request.reject(new Error('Native Lite worker disconnected'));
            }
            this.pending.clear();
            const sessions = [...this.listeners];
            this.listeners.clear();
            this.previous.clear();
            for (const [account, receive] of sessions) receive({ account, event: 'end', reason: 'disconnected', detail });
        };
        child.once('error', () => finish('Native Lite worker process error'));
        child.once('close', (code, signal) => finish(
            `Native Lite worker exited (${signal ?? `code ${code ?? 'unknown'}`})`));
        child.stdin.on('error', () => { child.kill(); finish('Native Lite worker input pipe failed'); });
        // The worker protocol exclusively owns stdout. Raw child output can contain account data.
        child.stderr.resume();
        const output = createInterface({ input: child.stdout, crlfDelay: Infinity });
        output.on('line', line => {
            if (this.child !== child) return;
            try {
                const start = adapter ? performance.now() : 0;
                const message = JSON.parse(line);
                if (adapter && message.event === 'tick') {
                    adapter.frames++;
                    adapter.nativeChars += line.length;
                    adapter.parseMs += performance.now() - start;
                    if (message.rows) adapter.rowFrames++;
                }
                if (typeof message.account === 'string' && ['tick', 'bank', 'end', 'transport', 'profile'].includes(message.event)) {
                    const receive = this.listeners.get(message.account);
                    if (!receive) return;
                    try {
                        if (message.event === 'tick') {
                            let state = message.state as BotWorldState | undefined;
                            if (!state) {
                                const last = this.previous.get(message.account);
                                if (!last || !message.patch || typeof message.patch !== 'object') {
                                    throw new Error('Native tick is missing its initial state');
                                }
                                state = { ...last, ...message.patch } as BotWorldState;
                                if (message.rows !== undefined && !expandRows(last, state, message.rows, message.patch, message.removed ?? [], true, adapter)) {
                                    throw new Error('Invalid native row patch');
                                }
                                for (const field of message.removed ?? []) Reflect.deleteProperty(state, field);
                            }
                            this.previous.set(message.account, state);
                            // The runner annotates its own tick with dispatch acknowledgments. Keep the raw
                            // baseline untouched for the next patch. Chat filtering copies changed entries.
                            receive({ event: 'tick', account: message.account, state: { ...state }, filterChat: message.filterChat });
                        } else receive(message);
                    } catch {
                        // A malformed account event may end that session; other sockets stay attached.
                        this.forget(message.account);
                        void this.request('close', { account: message.account }, 5000).catch(() => {});
                        receive({ event: 'end', account: message.account, reason: 'error', detail: 'Invalid native account event' });
                    }
                } else if (Number.isSafeInteger(message.id) && typeof message.ok === 'boolean') {
                    const request = this.pending.get(message.id);
                    if (!request) return;
                    this.pending.delete(message.id);
                    clearTimeout(request.timer);
                    request.resolve(message);
                } else {
                    throw new Error('Unexpected native Lite message');
                }
            } catch {
                child.kill();
                finish('Invalid native worker protocol message');
            }
        });
        return child;
    }

    request(op: string, fields: Record<string, unknown>, timeout = 30_000): Promise<Reply> {
        const child = this.ensureStarted();
        const id = ++this.nextId;
        return new Promise((resolve, reject) => {
            const cancel = (message: string) => {
                const request = this.pending.get(id);
                if (!request) return;
                this.pending.delete(id);
                clearTimeout(request.timer);
                reject(new Error(message));
            };
            const timer = setTimeout(() => cancel(`Native Lite ${op} timed out`), timeout);
            this.pending.set(id, { resolve, reject, timer });
            child.stdin.write(JSON.stringify({ ...fields, op, id }) + '\n', error => {
                if (error) cancel('Could not write to native Lite worker');
            });
        });
    }

    shutdown(): void {
        this.child?.kill();
    }
}
