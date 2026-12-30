// No stakes. Exercise the real challenge and countdown, then send the model's
// commands through the same handlers as the other Duel Arena simulations.
import assert from 'node:assert/strict';
import { duelist, end, fight, sim, STARTED } from './duelists.js';
import type { SimPlayer } from './Sim.js';
import World from '../../src/engine/World.js';
import { isLineOfSight, isLineOfWalk } from '../../src/engine/GameMap.js';
import { PlayerInfoProt } from '../../src/network/rsbuf/index.js';
import MoveClick from '../../src/network/game/client/model/MoveClick.js';
import MoveClickHandler from '../../src/network/game/client/handler/MoveClickHandler.js';
import OpHeld from '../../src/network/game/client/model/OpHeld.js';
import OpHeldHandler from '../../src/network/game/client/handler/OpHeldHandler.js';
import OpPlayer from '../../src/network/game/client/model/OpPlayer.js';
import OpPlayerHandler from '../../src/network/game/client/handler/OpPlayerHandler.js';
import OpPlayerT from '../../src/network/game/client/model/OpPlayerT.js';
import OpPlayerTHandler from '../../src/network/game/client/handler/OpPlayerTHandler.js';
import { observe } from '../../tools/lockstep/duel-client.js';
import { combatSession } from '../../tools/lockstep/combat-session.js';
import { type CombatFrame, fullCombat } from '../../tools/lockstep/full-combat.js';
import type { MobileAction, MobileView } from '../../tools/lockstep/tactics.js';
import { mock } from 'bun:test';
import { seedRolls, endRolls, simulationRoll } from '../../tools/lockstep/rolls.js';
import { mix, randomStream } from '../../tools/lockstep/clock.js';
import { spells } from '../../tools/lockstep/combat-items.js';

const bolt = spells.find(s => s.name === 'wind bolt')!.component;
const inside = (x: number, z: number) => x >= 3333 && x <= 3357 && z >= 3244 && z <= 3258;
const map = { walk: isLineOfWalk, sight: isLineOfSight };
function send(p: SimPlayer, rival: SimPlayer, a: MobileAction, magic: boolean) {
    if (!a) return;
    assert.equal(p.varp('duelstatus'), STARTED);
    if ('cast' in a) {
        assert.ok(magic && a.cast === rival.slot && a.component === bolt);
        p.inbox.push(() => new OpPlayerTHandler().handle(new OpPlayerT(a.cast, a.component), p));
    } else if ('attack' in a) {
        assert.ok(!magic && a.attack === rival.slot);
        p.inbox.push(() => new OpPlayerHandler().handle(new OpPlayer(2, a.attack), p));
    } else if ('equip' in a) {
        assert.ok(magic && a.equip === 1381);
        p.inbox.push(() => new OpHeldHandler().handle(new OpHeld(2, a.equip, a.slot, 3214), p));
    } else if ('walk' in a) {
        assert.ok(magic && inside(...a.walk));
        const [x, z] = a.walk;
        p.inbox.push(() => new MoveClickHandler().handle(new MoveClick([{ x, z }], 1, false), p));
    } else assert.fail('Prohibited order ' + JSON.stringify(a));
}

// Same per-tick combat draws as the standalone Referee, scoped to this
// simulation process. Keep both the spawn and damage rolls reproducible.
mock.module('#/util/SecureRandom.js', () => ({ secureRandom: simulationRoll }));
for (const magic of [true, false]) {
    const seed = 2143400000 + Number(magic);
    Math.random = randomStream(seed);
    const create = (n: number) =>
        duelist('session' + String(n + 2 * Number(magic)), 3366 + n, 3278, ['staff_of_air', 'chaosrune*250', 'shark*2'], {
            all: 99,
            worn: ['bronze_dagger'],
            stats: { prayer: 70 }
        });
    const a = create(0),
        b = create(1);
    for (const p of [a, b]) assert.deepEqual(Array.from(p.baseLevels.slice(0, 4)), [99, 99, 99, 99]);
    const priorClock = World.benchClock;
    let setupTick = 0;
    World.benchClock = {
        begin() {},
        refuseLogin: () => false,
        holdInput: () => false,
        beforePlayers() {
            Math.random = randomStream(mix(seed, ++setupTick));
            seedRolls(seed, setupTick);
        }
    };
    try {
        fight(a, b, ['no_prayer', 'no_food', ...(magic ? ['no_melee'] : ['no_magic', 'no_movement'])]);
    } finally {
        World.benchClock = priorClock;
    }
    assert.ok(inside(a.x, a.z) && inside(b.x, b.z), a.where() + ' / ' + b.where());
    console.log('Opening', a.where(), b.where());
    const arena = { minZ: 3244, inside };
    const key = a.slot + '/' + a.username;
    const open = fullCombat({ mode: 'deathmatch', seat: 0, opponent: b.slot, duel: arena, map });
    const answer = combatSession({
        mode: 'escape',
        seat: 1,
        opponent: a.slot,
        opponentKey: key,
        duel: arena,
        map,
        escapeModel: { byKit: {}, fallback: { eat: 60, overhead: 'close', boost: false, swap: false } }
    });
    const kit = { worn: { 3: 1205 }, spare: 1381, tribrid: true, field: true };
    const actors = [a, b];
    const observers = actors.map((p, i) => observe(p, actors[1 - i], true, kit, true));
    let t = 0,
        first = -1,
        hit = -1,
        casts = 0,
        attacks = 0;
    let face = -1;
    const observeBoth = () => observers.map(read => read(t) as MobileView);
    let frames = observeBoth();
    const previous = World.benchClock;
    World.benchClock = {
        begin() {},
        refuseLogin: () => false,
        holdInput: () => false,
        beforePlayers() {
            Math.random = randomStream(mix(seed, t));
            seedRolls(seed, t);
        },
        directFrame() {
            frames = observeBoth();
            if (a.masks & PlayerInfoProt.FACE_ENTITY) face = a.faceEntity;
            return false;
        }
    };
    try {
        for (; t < 1200 && actors.every(p => p.varp('duelstatus') === STARTED && p.levels[3] > 0); t++) {
            for (const [i, p] of actors.entries()) {
                const rival = actors[1 - i];
                const v = frames[i];
                const frame: CombatFrame = {
                    ...v,
                    authorized: true,
                    magic: p.levels[6],
                    prayerLevel: 70,
                    ancient: false,
                    allowArea: false,
                    canWear: id => [1205, 1381].includes(id),
                    rules: { noMovement: !magic, noMelee: magic, noMagic: !magic, noPrayer: true, noFood: true }
                };
                const other = {
                    key,
                    distance: v.foe.distance,
                    weapon: v.foe.weapon ?? -1,
                    overhead: v.overhead!,
                    animation: v.signals?.foeAnimation,
                    castEffect: v.signals?.castEffect
                };
                const orders =
                    i === 0
                        ? open.step(t, frame)
                        : answer.step(t, frame, {
                              duel: { slot: rival.slot, opponent: key, started: true, noFood: true, noPrayer: true },
                              npc: false,
                              blocked: false,
                              surface: false,
                              native: false,
                              attack: 99,
                              ranged: 99,
                              autoSpell: '',
                              nearby: [other],
                              threats: face === 32768 + p.slot ? [other] : []
                          });
                if (i === 1 && hit < 0 && v.hits.some(h => h.type === 'damage_taken')) hit = t;
                for (const order of [...orders.extras, orders.primary]) {
                    if (!order) continue;
                    if (i === 1) {
                        assert.ok(hit >= 0, 'defender opened the duel');
                        if (first < 0) first = t;
                        if ('cast' in order) casts++;
                        if ('attack' in order) attacks++;
                    }
                    send(p, rival, order, magic);
                }
            }
            sim.tick();
        }
    } finally {
        World.benchClock = previous;
    }
    assert.ok(t < 1200 && first >= hit && hit >= 0 && first >= 0, JSON.stringify({ t, first, hit, contact: answer.contact }));
    assert.ok(!answer.rescue);
    assert.ok(magic ? casts > 0 && b.count('chaosrune') < 250 : attacks > 0);
    assert.equal(b.count('shark'), 2);
    const winner = b.levels[3] > a.levels[3] ? b : a;
    endRolls();
    end(winner, winner === a ? b : a);
    console.log(JSON.stringify({ seed, magic, ticks: t, hit, first, casts, attacks, winner: winner.username }));
}
sim.done('Full Combat, reactive single-target magic and melee in the Duel Arena');
