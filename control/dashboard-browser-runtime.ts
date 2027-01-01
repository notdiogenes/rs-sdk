import { Database } from 'bun:sqlite';
import { createHash, randomBytes } from 'node:crypto';
import { botCredentials, hostedBotState } from './hosted-bot';
import { browserLoginGraceMs, fleetAvailability, newerBrowserState, preferBrowserState } from './dashboard-live-state';
import type { ManagedProfile } from './dashboard-runtime';
import type { dashboardDemo } from './dashboard-demo';
import type { createPlanManager } from './dashboard-plan-runner';
import { PlanEditConflict } from './dashboard-plan-runner';

type Worker = ReturnType<typeof dashboardDemo>;
type Continuation = { plan?: string; task?: string };
type BrowserWindow = {
    reservation?: symbol;
    owner?: string; keyHash?: string; pending?: Continuation; deadline: number;
    requestedAt?: number; openingAt?: number; problem?: string;
    returning?: boolean; missing?: number; unavailable?: number; checking?: boolean; ready?: boolean;
};
export type BrowserRequest = { action: 'ticket' | 'claim' | 'refresh' | 'pulse' | 'return'; key?: string; ready?: boolean };
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const nonce = () => randomBytes(32).toString('hex');
const conflict = (message: string): never => {
    const error = new PlanEditConflict(message);
    error.name = 'PlanEditConflict';
    throw error;
};

export function browserHandoffs(deps: {
    plans: Pick<ReturnType<typeof createPlanManager>, 'active' | 'get' | 'pause' | 'resume'>;
    profile(name: string): Promise<ManagedProfile | null>;
    worker(profile: ManagedProfile): Worker;
    blocked(name: string): boolean;
    primary(profile: ManagedProfile): Promise<void>;
    sequence<T>(name: string, run: () => Promise<T>): Promise<T>;
    invalidate(): void;
    sample?: typeof hostedBotState;
    retryDelay?: (ms: number) => Promise<unknown>;
    databasePath?: string;
    launch(worker: Worker, bot: string, task: string): Promise<void>;
}) {
    const sampleState = deps.sample ?? hostedBotState;
    const windows = new Map<string, BrowserWindow>();
    // Save only window identity hashes and handoff state. Never store login credentials
    // or reusable window keys. Re-establish the worker from a new gateway reading.
    const db = deps.databasePath ? new Database(deps.databasePath) : undefined;
    db?.exec('CREATE TABLE IF NOT EXISTS handoffs (bot TEXT PRIMARY KEY, data TEXT NOT NULL)');
    for (const row of db?.query<{ bot: string; data: string }, []>('SELECT bot, data FROM handoffs').all() ?? []) {
        const entry: BrowserWindow = JSON.parse(row.data);
        entry.pending ??= {};
        windows.set(row.bot, entry);
    }
    function save(bot: string, entry: BrowserWindow) {
        if (windows.get(bot) !== entry) return;
        const { owner, keyHash, pending, deadline, returning, requestedAt, openingAt, ready } = entry;
        db?.query('INSERT OR REPLACE INTO handoffs VALUES (?, ?)').run(bot,
            JSON.stringify({ owner, keyHash, pending, deadline, returning, requestedAt, openingAt, ready }));
    }
    function forget(bot: string) {
        db?.query('DELETE FROM handoffs WHERE bot = ?').run(bot);
        windows.delete(bot);
        deps.invalidate();
    }
    const tickets = new Map<string, { bot: string; owner: string; expires: number }>();
    const { plans } = deps;
    function switching(bot: string, reservation?: symbol) {
        const entry = windows.get(bot);
        return !!(entry?.pending || entry?.returning) && (!reservation || entry.reservation !== reservation);
    }
    function attached(bot: string) {
        if (!windows.has(bot)) {
            const entry = { deadline: 0, ready: true };
            windows.set(bot, entry);
            save(bot, entry);
        }
        deps.invalidate();
    }

    // Discovery is only offered by the roster for a live, unmanaged gateway frame.
    // Check again under the same per-account lock used by command and mode changes.
    async function discover(bot: string) {
        if (windows.has(bot) || deps.blocked(bot)) return;
        await deps.sequence(bot, async () => {
            const profile = await deps.profile(bot);
            if (!profile || windows.has(bot) || deps.blocked(bot)) return;
            const worker = deps.worker(profile);
            if (worker.status(bot).client) return;
            const sample = await sampleState(bot, profile.directory, !!profile.created);
            if (windows.has(bot) || deps.blocked(bot) || fleetAvailability(sample) !== 'live') return;
            worker.checkIdleCommand(bot);
            if (!worker.status(bot).client) await worker.attachBrowser(bot);
        });
    }

    async function suspend(bot: string, worker: Worker, recoverStart = false) {
        const activity = worker.standaloneActivity();
        const state = worker.dashboardActivity(worker.status(bot));
        if ((state.starting && !recoverStart) || state.startingAgentRun || state.task?.stopping || state.task?.agentRun || activity?.waiting)
            return conflict('Wait for the activity transition to finish.');
        const paused = plans.active(bot) ? await plans.pause(bot) : undefined;
        if (paused && paused.status !== 'paused' && paused.status !== 'complete') return conflict('The plan could not pause.');
        const resume: Continuation = { plan: paused?.status === 'paused' ? paused.revision : undefined,
            task: activity?.step.task ?? state.starting ?? worker.interruptedBrowserTask() };
        await worker.takeOffline();
        return resume;
    }

    async function resume(bot: string, worker: Worker, saved: Continuation) {
        if (saved.plan) {
            const plan = plans.get(bot);
            if (plan?.status === 'paused' && plan.revision === saved.plan) plans.resume(bot);
        } else if (saved.task) await deps.launch(worker, bot, saved.task);
        deps.invalidate();
    }

    async function request(bot: string, session: string, body: BrowserRequest) {
        const owner = digest(session);
        const keyHash = body.key && digest(body.key);
        const profile = await deps.profile(bot);
        if (!profile || profile.name !== bot) return conflict('Unknown bot.');
        const current = windows.get(bot);
        if (body.action === 'pulse') {
            if (!current?.keyHash || current.keyHash !== keyHash || current.owner !== owner) return { close: true };
            if (body.ready && !current.ready) {
                current.ready = true;
                save(bot, current);
            }
            return { close: !!current.returning, pending: !!current.pending };
        }
        if (deps.blocked(bot)) return conflict('Finish the active command or release Manual or Agent control first.');
        if (body.action === 'return') {
            if (body.key && (keyHash !== current?.keyHash || owner !== current?.owner)) return conflict('This game window is no longer active.');
            if (!current) return conflict('The browser session has ended.');
            current.returning = true;
            current.requestedAt ??= Date.now();
            save(bot, current);
            deps.invalidate();
            return { ok: true };
        }
        if (body.action === 'ticket') {
            if (current) return conflict('A game window is already open.');
            const key = nonce();
            tickets.set(key, { owner, bot, expires: Date.now() + 120_000 });
            return { key };
        }
        if (body.action === 'refresh') {
            if (!current?.keyHash || current.keyHash !== keyHash || current.owner !== owner || current.returning)
                return conflict('This window is no longer active.');
            current.deadline = Date.now() + 45_000;
            current.ready = false;
            const key = nonce();
            current.keyHash = digest(key);
            current.openingAt = Date.now();
            save(bot, current);
            return { ...await botCredentials(bot, profile.directory), key };
        }
        const ticket = body.key && tickets.get(body.key);
        if (body.action !== 'claim' || !ticket || ticket.owner !== owner || ticket.bot !== bot || ticket.expires <= Date.now())
            return conflict('Open a new window from the bot card.');
        tickets.delete(body.key!);
        return deps.sequence(bot, async () => {
            if (deps.blocked(bot) || windows.has(bot)) return conflict('This bot is busy.');
            const credentials = await botCredentials(bot, profile.directory);
            const worker = deps.worker(profile);
            await deps.primary(profile);
            const key = nonce();
            const entry: BrowserWindow = { checking: true, keyHash: digest(key), owner, deadline: Date.now() + 75_000, pending: {} };
            windows.set(bot, entry);
            try {
                entry.pending = await suspend(bot, worker);
                entry.openingAt = Date.now();
                save(bot, entry);
                deps.invalidate();
                return { ...credentials, key };
            } catch (error) {
                windows.delete(bot);
                throw error;
            } finally { entry.checking = false; }
        });
    }

    async function poll(bot: string, entry: BrowserWindow, forWork = false, reservation?: symbol) {
        // Work requests already hold the per-bot lock.
        const commit = (run: () => Promise<void>) => forWork ? run() : deps.sequence(bot, run);
        const profile = await deps.profile(bot);
        if (!profile || windows.get(bot) !== entry || entry.reservation || deps.blocked(bot)) return;
        const worker = deps.worker(profile);
        if (!entry.pending && !worker.isBrowser()) { forget(bot); return; }
        if (entry.pending && !worker.isBrowser() && worker.status(bot).client && !entry.returning) {
            // An independent launch must not close an opening browser window.
            // Wait out its bounded login grace before accepting the managed fallback.
            if (entry.openingAt !== undefined && Date.now() - entry.openingAt < browserLoginGraceMs) return;
            // A live browser still wins: the server may be in the process of
            // disconnecting the managed client. Preserve the window identity.
            const external = await sampleState(bot, profile.directory, !!profile.created).catch(() => undefined);
            if (windows.get(bot) !== entry || entry.reservation || deps.blocked(bot)) return;
            const managed = worker.status(bot).client;
            if (managed && worker.activeGroupId?.() && process.env.RS_FLEET_GATEWAY !== 'hosted' &&
                newerBrowserState(external, managed.startedAt)) return;
            if (!worker.isBrowser() && worker.status(bot).client && entry.pending) {
                await resume(bot, worker, entry.pending);
                forget(bot);
                return;
            }
        }
        const explicit = entry.requestedAt !== undefined;
        const replaceExternal = explicit && (!entry.keyHash || Date.now() - entry.requestedAt! >= 8_000);
        const recovering = entry.returning && !explicit && !!entry.pending;
        const sampleBrowser = () => sampleState(bot, profile.directory, !!profile.created);
        const sample = replaceExternal || recovering ? null : forWork
            ? await preferBrowserState(sampleBrowser, deps.retryDelay, browserLoginGraceMs)
            : await sampleBrowser().catch(() => undefined);
        if (windows.get(bot) !== entry || entry.reservation || deps.blocked(bot)) return;
        const live = fleetAvailability(sample) === 'live';
        const closed = sample === null || sample?.botStatus === 'dead';
        const working = () => !!(entry.pending?.plan || entry.pending?.task || plans.active(bot) ||
            worker.standaloneActivity() || worker.dashboardActivity(worker.status(bot)).starting || worker.interruptedBrowserTask());
        if (live || !working()) entry.unavailable = undefined;
        else entry.unavailable ??= Date.now();
        if (!closed) entry.missing = undefined;
        else entry.missing ??= Date.now();
        // A delayed popup pulse must not hide a game that is already publishing.
        // Reject old frames from before the previous client was detached.
        if (live && !entry.returning && !entry.ready && entry.openingAt !== undefined &&
            Date.now() - entry.openingAt >= 4_000 && Date.now() - sample!.stateAge > entry.openingAt) {
            entry.ready = true;
        }
        if (!entry.returning && entry.pending && entry.ready && live) {
            return commit(async () => {
                if (windows.get(bot) !== entry || !entry.pending || entry.returning || deps.blocked(bot)) return;
                if (!worker.isBrowser()) await worker.attachBrowser(bot);
                await resume(bot, worker, entry.pending);
                entry.pending = undefined;
                entry.deadline = 0;
                entry.problem = undefined;
                save(bot, entry);
                deps.invalidate();
            });
        }
        if (live && entry.ready && entry.deadline) {
            entry.deadline = 0;
            save(bot, entry);
        }
        const timedOut = !!entry.deadline && Date.now() >= entry.deadline;
        entry.problem = sample === undefined ? 'Handoff failed' :
            !live && !closed && (!entry.deadline || timedOut) ? 'Stale game state' : undefined;
        // A socket without a usable player cannot run work. Allow brief outages
        // and a longer login grace for a deliberately opened/refreshed window.
        const fallback = !live && !explicit && (forWork || (entry.unavailable !== undefined &&
            Date.now() - entry.unavailable >= 8_000 && (!entry.deadline || timedOut ||
                Date.now() - (entry.openingAt ?? Date.now()) >= browserLoginGraceMs)));
        if (!entry.returning && timedOut && closed) entry.returning = true;
        if (!fallback && !replaceExternal && (!closed || !entry.returning && (entry.deadline || Date.now() - entry.missing! < 8_000))) return;
        await commit(async () => {
            if (windows.get(bot) !== entry || entry.reservation || deps.blocked(bot)) return;
            if (!entry.returning && !fallback && entry.deadline) return;
            if (fallback && !forWork && (entry.unavailable === undefined || !working())) return;
            // The earlier sample can go stale while waiting for the account lock.
            // A usable SDK at the last decision always wins over automatic fallback.
            if (!explicit && (fallback || closed) && !recovering) {
                const latest = await sampleBrowser().catch(() => undefined);
                if (windows.get(bot) !== entry || entry.reservation || deps.blocked(bot)) return;
                if (fleetAvailability(latest) === 'live') {
                    entry.unavailable = undefined;
                    entry.missing = undefined;
                    entry.problem = undefined;
                    deps.invalidate();
                    return;
                }
            }
            if (forWork && !working() && !entry.returning) {
                // Let the requesting command or activity own login and readiness.
                if (worker.isBrowser()) {
                    worker.checkIdleCommand(bot);
                    await worker.takeOffline();
                }
                forget(bot);
                return;
            }
            if (!entry.pending) entry.pending = await suspend(bot, worker, fallback);
            else if (worker.isBrowser()) {
                // A previous attach succeeded but resuming the activity failed.
                const interrupted = await suspend(bot, worker, fallback);
                entry.pending = { plan: interrupted.plan ?? entry.pending.plan, task: interrupted.task ?? entry.pending.task };
            }
            entry.returning = true;
            save(bot, entry);
            if (reservation && fallback) {
                // The command gets the idle client first. Polling resumes the
                // saved work after the command releases its busy flag.
                entry.reservation = reservation;
                return;
            }
            // Automatic recovery still takes the normal browser-first start path.
            // Only the operator's explicit Return to VPS can replace a live SDK.
            if (!worker.status(bot).client) await worker.startVps(bot, replaceExternal);
            if (worker.isBrowser()) {
                // A new browser connected between the last sample and the VPS start.
                entry.returning = false;
                entry.requestedAt = undefined;
                entry.ready = true;
                entry.deadline = 0;
                save(bot, entry);
                return;
            }
            await resume(bot, worker, entry.pending);
            forget(bot);
        });
    }
    async function prepareForWork(bot: string, locked = false, reservation?: symbol) {
        const prepare = async () => {
            const entry = windows.get(bot);
            if (entry && !entry.returning) await poll(bot, entry, true, reservation);
        };
        if (windows.has(bot)) await (locked ? prepare() : deps.sequence(bot, prepare));
    }
    async function withCommand<T>(bots: string[], submit: (reservation: symbol) => T) {
        const reservation = Symbol();
        try {
            const checks = await Promise.allSettled(bots.map(bot => prepareForWork(bot, false, reservation)));
            for (const check of checks) if (check.status === 'rejected') throw check.reason;
            return submit(reservation);
        } finally {
            for (const bot of bots) {
                const entry = windows.get(bot);
                if (entry?.reservation === reservation) entry.reservation = undefined;
            }
        }
    }
    async function check() {
        const requests: Promise<void>[] = [];
        for (const [key, ticket] of tickets) if (ticket.expires <= Date.now()) tickets.delete(key);
        for (const [bot, entry] of windows) {
            if (entry.checking) continue;
            entry.checking = true;
            requests.push(poll(bot, entry).catch(() => {
                if (windows.get(bot) !== entry) return;
                if (!entry.problem) console.error('Fleet Desk could not verify browser handoff for', bot);
                entry.problem = 'Handoff failed';
                deps.invalidate();
            }).finally(() => { entry.checking = false; }));
        }
        await Promise.all(requests);
    }
    const timer = setInterval(check, 1500);
    timer.unref();
    return { request, attached, discover, switching, check, prepareForWork, withCommand,
        opening: (bot: string) => {
            const entry = windows.get(bot);
            return !!entry && !entry.returning && !!entry.deadline && Date.now() < entry.deadline;
        },
        problem: (bot: string) => windows.get(bot)?.problem,
        location: (bot: string) => {
            const entry = windows.get(bot);
            return !entry ? 'VPS' : entry.returning ? 'Returning' : entry.pending ? 'Opening' : 'Browser';
        },
        cancel: forget,
        dispose() { clearInterval(timer); db?.close(); },
    };
}
