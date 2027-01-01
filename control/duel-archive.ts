import { existsSync, linkSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { maxDiagnostics, maxFrames, maxParts, partBytes, type Diagnostic, type Duel } from './duel-capture';

const name = /^[a-z0-9 _-]{1,12}$/i;
const identifier = /^\d{13}-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
// The Browser bundle can advance independently of the running archive. Validate
// the wire format, not membership in this process's snapshot of the selector.
const modelVersion = /^v[1-9]\d{0,3}(?:\.\d{1,4}){0,2}$/;
const outcomes = { victory: 'Win', resigned: 'Win by resignation', death: 'Loss', timeout: 'Timeout',
    disconnect: 'Interrupted', unknown: 'Unconfirmed' };
const integer = (x: unknown) => Number.isSafeInteger(x);
const vector = (x: unknown, length = 32) => Array.isArray(x) && x.length <= length && x.every(integer);
const text = (s: unknown) => s === undefined || (typeof s === 'string' && s.length <= 4096);
const keys = (obj: object, allowed: string) => Object.keys(obj).every(k => allowed.split(' ').includes(k));

function diagnostic(e: Diagnostic) {
    return e && typeof e === 'object' && keys(e, 'kind reason at tick slot facing threats targeting blocked npc native gapMs') &&
        ['armed','waiting','locked','selected','switched','retained','rearmed','disarmed','recording'].includes(e.kind) &&
        typeof e.reason === 'string' && e.reason.length <= 128 && integer(e.at) && e.at >= 0 &&
        (e.tick === null || (integer(e.tick) && e.tick >= 0)) &&
        [e.slot, e.facing, e.threats, e.gapMs].every(n => n === undefined || integer(n)) &&
        [e.targeting, e.blocked, e.npc, e.native].every(b => b === undefined || typeof b === 'boolean');
}

function highlights(events: Diagnostic[]) {
    const lastStop = events.findLast(e => e.kind === 'disarmed');
    const changes = events.filter(e => ['selected','locked','retained','switched','rearmed','disarmed','armed'].includes(e.kind));
    // Include the last stop even if several transitions followed it.
    const keep = new Set([lastStop, ...changes.slice(-4), events.at(-1)]);
    return events.filter(e => keep.has(e)).map(e => {
        const when = e.tick === null ? 'Before fight' : 'Tick ' + e.tick;
        const gap = e.gapMs === undefined ? '' : ' · ' + e.gapMs + ' ms';
        const count = e.threats === undefined ? '' : ' · ' + e.threats + ' targeting you';
        return when + ' · ' + e.kind + ' · ' + e.reason + count + gap;
    });
}

function validate(d: Duel, id: string) {
    if (d.diagnostics !== undefined && (!d.wilderness || !Array.isArray(d.diagnostics) ||
        d.diagnostics.length > maxDiagnostics || !d.diagnostics.every(diagnostic))) return false;
    if (d.wilderness !== undefined && (d.wilderness !== true || !['victory', 'death', 'disconnect', 'unknown'].includes(d.result))) return false;
    if (d.id !== id || d.start !== Number(id.slice(0, 13)) || !name.test(d.player) || !name.test(d.opponent) ||
        typeof d.player !== 'string' || typeof d.opponent !== 'string' ||
        typeof d.revision !== 'string' || !/^(local|[a-f0-9]{8,40})$/.test(d.revision) ||
        !Object.hasOwn(outcomes, d.result) || typeof d.result !== 'string' || !integer(d.gaps) || d.gaps < 0 ||
        typeof d.truncated !== 'boolean' || !Array.isArray(d.frames) || !d.frames.length || d.frames.length > maxFrames) return false;
    const first = d.frames[0]!;
    return d.frames.every((f,i) => {
        const {self, foe} = f;
        return keys(f, 'tick elapsed mode model policy safety rules blocked npc self foe orders manual record readout') &&
            (f.policy === undefined || d.wilderness && ['escape','deathmatch','pursuit'].includes(f.policy)) &&
            typeof f.blocked === 'boolean' && typeof f.npc === 'boolean' &&
            integer(f.tick) && f.tick >= i && f.tick <= i + d.gaps && (!i || f.tick > d.frames[i-1]!.tick) &&
            integer(f.elapsed) && f.elapsed >= 0 && integer(f.rules) && f.rules >= 0 && f.rules < 16384 &&
            f.rules === first.rules && self.slot === first.self.slot && foe.slot === first.foe.slot && self.slot !== foe.slot &&
            ['manual','observe','defend','retaliate','full'].includes(f.mode) &&
            (f.mode === 'full' ? typeof f.model === 'string' && modelVersion.test(f.model) : f.model === '') &&
            integer(f.safety) && f.safety >= 0 && f.safety <= 100 &&
            [self.slot, foe.slot, self.x, self.z, foe.x, foe.z, self.hp, self.maxHp, self.weapon, self.prayer, self.energy].every(integer) &&
            (foe.hp === null || integer(foe.hp)) && (foe.maxHp === null || integer(foe.maxHp)) &&
            keys(self, 'slot x z level face hp maxHp prayer basePrayer active base effective attack ranged magic ancient magicTab autocast native rapid energy special weapon worn pack quest440 animation impact effect cycles types damage') &&
            keys(foe, 'slot x z hp maxHp targeting weapon worn overhead animation castEffect projectile distance cycles types damage') &&
            [self,foe].every(side => Object.entries(side).every(([k,v]) => k === 'pack' || v === null || typeof v === 'boolean' || integer(v) || vector(v))) &&
            [self.worn,self.base,self.active,self.cycles,self.damage,self.types,foe.cycles,foe.damage].every(a => vector(a)) &&
            Array.isArray(self.pack) && self.pack.length <= 28 && self.pack.every(p => vector(p,3) && p.length === 3) &&
            text(f.record) && text(f.readout) && Array.isArray(f.manual) && f.manual.length <= 64 &&
            f.manual.every(m => Array.isArray(m) && ['fight','move','cast','item','inventory','component'].includes(m[0]) && vector(m.slice(1),4)) &&
            Array.isArray(f.orders) && f.orders.length <= 32 && f.orders.every(o =>
                keys(o,'action result reason') && ['sent','blocked','skipped','proposed'].includes(o.result) && text(o.reason) &&
                keys(o.action,'rapid charge cast component attack eat id walk via special cleave whip maul pray remove slot equip') &&
                Object.values(o.action).every(v => v === true || integer(v) || vector(v,2)));
    });
}

export function archiveDuel(dir: string, d: Duel, id: string) {
    if (!identifier.test(id) || !validate(d, id)) throw Error('Invalid duel');
    const {frames, start, player, opponent, revision, result, gaps, truncated} = d;
    const first = frames[0]!, last = frames.at(-1)!;
    const model = [...new Set(frames.map(f => f.model || f.mode))].join(' / ');
    const orders = frames.flatMap(f => f.orders);
    const sent = orders.filter(o => o.result === 'sent').length;
    const blocked = orders.filter(o => o.result === 'blocked' || o.result === 'skipped').length;
    const manual = frames.reduce((n, f) => n + f.manual.length, 0);
    const roles = [...new Set(frames.map(f => f.policy).filter(Boolean))];
    const mode = d.wilderness ? roles.join(' / ') || first.mode : 'deathmatch';
    const summary = { source: d.wilderness ? 'in-game-wilderness' : 'in-game-duel', schema: 1, id, start, player, opponent, revision, result,
        outcome: outcomes[result], model, rules: first.rules, mode, ticks: frames.length,
        highlights: d.diagnostics?.length ? highlights(d.diagnostics) : undefined,
        sent, blocked, manual, gaps, truncated, valid: !truncated && !gaps && frames.length > 1 && ['victory','death','resigned'].includes(result),
        hp: last.self.hp, prayer: last.self.prayer, foeHp: last.foe.hp };
    // History reads only the first 4 KiB. A different version on every tick
    // must never push the summary delimiter beyond that prefix.
    let header = '{"summary":' + JSON.stringify(summary) + ',\n';
    if (Buffer.byteLength(header) > 4096 && summary.highlights) {
        summary.highlights = ['Full diagnostics in download'];
        header = '{"summary":' + JSON.stringify(summary) + ',\n';
    }
    if (Buffer.byteLength(header) > 4096) throw Error('Oversized duel summary');
    const events = d.diagnostics ? '"diagnostics":' + JSON.stringify(d.diagnostics) + ',' : '';
    const data = header + events + '"frames":' + JSON.stringify(frames) + '}\n';
    mkdirSync(dir, {recursive: true, mode: 0o700});
    const path = join(dir, id + '.json');
    const temp = path + '.' + crypto.randomUUID() + '.tmp';
    try {
        writeFileSync(temp, data, {flag: 'wx', mode: 0o600});
        try { linkSync(temp, path); }
        catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e; }
    } finally { rmSync(temp, {force: true}); }
}

// One bounded upload per ID. Nothing is published until the final part passes validation.
export function duelReceiver() {
    const pending = new Map<string, { at: number; chunks: Buffer[]; count: number }>();
    return async (dir: string, req: Request, wilderness = false) => {
        const query = new URL(req.url).searchParams;
        const id = query.get('id') ?? '', part = Number(query.get('part') ?? -1), count = Number(query.get('count'));
        if (!identifier.test(id) || !integer(part) || !integer(count) || part < 0 || part >= count ||
            count > maxParts || req.headers.get('content-type') !== 'application/octet-stream') return 400;
        const bytes = Buffer.from(await req.arrayBuffer());
        if (!bytes.length || bytes.length > partBytes || (part + 1 < count && bytes.length !== partBytes)) return 400;
        if (existsSync(join(dir, id + '.json'))) return 200;
        const upload = dir + '/' + id;
        const now = Date.now();
        for (const [key, row] of pending) if (now - row.at > 120000) pending.delete(key);
        if (!part) {
            if (pending.size >= 16 && !pending.has(upload)) return 429;
            pending.set(upload, { at: now, chunks: [], count });
        }
        const row = pending.get(upload);
        if (!row || row.chunks.length !== part || row.count !== count) return 409;
        row.chunks.push(bytes);
        row.at = now;
        if (part + 1 < count) return 202;
        pending.delete(upload);
        try {
            const json = gunzipSync(Buffer.concat(row.chunks), {maxOutputLength: 24 * 1024 * 1024}).toString('utf8');
            const fight: Duel = JSON.parse(json);
            if ((fight.wilderness === true) !== wilderness) return 400;
            archiveDuel(dir, fight, id);
            return 200;
        } catch (e) { return (e as NodeJS.ErrnoException).code?.startsWith('E') ? 503 : 400; }
    };
}
