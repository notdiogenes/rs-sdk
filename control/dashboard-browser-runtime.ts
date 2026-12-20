import { createHash, randomBytes } from 'node:crypto';
import { botCredentials, hostedBotState } from './hosted-bot';
import { fleetAvailability } from './dashboard-live-state';
import type { ManagedProfile } from './dashboard-runtime';
import type { dashboardDemo } from './dashboard-demo';
import type { createPlanManager } from './dashboard-plan-runner';
import { PlanEditConflict } from './dashboard-plan-runner';

type Worker = ReturnType<typeof dashboardDemo>;
type Continuation = { plan?: string; task?: string };
type BrowserWindow = {
    owner?: string; key?: string; pending?: Continuation; deadline: number;
    returning?: boolean; missing?: number; checking?: boolean; ready?: boolean;
};
export type BrowserRequest = { action: 'ticket' | 'claim' | 'refresh' | 'pulse' | 'return'; key?: string; ready?: boolean };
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
    launch(worker: Worker, bot: string, task: string): Promise<void>;
}) {
    const sampleState = deps.sample ?? hostedBotState;
    const windows = new Map<string, BrowserWindow>();
    const tickets = new Map<string, { bot: string; owner: string; expires: number }>();
    const { plans } = deps;
    const switching = (bot: string) => !!windows.get(bot)?.pending || !!windows.get(bot)?.returning;
    function attached(bot: string) {
        if (!windows.has(bot)) windows.set(bot, { deadline: 0, ready: true });
        deps.invalidate();
    }

    async function suspend(bot: string, worker: Worker) {
        const activity = worker.standaloneActivity();
        const state = worker.dashboardActivity(worker.status(bot));
        if (state.starting || state.task?.stopping || state.task?.agentRun || activity?.waiting)
            return conflict('Wait for the activity transition to finish.');
        const paused = plans.active(bot) ? await plans.pause(bot) : undefined;
        if (paused && paused.status !== 'paused' && paused.status !== 'complete') return conflict('The plan could not pause.');
        const resume: Continuation = { plan: paused?.status === 'paused' ? paused.revision : undefined,
            task: activity?.step.task ?? worker.interruptedBrowserTask() };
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
        const owner = createHash('sha256').update(session).digest('hex');
        const profile = await deps.profile(bot);
        if (!profile || profile.name !== bot) return conflict('Unknown bot.');
        const current = windows.get(bot);
        if (body.action === 'pulse') {
            if (!current?.key || current.key !== body.key || current.owner !== owner) return { close: true };
            if (body.ready) current.ready = true;
            return { close: !!current.returning, pending: !!current.pending };
        }
        if (deps.blocked(bot)) return conflict('Finish the active command or release Manual or Agent control first.');
        if (body.action === 'return') {
            if (body.key && body.key !== current?.key) return conflict('This game window is no longer active.');
            if (!current) return conflict('The browser session has ended.');
            current.returning = true;
            deps.invalidate();
            return { ok: true };
        }
        if (body.action === 'ticket') {
            if (current?.key) return conflict('A game window is already open.');
            const key = nonce();
            tickets.set(key, { owner, bot, expires: Date.now() + 120_000 });
            return { key };
        }
        if (body.action === 'refresh') {
            if (!current?.key || current.key !== body.key || current.owner !== owner || current.returning)
                return conflict('This window is no longer active.');
            current.deadline = Date.now() + 45_000;
            current.ready = false;
            current.key = nonce();
            return { ...await botCredentials(bot, profile.directory), key: current.key };
        }
        const ticket = body.key && tickets.get(body.key);
        if (body.action !== 'claim' || !ticket || ticket.owner !== owner || ticket.bot !== bot || ticket.expires <= Date.now())
            return conflict('Open a new window from the bot card.');
        tickets.delete(body.key!);
        return deps.sequence(bot, async () => {
            if (deps.blocked(bot) || windows.get(bot)?.key) return conflict('This bot is busy.');
            const credentials = await botCredentials(bot, profile.directory);
            const worker = deps.worker(profile);
            await deps.primary(profile);
            const entry: BrowserWindow = { checking: true, key: nonce(), owner, deadline: Date.now() + 75_000, pending: {} };
            windows.set(bot, entry);
            try {
                entry.pending = await suspend(bot, worker);
                deps.invalidate();
                return { ...credentials, key: entry.key };
            } catch (error) {
                if (current) windows.set(bot, current);
                else windows.delete(bot);
                throw error;
            } finally { entry.checking = false; }
        });
    }

    async function poll(bot: string, entry: BrowserWindow) {
        const profile = await deps.profile(bot);
        if (!profile || windows.get(bot) !== entry || deps.blocked(bot)) return;
        const worker = deps.worker(profile);
        if (!entry.pending && !worker.isBrowser()) { windows.delete(bot); return; }
        // Network errors and stale frames are not evidence of a closed game socket.
        const sample = await sampleState(bot, profile.directory, !!profile.created);
        if (windows.get(bot) !== entry || deps.blocked(bot)) return;
        const live = fleetAvailability(sample) === 'live';
        const closed = !sample || sample.botStatus === 'dead';
        if (!closed) entry.missing = undefined;
        else entry.missing ??= Date.now();
        if (!entry.returning && entry.pending && entry.ready && live) {
            return deps.sequence(bot, async () => {
                if (windows.get(bot) !== entry || !entry.pending || entry.returning || deps.blocked(bot)) return;
                if (!worker.isBrowser()) await worker.attachBrowser(bot);
                await resume(bot, worker, entry.pending);
                entry.pending = undefined;
                entry.deadline = 0;
            });
        }
        if (live && entry.ready) entry.deadline = 0;
        if (!entry.returning && entry.deadline && Date.now() >= entry.deadline) entry.returning = true;
        // A player-opened external client has no Fleet Desk page to receive a close request.
        // Only an explicit Return action may replace that still-live session.
        const replaceExternal = !!entry.returning && !entry.key;
        if (!replaceExternal && (!closed || !entry.returning && (entry.deadline || Date.now() - entry.missing! < 8_000))) return;
        await deps.sequence(bot, async () => {
            if (windows.get(bot) !== entry || deps.blocked(bot)) return;
            if (!entry.returning && entry.deadline) return;
            if (!entry.pending) entry.pending = await suspend(bot, worker);
            entry.returning = true;
            if (!worker.status(bot).client) await worker.startVps(bot, replaceExternal);
            if (worker.isBrowser()) {
                // A new browser connected between the last sample and the VPS start.
                entry.returning = false;
                entry.ready = true;
                return;
            }
            await resume(bot, worker, entry.pending);
            windows.delete(bot);
        });
    }
    async function check() {
        const requests: Promise<void>[] = [];
        for (const [key, ticket] of tickets) if (ticket.expires <= Date.now()) tickets.delete(key);
        for (const [bot, entry] of windows) {
            if (entry.checking) continue;
            entry.checking = true;
            requests.push(poll(bot, entry).catch(() => {
                // Retry against the same owner. Never assume the client died on a failed request.
            }).finally(() => { entry.checking = false; }));
        }
        await Promise.all(requests);
    }
    const timer = setInterval(check, 1500);
    timer.unref();
    return { request, attached, switching, check,
        location: (bot: string) => {
            const entry = windows.get(bot);
            return !entry ? 'VPS' : entry.returning ? 'Returning' : entry.pending ? 'Opening' : 'Browser';
        },
        cancel(bot: string) { windows.delete(bot); },
        dispose() { clearInterval(timer); },
    };
}
