// Offline paired duels. Start fresh players, challenge without stakes and
// retain the normal fight scripts, browser authorization and packet handlers.
import './env.js';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import World from '../../src/engine/World.js';
import { isLineOfSight, isLineOfWalk } from '../../src/engine/GameMap.js';
import { PlayerInfoProt } from '../../src/network/rsbuf/index.js';
import MoveClick from '../../src/network/game/client/model/MoveClick.js';
import MoveClickHandler from '../../src/network/game/client/handler/MoveClickHandler.js';
import InvButton from '../../src/network/game/client/model/InvButton.js';
import InvButtonHandler from '../../src/network/game/client/handler/InvButtonHandler.js';
import OpHeld from '../../src/network/game/client/model/OpHeld.js';
import OpHeldHandler from '../../src/network/game/client/handler/OpHeldHandler.js';
import OpPlayer from '../../src/network/game/client/model/OpPlayer.js';
import OpPlayerHandler from '../../src/network/game/client/handler/OpPlayerHandler.js';
import OpPlayerT from '../../src/network/game/client/model/OpPlayerT.js';
import OpPlayerTHandler from '../../src/network/game/client/handler/OpPlayerTHandler.js';
import { observe } from '../../tools/lockstep/duel-client.js';
import type { MobileView } from '../../tools/lockstep/tactics.js';
import { mock } from 'bun:test';
import { seedRolls, endRolls, simulationRoll } from '../../tools/lockstep/rolls.js';
import { mix, randomStream } from '../../tools/lockstep/clock.js';

import IfButton from '../../src/network/game/client/model/IfButton.js';
import IfButtonHandler from '../../src/network/game/client/handler/IfButtonHandler.js';
import { fleetFighter } from '../../tools/lockstep/fleet-fixture.js';
import { candidateCombat, duelCombat, ringAt } from '../../tools/lockstep/duel-combat.js';
import { fullCombat } from '../../tools/lockstep/full-combat.js';
import { v15Audit } from '../../tools/lockstep/v15.js';
import { browserCandidate } from '../../../webclient/src/bot/tide-candidate.js';
import { unifiedBrowser, unifiedPolicy } from '../../../webclient/src/bot/unified-candidate.js';
import { adaptiveBrowser, adaptivePolicy } from '../../../webclient/src/bot/adaptive-candidate.js';
import type { MobileAction } from '../../tools/lockstep/tactics.js';
import type { SimPlayer } from './Sim.js';
import type { Outfit } from '../../tools/lockstep/mixed-fixture.js';

mock.module('#/util/SecureRandom.js', () => ({ secureRandom: simulationRoll }));
World.benchClock = { arena: { x: 3366, z: 3278, south: true, east: true }, begin() {}, refuseLogin: () => false, holdInput: () => false };
const { duelist, end, fight, sim, STARTED } = await import('./duelists.js');
const { confirm, outfit } = await import('../../tools/lockstep/mixed-fixture.js');
const [file, output] = process.argv.slice(2);
type Fixture = {
    unified?: boolean;
    adaptive?: boolean;
    weights?: number[];
    safety?: number;
    seed: number;
    side: 0 | 1;
    arm: string;
    defender: Outfit;
    attacker: Outfit;
    rival?: 'v14' | 'v15' | 'sequence';
    rivalV15?: number[];
    explore?: number;
    staffProbe?: boolean;
    settle?: boolean;
    v15?: number[];
};
const games: Fixture[] = JSON.parse(readFileSync(file, 'utf8'));
writeFileSync(output, '', { flag: 'wx' });
const map = { walk: isLineOfWalk, sight: isLineOfSight };
function dispatch(p: SimPlayer, other: SimPlayer, a: MobileAction) {
    if (!a) return;
    assert.equal(p.varp('duelstatus'), STARTED);
    if ('walk' in a) {
        const [x, z] = a.walk;
        assert.ok(ringAt(p.x, p.z)?.inside(x, z));
        p.inbox.push(() => new MoveClickHandler().handle(new MoveClick([{ x, z }], 1, false), p));
    } else if ('attack' in a) {
        assert.equal(a.attack, other.slot);
        p.inbox.push(() => new OpPlayerHandler().handle(new OpPlayer(2, other.slot), p));
    } else if ('cast' in a) {
        assert.equal(a.cast, other.slot);
        assert.notEqual(a.component, 12891);
        p.inbox.push(() => new OpPlayerTHandler().handle(new OpPlayerT(other.slot, a.component), p));
    } else if ('remove' in a) {
        assert.equal(p.invGetSlot(94, a.slot)?.id, a.remove);
        p.inbox.push(() => new InvButtonHandler().handle(new InvButton(1, a.remove, a.slot, 1688), p));
    } else if ('equip' in a || 'eat' in a) {
        const slot = 'equip' in a ? a.slot : a.eat;
        assert.ok(slot !== undefined);
        const id = 'equip' in a ? a.equip : (a.id ?? 385);
        assert.equal(p.invGetSlot(93, slot)?.id, id);
        p.inbox.push(() => new OpHeldHandler().handle(new OpHeld('equip' in a ? 2 : 1, id, slot, 3214), p));
    } else {
        const button = 'pray' in a ? 5609 + a.pray : 'rapid' in a ? a.rapid : 'special' in a ? (a.maul ? 7462 : a.whip ? 12311 : a.cleave ? 7587 : 7562) : 0;
        assert.ok(button);
        p.inbox.push(() => new IfButtonHandler().handle(new IfButton(button), p));
    }
}
for (const [i, game] of games.entries()) {
    const { seed, side, arm, defender, attacker } = game;
    assert.ok(side === 0 || side === 1);
    if (game.rival) {
        if (game.rival === 'v14') assert.ok(!game.rivalV15);
        else {
            assert.ok(game.rival === 'v15' || game.rival === 'sequence');
            assert.equal(game.rivalV15?.length, game.rival === 'v15' ? 290 : 1010);
        }
        assert.ok(game.explore === undefined || (game.v15 && Number.isSafeInteger(game.explore)));
        assert.equal(game.safety, 50);
        assert.ok(!game.weights && !game.adaptive);
        assert.ok(arm === 'v14' ? game.unified && !game.v15 : !game.unified && game.v15?.length);
    } else assert.ok(!game.v15 && (arm === 'reversal' || arm === 'v14'));
    Math.random = randomStream(seed);
    const pair = [0, 1].map(j => duelist('qual' + i + 's' + j, 3366 + j, 3278, [], { all: 99, worn: [], varbits: (j === side ? defender : attacker).ancient ? { zaros_spellbook: 1, deserttreasure: 15 } : {} }));
    const b = pair[side],
        a = pair[1 - side];
    assert.equal(b.slot < a.slot, side === 0);
    for (const [p, kit] of [
        [a, attacker],
        [b, defender]
    ] as const) {
        outfit(p, kit);
        confirm(p, kit, false);
        p.generateAppearance();
    }
    let setup = 0;
    const clock = { begin() {}, refuseLogin: () => false, holdInput: () => false };
    World.benchClock = {
        ...clock,
        beforePlayers() {
            Math.random = randomStream(mix(seed, ++setup));
            seedRolls(seed, setup);
        }
    };
    fight(pair[0], pair[1], []);
    const arena = ringAt(b.x, b.z);
    assert.ok(arena?.inside(a.x, a.z));
    for (const [p, kit] of [
        [a, attacker],
        [b, defender]
    ] as const) {
        assert.equal(p.varp('dueloptions'), 0);
        assert.equal(p.tabs[6], kit.ancient ? 12855 : 1151);
        confirm(p, kit, false);
    }
    const opening = [a.x, a.z, b.x, b.z, a.slot, b.slot];
    const read = (p: SimPlayer, q: SimPlayer) => observe(p, q, true, { worn: { 3: 1205 }, spare: 1381, tribrid: true, field: true }, true);
    const readA = read(a, b),
        readB = read(b, a);
    const rival = fullCombat({
        mode: 'deathmatch',
        seat: side === 0 ? 1 : 0,
        opponent: b.slot,
        map,
        duel: arena,
        ...(game.rival === 'v14' ? unifiedPolicy('deathmatch', 50) : game.rivalV15 ? { v15: game.rivalV15, safety: 50 } : {})
    });
    const weights = game.v15;
    const audit = v15Audit();
    const controller = weights
        ? candidateCombat(() => ({ v15: weights, audit, explore: game.explore, allowRescue: false }))
        : game.unified
          ? game.weights
              ? candidateCombat((mode, safety) => unifiedPolicy(mode, safety, game.weights))
              : unifiedBrowser
          : game.weights
            ? candidateCombat((mode, safety) => adaptivePolicy(mode, safety, game.weights))
            : game.adaptive
              ? adaptiveBrowser
              : browserCandidate;
    const player = fleetFighter('deathmatch', b, a, map, { byKit: {}, fallback: { eat: 60, overhead: 'close', boost: false, swap: false } }, weights || arm === 'v14' ? controller : duelCombat, true, game.safety);
    let actionDigest = 0;
    const probe = game.staffProbe ? { snareRequests: 0, adjacentRequests: 0 } : undefined;
    let t = 0,
        face = -1,
        selfFace = -1,
        va = readA(0) as MobileView,
        vb = readB(0) as MobileView;
    const counts = { attacks: 0, casts: 0, orders: 0, special: 0, rapid: 0, walk: 0, eat: 0, pray: 0, remove: 0, equip: 0 };
    let first = -1,
        stats: ReturnType<typeof player> | undefined;
    World.benchClock = {
        ...clock,
        beforePlayers() {
            Math.random = randomStream(mix(seed, t));
            seedRolls(seed, t);
        },
        directFrame() {
            if (a.masks & PlayerInfoProt.FACE_ENTITY) face = a.faceEntity;
            if (b.masks & PlayerInfoProt.FACE_ENTITY) selfFace = b.faceEntity;
            va = readA(t + 1) as MobileView;
            vb = readB(t + 1) as MobileView;
            return false;
        }
    };
    for (; [a, b].every(p => p.varp('duelstatus') === STARTED && p.levels[3] > 0) && t < 3000; t++) {
        // A random ring spawn can put the assigned target beyond visibility.
        // The initiator alone approaches the middle until both can see each other.
        if (!stats && va.foe.distance > 15) {
            if (!t) dispatch(a, b, { walk: [Math.floor((a.x + b.x) / 2), Math.floor((a.z + b.z) / 2)] });
            sim.tick();
            continue;
        }
        const orders = rival.step(t, { ...va, authorized: true, magic: a.levels[6], prayerLevel: a.baseLevels[5], ancient: attacker.ancient, allowArea: false, rapid: a.getVar(43) === 1, canWear: () => true, rules: {} });
        for (const action of [...orders.extras, orders.primary]) dispatch(a, b, action);
        stats = player(
            t,
            vb,
            { key: a.slot + '/' + a.username, distance: vb.foe.distance, weapon: vb.foe.weapon ?? -1, overhead: vb.overhead!, animation: vb.signals?.foeAnimation, castEffect: vb.signals?.castEffect },
            face === 32768 + b.slot,
            selfFace,
            action => {
                if (!action) return;
                if (first < 0) first = t;
                counts.orders++;
                if (probe && 'cast' in action && action.component === 1582) {
                    probe.snareRequests++;
                    if (vb.foe.distance === 1) probe.adjacentRequests++;
                }
                if (game.rival) {
                    for (const c of JSON.stringify([t, action])) actionDigest = (Math.imul(31, actionDigest) + c.charCodeAt(0)) >>> 0;
                }
                const k = 'attack' in action ? 'attacks' : 'cast' in action ? 'casts' : (Object.keys(action)[0] as keyof typeof counts);
                counts[k]++;
                dispatch(b, a, action);
            }
        );
        sim.tick();
    }
    World.benchClock = undefined;
    endRolls();
    assert.ok(stats);
    assert.ok(first < 0 || (stats.contact >= 0 && first >= stats.contact));
    // player_death_duel sets ^duelstatus_lost before healing. HP alone can
    // already have regenerated to 1. end() verifies the server's win screen.
    const knockedOut = (p: SimPlayer) => +(p.levels[3] === 0 || p.varp('duelstatus') === 7);
    let dead = knockedOut(b),
        down = knockedOut(a);
    const timeout = +(!dead && !down && t >= 3000);
    // Watch delayed hits during the same settlement window as end(). Stop
    // issuing commands at the first knockout. The sole-survivor objective
    // requires both losses to count even if one seat gets a victory screen.
    const immediateMutual = dead && down;
    if (game.settle && !timeout && (dead || down)) {
        assert.ok(a.waitFor(() => {
            dead ||= knockedOut(b);
            down ||= knockedOut(a);
            return a.varp('duelstatus') === 0 && b.varp('duelstatus') === 0;
        }, 40));
    }
    const win = +(down && !dead);
    assert.ok(timeout || dead || down);
    if (dead && down) {
        a.waitFor(() => a.varp('duelstatus') === 0 && b.varp('duelstatus') === 0, 40);
        for (const p of pair) {
            assert.equal(p.varp('duelstatus'), 0);
            assert.ok(p.z >= 3264);
            assert.equal(p.levels[3], p.skill('hitpoints'));
            p.close();
        }
        sim.tick(3);
    } else if (!timeout) end(win ? b : a, win ? a : b);
    if (game.settle) Object.assign(counts, { delayedMutual: +(dead && down && !immediateMutual) });
    const receipt = game.rival ? { rival: game.rival, v15: weights ? audit : null, actionDigest, mutual: +(dead && down) } : {};
    appendFileSync(output, JSON.stringify({ seed, side, arm, opening, win, dead, ticks: t, first, timeout, ...stats, ...counts, targetErrors: 0, ...receipt, ...probe }) + '\n');
    for (const p of pair) {
        World.removePlayer(p);
        sim.players.splice(sim.players.indexOf(p), 1);
    }
    sim.tick(2);
}
sim.done('Paired browser qualification duels');
