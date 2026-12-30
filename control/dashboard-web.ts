import { pvpHandler } from './dashboard-pvp';
import { publicPvpHandler } from './dashboard-public-pvp';
import { castleHandler } from '../castle-wars/management';
import { dirname, join } from 'node:path';
import { Database } from 'bun:sqlite';
import type { Snapshot } from './dashboard-runtime';
import type { ControllerStatus } from './dashboard-activity';
import type { Plan } from './dashboard-plan-runner';
import type { BankSnapshot } from './dashboard-fleet-stats';
import { dashboardPresentation } from './dashboard-presentation';
import { loadQuestCatalog, type QuestColumn } from './dashboard-quests';
import { readTaskActivity } from './dashboard-task-activity';
import type { LastActivity } from './dashboard-last-activity';
import { consoleAccess } from './dashboard-console';
import { dashboardSessions } from './dashboard-session';
import { itemArt } from './dashboard-item-art';
import { worldMapImages } from './dashboard-travel-map';
import { previewTravel, travelTileProblem, type TravelReading } from './dashboard-travel-route';
import { mapBookmarks } from './dashboard-map-bookmarks';
import { inBounds } from '../sdk/navgrid/format';
import { dashboardWorkerRestart } from './dashboard-worker-restart';

type CallSupervisor = (request: Request) => Promise<Response>;
type LoadPresentation = ReturnType<typeof dashboardPresentation>;
type Authenticate = ReturnType<typeof dashboardSessions>['authenticate'];
type ReadPlan = (bot: string) => Plan | null;
type Item = { id: number; slot: number; name: string; count: number };

const itemSpriteBase = 'https://rs-sdk.maxbittker.com/sprite/item/';
const displayTimeZone = 'America/New_York';
const refreshSeconds = 15;
const noStore = { 'Cache-Control': 'no-store' };

function withItemSprites(snapshot: { items: Item[] }) {
    return { ...snapshot, items: snapshot.items.map(item => ({
        ...item,
        spriteUrl: Number.isInteger(item.id) && item.id >= 0 && item.id <= 999_999
            ? `${itemSpriteBase}${item.id}.png` : null,
    })) };
}

function jsonError(error: string, status: number) {
    return Response.json({ error }, { status, headers: noStore });
}

function signInPage(nonce: string) {
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Fleet Desk · Sign in</title>
<style>
    :root{color-scheme:dark;font:16px/1.45 "Segoe UI",system-ui,sans-serif;color:#efeae0;background:#151412}
    body{margin:0;min-height:100vh;display:grid;place-items:center;padding:16px;box-sizing:border-box}
    main{width:min(100%,380px);padding:24px;box-sizing:border-box;border:1px solid #39352e;border-radius:12px;background:#211f1b}
    h1{margin:0 0 20px;font-size:24px}
    form{display:grid;gap:10px}
    input,button{font:inherit;color:inherit;background:#26231e;border:1px solid #544b3d;border-radius:7px;padding:9px 12px}
    button{justify-self:start;color:#fae4bd;background:#3b3020;cursor:pointer}
    input:focus-visible,button:focus-visible{outline:2px solid #e1b56b;outline-offset:2px}
    button:disabled{opacity:.6;cursor:default}
    p{margin:0;color:#cabcaa;font-size:14px}p:empty{display:none}
</style>
</head>
<body>
<main>
    <h1>Fleet Desk</h1>
    <form id="dashboard-sign-in-page" method="post">
        <label for="dashboard-password">Dashboard password</label>
        <input id="dashboard-password" type="password" autocomplete="current-password" required disabled>
        <button type="submit" disabled>Sign in</button>
        <p role="status"></p>
    </form>
</main>
<script nonce="${nonce}" data-revision="">
    const form = document.querySelector('#dashboard-sign-in-page');
    const password = form.querySelector('input');
    const submit = form.querySelector('button');
    const message = form.querySelector('[role="status"]');
    const setupCode = /^#setup=([a-f0-9]{64})$/.exec(location.hash)?.[1];
    if (setupCode) history.replaceState(null, '', location.pathname + location.search);
    let configured = true;

    async function sessionRequest(action, payload) {
        const response = await fetch('/bots/activity?session=' + action, {
            cache: 'no-store', credentials: 'same-origin', redirect: 'error', signal: AbortSignal.timeout(15000),
            ...(payload && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
        });
        const state = await response.json();
        if (!response.ok) throw new Error(state.error || 'Dashboard sign-in is unavailable.');
        return state;
    }

    sessionRequest('status').then(state => {
        configured = state.configured;
        if (!configured && !setupCode) {
            message.textContent = 'Open your one-time dashboard setup link.';
            return;
        }
        if (!configured) {
            password.autocomplete = 'new-password';
            password.minLength = 12;
            submit.textContent = 'Set password and sign in';
        }
        password.disabled = submit.disabled = false;
    }).catch(() => { message.textContent = 'Dashboard sign-in is temporarily unavailable.'; });

    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (submit.disabled) return;
        submit.disabled = true;
        message.textContent = '';
        try {
            await sessionRequest(configured ? 'login' : 'setup',
                configured ? { password: password.value } : { password: password.value, code: setupCode });
            location.reload();
        } catch (error) {
            message.textContent = error.message;
            submit.disabled = false;
        } finally {
            password.value = '';
        }
    });
</script>
</body>
</html>`;
}

function trainingActivity(label: string, bot: string, readPlan: ReadPlan) {
    const match = /^(Stopping )?(?:Train Hitpoints|Training Hitpoints(?: to 60)?)$/.exec(label);
    if (!match) return label;
    const plan = readPlan(bot);
    const work = plan?.status === 'running' ? plan.work : undefined;
    const finish = work?.task === 'train-hitpoints' ? work.finish : undefined;
    const goal = finish?.type === 'level' && finish.skill === 'Hitpoints' ? ` to ${finish.level}` : '';
    return `${match[1] ?? ''}Training Hitpoints${goal}`;
}

async function supervisorRequest(path: string, request?: Request) {
    const headers = new Headers();
    if (request) {
        for (const name of ['Authorization', 'Cookie', 'Content-Type', 'Origin']) {
            const value = request.headers.get(name);
            if (value !== null) headers.set(name, value);
        }
    }
    return new Request('http://fleet-supervisor' + path, {
        method: request?.method,
        headers,
        body: request?.body ? await request.arrayBuffer() : undefined,
        signal: request?.signal,
    });
}

export function dashboardWebHandler(worker: CallSupervisor, presentation: LoadPresentation,
    auditDatabase: () => Database, questCatalog: QuestColumn[], authenticate: Authenticate, readPlan: ReadPlan = () => null,
    restartWorker?: ReturnType<typeof dashboardWorkerRestart>, plannerDirectory = '/run/rs-sdk-fleet-runtime',
    bookmarks = mapBookmarks(':memory:'), fightArchive?: string) {
    const managePvp = pvpHandler(authenticate, fightArchive);
    const playPublicPvp = fightArchive && publicPvpHandler(fightArchive);
    const manageCastle = castleHandler(authenticate);
    const call = async (path: string, request?: Request) => worker(await supervisorRequest(path, request));

    async function audit(request: Request, params: URLSearchParams) {
        const headers: Record<string, string> = { ...noStore };
        if (request.method !== 'GET' && request.method !== 'POST') {
            return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, POST' } });
        }
        const format = params.get('format') ?? 'json';
        if (format !== 'json' && format !== 'html') return jsonError('Use format=json or format=html.', 400);
        if (params.has('password')) return jsonError('Send password in the JSON body of a POST request.', 400);
        if (request.method === 'POST' && request.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
            return jsonError('Send password in an application/json body.', 415);
        }
        const access = await call('/internal/audit-access', request);
        const signInRedirect = format === 'html' && request.method === 'GET' && access.status === 401;
        if (!access.ok && !signInRedirect) return access;
        const cookie = access.headers.get('Set-Cookie');
        if (request.method === 'POST' && !cookie) return jsonError('Dashboard sign-in is unavailable.', 503);
        if (cookie) headers['Set-Cookie'] = cookie;
        const view = await presentation();
        if (format === 'html') {
            return new Response(null, { status: 303, headers: { ...headers, Location: view.auditDashboardLocation(params) } });
        }
        try {
            const report = view.readDashboardAudit(auditDatabase(), Date.now(), params);
            return report ? Response.json(report, { headers }) : Response.json({ error: 'Run not found.' }, { status: 404, headers });
        } catch (error) {
            const invalid = error instanceof Error && /^(Invalid \w+|Unknown audit mode)$/.test(error.message);
            return Response.json({ error: invalid ? error.message : 'Audit history is temporarily unavailable.' },
                { status: invalid ? 400 : 503, headers });
        }
    }

    return async function handle(request: Request) {
        const { pathname, search, searchParams } = new URL(request.url);
        if (pathname === '/pvp') {
            try { return playPublicPvp ? await playPublicPvp(request) : jsonError('Arena unavailable.', 503); }
            catch { return jsonError('Arena is temporarily unavailable.', 503); }
        }
        if (pathname === '/bots/activity') {
            try {
                const view = searchParams.get('view');
                if (view === 'pvp') {
                    if (['public-status', 'public-enable', 'public-disable'].includes(searchParams.get('op') ?? ''))
                        return playPublicPvp ? await playPublicPvp.control(request, authenticate) : jsonError('Public Arena unavailable.', 503);
                    return await managePvp(request);
                }
                if (view === 'castle-wars') return await manageCastle(request);
                const dataView = !searchParams.has('demo') && !searchParams.get('session');
                if (dataView && view === 'item-art') {
                    if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } });
                    if (!await authenticate(request)) return jsonError('Sign in to view item art.', 401);
                    if (searchParams.get('v') !== itemArt.version) return jsonError('Unknown item art version.', 404);
                    const sheet = Bun.file(new URL('./dashboard-items.webp', import.meta.url));
                    return new Response(sheet, { headers: {
                        'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=31536000, immutable',
                        'X-Content-Type-Options': 'nosniff',
                    } });
                }
                if (dataView && view === 'map-bookmarks') {
                    const session = await authenticate(request);
                    if (!session) return jsonError('Sign in to use bookmarks.', 401);
                    return await bookmarks(request, session, plannerDirectory);
                }
                if (dataView && (view === 'travel-map' || view === 'travel-route' || view === 'travel-tile')) {
                    if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } });
                    const session = await authenticate(request);
                    if (!session) return jsonError('Sign in to preview travel.', 401);
                    const headers = { ...noStore, 'Set-Cookie': session };
                    if (view === 'travel-map') {
                        const { bytes, images } = await worldMapImages();
                        const id = searchParams.get('sheet');
                        if (id !== null) {
                            const image = images.get(id);
                            if (!image) return jsonError('Unknown map image.', 404);
                            return new Response(image, { headers: {
                                'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=31536000, immutable',
                            } });
                        }
                        return new Response(bytes, { headers: { ...headers, 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' } });
                    }
                    const selecting = view === 'travel-tile' || ['x', 'z', 'level'].some(key => searchParams.has(key));
                    const number = (key: string) => {
                        const raw = searchParams.get(key);
                        return raw && /^\d{1,5}$/.test(raw) ? Number(raw) : NaN;
                    };
                    const to = { x: number('x'), z: number('z'), level: number('level') };
                    if (selecting && !inBounds(to.x, to.z, to.level)) return jsonError('Invalid map coordinates or floor.', 400);
                    if (view === 'travel-tile') {
                        const problem = await travelTileProblem(to, plannerDirectory, request.signal);
                        return Response.json(problem ? { status: 'invalid', message: problem } : { status: 'valid' }, { headers });
                    }
                    const bot = searchParams.get('bot');
                    if (!bot) return jsonError('Choose a bot.', 400);
                    const state = await call('/internal/travel-state?bot=' + encodeURIComponent(bot) + (selecting ? '&gear=1' : ''));
                    if (!state.ok) return jsonError('Bot location unavailable.', state.status);
                    const reading = await state.json() as TravelReading;
                    const result = selecting ? await previewTravel(reading, to, plannerDirectory,
                        AbortSignal.any([request.signal, AbortSignal.timeout(12_000)])) : {};
                    return Response.json({ from: reading.from, ...result }, { headers });
                }
                if (dataView && view === 'audit') return await audit(request, searchParams);
                if (dataView && view === 'worker-restart' && restartWorker) return await restartWorker(request);

                const response = await call('/bots/activity' + search, request);
                if (!dataView || !response.ok) return response;
                const bot = searchParams.get('bot');
                if (view === 'diagnostics' && bot && request.method === 'GET') {
                    const report = await response.json() as { reading?: { bot: string; controller?: Pick<ControllerStatus, 'task'> } };
                    const task = report.reading?.controller?.task;
                    if (task?.name === 'train-hitpoints' && task.activity) {
                        task.activity = trainingActivity(task.activity, report.reading?.bot ?? bot, readPlan);
                    }
                    const headers = new Headers(response.headers);
                    headers.delete('Content-Length');
                    return Response.json(report, { status: response.status, headers });
                }
                if (view === 'bank') {
                    const report = await response.json() as { bot: string; bank: BankSnapshot | null };
                    const bank = report.bank;
                    const headers = new Headers(response.headers);
                    headers.delete('Content-Length');
                    return Response.json({
                        ...report, bank: bank?.items ? { ...bank, ...withItemSprites({ items: bank.items }) } : bank,
                    }, { status: response.status, headers });
                }
                if (view !== 'inventory' && view !== 'equipment') return response;
                type ItemSnapshot = { items: Item[] };
                const data = await response.json() as ItemSnapshot | { message: string; inventory: ItemSnapshot };
                const { status } = response;
                const headers = new Headers(response.headers);
                headers.delete('Content-Length');
                const result = 'inventory' in data ? { ...data, inventory: withItemSprites(data.inventory) } : withItemSprites(data);
                return Response.json(result, { status, headers });
            } catch {
                return jsonError('Dashboard data is temporarily unavailable.', 503);
            }
        }
        if (pathname !== '/bots') return new Response(null, { status: 404 });
        if (request.method !== 'GET' && request.method !== 'HEAD') {
            return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
        }
        const nonce = crypto.randomUUID();
        const headers: Record<string, string> = {
            ...noStore,
            Vary: 'Cookie',
            'Content-Type': 'text/html; charset=utf-8',
            'Content-Security-Policy': `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; connect-src 'self'; img-src ${itemSpriteBase}; form-action 'none'; base-uri 'none'; frame-ancestors 'none'`,
            'X-Content-Type-Options': 'nosniff',
            'X-Robots-Tag': 'noindex',
        };
        const session = await authenticate(request).catch(() => undefined);
        if (!session) return new Response(request.method === 'HEAD' ? null : signInPage(nonce), { headers });
        headers['Content-Security-Policy'] += "; frame-src 'self'";
        headers['Set-Cookie'] = session;

        let data: Snapshot | undefined;
        const taskActivity = new Map<string, LastActivity>();
        let snapshotPath = '/internal/fleet-snapshot';
        if (request.method === 'GET') {
            const after = searchParams.get('snapshotAfter');
            snapshotPath += after && /^\d{13}$/.test(after) ? `?after=${after}` : '?fresh=1';
        }
        try {
            const response = await call(snapshotPath);
            if (response.ok) {
                data = await response.json() as Snapshot;
                for (const bot of data.bots) {
                    const label = trainingActivity(bot.activity, bot.name, readPlan);
                    if (bot.control?.label === bot.activity) bot.control.label = label;
                    bot.activity = label;
                }
            }
        } catch { /* Render the unavailable page until the supervisor is reachable. */ }
        const { fleetPage, fleetStyle, controls, revision } = await presentation();
        if (request.method === 'GET') {
            for (const bot of data?.bots ?? []) {
                const control = bot.control;
                if (bot.status !== 'Online' || !control?.running || control.transitioning || !control.startedAt) continue;
                const startedAt = Date.parse(control.startedAt);
                if (!Number.isFinite(startedAt)) continue;
                try {
                    const latest = readTaskActivity(auditDatabase(), bot.name, startedAt);
                    if (latest) taskActivity.set(bot.name, latest);
                } catch { /* Observed game activity is available without the task trace. */ }
            }
        }
        return new Response(request.method === 'HEAD' ? null : fleetPage({
            nonce, revision, data, taskActivity, questCatalog, fleetStyle, controls, refreshSeconds, displayTimeZone,
        }), {
            status: data ? 200 : 503,
            headers,
        });
    };
}

export async function startDashboardWeb(runtimeDir: string, worker: CallSupervisor, plannerDirectory?: string) {
    const presentation = dashboardPresentation(import.meta.dir, runtimeDir);
    const questCatalog = await loadQuestCatalog();
    await presentation();
    let db: Database | undefined;
    let planDb: Database | undefined;
    const readPlan: ReadPlan = bot => {
        try {
            planDb ??= new Database(join(runtimeDir, 'activity-plans.sqlite'), { readonly: true });
            const row = planDb.query<{ data: string }, [string]>('SELECT data FROM activity_plan WHERE bot = ?').get(bot);
            return row ? JSON.parse(row.data) as Plan : null;
        } catch {
            return null;
        }
    };
    const { authenticate } = dashboardSessions(runtimeDir, async () => {
        throw new Error('Dashboard enrollment is managed by the worker.');
    }, join(import.meta.dir, 'dashboard-enrollment.json'));
    const handle = dashboardWebHandler(worker, presentation, () =>
        db ??= new Database(join(runtimeDir, 'activity-audit.sqlite'), { readonly: true }), questCatalog, authenticate, readPlan,
        dashboardWorkerRestart(authenticate), plannerDirectory, mapBookmarks(join(runtimeDir, 'map-bookmarks.sqlite')),
        join(runtimeDir, 'pvp-fights'));
    const access = consoleAccess(runtimeDir, authenticate);
    return Bun.serve({
        hostname: '127.0.0.1', port: 3721, maxRequestBodySize: 16_384,
        fetch(request) {
            const url = new URL(request.url);
            if (url.pathname === '/internal/console-auth') return access(request, true);
            if (url.pathname === '/bots/activity' && url.search === '?view=terminal') return access(request, false);
            return handle(request);
        },
    });
}

if (import.meta.main) {
    const [runtimeDir, socket] = process.argv.slice(2);
    if (!runtimeDir || !socket) throw new Error('Expected the dashboard runtime directory and private supervisor socket');
    const planners = dirname(socket) === '/run/rs-sdk-fleet-supervisor' ? '/run/rs-sdk-fleet-runtime' : dirname(socket);
    await startDashboardWeb(runtimeDir, request => fetch(request, { unix: socket, redirect: 'manual' }), planners);
}
