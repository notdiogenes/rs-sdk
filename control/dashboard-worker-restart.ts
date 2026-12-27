import { lstat } from 'node:fs/promises';
import { createConnection } from 'node:net';
import { connectDashboardRuntime, type RuntimeHealth } from './dashboard-runtime-transport';

const cooldownMs = 30_000;
const restartTargets = ['supervisor', 'runtime'] as const;
type RestartTarget = typeof restartTargets[number];
type RestartTransport = { available(): Promise<boolean>; restart(): Promise<boolean> };

function maintenanceSocket(path: string): RestartTransport {
    return {
        available: () => lstat(path).then(info => info.isSocket(), () => false),
        restart: () => new Promise<boolean>(resolve => {
            let reply = '';
            const socket = createConnection(path);
            socket.setEncoding('utf8');
            socket.setTimeout(190_000, () => socket.destroy());
            socket.on('data', chunk => {
                reply += chunk;
                if (reply.length > 10) socket.destroy();
            });
            socket.on('error', () => socket.destroy());
            socket.on('close', hadError => resolve(!hadError && reply === 'restarted\n'));
        }),
    };
}

// The systemd helper can finish its curl retries while the new runtime is
// still restoring plans. Check the private health socket without issuing
// another restart. An unchanged, healthy process proves nothing.
export function runtimeRestartTransport(maintenance: RestartTransport,
    health: () => Promise<RuntimeHealth>, graceMs = 60_000): RestartTransport {
    const readPid = () => health().then(status => status.pid, () => undefined);
    return {
        available: () => maintenance.available(),
        async restart() {
            const previous = await readPid();
            const acknowledged = await maintenance.restart().catch(() => false);
            if (!previous && !acknowledged) return false;
            const deadline = performance.now() + graceMs;
            for (;;) {
                const current = await readPid();
                if (current && current !== previous) return true;
                if (performance.now() >= deadline) return false;
                await Bun.sleep(1000);
            }
        },
    };
}

const legacySocket = maintenanceSocket('/run/rs-sdk-fleet-maintenance.sock');
const targetedSockets = {
    supervisor: maintenanceSocket('/run/rs-sdk-fleet-maintenance-supervisor.sock'),
    runtime: runtimeRestartTransport(maintenanceSocket('/run/rs-sdk-fleet-maintenance-runtime.sock'),
        connectDashboardRuntime('/run/rs-sdk-fleet-runtime/runtime.sock').health),
};

export function dashboardWorkerRestart(authenticate: (request: Request) => Promise<string | undefined>,
    transport = legacySocket, targetTransports: Partial<Record<RestartTarget, RestartTransport>> = targetedSockets) {
    let state: 'idle' | 'restarting' | 'restarted' | 'failed' = 'idle';
    let activeTarget: RestartTarget | undefined;
    let retryAt = 0;
    const headers = { 'Cache-Control': 'no-store' };
    const error = (message: string, status: number) => Response.json({ error: message }, { status, headers });

    return async (request: Request) => {
        if (request.method !== 'GET' && request.method !== 'POST') {
            return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, POST' } });
        }
        if (!await authenticate(request).catch(() => undefined)) {
            return error('Sign in to the HTTPS dashboard to restart the worker.', 401);
        }
        const [available, ...targetAvailability] = await Promise.all([
            transport.available(), ...restartTargets.map(target => targetTransports[target]?.available() ?? false),
        ]);
        const targets = restartTargets.filter((_, index) => targetAvailability[index]);
        const status = () => Response.json({ available, state, ...(targets.length > 0 && { targets }),
            ...(activeTarget && { target: activeTarget }) }, { status: request.method === 'GET' ? 200 : 202, headers });
        if (request.method === 'GET') return status();

        if (request.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
            return error('Send an application/json restart request.', 415);
        }
        const body = await request.json().catch(() => null);
        const target: unknown = body?.target;
        if (body?.action !== 'restart' || (target !== undefined && target !== 'supervisor' && target !== 'runtime') ||
            Object.keys(body).some(key => key !== 'action' && key !== 'target')) {
            return error('Expected a worker restart request.', 400);
        }
        const selected = target === undefined ? transport : targetTransports[target];
        if (!selected || !(target === undefined ? available : targets.includes(target))) {
            return error('This restart has not been enabled on the Fleet Desk host.', 503);
        }
        if (state === 'restarting' || Date.now() < retryAt) {
            return error('Wait for the current worker restart to settle before trying again.', 409);
        }
        state = 'restarting';
        activeTarget = target;
        void selected.restart().catch(() => false).then(restarted => {
            state = restarted ? 'restarted' : 'failed';
            retryAt = Date.now() + cooldownMs;
        });
        return status();
    };
}
