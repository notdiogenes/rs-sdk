import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';

const endpoint = '/bots/activity?view=pvp';
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const reply = (data: object, status = 200) => Response.json(data, { status, headers });
const error = (message: string, status: number) => reply({ error: message }, status);

// Nginx forwards ordinary HTTP on /bots/activity. Preserve binary message
// boundaries for the standard client and its on-demand asset worker.
class GameChannel {
    socket: WebSocket;
    queue: Buffer[] = [];
    bytes = 0;
    waiting?: () => void;
    expires = Date.now() + 30000;

    constructor(origin: string) {
        this.socket = new WebSocket(origin.replace('http:', 'ws:'), 'binary');
        this.socket.binaryType = 'arraybuffer';
        this.socket.onmessage = ({ data }) => {
            if (!(data instanceof ArrayBuffer) || this.bytes + data.byteLength > 4_194_304) return this.close();
            const frame = Buffer.alloc(4 + data.byteLength);
            frame.writeUInt32BE(data.byteLength);
            frame.set(new Uint8Array(data), 4);
            this.queue.push(frame);
            this.bytes += frame.length;
            this.waiting?.();
        };
        this.socket.onclose = () => this.waiting?.();
    }

    close() {
        this.socket.close();
        this.waiting?.();
    }

    async read() {
        if (this.waiting) return error('Read already in progress', 409);
        if (!this.bytes && this.socket.readyState === WebSocket.OPEN) {
            await new Promise<void>(resolve => {
                const timer = setTimeout(resolve, 10000);
                this.waiting = () => { clearTimeout(timer); resolve(); };
            });
            this.waiting = undefined;
        }
        if (!this.bytes && this.socket.readyState !== WebSocket.OPEN) return error('Round disconnected', 410);
        const output = Buffer.concat(this.queue, this.bytes);
        this.queue = [];
        this.bytes = 0;
        return new Response(output, { headers });
    }
}

function availableMiB() {
    return Number(readFileSync('/proc/meminfo', 'utf8').match(/MemAvailable:\s+(\d+)/)?.[1]) / 1024;
}

// See control/bench/pvp/ARENA.md for the packaged browser benchmark.
const stopMiB = 64;
const marginMiB = 32;
const launchMiB = stopMiB + 144 + marginMiB;

export function requireArenaMemory(read = availableMiB) {
    // A just-closed tab can leave large client/asset buffers awaiting collection.
    if (read() < launchMiB) Bun.gc(true);
    const memory = read();
    if (!(memory >= launchMiB))
        throw Error('Arena needs ' + launchMiB + ' MiB available. Currently ' + Math.floor(memory) + ' MiB.');
}

function launch() {
    requireArenaMemory();
    const dir = mkdtempSync(join(tmpdir(), 'fleet-pvp-'));
    try {
        const child = Bun.spawn(['python3', '-B', join(import.meta.dir, 'bench/pvp/fleet_launch.py'), dir], {
            env: { PATH: dirname(process.execPath) + ':/usr/bin:/bin', TMPDIR: dir, HOME: dir },
            stdout: 'inherit', stderr: 'inherit',
        });
        return { child, dir, port: '', stopping: false, collectAfter: 0 };
    } catch (e) {
        rmSync(dir, { recursive: true, force: true });
        throw e;
    }
}

// Reclaim client and bridge buffers between rounds, or under sustained
// memory pressure while waiting for a player. Limit whole-dashboard pauses.
function collectBuffers(current: ReturnType<typeof launch>) {
    if (Date.now() < current.collectAfter) return;
    current.collectAfter = Date.now() + 20_000;
    Bun.gc(true);
}

export function pvpHandler(authenticate: (req: Request) => Promise<string | undefined>) {
    let game: ReturnType<typeof launch> | undefined;
    let failure = '';
    const channels = new Map<string, GameChannel>();
    function clear() {
        for (const channel of channels.values()) channel.close();
        channels.clear();
    }
    function start() {
        if (game) return;
        failure = '';
        const next = game = launch();
        const timer = setInterval(() => {
            if (next.stopping) return;
            const available = availableMiB();
            if (available < stopMiB) {
                failure = 'Arena stopped to protect fleet memory.';
                next.stopping = true;
                clear();
                next.child.kill('SIGTERM');
                return;
            }
            if (available < stopMiB + marginMiB) collectBuffers(next);
            for (const [id, channel] of channels) {
                if (channel.expires < Date.now() || channel.socket.readyState === WebSocket.CLOSED) {
                    channel.close();
                    channels.delete(id);
                }
            }
        }, 2000);
        void next.child.exited.then(() => {
            clearInterval(timer);
            clear();
            game = undefined;
            if (!next.stopping) failure = 'Arena exited. Check the Fleet Desk web log and restart.';
            rmSync(next.dir, { recursive: true, force: true });
            Bun.gc(true);
        });
    }
    return async (req: Request) => {
        const params = new URL(req.url).searchParams;
        const op = params.get('op') ?? 'status';
        if (req.method !== 'GET' && req.method !== 'POST') return error('Method not allowed', 405);
        const session = await authenticate(req).catch(() => undefined);
        if (!session) return error('Sign in to Fleet Desk to play.', 401);
        const post = req.method === 'POST';
        if (post && (!req.headers.get('origin') || req.headers.get('x-fleet-action') !== 'pvp'))
            return error('Invalid action', 403);
        if (post && op === 'start') {
            try { start(); } catch (e) {
                return error(e instanceof Error && e.message.startsWith('Arena needs') ? e.message : 'Unable to launch arena.', 503);
            }
        } else if (post && op === 'stop') {
            if (game && !game.stopping) {
                game.stopping = true;
                clear();
                game.child.kill('SIGTERM');
            }
            failure = '';
        } else if (post !== ['start', 'stop', 'open', 'send', 'assets', 'close', 'read', 'fight', 'reset', 'restart'].includes(op)) {
            return error('Method not allowed', 405);
        }
        const current = game;
        const status = ['start', 'stop', 'status'].includes(op);
        if (op === 'state' && (!current || current.stopping))
            return reply({ stopped: true, error: failure || 'Arena stopped.' }, 410);
        if (!current || current.stopping) return status
            ? reply({ state: current ? 'Stopping' : 'Stopped', error: failure })
            : error('Start the arena in Fleet Desk → Monitor.', 503);
        const port = current.port || await Bun.file(join(current.dir, 'listening')).text().catch(() => '');
        const origin = 'http://127.0.0.1:' + port;
        if (current !== game || current.stopping || !/^\d{4,5}$/.test(port))
            return status ? reply({ state: 'Starting' }) : error('Waiting for arena', 503);
        current.port = port;
        if (status || op === 'state') {
            const response = await fetch(origin + '/state', { signal: AbortSignal.timeout(1800), redirect: 'error' }).catch(() => null);
            if (!response?.ok) return status ? reply({ state: 'Starting' }) : error('Waiting for round', 503);
            // Drain every poll, including Monitor probes. The engine already encoded the JSON.
            const data = await response.arrayBuffer();
            return status ? reply({ state: 'Running' }) :
                new Response(data, { headers: { ...headers, 'Content-Type': 'application/json' } });
        }
        if (op === 'fight' || op === 'reset' || op === 'restart') {
            const query = new URLSearchParams();
            for (const k of ['round','group','safety','deep','deathmatch','drill','skip']) if (params.has(k)) query.set(k, params.get(k)!);
            const res = await fetch(origin + '/' + op + '?' + query, {
                method: 'POST', headers: { Origin: origin }, redirect: 'error', signal: AbortSignal.timeout(2500),
            });
            if (op === 'restart' && res.ok) clear();
            if (res.ok) collectBuffers(current);
            return res.ok ? reply(await res.json() as object) : error('Round changed', res.status);
        }
        if (op === 'open') {
            if (channels.size >= 4) return error('Close other arena tabs', 409);
            const channel = new GameChannel(origin);
            const id = randomUUID();
            channels.set(id, channel);
            const opened = await new Promise<boolean>(resolve => {
                const timer = setTimeout(() => resolve(false), 4000);
                channel.socket.onopen = () => { clearTimeout(timer); resolve(true); };
                channel.socket.onerror = () => { clearTimeout(timer); resolve(false); };
            });
            if (opened) return reply({ id });
            channel.close();
            channels.delete(id);
            return error('Cannot connect to arena', 503);
        }
        if (post) {
            const id = req.headers.get('x-pvp-channel') ?? '';
            const channel = channels.get(id);
            if (!channel) return error('Game connection ended', 410);
            channel.expires = Date.now() + 30000;
            if (op === 'read') return channel.read();
            if (op === 'close') {
                channel.close();
                channels.delete(id);
            } else {
                const data = await req.arrayBuffer();
                if (op === 'assets') {
                    if (data.byteLength % 4 || data.byteLength > 5000) return error('Invalid file requests', 400);
                    for (let i = 0; i < data.byteLength; i += 4) channel.socket.send(data.slice(i, i + 4));
                } else channel.socket.send(data);
            }
            return reply({ ok: true });
        }
        const js = { ...headers, 'Content-Type': 'text/javascript' };
        if (op === 'bridge') return new Response(Bun.file(join(import.meta.dir, 'dashboard-pvp-bridge.js')), { headers: js });
        if (op === 'play') {
            const html = await Bun.file(join(current.dir, 'control/bench/pvp/arena.html')).text();
            return new Response(html
                .replace("import { Client } from '/client/client.js';",
                    "import { Client } from '" + endpoint + "&op=client';\nimport { arenaFetch as fetch } from '" + endpoint + "&op=bridge';"),
                { headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8',
                    'Content-Security-Policy': "frame-ancestors 'none'; connect-src 'self'; worker-src 'self' blob:" } });
        }
        const files = join(current.dir, 'server/webclient/out/standard');
        if (op === 'midi') return new Response(Bun.file(join(files, 'tinymidipcm.wasm')), {
            headers: { ...headers, 'Content-Type': 'application/wasm' },
        });
        if (op === 'client' || op === 'worker') {
            const code = await Bun.file(join(files, op === 'client' ? 'client.js' : 'ondemandworker.js')).text();
            return new Response("import { ArenaSocket as WebSocket, arenaFetch as fetch } from '" + endpoint + "&op=bridge';\n" +
                code.replace('new URL("./ondemandworker.js", import.meta.url)', JSON.stringify(endpoint + '&op=worker')),
                { headers: js });
        }
        const asset = params.get('asset') || '';
        if (op === 'asset' && asset === 'client/SCC1_Florestan.sf2')
            return new Response(Bun.file(join(import.meta.dir, '../server/engine/public', asset)), { headers });
        if (op === 'asset' && /^(?:(?:crc|title|config|interface|media|textures|wordenc|sounds|versionlist)[\d-]*)$/.test(asset)) {
            const res = await fetch(origin + '/' + asset, { redirect: 'error', signal: AbortSignal.timeout(6000) });
            return new Response(res.body, { status: res.status, headers });
        }
        return error('Unknown arena request', 400);
    };
}
