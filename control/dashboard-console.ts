import { createHash, randomBytes } from 'node:crypto';
import { join } from 'node:path';
import type { dashboardSessions } from './dashboard-session';

type Authenticate = ReturnType<typeof dashboardSessions>['authenticate'];
type Grant = {
    id: string;
    account: string;
    proof: string;
    origin: string;
    idleUntil: number;
    expires: number;
    upgraded: boolean;
    timer?: ReturnType<typeof setTimeout>;
};

const idleMs = 10 * 60_000;
const maximumMs = 60 * 60_000;
const cookie = '__Secure-fleet-console';
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const protectedCookie = (name: string, value: string, seconds = 0) =>
    name + '=' + value + '; Path=/bots/console/; Secure; HttpOnly; SameSite=Strict; Max-Age=' + seconds;

// The installer uses the same single-account file for Cockpit's PAM policy.
async function installedAccount() {
    const file = Bun.file('/etc/cockpit/fleet-desk-admin');
    if (!await file.exists()) return;
    const name = (await file.text()).trim();
    return /^[a-z_][a-z0-9_-]{0,31}$/.test(name) && name !== 'root' ? name : undefined;
}

// Only the web process owns short-lived approvals. A restart always locks Monitor.
// Cockpit authenticates the OS user and handles all terminal traffic separately.
export function consoleAccess(directory: string, authenticate: Authenticate, {
    admin = installedAccount,
    now = Date.now,
    audit = (event: string, account: string, id: string) =>
        console.info(JSON.stringify({ component: 'fleet-console', event, account, id, at: new Date().toISOString() })),
} = {}) {
    const active = new Map<string, Grant>();
    let verifying = false;
    let retryAt = 0;
    function revoke(key: string, grant: Grant, reason: string) {
        if (active.get(key) !== grant) return;
        clearTimeout(grant.timer);
        active.delete(key);
        audit(reason, grant.account, grant.id);
    }
    function valid(key: string, grant: Grant) {
        if (active.get(key) !== grant) return false;
        if (now() < Math.min(grant.idleUntil, grant.expires)) return true;
        revoke(key, grant, now() >= grant.expires ? 'expired' : 'idle');
        return false;
    }
    function touch(key: string, grant: Grant) {
        clearTimeout(grant.timer);
        grant.idleUntil = now() + idleMs;
        grant.timer = setTimeout(() => valid(key, grant), Math.min(grant.idleUntil, grant.expires) - now());
        grant.timer.unref();
    }
    function reply(body: object, status = 200, proof?: string) {
        const headers = new Headers({ 'Cache-Control': 'no-store' });
        if (proof !== undefined) {
            headers.append('Set-Cookie', protectedCookie(cookie, proof, proof ? maximumMs / 1000 : 0));
            // The Nginx include confines Cockpit cookies to this same path.
            headers.append('Set-Cookie', protectedCookie('cockpit', ''));
        }
        return Response.json(body, { status, headers });
    }
    return async (request: Request, internal: boolean): Promise<Response> => {
        const deny = (status: number, error: string) => reply({ error }, status);
        try {
            if (request.method !== 'GET' && (internal || request.method !== 'POST'))
                return deny(405, 'Unsupported method.');
            const session = await authenticate(request);
            if (!session) return deny(401, 'Sign in to Fleet Desk again.');
            const key = digest(session);
            const account = await admin();
            const grant = active.get(key);
            if (grant && account !== grant.account) revoke(key, grant, 'administrator-changed');
            if (!internal && request.method === 'GET') return reply({ configured: !!account });
            if (!account) return deny(403, 'Complete the one-time console setup on the VPS.');
            if (internal) {
                if (!grant || grant.account !== account || !valid(key, grant)) return deny(403, 'Console locked.');
                const proof = request.headers.get('cookie')?.split(';').map(x => x.trim())
                    .find(x => x.startsWith(cookie + '='))?.slice(cookie.length + 1);
                if (!proof || digest(proof) !== grant.proof) return deny(403, 'Console locked.');
                const origin = request.headers.get('origin');
                const upgrade = request.headers.get('x-console-upgrade');
                if ((origin !== null || upgrade) && origin !== grant.origin) return deny(403, 'Invalid origin.');
                if (upgrade && !grant.upgraded) {
                    grant.upgraded = true;
                    audit('upgrade-approved', account, grant.id);
                }
                return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
            }
            if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json')
                return deny(415, 'Expected a JSON request.');
            const body = await request.json().catch(() => null);
            if (body?.action === 'open') {
                if (verifying || now() < retryAt) return deny(429, 'Wait five seconds before trying again.');
                if (typeof body.password !== 'string' || !body.password || body.password.length > 128)
                    return deny(400, 'Enter your Fleet Desk password.');
                verifying = true;
                retryAt = now() + 5000;
                try {
                    const { hash, origin } = await Bun.file(join(directory, 'password.json')).json();
                    if (request.headers.get('origin') !== origin || !await Bun.password.verify(body.password, hash)) {
                        audit('denied', account, '-');
                        return deny(403, 'Check your Fleet Desk password.');
                    }
                    // Do not revive a session revoked while Argon2 was running.
                    if (await authenticate(request) !== session || await admin() !== account || request.signal.aborted)
                        return deny(401, 'Sign in to Fleet Desk again.');
                    if (grant) revoke(key, grant, 'replaced');
                    const proof = randomBytes(32).toString('hex');
                    const next: Grant = { id: randomBytes(12).toString('hex'), account, origin,
                        proof: digest(proof), expires: now() + maximumMs, idleUntil: 0, upgraded: false };
                    active.set(key, next);
                    touch(key, next);
                    audit('approved', account, next.id);
                    return reply({ id: next.id, account, idleMs, maximumMs }, 200, proof);
                } finally {
                    verifying = false;
                }
            }
            if (!grant || grant.account !== account || body?.id !== grant.id || !valid(key, grant))
                return deny(403, 'Console locked. Confirm your password again.');
            if (body.action === 'close') {
                revoke(key, grant, 'closed');
                return reply({ closed: true }, 200, '');
            }
            if (body.action === 'touch') touch(key, grant);
            else if (body.action !== 'check') return deny(400, 'Unsupported operation.');
            return reply({ remainingMs: Math.min(grant.idleUntil, grant.expires) - now() });
        } catch {
            return deny(503, 'Console verification unavailable.');
        }
    };
}
