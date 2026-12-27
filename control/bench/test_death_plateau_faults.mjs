// node --test control/bench/test_death_plateau_faults.mjs
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';

// Run the actual preload and terminal guard against fake packet handlers only.
async function fixture(t, fault, login = 'false') {
    const cwd = process.cwd(), env = process.env;
    const root = mkdtempSync(join(tmpdir(), 'plateau-'));
    t.after(() => {
        process.chdir(cwd);
        process.env = env;
        rmSync(root, { recursive: true, force: true });
    });
    process.chdir(root);
    process.env = { ...env, LOGIN_SERVER: login, NODE_PROFILE: 'sp0123456789abcdef',
        NODE_PORT: '2001', WEB_PORT: '2002', WEB_MANAGEMENT_PORT: '2003', HISCORES_WEB_PORT: '2004',
        RS_BENCH_TERMINAL_ACTOR: 'sp012345678', NODE_TICKRATE: '400',
        RS_BENCH_TERMINAL_PORTS: '2001,2002,2003,2004', RS_BENCH_PLATEAU_FAULT: fault };
    for (const file of ['dt_terminal.mjs', 'projects/death-plateau/faults.mjs']) {
        mkdirSync(dirname(file), { recursive: true });
        copyFileSync(new URL(file, import.meta.url), file);
    }
    const client = 'src/network/game/client/';
    mkdirSync(client, { recursive: true });
    mkdirSync('src/engine/script', { recursive: true });
    writeFileSync('package.json', '{"type":"module"}');
    writeFileSync('src/engine/World', 'export default {}');
    writeFileSync('src/engine/script/ScriptState', 'export default { PAUSEBUTTON: 3 }');
    writeFileSync(client + 'ClientGameProt', 'export default {OPLOCU: "stone", RESUME_PAUSEBUTTON: "chat"}');
    writeFileSync(client + 'ClientGameProtRepository', 'export default {getHandler(key) {return this[key]}}');
    const { default: world } = await import(root + '/src/engine/World');
    const { default: handlers } = await import(root + '/' + client + 'ClientGameProtRepository');
    const player = {
        x: 2893, z: 3562, level: 0, modalChat: 4887, resumeButtons: [],
        activeScript: { execution: 3, _activeNpc: { type: 1060 }, pc: 5, opcount: 10 },
        vars: {314: fault === 'denulth-delay' ? 70 : 60, 315: 8, 316: 0},
        getVar(id) { return this.vars[id]; },
        invTotal: () => 1, invGetSlot: (_, slot) => slot === 2 ? { id: 3110 } : null,
    };
    Object.assign(world, {
        currentTick: 20, getPlayerByUsername: name => name === 'sp012345678' ? player : null,
        getTotalPlayers: () => 1, getLoc: () => ({}), processClientsIn() {},
    });
    const events = [], calls = [];
    t.mock.method(console, 'log', line => {
        if (line.startsWith('PLATEAU_FAULT ')) events.push(JSON.parse(line.split(' ')[1]));
    });
    const native = message => { calls.push(message); return true; };
    handlers.stone = { handle: native };
    handlers.chat = { handle: native };
    await import(root + '/projects/death-plateau/faults.mjs');
    return { world, player, events, calls, ...handlers, native };
}

test('refuses non-private login', async t => {
    await assert.rejects(fixture(t, 'stone-miss', 'true'), /private 400 ms/);
});

test('refuses unknown faults', async t => {
    await assert.rejects(fixture(t, 'other'), /Unknown Death Plateau/);
});

for (const fault of ['stone-miss', 'stone-rejected']) {
    test(fault + ' affects one exact placement and records the native retry', async t => {
        const { world, player, events, calls, stone, native } = await fixture(t, fault);
        const msg = { useObj: 3110, useSlot: 2, x: 2894, z: 3562, loc: 3676, useCom: 3214 };
        stone.handle(msg, { ...player });
        stone.handle({ ...msg, x: 2895 }, player);
        stone.handle({ ...msg, useSlot: 3 }, player);
        player.vars[316] = 1 << 26;
        stone.handle(msg, player);
        player.vars[316] = 0;
        assert.equal(events.length, 0);
        assert.equal(stone.handle(msg, player), fault === 'stone-miss');
        assert.equal(calls.length, 4);
        world.currentTick++;
        assert.equal(stone.handle(msg, player), true);
        assert.equal(calls.length, 5);
        assert.equal(stone.handle, native);
        assert.deepEqual(events.map(e => [e.phase, e.tick, e.accepted, e.stone, e.slot]), [
            ['injected', 20, fault === 'stone-miss', 1, 2], ['retry', 21, true, 1, 2],
        ]);
    });
}

test('held Denulth continue runs once after three engine ticks', async t => {
    const { world, player, events, calls, chat, native } = await fixture(t, 'denulth-delay');
    const input = world.processClientsIn;
    player.resumeButtons.push(1);
    chat.handle('choice', player);
    player.resumeButtons = [];
    player.activeScript._activeNpc.type = 1059;
    chat.handle('other', player);
    player.activeScript._activeNpc.type = 1060;
    assert.equal(chat.handle('report', player), true);
    world.currentTick += 2;
    world.processClientsIn();
    assert.deepEqual(calls, ['choice', 'other']);
    world.currentTick++;
    world.processClientsIn();
    assert.deepEqual(calls, ['choice', 'other', 'report']);
    assert.equal(chat.handle, native);
    assert.equal(world.processClientsIn, input);
    assert.deepEqual(events.map(e => [e.phase, e.tick, e.npc, e.modal, e.accepted]), [
        ['held', 20, 1060, 4887, undefined], ['released', 23, 1060, 4887, true],
    ]);
});

test('never resume a replaced page, and report any extra click', async t => {
    const { world, player, events, calls, chat } = await fixture(t, 'denulth-delay');
    chat.handle('first', player);
    chat.handle('again', player);
    player.activeScript.opcount++;
    world.currentTick += 3;
    world.processClientsIn();
    assert.deepEqual(calls, ['again']);
    assert.deepEqual(events.map(e => e.phase), ['held', 'duplicate', 'cancelled']);
});
