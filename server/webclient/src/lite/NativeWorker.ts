import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import type { BotWorldState } from '#/bot/types.js';
import type { ActionResult } from '#/bot/ActionExecutor.js';
import type { FleetBankFrame } from '../../../../sdk/fleet-telemetry';
import type { SessionEndReason } from './session.js';

type NativeEvent =
    | { event: 'tick'; account: string; state: BotWorldState; filterChat?: number[] }
    | { event: 'bank'; account: string; items: FleetBankFrame['items'] }
    | { event: 'end'; account: string; reason: SessionEndReason };

type Reply = { id: number; ok: boolean; result?: ActionResult; error?: string; kind?: string };
type Pending = { resolve: (reply: Reply) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> };

export const nativeExecutable = fileURLToPath(new URL('../../../lite-rust/target/release/lite-client-rust', import.meta.url));

/** Resolve once for the whole pool. The installed release follows the exact native Git tree. */
function defaultCommand(): string[] {
    if (process.env.RS_LITE_RUST_BIN) return [process.env.RS_LITE_RUST_BIN, '--worker'];
    const root = fileURLToPath(new URL('../../../../', import.meta.url));
    const version = spawnSync('git', ['-C', root, 'rev-parse', '--verify', 'HEAD:server/lite-rust'],
        { encoding: 'utf8', timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'] });
    const tree = version.stdout?.trim();
    if (version.status === 0 && tree && /^[a-f0-9]{40,64}$/.test(tree)) {
        const config = process.env.RS_CONTROL_CONFIG_DIR || join(homedir(), '.config/rs-sdk-control');
        const installed = join(config, 'lite-releases', tree, 'lite-client-rust');
        const binary = existsSync(installed) ? installed : nativeExecutable;
        const info = spawnSync(binary, ['--source-tree'], { encoding: 'utf8', timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'] });
        if (info.status === 0 && info.stdout.trim() === tree) return [binary, '--worker'];
        throw new Error('Install the matching native Lite worker with bash control/install-native-lite.sh');
    }
    if (!existsSync(nativeExecutable)) throw new Error('Native Lite executable missing; build the release or set RS_LITE_RUST_BIN');
    return [nativeExecutable, '--worker'];
}

/** A pool owns one worker process. Account tokens distinguish successive logins of the same bot. */
export class NativeWorker {
    private child?: ChildProcessWithoutNullStreams;
    private nextId = 0;
    private pending = new Map<number, Pending>();
    private listeners = new Map<string, (event: NativeEvent) => void>();
    private previous = new Map<string, BotWorldState>();

    constructor(private readonly command = defaultCommand()) {}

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
        const child = spawn(file, args, { stdio: 'pipe' });
        this.child = child;
        const kill = () => child.kill();
        process.once('exit', kill);
        const finish = () => {
            process.off('exit', kill);
            if (this.child !== child) return;
            this.child = undefined;
            for (const request of this.pending.values()) {
                clearTimeout(request.timer);
                request.reject(new Error('Native Lite worker disconnected'));
            }
            this.pending.clear();
            const sessions = [...this.listeners];
            this.listeners.clear();
            this.previous.clear();
            for (const [account, receive] of sessions) receive({ account, event: 'end', reason: 'disconnected' });
        };
        child.once('error', finish);
        child.once('close', finish);
        child.stdin.on('error', () => { child.kill(); finish(); });
        // The worker protocol exclusively owns stdout. Raw child output can contain account data.
        child.stderr.resume();
        const output = createInterface({ input: child.stdout, crlfDelay: Infinity });
        output.on('line', line => {
            if (this.child !== child) return;
            try {
                const message = JSON.parse(line);
                if (typeof message.account === 'string' && ['tick', 'bank', 'end'].includes(message.event)) {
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
                        receive({ event: 'end', account: message.account, reason: 'error' });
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
                finish();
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
