import { duelReceiver } from './duel-archive';
import { readdirSync, mkdtempSync, lstatSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import roster from './bench/pvp/arena-roster.json';

const endpoint = '/bots/activity?view=pvp';
export const publicPvpEndpoint = '/pvp?arena=guest';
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

let staging = 0;
function launch(archive?: string) {
    requireArenaMemory(() => availableMiB() - staging * 144);
    const dir = mkdtempSync(join(tmpdir(), 'fleet-pvp-'));
    try {
        const child = Bun.spawn(['python3', '-B', join(import.meta.dir, 'bench/pvp/fleet_launch.py'), dir], {
            env: { PATH: dirname(process.execPath) + ':/usr/bin:/bin', TMPDIR: dir, HOME: dir, RS_PVP_RECORDS: archive },
            stdout: 'inherit', stderr: 'inherit',
        });
        staging++;
        return { child, dir, port: '', stopping: false, collectAfter: 0, staging: true };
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

export function pvpHandler(authenticate: (req: Request) => Promise<string | undefined>, archive?: string,
    { guest = false, onExit = () => {} }: { guest?: boolean; onExit?: () => void } = {}) {
    const receiveDuel = duelReceiver();
    const route = guest ? publicPvpEndpoint : endpoint;
    let game: ReturnType<typeof launch> | undefined;
    let failure = '';
    const channels = new Map<string, GameChannel>();
    function clear() {
        for (const channel of channels.values()) channel.close();
        channels.clear();
    }
    function stop() {
        if (game && !game.stopping) {
            game.stopping = true;
            clear();
            game.child.kill('SIGTERM');
        }
    }
    function ready(current: ReturnType<typeof launch>) {
        if (current.staging) { current.staging = false; staging--; }
    }
    function start() {
        if (game) return;
        failure = '';
        const next = game = launch(archive);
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
            ready(next);
            clear();
            game = undefined;
            if (!next.stopping) failure = 'Arena exited. Check the Fleet Desk web log and restart.';
            try { rmSync(next.dir, { recursive: true, force: true }); }
            finally { Bun.gc(true); onExit(); }
        });
    }
    const handle = async (req: Request) => {
        const params = new URL(req.url).searchParams;
        const op = params.get('op') ?? 'status';
        if (req.method !== 'GET' && req.method !== 'POST') return error('Method not allowed', 405);
        const session = await authenticate(req).catch(() => undefined);
        if (!session) return error('Sign in to Fleet Desk to play.', 401);
        const post = req.method === 'POST';
        if (post && (!req.headers.get('origin') || req.headers.get('x-fleet-action') !== 'pvp'))
            return error('Invalid action', 403);
        if (op === 'duel' || op === 'wilderness') {
            if (guest) return error('Not found', 404);
            if (!post) return error('Method not allowed', 405);
            if (!archive) return error('Recording unavailable', 503);
            const code = await receiveDuel(join(archive, op === 'duel' ? 'duels' : 'wilderness'), req, op === 'wilderness');
            return reply({ saved: code === 200 }, code);
        }
        if (post && op === 'start') {
            try { start(); } catch (e) {
                return error(e instanceof Error && e.message.startsWith('Arena needs') ? e.message : 'Unable to launch arena.', 503);
            }
        } else if (post && op === 'stop') {
            stop();
            failure = '';
        } else if (post !== ['start', 'stop', 'open', 'send', 'assets', 'close', 'read', 'fight', 'reset', 'restart'].includes(op)) {
            return error('Method not allowed', 405);
        }
        if (op === 'matches' || op === 'history' || op === 'export') {
            if (guest) return error('Not found', 404);
            if (!archive) return error('Recording unavailable', 503);
            try { return await review(archive, op, params.get('id'), params.get('source')); }
            catch { return error('Unable to read Arena fights.', 503); }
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
            ready(current);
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
            let html = await Bun.file(join(current.dir, 'control/bench/pvp/arena.html')).text();
            if (guest) html = html.replace(/<span id="private-history">.*?<\/span>/, '');
            return new Response(html
                .replace("import { Client } from '/client/client.js';",
                    "import { Client } from '" + route + "&op=client';\nimport { arenaFetch as fetch } from '" + route + "&op=bridge';"),
                { headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8',
                    'Content-Security-Policy': "frame-ancestors 'none'; connect-src 'self'; worker-src 'self' blob:" } });
        }
        const files = join(current.dir, 'server/webclient/out/standard');
        if (op === 'midi') return new Response(Bun.file(join(files, 'tinymidipcm.wasm')), {
            headers: { ...headers, 'Content-Type': 'application/wasm' },
        });
        if (op === 'client' || op === 'worker') {
            const code = await Bun.file(join(files, op === 'client' ? 'client.js' : 'ondemandworker.js')).text();
            return new Response("import { ArenaSocket as WebSocket, arenaFetch as fetch } from '" + route + "&op=bridge';\n" +
                code.replace('new URL("./ondemandworker.js", import.meta.url)', JSON.stringify(route + '&op=worker')),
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
    return Object.assign(handle, { stop, active: () => Boolean(game) });
}

// Guest engines write into distinct durable directories. Never prune a directory
// with an active writer: the recorder itself bounds that directory's size.
const fightName = /^\d{13}-[a-f0-9-]{36}\.json$/;
const guestDirectory = /^session-[a-f0-9-]{36}$/;
const guestIpFile = 'guest-ips.json';
const guestIpTemporary = /^guest-ips\.json\.[a-f0-9-]{36}\.tmp$/;
const guestIpLimit = 256;
type GuestIpObservation = {at: number; ip: string};

function guestIpObservations(dir: string): GuestIpObservation[] {
    try {
        const path = join(dir, guestIpFile);
        const info = lstatSync(path);
        if (!info.isFile() || info.size > 32 * 1024) return [];
        const observations = JSON.parse(readFileSync(path, 'utf8'));
        if (!Array.isArray(observations) || observations.length > guestIpLimit) return [];
        return observations.filter(row => row && Number.isSafeInteger(row.at) && row.at >= 0 &&
            typeof row.ip === 'string' && isIP(row.ip));
    } catch { return []; }
}

// Keep trusted proxy observations private and separate from research replays.
// Persist only address changes, and never infer a pre-observation address.
export function recordGuestIp(dir: string, ip: string, at: number) {
    if (!isIP(ip) || !Number.isSafeInteger(at) || at < 0) return;
    const observations = guestIpObservations(dir);
    if (observations.at(-1)?.ip === ip) return;
    observations.push({at, ip});
    const path = join(dir, guestIpFile);
    const temporary = path + '.' + randomUUID() + '.tmp';
    try {
        writeFileSync(temporary, JSON.stringify(observations.slice(-guestIpLimit)) + '\n', {mode: 0o600});
        renameSync(temporary, path);
    } finally { rmSync(temporary, {force: true}); }
}
function files(dir: string) {
    try { return readdirSync(dir, { withFileTypes: true }); }
    catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
        return [];
    }
}
function records(dir: string) {
    return files(dir).filter(f => f.isFile() && fightName.test(f.name))
        .map(f => ({ name: f.name, path: join(dir, f.name) }));
}
function guestDirectories(archive: string) {
    const base = join(archive, 'guests');
    return files(base).filter(f => f.isDirectory() && guestDirectory.test(f.name))
        .map(f => join(base, f.name));
}
const newest = (a: {name: string}, b: {name: string}) => b.name.localeCompare(a.name);
export function pruneGuestFights(archive: string, active: ReadonlySet<string>) {
    const closed = guestDirectories(archive).filter(dir => !active.has(dir));
    let bytes = 0;
    closed.flatMap(records).sort(newest).forEach((file, i) => {
        bytes += statSync(file.path).size;
        if (i >= 64 || bytes > 32 * 1024 * 1024) rmSync(file.path, { force: true });
    });
    // A crashed writer can leave an unfinished temporary file. Preserve only
    // completed records; empty directories never accumulate.
    for (const dir of closed) {
        for (const file of files(dir)) {
            if (file.isFile() && (guestIpTemporary.test(file.name) ||
                fightName.test(file.name.replace(/\.tmp$/, '')) && file.name.endsWith('.tmp')))
                rmSync(join(dir, file.name), { force: true });
        }
        // Address history has no independent retention: delete it with the
        // last retained recording for this guest, including no-fight visits.
        if (!records(dir).length) rmSync(join(dir, guestIpFile), {force: true});
        if (!files(dir).length) rmSync(dir, { recursive: true, force: true });
    }
}
async function review(dir: string, op: string, id: string | null, source: string | null) {
    const duelDir = join(dir, 'duels');
    const wildernessDir = join(dir, 'wilderness');
    const inGame = [
        ...(source === 'arena' || source === 'wilderness' ? [] : records(duelDir)),
        ...(source === 'arena' || source === 'duel' ? [] : records(wildernessDir))
    ];
    const onlyInGame = source === 'duel' || source === 'wilderness';
    const privateFights = onlyInGame ? [] : records(dir).sort(newest);
    const guestFights = onlyInGame ? [] : guestDirectories(dir).flatMap(records).sort(newest);
    const all = [...privateFights, ...guestFights, ...inGame];
    const entries = id === null
        ? [...privateFights.slice(0, 64), ...guestFights.slice(0, 64), ...inGame].sort(newest)
        : all.filter(f => f.name === id + '.json');
    if (id !== null && !entries.length) return error('Unknown fight', 404);
    if (op === 'export') {
        if (!entries.length) return error('No completed fights', 404);
        return new Response(new ReadableStream({
            async pull(controller) {
                const entry = entries.shift();
                if (!entry) return controller.close();
                const text = await Bun.file(entry.path).text();
                controller.enqueue(new TextEncoder().encode(text.replace(',\n', ',')));
            }
        }), { headers: { ...headers, 'Content-Type': 'application/x-ndjson',
            'Content-Disposition': 'attachment; filename="arena-fights.jsonl"' } });
    }
    const matches = [];
    const observations = new Map<string, GuestIpObservation[]>();
    for (const entry of entries) {
        const prefix = await Bun.file(entry.path).slice(0, 4096).text();
        const header = prefix.split(',\n', 1)[0];
        const { summary } = JSON.parse(header + '}');
        if (summary.id + '.json' !== entry.name) throw Error('Mismatched Arena record');
        const sessionDir = dirname(entry.path);
        if (sessionDir === dir || sessionDir === duelDir || sessionDir === wildernessDir) matches.push(summary);
        else {
            if (!observations.has(sessionDir)) observations.set(sessionDir, guestIpObservations(sessionDir));
            const ip = observations.get(sessionDir)!.findLast(row => row.at <= summary.start)?.ip;
            matches.push({ ...summary, guest: true, ip });
        }
    }
    if (op === 'matches') return reply({ matches });
    return historyPage(matches);
}

type RoundStats = {
    damage: number; dps: number; hp: number; prayer: number;
    styles: Record<string, { attacks: number; accurate: number; protected: number }>;
};
type DuelSummary = {
    source: 'in-game-duel' | 'in-game-wilderness'; mode: string; player: string; opponent: string; result: string; outcome: string;
    start: number; id: string; model: string; ticks: number; hp: number; prayer: number;
    manual: number; sent: number; blocked: number; highlights?: string[];
    foeHp: number | null; valid: boolean; rules: number;
};
type MatchSummary = {
    source?: 'fleet-human';
    guest?: boolean;
    ip?: string;
    escapeScore?: { human: number; bot: number };
    id: string; start: number; opponent: string; outcome: string; mode: string; level: number;
    ticks: number; human: RoundStats; bot: RoundStats; valid: boolean; safety: number;
};

function historyPage(matches: (MatchSummary | DuelSummary)[]) {
    const safe = Bun.escapeHTML;
    const attacks = (p: RoundStats) => Object.entries(p.styles).map(([style, r]) =>
        safe(style) + ' ' + r.accurate + '/' + r.attacks + ' accurate · ' + r.protected + ' protected').join('<br>') || 'No attacks';
    const names = new Map(Object.entries(roster.names));
    const rows = matches.map(m => {
        const opponent = (names.get(m.opponent) ?? m.opponent) + (m.opponent === roster.frontier ? ' · Frontier' : '');
        const date = new Date(m.start).toLocaleString('en-US', {
            dateStyle: 'medium', timeStyle: 'medium', timeZone: 'America/New_York'
        });
        if ('player' in m) {
            const field = m.source === 'in-game-wilderness';
            const venue = field ? 'In-game Wilderness · ' + safe(m.mode) : 'In-game Duel Arena';
            return '<tr><td><strong>' + safe(m.outcome) + '</strong> · ' + venue + '<br>' + date + ' ET<br>' +
                safe(m.model) + ' · ' + m.ticks + ' frames' + (field ? '' : ' · Rules ' + m.rules) + (!m.valid ? '<br>Review only' : '') +
                '</td><td><strong>' + safe(m.player) + '</strong><br>Last observed ' + m.hp + ' HP · ' + m.prayer +
                ' Prayer<br>' + m.sent + ' sent · ' + m.blocked + ' blocked or skipped · ' + m.manual +
                ' manual' + (field && m.highlights?.length ? '<details><summary>Target diagnostics</summary>' +
                    m.highlights.map(line => safe(line)).join('<br>') + '</details>' : '') +
                '</td><td><strong>' + safe(m.opponent) + '</strong><br>' +
                (m.foeHp === null ? 'HP unknown' : 'Last observed ' + m.foeHp + ' HP') +
                '</td><td><a href="' + endpoint + '&amp;op=export&amp;id=' + safe(m.id) + '">Download</a></td></tr>';
        }
        const fighter = (p: RoundStats) => '<td><strong>' + p.dps + ' DPS</strong> · ' + p.damage + ' damage<br>' +
            p.hp + ' HP · ' + p.prayer + ' Prayer left<br>' + attacks(p) + '</td>';
        return '<tr><td><strong>' + safe(m.outcome) + '</strong> · PvP Arena' + (m.guest ? ' · Guest' : '') + '<br>' + date + ' ET<br>' + safe(opponent) + ' · ' +
            safe(m.mode) + ' · Level ' + m.level + '<br>Safety ' + m.safety + ' · ' + m.ticks + ' ticks' +
            (m.guest && m.ip ? '<br>Guest IP: ' + safe(m.ip) : '') +
            (m.escapeScore ? '<br>Escape score · You ' + m.escapeScore.human.toFixed(2) + ' · Bot ' + m.escapeScore.bot.toFixed(2) : '') +
            (!m.valid ? '<br>Review only' : '') + '</td>' + fighter(m.human) + fighter(m.bot) +
            '<td><a href="' + endpoint + '&amp;op=export&amp;id=' + safe(m.id) + '">Download</a></td></tr>';
    }).join('');
    return new Response(`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Fight history · Fleet Desk</title>
<style>body{background:#11191e;color:#ccd8dd;font:15px/1.65 system-ui;margin:4vw auto;padding:0 4vw;max-width:1120px}
a{color:#91e2c2}h1,strong,th{color:#f4eee3}table{width:100%;border-collapse:collapse;text-align:left;font-variant-numeric:tabular-nums}
td,th{border-bottom:1px solid #38434a;vertical-align:top;padding:14px 12px 14px 0}th{white-space:nowrap}
div{overflow:auto}small{color:#91e2c2;font-weight:bold;letter-spacing:.12em}</style>
<small>FLEET DESK · PVP</small><h1>Fight history</h1>
<p>In-game duels and Wilderness fights show the last observed stats. PvP Arena rounds include damage, accuracy and protection counts.
Private Arena and completed guest archives each retain up to 64 fights within 32 MiB; active guest recordings are also available.</p>
${rows ? '<a href="' + endpoint + '&amp;op=export">Download all fights · JSONL</a>' +
(matches.some(m => m.source === 'in-game-wilderness') ? ' · <a href="' + endpoint + '&amp;op=export&amp;source=wilderness">Wilderness only</a>' : '') +
(matches.some(m => m.source === 'in-game-duel') ? ' · <a href="' + endpoint + '&amp;op=export&amp;source=duel">In-game duels only</a>' : '') + '<div><table><thead><tr><th>Result</th><th>You</th><th>Opponent</th><th>Replay data</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<p>No completed fights yet.</p>'}</html>`,
        { headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'" } });
}
