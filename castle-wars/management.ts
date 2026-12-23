import { createConnection } from 'node:net';

const actions = ['start', 'stop', 'restart', 'update'] as const;
type Command = 'status' | typeof actions[number];
type Reply = { state?: string; error?: string; memory?: number; cpuNs?: number; pid?: number; current?: boolean; sharedBun?: boolean | null };

export function castleSocket(command: Command, path = '/run/rs-sdk-castle.sock'): Promise<Reply> {
    return new Promise((resolve, reject) => {
        const client = createConnection(path);
        let output = '';
        client.setEncoding('utf8');
        client.setTimeout(32_000, () => client.destroy(new Error('Castle Wars timeout')));
        client.on('connect', () => client.write(command + '\n'));
        client.on('error', reject);
        client.on('data', chunk => {
            output += chunk;
            if (output.length > 2048) client.destroy(new Error('Oversized reply'));
        });
        client.on('end', () => {
            try {
                const reply = JSON.parse(output);
                if (!reply || (!reply.state && !reply.error)) throw Error('Invalid service response');
                resolve(reply);
            } catch (error) { reject(error); }
        });
    });
}

export function castleHandler(authenticate: (request: Request) => Promise<string | undefined>,
    send: (command: Command) => Promise<Reply> = castleSocket) {
    const reply = (data: object, status = 200) => Response.json(data, {
        headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }, status,
    });
    let busy = false;
    return async (request: Request) => {
        const write = request.method === 'POST';
        if (!write && request.method !== 'GET') return reply({ error: 'Method not allowed' }, 405);
        if (!await authenticate(request).catch(() => undefined)) return reply({ error: 'Sign in to Fleet Desk' }, 401);
        const url = new URL(request.url);
        if (url.search !== '?view=castle-wars') return reply({ error: 'Invalid request' }, 400);
        let command: Command = 'status';
        if (write) {
            if (!request.headers.get('origin') || request.headers.get('x-fleet-action') !== 'castle-wars')
                return reply({ error: 'Invalid origin or action header' }, 403);
            if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json')
                return reply({ error: 'Expected JSON' }, 415);
            const body = await request.json().catch(() => null);
            if (!body || !actions.includes(body.action) || Object.keys(body).length !== 1)
                return reply({ error: 'Invalid Castle Wars action' }, 400);
            if (busy) return reply({ error: 'Another action is in progress' }, 409);
            command = body.action;
            busy = true;
        }
        try {
            const result = await send(command);
            if (write) console.info('Castle Wars', command, result.error ? 'failed' : 'completed');
            return reply({ ...result, available: true }, result.error ? 409 : 200);
        } catch (error) {
            if (write) console.error('Castle Wars', command, 'unavailable');
            if (!write && (error as NodeJS.ErrnoException).code === 'ENOENT') return reply({ available: false });
            return reply({ error: 'Castle Wars manager unavailable' }, 503);
        } finally {
            if (write) busy = false;
        }
    };
}
