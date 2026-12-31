import { arenaRouteContact } from './route-progress.js';
import { fullCombat } from './full-combat.js';
import type { MobileAction, MobileView } from './tactics.js';
import { containDeathmatch, EscapeWindow, escapeResult, escapeScores } from './arena-rules.js';
import { arenaClock } from './arena-clock.js';
import UpdateRunEnergy from '#/network/game/server/model/UpdateRunEnergy.js';
import { arenaMap } from './arena-map.js';
// Private manual bench. No TCP, management web, gateway or production routes.
import { readFileSync, appendFileSync, existsSync, renameSync, writeFileSync, writeSync } from 'node:fs';
import Environment from '#/util/Environment.js';
import { HUMAN_DEATH, SHARK } from './duel.js';
import { arenaBuild } from '#/util/ArenaBuild.js';
import { equipAncients, verifyAncients } from './ice-kit.js';
import { ANCIENT_STAFF } from './saradomin.js';
import { arenaOpponent } from './adaptive-opponent.js';
import { EDGE } from './tactics.js';
import { supplies, spawn, saveName, type Pair } from './gear.js';

let spec = await Bun.file(process.env.RS_PVP_SPEC!).json();
const { profile, names, host } = spec;
let { out, group, safety, round } = spec;
let gear: Pair = spec.gear;
const usesAncients = (name: string) => name === 'frozen-range' || name === 'timed' || name === 'blue' || (name === 'break-contact' || name === 'stride');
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
const { PlayerLoading } = await import('#/engine/entity/PlayerLoading.js');
const { default: Packet } = await import('#/io/Packet.js');
const { default: Obj } = await import('#/engine/entity/Obj.js');
const { EntityLifeCycle } = await import('#/engine/entity/EntityLifeCycle.js');
const { changeNpcCollision, changePlayerOccCollision, isLineOfSight, isLineOfWalk } = await import('#/engine/GameMap.js');
const { MemoryClient, observe, bufferAction } = await import('./duel-client.js');
const { routedWalk } = await import('./assistant-fixture.js');
const { recordFight } = await import('./arena-record.js');
const records = arenaBuild && spec.fleet ? process.env.RS_PVP_RECORDS : undefined;
let capture: ReturnType<typeof recordFight> | undefined;
let recording = records ? 'ready' : undefined;
const opponent = arenaBuild && spec.fleet ? new MemoryClient() : undefined;
// Fleet's initial directory holds the immutable snapshots for every rematch.
const seedDir = spec.out;
function seed(side: number, kits: Pair) {
    return readFileSync(seedDir + '/' + saveName(side, kits[side]));
}
let botTurn: (() => void) | undefined;
let phase = 'loading';
let deadline = 0;

const score = { wins: 0, losses: 0, escapes: 0, draws: 0 };
let outcome = '';
let windows = [new EscapeWindow(), new EscapeWindow()];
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
    if (phase === 'fighting') {
        if (reason === 'You win by KO') score.wins++;
        if (reason === 'Bot wins by KO') score.losses++;
        if (reason.endsWith('escaped')) score.escapes++;
        if (reason === 'Double KO' || reason.endsWith('draw')) score.draws++;
    }
    if (capture) {
        try { recording = capture.finish(reason); }
        catch { recording = 'save failed'; }
        capture = undefined;
    }
    phase = 'done';
    outcome = reason;
    event('end', { outcome, ticks });
    writeFileSync(out + '/stop', '');
}

// Keep both sockets, player slots and the protocol's visibility lists. Everything
// that can carry combat state (including delayed hits) belongs to the old round.
function replaceFighters() {
    const pair = Array.from(World.playerLoop.all());
    if (pair.length !== 2 || World.newPlayers.size || !pair.every(p => isClientConnected(p) && p.client.state === 1)) {
        return finish('Player disconnected');
    }
    const next = JSON.parse(readFileSync(out + '/next', 'utf8'));
    const saves = pair.map(p => new Packet(
        opponent ? seed(names.indexOf(p.username), next.gear) : readFileSync(next.out + '/' + p.username + '.sav')
    ));
    World.queue.clear();
    World.objDelayedQueue.clear();
    for (const { entity } of Array.from(World.locObjTracker.all())) {
        if (entity instanceof Obj && entity.lifecycle === EntityLifeCycle.DESPAWN) World.removeObj(entity, 0);
    }
    for (const [i, old] of pair.entries()) {
        if (!isClientConnected(old)) throw Error('Lost connection');
        const player = PlayerLoading.load(old.username, saves[i], old.client);
        const { slot, uid, key, members, width, x, z, level } = old;
        World.gameMap.getZone(x, z, level).leave(old);
        changeNpcCollision(width, x, z, level, false);
        changePlayerOccCollision(width, x, z, level, false);
        World.releasePlayerUid(old);
        old.unlink();
        old.cleanup();
        World.players[slot] = player;
        World.playerLoop.add(key, player);
        Object.assign(player, { slot, members, tele: true, jump: true });
        // PvP damage resolves targets by UID. No old-round target may survive a reset.
        World.assignPlayerUid(player);
        if (World.getPlayerByUid(uid) || World.getPlayerByUid(player.uid) !== player)
            throw Error('Stale Arena fighter after rematch');
        World.gameMap.getZone(player.x, player.z, player.level).enter(player);
        // Replay the initialization script without repeating login chat.
        const message = player.messageGame;
        player.messageGame = () => {};
        // Login chooses the spell tab. Install the new book before replaying it.
        if (usesAncients(next.group)) equipAncients(player);
        player.onLogin();
        player.messageGame = message;
    }
    writeFileSync(out + '/advance', '');
    spec = next;
    ({ out, group, safety, round, gear } = next);
    botTurn = undefined;
    windows = [new EscapeWindow(), new EscapeWindow()];
    joined.fill(false);
    phase = 'loading';
    outcome = '';
    ticks = 0;
    recording = records ? 'ready' : undefined;
    event('reset');
}

function countdown() {
    phase = 'countdown';
    event('countdown', { deadline });
}

function beginFight() {
    phase = 'fighting';
    start = World.currentTick;
    event('fight');
    writeFileSync(out + '/fight', '');
}

function referee() {
    if (phase === 'done' || phase === 'preparing') return;
    if (phase === 'fighting') ticks = World.currentTick - start;
    if (!opponent && existsSync(out + '/bot-lost')) return finish('Bot disconnected');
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
        const ancient = usesAncients(group);
        if (ancient) {
            if (gear[i].spare !== ANCIENT_STAFF) return finish('Wrong Ancient staff loadout');
            verifyAncients(p);
        } else if (spec.fleet && p.getVarBit(357) !== 0) return finish('Wrong starting spellbook');
        if (
            p.x !== spawn(gear[i], i).x ||
            p.z !== spawn(gear[i], i).z ||
            (gear[i].tribrid &&
                (p.baseLevels[4] !== 99 ||
                    p.baseLevels[6] !== 99 ||
                    p.getVar(267) !== 8 ||
                    p.getVar(gear[i].goondelf ? 268 : 270) !== 99 ||
                    supplies(gear[i]).some(({ id, count }, n) => {
                        // The first two entries are the armour switches. Ice runes were checked above.
                        if (ancient && n >= 2) return false;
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
    if (opponent && !botTurn) {
        // Allocate observation history and tactical state once per round.
        if (usesAncients(group)) {
            const pressure = spec.policy.adaptive?.pressure;
            const timed = (group === 'timed' || group === 'blue' || (group === 'break-contact' || group === 'stride')) && spec.deathmatch;
            if (!gear[1].goondelf || pressure?.ice?.spell !== 'barrage' || !pressure.intercept ||
                (timed ? pressure.ice.duel?.switchTicks !== 1 || pressure.ice.duel.staffTicks !== 3 || !pressure.ice.under : !pressure.frozenRange))
                return finish('Wrong Ancient combat policy');
            // Match the Referee's collision queries on this round's fresh policy.
            pressure.intercept.walkable = isLineOfWalk;
            pressure.sight = isLineOfSight;
        }
        const unified = (group === 'break-contact' || group === 'stride');
        const routeContact = arenaRouteContact();
        const read = observe(bot, human, true, gear[1], unified);
        const send = (action: MobileAction) => {
            if (spec.deep && !spec.deathmatch && usesAncients(group) && action && 'walk' in action) {
                routedWalk(opponent, bot, action.walk, action.via);
            } else bufferAction(opponent, action);
        };
        const candidate = unified ? fullCombat({
            mode: spec.deathmatch ? 'deathmatch' : 'escape',
            seat: 1, opponent: human.slot, map: { walk: isLineOfWalk, sight: isLineOfSight },
            backbone: spec.policy, weights: spec.weights, safety
        }) : undefined;
        const decide = candidate ? undefined : arenaOpponent(spec.policy, 1, gear[1], send);
        let tick = 0;
        botTurn = () => {
            if (!candidate && Math.max(Math.abs(human.x - bot.x), Math.abs(human.z - bot.z)) > 15) {
                bufferAction(opponent, null);
                return;
            }
            const view = read(tick) as MobileView;
            if (candidate) {
                const orders = candidate.step(tick++, {
                    ...view, authorized: true, routeContact: routeContact(view.hits), magic: bot.levels[6], prayerLevel: bot.baseLevels[5],
                    ancient: bot.getVarBit(357) === 1, allowArea: true, canWear: () => true, rules: {}
                });
                orders.extras.forEach(send);
                send(orders.primary);
            } else send(decide!(tick++, view));
        };
    }
    if (phase === 'loading' && round !== profile) countdown();
    if (phase === 'loading' && (botTurn || existsSync(out + '/armed'))) {
        phase = 'ready';
        event('ready');
    }
    if (phase === 'countdown' && Date.now() >= deadline) {
        if (botTurn || existsSync(out + '/armed')) beginFight();
        else if (Date.now() - deadline > 5000) return finish('Bot disconnected');
    }
    if (phase !== 'fighting') return;
    if (records && recording === 'ready') {
        try {
            capture = recordFight(records, spec, [human, bot]);
            recording = 'recording';
        } catch { recording = 'unavailable'; }
    }
    if (capture) {
        try { capture.sample(ticks); }
        catch {
            capture.finish('Incomplete');
            capture = undefined;
            recording = 'incomplete';
        }
    }
    const dead = [human, bot].map(
        p => p.levels[3] === 0 || (!!(p.masks & PlayerInfoProt.ANIM) && p.animId === HUMAN_DEATH)
    );
    if (dead.some(Boolean))
        return finish(dead.every(Boolean) ? 'Double KO' : dead[0] ? 'Bot wins by KO' : 'You win by KO');
    if (spec.deathmatch) return containDeathmatch([human, bot], gear);
    const exit = escapeResult(human.z < EDGE, bot.z < EDGE);
    if (exit) return finish(exit);
    if (spec.deep) {
        // Stop on the same sustained post-combat opportunity as the browser
        // Referee. Keep the two connected player slots for the next round.
        const gap = Math.max(Math.abs(human.x - bot.x), Math.abs(human.z - bot.z)) >= 12;
        const escaped = escapeResult(
            windows[0].observe(human.preventLogoutUntil > World.currentTick, gap),
            windows[1].observe(bot.preventLogoutUntil > World.currentTick, gap)
        );
        if (escaped) return finish(escaped);
    }
}
const guests = new Set<string>(names);
const clock = arenaClock();
function notifyLauncher() {
    const fd = process.env.RS_PVP_NOTIFY_FD;
    if (opponent && fd) writeSync(Number(fd), '1');
}

function idleHeartbeat() {
    for (const player of World.playerLoop.all()) {
        if (player.username !== names[0]) continue;
        if (!isClientConnected(player) || player.client.state !== 1) break;
        try {
            // Drain complete, ignored inputs and keep the client's 15s receive
            // timeout alive without simulating a tick or changing either fighter.
            World.benchClock!.holdInput(player);
            player.write(new UpdateRunEnergy(player.runenergy));
            player.encodeOut();
            return true;
        } catch {
            player.client.close();
            break;
        }
    }
    finish('Player disconnected');
    return false;
}
function waitForPlayer(next: () => void) {
    clock.park(next);
}
function waitForRound(next: () => void) {
    clock.park(next, idleHeartbeat);
}
World.benchClock = {
    get schedule() {
        if (!opponent) return undefined;
        if (phase === 'loading' && joined[1] && !joined[0]) return waitForPlayer;
        if (phase === 'done' || phase === 'ready') return waitForRound;
        return undefined;
    },
    guestSave(name) {
        if (!spec.fleet || !guests.delete(name)) return undefined;
        // The packaged login handler adds the player synchronously before
        // the scheduled world callback runs.
        let save: Uint8Array = seed(0, gear);
        if (usesAncients(group)) {
            // The guest logs in through the ordinary player loader. Supply the
            // Ancient book and runes before login initializes its spell tab.
            const player = PlayerLoading.load(name, new Packet(save), null);
            player.members = true;
            equipAncients(player);
            save = player.save(false);
        }
        clock.wake();
        return save;
    },
    arena: { ...arenaMap(true, true), west: true, east: true },
    begin() {
        if (phase === 'preparing' && existsSync(out + '/next')) {
            try {
                replaceFighters();
            } catch (error) {
                console.error(error);
                finish('Reset failed');
            }
        }
    },
    pausePlayers: () => phase === 'done' || phase === 'preparing',
    refuseLogin: () => phase === 'done',
    holdInput(player) {
        if (phase === 'fighting') return false;
        // Consume complete packets to keep the stream aligned without queuing attacks.
        if (player.client === opponent) player.lastResponse = World.currentTick;
        player.lastConnected = World.currentTick;
        while (player.read(true)) player.lastResponse = World.currentTick;
        return true;
    },
    directFrame() {
        referee();
        if (phase === 'fighting') botTurn?.();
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
if (opponent) {
    guests.delete(names[1]);
    const bot = PlayerLoading.load(names[1], new Packet(seed(1, gear)), opponent);
    bot.members = true;
    if (usesAncients(group)) equipAncients(bot);
    opponent.state = 1;
    World.newPlayers.add(bot);
}
event('world', { tickMs: World.tickRate, group, safety });
const origin = 'http://' + host;
const page = () =>
    Response.json(
        {
            round,
            phase,
            world: profile,
            score,
            escapeScore: spec.deathmatch ? undefined : escapeScores(outcome, safety),
            remaining: Math.max(0, deadline - Date.now()),
            outcome,
            ticks,
            group,
            recording,
            ladder: spec.ladder,
            safety,
            deep: spec.deep,
            mid: !!spec.mid,
            deathmatch: spec.deathmatch,
            drill: spec.drill,
            tactic: spec.policy.field,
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
            if (path === '/restart' && phase !== 'preparing' && !existsSync(out + '/restart')) {
                finish('World restart');
                writeFileSync(out + '/restart', '');
                notifyLauncher();
                return page();
            }
            if (path === '/fight' && phase === 'ready') {
                deadline = Date.now() + 3000;
                countdown();
                clock.wake();
                return page();
            }
            if (path === '/reset' && ['ready', 'fighting', 'done'].includes(phase) && !existsSync(out + '/reset')) {
                const next = url.searchParams.get('group');
                const risk = url.searchParams.get('safety');
                const drill = url.searchParams.get('drill') ?? 'auto';
                const deep = url.searchParams.get('deep') ?? '0';
                const deathmatch = url.searchParams.get('deathmatch') ?? '0';
                if (
                    next &&
                    (drill === 'auto' ||
                        (next === 'field' &&
                            (['under', 'kite', 'catch'].includes(drill) || (drill === 'hug' && deep === '1')))) &&
                    (deathmatch === '0' || deathmatch === '1') &&
                    (next === 'adaptive' || next === 'interceptor' || usesAncients(next) ? (deep === '1' || deep === '22') && risk === '50' : (deep === '0' || deep === '1')) &&
                    (spec.fleet
                        ? Object.hasOwn(spec.ladder.names, next)
                        : ['low', 'bis', 'random', 'tri', 'field', 'feint', 'frontier', 'rush', 'depth', 'reaper', 'pursuit'].includes(next)) &&
                    risk &&
                    ['0', '50', '100'].includes(risk)
                ) {
                    finish('Round reset');
                    phase = 'preparing';
                    deadline = Date.now() + (url.searchParams.get('skip') === '1' ? 0 : 3000);
                    writeFileSync(
                        out + '/request',
                        JSON.stringify({
                            group: next,
                            drill,
                            safety: Number(risk),
                            deep: deep !== '0',
                            mid: deep === '22',
                            deathmatch: deathmatch === '1'
                        }),
                        {
                            flag: 'wx'
                        }
                    );
                    renameSync(out + '/request', out + '/reset');
                    notifyLauncher();
                    clock.wake();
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
notifyLauncher();
