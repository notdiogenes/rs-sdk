import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const door = { x: 2820, z: 3557, loc: 3746, op: 1 };
async function fixture(t, mode = 'north-miss', login = 'false') {
    const cwd = process.cwd(), env = process.env;
    const root = mkdtempSync(join(tmpdir(), 'plateau-navigation-'));
    t.after(() => {
        process.chdir(cwd);
        process.env = env;
        rmSync(root, { recursive: true, force: true });
    });
    process.chdir(root);
    process.env = { ...env, LOGIN_SERVER: login, NODE_PROFILE: 'sp0123456789abcdef',
        NODE_PORT: '2001', WEB_PORT: '2002', WEB_MANAGEMENT_PORT: '2003', HISCORES_WEB_PORT: '2004',
        RS_BENCH_TERMINAL_ACTOR: 'sp012345678', NODE_TICKRATE: '400',
        RS_BENCH_TERMINAL_PORTS: '2001,2002,2003,2004', RS_BENCH_PLATEAU_NAV: mode };
    mkdirSync('projects/death-plateau/navigation', { recursive: true });
    copyFileSync(new URL('../../../dt_terminal.mjs', import.meta.url), 'dt_terminal.mjs');
    const helper = 'projects/death-plateau/navigation/engine.mjs';
    copyFileSync(new URL('engine.mjs', import.meta.url), helper);
    const client = 'src/network/game/client/';
    mkdirSync(client, { recursive: true });
    mkdirSync('src/engine', { recursive: true });
    writeFileSync('package.json', '{"type":"module"}');
    writeFileSync('src/engine/World', 'export default {}');
    writeFileSync('src/engine/GameMap', 'export const canTravel = (...args) => args.join() !== "0,2820,3557,0,1,1,0,0";');
    writeFileSync(client + 'ClientGameProt', 'export default {OPLOC1: "door"}');
    writeFileSync(client + 'ClientGameProtRepository', 'export default {getHandler(key) {return this[key]}}');
    const { default: world } = await import(root + '/src/engine/World');
    const { default: handlers } = await import(root + '/' + client + 'ClientGameProtRepository');
    const events = [], calls = [];
    const p = { x: 2821, z: 3555, level: 0, width: 1, path: 7, map: 1,
        getVar(id) { return {314: 10, 315: this.path, 316: 51200}[id]; },
        invTotal: () => p.map, blockWalkFlag: () => 0, getCollisionStrategy: () => 0,
        setInteraction(_, target) { calls.push(target); } };
    Object.assign(world, {
        currentTick: 20, getPlayerByUsername: name => name === 'sp012345678' ? p : null,
        getTotalPlayers: () => 1, getLoc: () => ({}), processPlayers() {},
    });
    t.mock.method(console, 'log', line => {
        if (line.startsWith('PLATEAU_NAV ')) events.push(JSON.parse(line.split(' ')[1]));
    });
    const native = ({ loc, x, z }, player) => {
        player.setInteraction(1, { type: loc, x, z });
        return true;
    };
    handlers.door = { handle: native };
    await import(root + '/' + helper);
    const next = (x = p.x, z = p.z) => {
        world.currentTick++;
        Object.assign(p, { x, z });
        world.processPlayers();
    };
    return { world, p, events, calls, handle: handlers.door, next, native };
}

test('non-private world refused', async t => {
    await assert.rejects(fixture(t, 'north-miss', 'true'), /private 400 ms/);
});

test('unregistered mode refused', async t => {
    await assert.rejects(fixture(t, 'other'), /Unknown north-door mode/);
});

test('wrong actor, target, stage and map never intercepted', async t => {
    const { handle, p, calls, events } = await fixture(t);
    handle.handle(door, { ...p });
    handle.handle({ ...door, loc: 3745 }, p);
    p.path = 6;
    handle.handle(door, p);
    p.path = 7;
    p.map = 0;
    handle.handle(door, p);
    assert.equal(calls.length, 4);
    assert.deepEqual(events, []);
});

test('native acceptance without scheduling, retry, recross, scout, restoration', async t => {
    const { handle, p, events, calls, next, native } = await fixture(t);
    const schedule = p.setInteraction;
    assert.equal(handle.handle(door, p), true);
    assert.equal(p.setInteraction, schedule);
    assert.equal(calls.length, 0);
    assert.equal(events[0].suppressed, 1);
    assert.equal(events[0].direct, false);
    next();
    assert.equal(handle.handle(door, p), true);
    assert.equal(calls.length, 1);
    next(2820, 3558);
    handle.handle(door, p);
    next(2820, 3557);
    handle.handle(door, p);
    next(2820, 3558);
    next(2817, 3564);
    p.path = 8;
    next(2866, 3609);
    assert.equal(handle.handle, native);
    assert.deepEqual(events.map(e => e.phase),
        ['miss', 'retry', 'landed', 'later-door', 'recross', 'later-door', 're-exit', 'stile', 'scouted']);
});

test('unmodified clean control', async t => {
    const { handle, p, events, calls } = await fixture(t, 'clean');
    assert.equal(handle.handle(door, p), true);
    assert.equal(calls.length, 1);
    assert.equal(events[0].phase, 'native');
});

for (const [name, patch] of Object.entries({ plane: { level: 1 }, premature: { path: 8 }, crossing: { z: 3558 } })) {
    test('invalid before retry: ' + name, async t => {
        const { handle, p, events, next } = await fixture(t);
        handle.handle(door, p);
        Object.assign(p, patch);
        next();
        assert.equal(events.at(-1).phase, 'invalid');
    });
}
