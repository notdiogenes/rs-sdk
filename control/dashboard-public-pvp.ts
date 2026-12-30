import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { publicPvpEndpoint, pvpHandler, pruneGuestFights } from './dashboard-pvp';

const cookieName = '__Secure-rs-sdk-pvp';
const idleMs = 90_000;
const lifetimeMs = 30 * 60_000;
const maxGuests = 2;
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
const json = (data: object, status = 200, extra = {}) => Response.json(data, { status, headers: { ...headers, ...extra } });
const cookie = (id: string) => cookieName + '=' + id + '; Path=/pvp; HttpOnly; Secure; SameSite=Strict; Max-Age=' +
    (id ? lifetimeMs / 1000 : 0);
const readOps = new Set(['status', 'state', 'play', 'asset', 'client', 'worker', 'bridge', 'midi']);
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
type Guest = {
    arena: Arena; dir: string; created: number; last: number; lastControl: number; closing: boolean;
};

export function publicPvpHandler(archive: string, {
    now = Date.now, createArena = (dir: string, onExit: () => void) =>
        pvpHandler(async () => 'guest', dir, { guest: true, onExit }),
} = {}) {
    const guests = new Map<string, Guest>();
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

    return async (req: Request) => {
        const url = new URL(req.url);
        if (url.pathname !== '/pvp') return json({error: 'Not found'}, 404);
        if (req.method !== 'GET' && req.method !== 'POST') return json({error: 'Method not allowed'}, 405);
        const op = url.searchParams.get('op');
        if (op === null) return req.method === 'GET' ? lobby() : json({error: 'Method not allowed'}, 405);
        // Deny by default, before touching sessions. There is deliberately no
        // archive or Fleet Desk administration operation on this route.
        if (!readOps.has(op) && !writeOps.has(op) && op !== 'start' && op !== 'leave')
            return json({error: 'Not found'}, 404);
        const post = req.method === 'POST';
        if (post !== (writeOps.has(op) || op === 'start' || op === 'leave'))
            return json({error: 'Method not allowed'}, 405);
        if (post && !allowedAction(req)) return json({error: 'Invalid action'}, 403);
        sweep();
        const id = token(req);
        const guest = guests.get(id);
        if (op === 'leave') {
            if (guest) close(id, guest);
            return json({ok: true}, 200, {'Set-Cookie': cookie('')});
        }
        if (op === 'start' && !guest) {
            if (guests.size >= maxGuests) return json({error: 'All guest arenas are occupied. Try again shortly.'}, 429);
            const key = randomBytes(32).toString('hex');
            const dir = join(archive, 'guests', 'session-' + randomUUID());
            mkdirSync(dir, { recursive: true, mode: 0o700 });
            const arena = createArena(dir, () => finish(key));
            const created = now();
            const entry = { arena, dir, created, last: created, lastControl: -Infinity, closing: false };
            guests.set(key, entry);
            if (!sweepTimer) {
                sweepTimer = setInterval(sweep, 5000);
                sweepTimer.unref();
            }
            try {
                const response = await arena(req);
                if (!response.ok) { close(key, entry); return response; }
                // The process may have exited while the initial status request awaited I/O.
                if (!guests.has(key)) return json({error: 'Arena could not start. Try again.'}, 503);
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
        if (op === 'start') { // Resume the same browser's session without launching another world.
            url.searchParams.set('op', 'status');
            return guest.arena(new Request(url, { headers: req.headers }));
        }
        return guest.arena(req);
    };
}

function lobby() {
    const nonce = randomUUID();
    return new Response(`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>PvP Arena</title>
<style>
:root{color-scheme:dark;font:16px/1.6 system-ui,sans-serif;background:#11191e;color:#ccd8dd}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;box-sizing:border-box}
main{max-width:420px;width:100%;box-sizing:border-box;background:#192329;border:1px solid #38464b;padding:32px;border-radius:12px}
h1{font-size:32px;line-height:1.2;color:#f4eee3;margin:0 0 10px}p{margin:12px 0}
button{font:inherit;font-weight:700;color:#112820;background:#91e2c2;border:0;border-radius:6px;padding:12px 20px;cursor:pointer}
button:disabled{opacity:.55;cursor:wait}#status{min-height:2.5em;color:#f4eee3}small{color:#b3c2c8}
</style><main><h1>PvP Arena</h1><p>Practice against reinforcement-learning opponents in your own temporary world. No account required.</p>
<button id="play">Play PvP</button><p id="status" role="status"></p>
<small>Guest sessions last up to 30 minutes and close after 90 seconds without requests. Completed fights are recorded for research.</small>
</main><script nonce="${nonce}">
const endpoint = ${JSON.stringify(publicPvpEndpoint + '&op=')};
const button = document.getElementById('play'), status = document.getElementById('status');
const get = async (op, post = false) => {
    const response = await fetch(endpoint + op, {method: post ? 'POST' : 'GET', credentials: 'same-origin',
        cache: 'no-store', headers: post ? {'X-Fleet-Action': 'pvp'} : {}, signal: AbortSignal.timeout(15000)});
    const body = await response.json();
    if (!response.ok) throw Error(body.error || 'Arena unavailable.');
    return body;
};
button.onclick = async () => {
    button.disabled = true; status.textContent = 'Preparing your arena…';
    try {
        let state = await get('start', true);
        const deadline = Date.now() + 120000;
        while (state.state === 'Starting' && Date.now() < deadline) {
            await new Promise(resolve => setTimeout(resolve, 1000)); state = await get('status');
        }
        if (state.state !== 'Running') throw Error(state.error || 'Arena did not become ready. Please try again.');
        location.replace(endpoint + 'play');
    } catch (error) { status.textContent = error.message; button.disabled = false; }
};
</script></html>`, { headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-" + nonce +
            "'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" } });
}
