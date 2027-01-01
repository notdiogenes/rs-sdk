import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pvpHandler } from './dashboard-pvp';
import { duelCapture, type Duel } from './duel-capture';
import { uploadDuel } from './duel-upload';
import type { Snapshot } from '../server/engine/tools/lockstep/duel-port';

function snapshot(): Snapshot {
    return {
        hp: 99, maxHp: 99, active: [], prayer: 70, basePrayer: 70, pack: [[0,385,1]], weapon: 4151,
        cycles: [0], types: [0], visible: new Set(['1/Rival', '3/Bystander']), threats: [],
        nearby: [{ key: '1/Rival', distance: 1, weapon: 1305, overhead: 8 }],
        duel: { started: true, opponent: '1/Rival', slot: 1, noPrayer: false, noFood: false },
        blocked: false, npc: false, surface: false, native: false, ancient: false, special: false, autoSpell: '',
        x: 3340, z: 3209, magic: 90, ranged: 90, attack: 99,
        combat: { x: 3340, z: 3209, level: 0, selfSlot: 2, magicTab: 1151, rules: 0, worn: Array(14).fill(-1),
            base: [99,99,99,99], foeX: 3341, foeZ: 3209, foeHp: null, foeMax: null, foeDamage: [0],
            foeCycles: [0], damage: [0], energy: 100, rapid: false }
    };
}

test('in-game wins, losses and interrupted duels survive a restart, separate from Arena history', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'duel-test-'));
    try {
        const handler = pvpHandler(async () => 'session', dir);
        const saved: Duel[] = [];
        const recorder = duelCapture('A Pirate', 'local', fight => saved.push(fight));
        const v = snapshot();
        for (const result of ['victory','death','disconnect'] as const) {
            recorder.tick(null);
            recorder.settings('full', result === 'victory' ? 'v164' : result === 'death' ? 'stride' : 'switches', 50);
            recorder.tick(v);
            recorder.manual('fight',1);
            recorder.order({attack:1}, 'blocked', 'test');
            for (let i=0; i<260; i++) {
                recorder.tick(v);
                recorder.order({attack:1}, 'sent');
                recorder.decision('Tick ' + i + ' ' + crypto.randomUUID());
            }
            recorder.result(result);
            recorder.result(result);
        }
        expect(saved.length).toBe(3);
        let chunks = 0;
        const send = async (url: string, init: RequestInit) => {
            const req = new Request('https://test' + url, init);
            req.headers.set('origin','https://test');
            expect((init.body as ArrayBuffer).byteLength).toBeLessThanOrEqual(4000);
            chunks++;
            return handler(req);
        };
        for (const fight of saved) await uploadDuel(fight, send);
        expect(chunks).toBeGreaterThan(3);
        await uploadDuel(saved[0]!, send);
        const read = pvpHandler(async () => 'new session', dir);
        const get = (op: string) => read(new Request('https://test/bots/activity?view=pvp&op=' + op));
        const history = await (await get('history')).text();
        expect(history.match(/In-game Duel Arena/g)).toHaveLength(3);
        for (const label of ['Win','Loss','Review only','A Pirate','Rival','v15.3','v16.4']) expect(history).toContain(label);
        expect((await get('export&source=arena')).status).toBe(404);
        const data = await (await get('export&source=duel')).text();
        expect(data).not.toContain('Bystander');
        expect(data.trim().split('\n')).toHaveLength(3);
        const single = await (await get('export&id=' + saved[1]!.id)).json();
        expect(single.frames[0].manual).toEqual([['fight',1]]);
        expect(single.summary.result).toBe('death');
        expect(single.frames[0].model).toBe('v15');
        expect(saved[0]?.frames[0]?.model).toBe('v16.4');
        const path = join(dir, 'mixed.jsonl');
        writeFileSync(path, data + '{"summary":{"source":"fleet-human"}}\n');
        const out = join(dir, 'examples.jsonl');
        const run = Bun.spawnSync(['python3',join(import.meta.dir,'bench/pvp/duel_fights.py'),out,path,path]);
        expect(run.exitCode).toBe(0);
        expect(JSON.parse(run.stdout.toString())).toEqual({wins:1, losses:1, frames:522});
        const rows = (await Bun.file(out).text()).trim().split('\n').map(line => JSON.parse(line));
        expect(rows[0].requests).toEqual([]);
        expect(rows[1].requests).toEqual([{attack:1}]);
        expect(rows.filter(r=>r.done).map(r=>r.reward).sort()).toEqual([-1,1]);
        const invalid = structuredClone(saved[0]!);
        invalid.id = invalid.start + '-' + crypto.randomUUID();
        invalid.frames[1]!.tick = 10;
        await expect(uploadDuel(invalid, send)).rejects.toThrow();
        // A newer Browser may promote a model before the web process restarts.
        const newer = structuredClone(saved[0]!);
        newer.id = newer.start + '-' + crypto.randomUUID();
        for (const frame of newer.frames) frame.model = 'v17.2';
        for (const label of ['', 'v17.2<script>', 'v17.2 extra', 'v1234567', 'v17..2']) {
            newer.frames[1]!.model = label;
            await expect(uploadDuel(newer, send)).rejects.toThrow();
        }
        newer.frames.forEach((frame, i) => { frame.model = 'v1234.1234.' + (1000 + i); });
        await expect(uploadDuel(newer, send)).rejects.toThrow();
        for (const frame of newer.frames) frame.model = 'v17.2';
        await uploadDuel(newer, send);
        const exported = await (await get('export&id=' + newer.id)).json();
        expect(exported.summary.model).toBe('v17.2');
        expect(exported.frames[1].model).toBe('v17.2');
        expect((await (await get('matches')).json()).matches).toHaveLength(4);
    } finally { rmSync(dir, {recursive:true, force:true}); }
});

test('duel uploads require a private authenticated POST and reject malformed chunks', async () => {
    const url = 'https://test/bots/activity?view=pvp&op=duel';
    const post = () => new Request(url, {method:'POST',headers:{origin:'https://test','x-fleet-action':'pvp'}});
    expect((await pvpHandler(async()=>undefined,'.')(post())).status).toBe(401);
    expect((await pvpHandler(async()=>'guest','.',{guest:true})(post())).status).toBe(404);
    const handle = pvpHandler(async()=>'user','.');
    expect((await handle(new Request(url))).status).toBe(405);
    expect((await handle(new Request(url,{method:'POST'}))).status).toBe(403);
    expect((await handle(post())).status).toBe(400);
});

test('a manual Wilderness switch attributes the click and orders to the new opponent', () => {
    const saved: Duel[] = [];
    const recorder = duelCapture('Scout', 'local', d => saved.push(d));
    recorder.settings('full', 'v165', 50, 'pursuit');
    const v = snapshot();
    v.duel = undefined;
    v.surface = v.native = true;
    v.wilderness = { slot: 1, opponent: '1/Rival', presence: {} };
    v.threats = [v.nearby![0]!];
    recorder.selectTarget!(v);
    const next = { ...v, wilderness: { slot: 3, opponent: '3/Bystander', presence: {} } };
    recorder.selectTarget!(next, 12871);
    recorder.tick(next);
    recorder.order({ attack: 3 }, 'sent');
    expect(recorder.watchSlot).toBe(3);
    recorder.releaseTarget!();
    expect(recorder.watchSlot).toBeUndefined();
    recorder.message!('You have defeated Bystander.');
    expect(saved.map(d => d.opponent)).toEqual(['Rival', 'Bystander']);
    expect(saved[0]!.frames[0]!.manual).toEqual([['fight', 1]]);
    expect(saved[1]!.frames[0]!.manual).toEqual([['cast', 3, 12871]]);
    expect(saved[1]!.frames[1]!.orders[0]!.action).toEqual({ attack: 3 });
    expect(saved[1]!.result).toBe('victory');
});

test('Wilderness retains a crowded fight and exports the reason and timing of a disarm', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'field-diagnostics-'));
    try {
        const saved: Duel[] = [];
        const recorder = duelCapture('Scout', 'local', fight => saved.push(fight));
        const v = snapshot();
        v.duel = undefined;
        v.surface = v.native = true;
        v.selfFace = 32769;
        v.wilderness = { slot: 1, opponent: '1/Rival', presence: {} };
        v.threats = [v.nearby![0]!, { ...v.nearby![0]!, key: '3/Bystander' }];
        recorder.settings('full', 'v165', 50, 'deathmatch');
        recorder.event!('armed', 'deathmatch', v);
        v.cycles = [1];
        recorder.tick(v, [0]);
        recorder.event!('retained', 'Kept engaged opponent', v, 1);
        v.selfFace = -1;
        recorder.tick(v);
        recorder.event!('disarmed', 'connection interrupted', undefined, 1, 2310);
        recorder.settings('manual', '', 50);
        recorder.tick(v);
        recorder.result('death');
        expect(saved).toHaveLength(1);
        expect(saved[0]!.frames.map(f => f.mode)).toEqual(['full', 'full', 'manual']);
        const handle = pvpHandler(async () => 'session', dir);
        await uploadDuel(saved[0]!, async (url, init) => {
            const request = new Request('https://test' + url, init);
            request.headers.set('origin', 'https://test');
            return handle(request);
        });
        const get = (op: string) => handle(new Request('https://test/bots/activity?view=pvp&op=' + op));
        const history = await (await get('history')).text();
        expect(history).toContain('Target diagnostics');
        expect(history).toContain('connection interrupted · 2310 ms');
        const data = await (await get('export&source=wilderness')).text();
        expect(data).not.toContain('Bystander');
        const { diagnostics } = JSON.parse(data);
        expect(diagnostics[0].tick).toBeNull();
        expect(diagnostics).toContainEqual(expect.objectContaining({ kind: 'retained', threats: 2, tick: 0, slot: 1 }));
        expect(diagnostics).toContainEqual(expect.objectContaining({ kind: 'disarmed', tick: 1, gapMs: 2310 }));
    } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('missing observations, a new target and rematches keep distinct quality and result labels', () => {
    const saved: Duel[] = [];
    const recorder = duelCapture('Scout', 'local', d => saved.push(d));
    const v = snapshot();
    const absent = {...v, duel: {...v.duel!, opponent:''}, combat:undefined};
    recorder.tick(absent);
    recorder.tick(v);
    recorder.tick(absent);
    recorder.tick(v);
    recorder.result('death');
    recorder.tick(null);
    recorder.tick(v);
    recorder.tick({...v,duel:{...v.duel!,opponent:'1/Other'}});
    recorder.result('victory');
    recorder.tick(null);
    recorder.tick(v);
    recorder.tick(v);
    recorder.result('resigned');
    expect(saved.map(d=>d.result)).toEqual(['death','unknown','resigned']);
    expect(saved[0]!.frames.map(f=>f.tick)).toEqual([1,3]);
    expect(saved.map(d=>d.gaps)).toEqual([2,1,0]);
    expect(new Set(saved.map(d=>d.id)).size).toBe(3);
});
