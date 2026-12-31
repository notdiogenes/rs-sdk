import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { isIP } from 'node:net';
import { publicPvpEndpoint, pvpHandler, pruneGuestFights, recordGuestIp } from './dashboard-pvp';

const cookieName = '__Secure-rs-sdk-pvp';
const idleMs = 90_000;
const lifetimeMs = 30 * 60_000;
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
const json = (data: object, status = 200, extra = {}) => Response.json(data, { status, headers: { ...headers, ...extra } });
const cookie = (id: string) => cookieName + '=' + id + '; Path=/pvp; HttpOnly; Secure; SameSite=Strict; Max-Age=' +
    (id ? lifetimeMs / 1000 : 0);
const readOps = new Set(['online', 'status', 'state', 'play', 'asset', 'client', 'worker', 'bridge', 'midi']);
const writeOps = new Set(['open', 'read', 'send', 'assets', 'close', 'fight', 'reset', 'restart']);
const expensive = new Set(['fight', 'reset', 'restart']);

function token(req: Request) {
    const id = req.headers.get('Cookie')?.split(';').map(p => p.trim())
        .find(p => p.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
    return id && /^[a-f0-9]{64}$/.test(id) ? id : '';
}

function allowedAction(req: Request) {
    // The loopback web service receives a fixed Host and forwarded scheme
    // from the exact Nginx /pvp location; the direct origin is used by tests.
    const url = new URL(req.url);
    const forwarded = req.headers.get('X-Forwarded-Proto');
    const origin = forwarded === 'https' ? 'https://' + url.host : url.origin;
    return req.headers.get('Origin') === origin && req.headers.get('X-Fleet-Action') === 'pvp';
}

type Arena = ReturnType<typeof pvpHandler>;
function guestIp(req: Request) {
    // This dedicated header is overwritten by the exact /pvp Nginx location.
    // Do not use a guest-controlled forwarding chain or guess an address.
    const ip = req.headers.get('X-RS-PvP-Client-IP');
    return ip && isIP(ip) ? ip : null;
}
function fightSnapshot(raw: unknown, observedAt: number) {
    if (!raw || typeof raw !== 'object') return null;
    const state = raw as Record<string, unknown>;
    const text = (v: unknown) => typeof v === 'string' ? v.slice(0, 180) : null;
    const number = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
    const object = (v: unknown) => v && typeof v === 'object' ? v as Record<string, unknown> : {};
    const names = object(object(state.ladder).names);
    const score = object(state.score);
    const group = text(state.group);
    return {observedAt, phase: text(state.phase), opponent: text(state.opponent), model: group ? text(names[group]) || group : null,
        mode: typeof state.deathmatch === 'boolean' ? (state.deathmatch ? 'Deathmatch' : 'Escape') : null,
        level: typeof state.deep === 'boolean' ? (state.mid ? 22 : state.deep ? 30 : 1) : null,
        safety: number(state.safety), ticks: number(state.ticks), outcome: text(state.outcome), recording: text(state.recording),
        score: {wins: number(score.wins), losses: number(score.losses), escapes: number(score.escapes), draws: number(score.draws)}};
}
type Guest = {
    arena: Arena; dir: string; created: number; last: number; lastControl: number; closing: boolean;
    number: number; ip: string | null; admitted: boolean; lastSample: number; fight: ReturnType<typeof fightSnapshot>;
};

export function publicPvpHandler(archive: string, {
    now = Date.now, createArena = (dir: string, onExit: () => void) =>
        pvpHandler(async () => 'guest', dir, { guest: true, onExit }),
} = {}) {
    const guests = new Map<string, Guest>();
    let nextGuest = 1;
    function observeIp(guest: Guest, ip: string | null, at: number) {
        if (!ip || ip === guest.ip) return;
        guest.ip = ip;
        try { recordGuestIp(guest.dir, ip, at); }
        catch (e) { console.error('Unable to retain guest address:', e); }
    }
    function activeGuests() {
        return [...guests.values()].filter(guest => guest.admitted && !guest.closing);
    }
    function online() { return enabled ? activeGuests().length : 0; }
    function monitorStatus() {
        sweep();
        const time = now();
        const active = enabled ? activeGuests() : [];
        return {enabled, online: active.length, guests: active.map(g => ({
            guest: g.number, ip: g.ip, ageMs: time - g.created, idleMs: time - g.last, fight: g.fight,
        }))};
    }
    const accessFile = join(archive, 'public-access.json');
    let enabled = true; // Preserve the already-published Arena on upgrade.
    try { enabled = JSON.parse(readFileSync(accessFile, 'utf8')).enabled === true; }
    catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') {
            enabled = false;
            console.error('Unable to read public Arena access setting:', e);
        }
    }
    function setEnabled(next: boolean) {
        // A durable change is required before accepting new public requests or
        // reporting success. Keep the archive itself intact.
        mkdirSync(archive, { recursive: true, mode: 0o700 });
        const temporary = accessFile + '.' + randomUUID() + '.tmp';
        try {
            writeFileSync(temporary, JSON.stringify({enabled: next}) + '\n', {mode: 0o600});
            renameSync(temporary, accessFile);
        } finally { rmSync(temporary, {force: true}); }
        enabled = next;
        if (!enabled) for (const [id, guest] of guests) close(id, guest);
    }
    function unavailable(op: string | null) {
        if (op === 'state') return json({stopped: true, error: 'Public Arena is offline.'}, 410);
        if (op === null) return new Response('Public PvP Arena is offline.', {
            status: 503, headers: {...headers, 'Content-Type': 'text/plain; charset=utf-8'},
        });
        return json({error: 'Public Arena is offline.'}, 503);
    }
    async function control(req: Request, authenticate: (req: Request) => Promise<string | undefined>) {
        const session = await authenticate(req).catch(() => undefined);
        if (!session) return json({error: 'Sign in to Fleet Desk.'}, 401);
        const op = new URL(req.url).searchParams.get('op');
        if (op === 'public-status' && req.method === 'GET')
            return json(monitorStatus());
        if ((op !== 'public-enable' && op !== 'public-disable') || req.method !== 'POST')
            return json({error: 'Method not allowed'}, 405);
        // The authenticated dashboard session checks POST Origin against its
        // configured HTTPS origin. The private proxy does not forward that Host.
        if (!req.headers.get('Origin') || req.headers.get('X-Fleet-Action') !== 'pvp')
            return json({error: 'Invalid action'}, 403);
        try { setEnabled(op === 'public-enable'); return json(monitorStatus()); }
        catch (e) {
            console.error('Unable to update public Arena access:', e);
            return json({error: 'Unable to save public Arena access.'}, 503);
        }
    }
    let sweepTimer: ReturnType<typeof setInterval> | undefined;
    function prune() {
        try { pruneGuestFights(archive, new Set([...guests.values()].map(g => g.dir))); }
        catch (e) { console.error('Guest fight retention failed:', e); }
    }
    function finish(id: string) {
        guests.delete(id);
        if (!guests.size && sweepTimer) {
            clearInterval(sweepTimer);
            sweepTimer = undefined;
        }
        prune();
    }
    function close(id: string, guest: Guest) {
        if (guest.closing) return;
        guest.closing = true;
        if (guest.arena.active()) guest.arena.stop();
        else finish(id);
    }
    function sweep() {
        for (const [id, guest] of guests) {
            if (!guest.closing && (now() - guest.last >= idleMs || now() - guest.created >= lifetimeMs))
                close(id, guest);
        }
    }
    prune(); // Recover completed files left by a web service restart.

    const handle = async (req: Request) => {
        const url = new URL(req.url);
        if (url.pathname !== '/pvp') return json({error: 'Not found'}, 404);
        if (req.method !== 'GET' && req.method !== 'POST') return json({error: 'Method not allowed'}, 405);
        const op = url.searchParams.get('op');
        if (op === null) {
            sweep();
            return req.method === 'GET' ? (enabled ? arenaPage(online()) : unavailable(null)) :
            json({error: 'Method not allowed'}, 405);
        }
        // Deny by default, before touching sessions. There is deliberately no
        // archive or Fleet Desk administration operation on this route.
        if (!readOps.has(op) && !writeOps.has(op) && op !== 'start' && op !== 'leave')
            return json({error: 'Not found'}, 404);
        const post = req.method === 'POST';
        if (post !== (writeOps.has(op) || op === 'start' || op === 'leave'))
            return json({error: 'Method not allowed'}, 405);
        if (post && !allowedAction(req)) return json({error: 'Invalid action'}, 403);
        if (!enabled) return unavailable(op);
        sweep();
        if (op === 'online') return json({online: online()});
        const id = token(req);
        const guest = guests.get(id);
        if (op === 'leave') {
            if (guest) close(id, guest);
            return json({ok: true}, 200, {'Set-Cookie': cookie('')});
        }
        if (op === 'start' && !guest) {
            const key = randomBytes(32).toString('hex');
            const dir = join(archive, 'guests', 'session-' + randomUUID());
            mkdirSync(dir, { recursive: true, mode: 0o700 });
            const arena = createArena(dir, () => finish(key));
            const created = now();
            const entry: Guest = { arena, dir, created, last: created, lastControl: -Infinity, closing: false,
                number: nextGuest++, ip: null, admitted: false, lastSample: -Infinity, fight: null };
            guests.set(key, entry);
            observeIp(entry, guestIp(req), created);
            if (!sweepTimer) {
                sweepTimer = setInterval(sweep, 5000);
                sweepTimer.unref();
            }
            try {
                const response = await arena(req);
                if (!response.ok) { close(key, entry); return response; }
                // The process may have exited while the initial status request awaited I/O.
                if (!enabled || entry.closing || !guests.has(key)) {
                    if (arena.active()) arena.stop();
                    return json({error: 'Arena could not start. Try again.'}, 503);
                }
                entry.admitted = true;
                response.headers.set('Set-Cookie', cookie(key));
                return response;
            } catch (e) {
                close(key, entry);
                console.error('Guest arena launch failed:', e);
                return json({error: 'Unable to launch arena.'}, 503);
            }
        }
        if (!guest || guest.closing) {
            if (op === 'status') return json({state: 'Stopped', error: ''});
            if (op === 'state') return json({stopped: true, error: 'Guest session ended.'}, 410);
            if (op === 'play') return new Response(null, { status: 303, headers: { ...headers, Location: '/pvp' } });
            return json({error: 'Guest session ended. Open /pvp to play.'}, 410);
        }
        if (expensive.has(op)) {
            if (now() - guest.lastControl < 1000) return json({error: 'Wait a moment before another round action.'}, 429);
            guest.lastControl = now();
        }
        guest.last = now();
        // The trusted proxy may only have been updated since a guest started.
        observeIp(guest, guestIp(req), guest.last);
        if (op === 'start') { // Resume the same browser's session without launching another world.
            url.searchParams.set('op', 'status');
            return guest.arena(new Request(url, { headers: req.headers }));
        }
        if (op === 'play') return arenaPage(online());
        const response = await guest.arena(req);
        // Reuse the actual game response; never trigger an extra engine poll.
        // Keep only selected status fields, sampled at most once per second.
        const sampled = now();
        if (op === 'state' && response.ok && !guest.closing && sampled - guest.lastSample >= 1000) {
            guest.lastSample = sampled;
            try {
                const snapshot = fightSnapshot(await response.clone().json(), sampled);
                if (!guest.closing && guest.lastSample === sampled && snapshot) guest.fight = snapshot;
            } catch { /* malformed engine response must not affect gameplay */ }
        }
        return response;
    };
    return Object.assign(handle, {control});
}

// Render the real Arena UI immediately. The module starts (or resumes) the
// guest using the same protected POST before loading any world/client assets.
function onlineText(count: number) {
    return count === 1 ? 'There is currently 1 person playing!' :
        'There are currently ' + count.toLocaleString('en-US') + ' people playing!';
}
async function arenaPage(count: number) {
    const html = await Bun.file(new URL('./bench/pvp/arena.html', import.meta.url)).text();
    const route = JSON.stringify(publicPvpEndpoint + '&op=');
    const boot = `const endpoint = ${route};
            const retry = document.getElementById('retry-guest');
            const count = document.getElementById('online-players');
            let loadingCount = false;
            const refreshCount = async () => {
                if (loadingCount || document.hidden) return;
                loadingCount = true;
                try {
                    const response = await window.fetch(endpoint + 'online', {cache: 'no-store', credentials: 'same-origin',
                        signal: AbortSignal.timeout(5000)});
                    if (!response.ok) throw Error();
                    const {online} = await response.json();
                    if (!Number.isSafeInteger(online) || online < 0) throw Error();
                    count.textContent = online === 1 ? 'There is currently 1 person playing!' :
                        'There are currently ' + online.toLocaleString('en-US') + ' people playing!';
                } catch { count.textContent = 'Player count unavailable.'; }
                finally { loadingCount = false; }
            };
            setInterval(refreshCount, 10000);
            document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshCount(); });
            retry.onclick = () => location.replace('/pvp');
            try {
                if (new URL(location.href).searchParams.has('left')) throw Error('You left the arena.');
                const start = async (op, post = false) => {
                    const response = await window.fetch(endpoint + op, {method: post ? 'POST' : 'GET',
                        credentials: 'same-origin', cache: 'no-store',
                        headers: post ? {'X-Fleet-Action': 'pvp'} : {}, signal: AbortSignal.timeout(15000)});
                    const data = await response.json();
                    if (!response.ok) throw Error(data.error || 'Arena unavailable.');
                    return data;
                };
                let state = await start('start', true);
                void refreshCount();
                const deadline = Date.now() + 120000;
                while (state.state === 'Starting' && Date.now() < deadline) {
                    await new Promise(resolve => setTimeout(resolve, 1000));
                    state = await start('status');
                }
                if (state.state !== 'Running') throw Error(state.error || 'Arena did not become ready.');
                const {Client} = await import(endpoint + 'client');
                const {arenaFetch: fetch} = await import(endpoint + 'bridge');`;
    const end = `            } catch (error) {
                document.getElementById('phase').textContent = 'Arena unavailable';
                document.getElementById('veil').textContent = error.message || 'Arena unavailable.';
                retry.hidden = false;
            }
        </script>`;
    return new Response(html.replace(/<span id="private-history">.*?<\/span>/, '')
        .replace('Private match', 'Guest match')
        .replace('<div id="game">', '<p id="online-players" style="margin:0 0 8px">' + onlineText(count) + '</p><div id="game">')
        .replace('<button id="leave-guest" hidden>Leave arena</button>',
            '<button id="leave-guest" hidden>Leave arena</button><button id="retry-guest" hidden>Try again</button>' +
            '<p>No account required. Guest sessions last up to 30 minutes; completed fights are recorded for research. Guest IP addresses may be retained in private fight history.</p>')
        .replace("import { Client } from '/client/client.js';", boot)
        .replace("location.replace('/pvp');\n                    } catch", "location.replace('/pvp?left=1');\n                    } catch")
        .replace('</script>', end), {headers: {...headers, 'Content-Type': 'text/html; charset=utf-8',
            'Content-Security-Policy': "frame-ancestors 'none'; connect-src 'self'; worker-src 'self' blob:"}});
}
