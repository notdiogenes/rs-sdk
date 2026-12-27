// Private manual bench. No TCP, management web, gateway or production routes.
import { readFileSync, appendFileSync, existsSync, writeFileSync } from 'node:fs';
import Environment from '#/util/Environment.js';
import { HUMAN_DEATH, SHARK } from './duel.js';
import { EDGE } from './tactics.js';
import { triInventory, type Pair } from './gear.js';

const spec = await Bun.file(process.env.RS_PVP_SPEC!).json();
const { profile, names, out, host, group, safety, round } = spec;
const gear: Pair = spec.gear;
if (
    !/^sp[0-9a-f]{16}$/.test(profile) ||
    profile !== Environment.node.profile ||
    Environment.node.production ||
    Environment.easyStartup ||
    process.env.LOGIN_SERVER !== 'false' ||
    host !== '127.0.0.1:' + Environment.WEB_PORT ||
    Environment.NODE_TICKRATE !== 400 ||
    !names.every((n: string) => /^sp[0-9a-f]{9}$/.test(n)) ||
    names.length !== 2 ||
    names[0] === names[1]
)
    throw Error('Disposable local arena required');

const World = (await import('#/engine/World.js')).default;
const { isClientConnected } = await import('#/engine/entity/NetworkPlayer.js');
const { PlayerInfoProt } = await import('#/network/rsbuf/index.js');
const { handleCacheEndpoints } = await import('#/web/pages/client.js');
const { handleVersionApi } = await import('#/web/pages/api.js');
const { handlePublicFiles } = await import('#/web/pages/static.js');
const { handleWebSocketUpgrade, websocketHandlers } = await import('#/web/websocket.js');
let phase = 'loading';
let outcome = '';
let start = 0;
let ticks = 0;
const joined = [false, false];
function event(kind: string, data: object = {}) {
    appendFileSync(
        out + '/events.jsonl',
        JSON.stringify({ kind, round, tick: World.currentTick, time: Date.now(), ...data }) + '\n'
    );
}
function finish(reason: string) {
    if (phase === 'done') return;
    phase = 'done';
    outcome = reason;
    event('end', { outcome, ticks });
    writeFileSync(out + '/stop', '');
}

function referee() {
    if (phase === 'done') return;
    if (phase === 'fighting') ticks = World.currentTick - start;
    if (existsSync(out + '/bot-lost')) return finish('Bot disconnected');
    const players = Array.from(World.playerLoop.all());
    const pair = [0, 1].map(i =>
        players.find(p => p.username === names[i] && isClientConnected(p) && p.client.state === 1)
    );
    for (const [i, p] of pair.entries()) {
        if (!p) {
            if (joined[i]) return finish(i ? 'Bot disconnected' : 'Player disconnected');
            continue;
        }
        if (joined[i]) continue;
        if (
            p.x !== 3090 + i * 3 ||
            p.z !== 3525 ||
            (gear[i].tribrid &&
                (p.baseLevels[4] !== 99 ||
                    p.baseLevels[6] !== 99 ||
                    p.getVar(267) !== 8 ||
                    p.getVar(270) !== 99 ||
                    triInventory.some(({ id, count }, n) => {
                        const item = p.invGetSlot(93, 3 + n);
                        return item?.id !== id || item.count !== count;
                    }))) ||
            p.levels[3] !== 99 ||
            p.levels[5] !== 70 ||
            !p.baseLevels.slice(0, 4).every(n => n === 99) ||
            [0, 1].some(slot => p.invGetSlot(93, slot)?.id !== SHARK) ||
            p.invGetSlot(93, 2)?.id !== gear[i].spare ||
            Array.from({ length: 14 }, (_, slot) => slot).some(
                slot => p.invGetSlot(94, slot)?.id !== gear[i].worn[slot]
            )
        )
            return finish('Wrong starting loadout');
        joined[i] = true;
        event('verified', { seat: i, hp: p.levels[3], prayer: p.levels[5], weapon: p.invGetSlot(94, 3)?.id });
    }
    const [human, bot] = pair;
    if (!human || !bot) return;
    if (phase === 'loading' && existsSync(out + '/armed')) {
        phase = 'ready';
        event('ready');
    }
    const dead = [human, bot].map(
        p => p.levels[3] === 0 || (!!(p.masks & PlayerInfoProt.ANIM) && p.animId === HUMAN_DEATH)
    );
    if (dead.some(Boolean))
        return finish(dead.every(Boolean) ? 'Double KO' : dead[0] ? 'Bot wins by KO' : 'You win by KO');
    if (human.z < EDGE || bot.z < EDGE) return finish(human.z < EDGE ? 'You escaped' : 'Bot escaped');
}
const guests = new Set<string>(names);
World.benchClock = {
    guestSave(name) {
        if (!spec.fleet || !guests.delete(name)) return undefined;
        return readFileSync('data/players/' + profile + '/' + name + '.sav');
    },
    arena: { x: 3100, z: 3540, south: true },
    begin() {},
    refuseLogin: () => phase === 'done',
    holdInput: () => phase !== 'fighting',
    directFrame() {
        referee();
        return false;
    }
};
if (
    !existsSync(Environment.build.srcDir + '/maps/free2play.csv') ||
    !existsSync(Environment.build.srcDir + '/maps/multiway.csv')
) {
    throw Error('Missing arena map metadata. Reinstall the arena snapshot.');
}
await World.start();
event('world', { tickMs: World.tickRate, group, safety });
const origin = 'http://' + host;
const page = () =>
    Response.json(
        {
            round,
            phase,
            outcome,
            ticks,
            group,
            safety,
            selection: spec.selection,
            name: names[0],
            opponent: names[1],
            node: Environment.NODE_ID
        },
        { headers: { 'Cache-Control': 'no-store' } }
    );
Bun.serve({
    hostname: '127.0.0.1',
    port: Environment.WEB_PORT,
    websocket: websocketHandlers,
    fetch(req, server) {
        const url = new URL(req.url);
        const path = url.pathname;
        const from = req.headers.get('origin');
        if (url.origin !== origin || (from && from !== origin))
            return new Response('Local arena only', { status: 403 });
        if (path === '/' && req.headers.get('upgrade')?.toLowerCase() === 'websocket')
            return handleWebSocketUpgrade(req, server, url);
        if (req.method === 'POST' && from === origin && url.searchParams.get('round') === String(round)) {
            if (path === '/fight' && phase === 'ready') {
                phase = 'fighting';
                start = World.currentTick;
                event('fight');
                writeFileSync(out + '/fight', '');
                return page();
            }
            if (path === '/reset' && !existsSync(out + '/reset')) {
                const next = url.searchParams.get('group');
                const risk = url.searchParams.get('safety');
                if (
                    next &&
                    (spec.fleet ? ['tri', 'mixed', 'bis'] : ['low', 'bis', 'random', 'tri']).includes(next) &&
                    risk &&
                    ['0', '50', '100'].includes(risk)
                ) {
                    finish('Round reset');
                    writeFileSync(out + '/reset', JSON.stringify({ group: next, safety: Number(risk) }), {
                        flag: 'wx'
                    });
                    return page();
                }
            }
            return new Response('Round changed', { status: 409 });
        }
        if (req.method === 'GET') {
            if (path === '/')
                return new Response(Bun.file('../../control/bench/pvp/arena.html'), {
                    headers: { 'Cache-Control': 'no-store', 'Content-Security-Policy': "frame-ancestors 'none'" }
                });
            if (path === '/state') return page();
            if (path.startsWith('/client/') || path.startsWith('/favicon'))
                return handlePublicFiles(url) ?? new Response(null, { status: 404 });
            return handleCacheEndpoints(url) ?? handleVersionApi(url) ?? new Response(null, { status: 404 });
        }
        return new Response(null, { status: 403 });
    }
});
writeFileSync(out + '/listening', '');
