// No stakes. Exercise the real challenge and countdown, then send the model's
// commands through the same handlers as the other Duel Arena simulations.
import { duelCapture } from '../../../../control/duel-capture.js';
import { archiveDuel } from '../../../../control/duel-archive.js';
import assert from 'node:assert/strict';
import { duelist, end, fight, sim, STARTED } from './duelists.js';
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
import type { MobileView } from '../../tools/lockstep/tactics.js';
import { mock } from 'bun:test';
import { seedRolls, endRolls, simulationRoll } from '../../tools/lockstep/rolls.js';
import { mix, randomStream } from '../../tools/lockstep/clock.js';

import IfButton from '../../src/network/game/client/model/IfButton.js';
import IfButtonHandler from '../../src/network/game/client/handler/IfButtonHandler.js';
import { duelCombat, duelLimits, ringAt } from '../../tools/lockstep/duel-combat.js';
import type { Game, Snapshot } from '../../tools/lockstep/duel-port.js';

mock.module('#/util/SecureRandom.js', () => ({ secureRandom: simulationRoll }));
const cases = [
    {
        name: 'bolt',
        worn: ['bronze_dagger'],
        pack: ['staff_of_air', 'chaosrune*250'],
        rules: ['no_melee', 'no_food', 'no_prayer']
    },
    {
        name: 'blade',
        worn: ['dragon_dagger'],
        pack: ['staff_of_air', 'chaosrune*250'],
        rules: ['no_magic', 'no_movement', 'no_prayer', 'no_specs']
    },
    { name: 'bow', worn: ['shortbow', 'bronze_arrow*150'], pack: ['staff_of_air'], rules: ['no_magic', 'no_melee'] },
    { name: 'hybrid', worn: ['rune_scimitar'], pack: ['rune_dart*150', 'staff_of_air', 'chaosrune*250'], rules: [] },
    {
        name: 'ice',
        worn: ['staff_of_zaros'],
        pack: ['bloodrune*250', 'deathrune*500', 'waterrune*750', 'mystic_robe_bottom'],
        rules: ['no_melee']
    },
    { name: 'special', worn: ['dragon_dagger'], pack: [], rules: ['no_magic', 'no_movement'] },
    {
        name: 'goondelf',
        worn: [
            'mystic_hat',
            'saradomin_cape',
            'amulet_of_glory_2',
            'abyssal_whip',
            'black_dragonhide_body',
            'zamorakbook_complete',
            'black_dragonhide_chaps',
            'steel_gauntlets',
            'death_climbingboots'
        ],
        pack: ['saradomin_staff', 'splitbark_body', 'mystic_robe_bottom', 'bloodrune*250', 'deathrune*500', 'waterrune*750'],
        rules: []
    },
    { name: 'kite', worn: ['shortbow', 'bronze_arrow*150'], pack: [], rules: ['no_magic'] }
];
for (const [index, setup] of cases.entries()) {
    const { name, worn, pack, rules } = setup;
    const seed = 2145100100 + index;
    Math.random = randomStream(seed);
    const stationary = rules.includes('no_movement');
    const a = duelist('open' + index, 3366, 3278, [], {
        all: 99,
        worn: stationary || name === 'kite' ? ['rune_scimitar'] : ['shortbow', 'bronze_arrow*250']
    });
    const ancient = name === 'ice' || name === 'goondelf';
    const b = duelist('fleet' + index, 3367, 3278, [...pack, 'shark*2'], {
        all: 99,
        worn,
        varbits: ancient ? { zaros_spellbook: 1, deserttreasure: 15 } : {}
    });
    assert.equal(b.getVarBit(357), +ancient);
    b.setVar(147, 6);
    b.setVar(300, 1000);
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
        fight(a, b, rules);
    } finally {
        World.benchClock = priorClock;
    }
    const arena = ringAt(b.x, b.z);
    assert.ok(arena?.inside(a.x, a.z));
    const key = a.slot + '/' + a.username;
    const limits = duelLimits(b.varp('dueloptions'));
    const read = observe(b, a, true, { worn: { 3: 1205 }, spare: 1381, tribrid: true, field: true }, true);
    let t = 0,
        contact = -1,
        first = -1,
        face = -1,
        given = 0,
        taken = 0;
    const stats = { attacks: 0, casts: 0, equips: 0, moves: 0, prayers: 0, rapid: 0, meals: 0, specials: 0 };
    const cycles = [0, 0],
        foeCycles = [0];
    let previous: MobileView | undefined;
    const observed = { weaponChanges: 0, armourChanges: 0, rapidTicks: 0, prayerTicks: 0, movedTicks: 0 };
    function snapshot(): Snapshot {
        const v = read(t) as MobileView;
        if (previous) {
            if (v.weapon !== previous.weapon) observed.weaponChanges++;
            if ([4, 7].some(slot => v.worn![slot] !== previous!.worn![slot])) observed.armourChanges++;
            if (v.x !== previous.x || v.z !== previous.z) observed.movedTicks++;
            if (b.getVar(43) === 1) observed.rapidTicks++;
            if (v.active.length) observed.prayerTicks++;
        }
        previous = v;
        const foe = {
            key,
            distance: v.foe.distance,
            weapon: v.foe.weapon ?? -1,
            overhead: v.overhead!,
            animation: v.signals?.foeAnimation,
            castEffect: v.signals?.castEffect
        };
        const hits = v.hits.filter(h => h.type === 'damage_taken').map(h => h.damage);
        for (const [i, damage] of hits.entries()) {
            if (contact < 0) contact = t;
            cycles[i]++;
            taken += damage;
        }
        if (v.targetDamage !== undefined) {
            foeCycles[0]++;
            given += v.targetDamage;
        }
        return {
            duel: { slot: a.slot, opponent: key, started: true, noFood: limits.noFood, noPrayer: limits.noPrayer },
            threats: face === 32768 + b.slot ? [foe] : [],
            nearby: [foe],
            visible: new Set([key]),
            cycles: cycles.slice(),
            types: [1, 1],
            hp: v.hp,
            maxHp: v.maxHp,
            prayer: v.points,
            basePrayer: 70,
            active: v.active,
            weapon: v.weapon ?? -1,
            pack: v.pack as [number, number, number][],
            x: v.x,
            z: v.z,
            npc: false,
            blocked: false,
            surface: false,
            native: false,
            attack: b.levels[0],
            ranged: b.levels[4],
            magic: b.levels[6],
            ancient,
            autoSpell: '',
            special: !!v.armed,
            combat: {
                level: b.level,
                magicTab: b.tabs[6],
                selfSlot: b.slot,
                rules: b.varp('dueloptions'),
                base: Array.from(b.baseLevels),
                x: v.x,
                z: v.z,
                foeX: v.foeX!,
                foeZ: v.foeZ!,
                worn: v.worn!,
                foeHp: v.foe.hp,
                foeMax: v.foe.maxHp,
                foeDamage: [v.targetDamage ?? 0],
                foeCycles: foeCycles.slice(),
                damage: hits,
                animation: v.signals?.animation,
                impact: b.masks & PlayerInfoProt.SPOT_ANIM ? b.spotanimId : undefined,
                energy: v.energy ?? 0,
                rapid: b.getVar(43) === 1
            }
        };
    }
    let current = snapshot();
    function action(kind: keyof typeof stats) {
        assert.equal(b.varp('duelstatus'), STARTED);
        assert.ok(contact >= 0, 'Full Combat opened the duel');
        if (first < 0) first = t;
        stats[kind]++;
    }
    function button(id: number) {
        b.inbox.push(() => new IfButtonHandler().handle(new IfButton(id), b));
        return true;
    }

    const game: Game = {
        ingame: true,
        pvpFrame: () => current,
        pvpLine: (sight, x, z, X, Z) => (sight ? isLineOfSight : isLineOfWalk)(0, x, z, X, Z),
        interactPlayer(slot, option, approach) {
            assert.equal(slot, a.slot);
            assert.equal(option, 2);
            assert.ok(!approach || !stationary);
            action('attacks');
            b.inbox.push(() => new OpPlayerHandler().handle(new OpPlayer(option, slot), b));
            return { success: true };
        },
        spellOnPlayer(slot, component, approach) {
            assert.equal(slot, a.slot);
            assert.ok(!limits.noMagic && !approach);
            if (name === 'bolt' || ancient) assert.equal(component, ancient ? 12871 : 1160);
            action('casts');
            b.inbox.push(() => new OpPlayerTHandler().handle(new OpPlayerT(slot, component), b));
            return { success: true };
        },
        clickComponent(id) {
            if (id >= 5609 && id <= 5623) {
                assert.ok(!limits.noPrayer);
                action('prayers');
            } else {
                assert.ok([1771, 1756, 4453].includes(id));
                action('rapid');
            }
            return button(id);
        },
        setSpecialAttack(on) {
            assert.ok(on && !limits.noSpecial);
            action('specials');
            return { success: button(7562) };
        },
        useInventoryItem(slot, opt) {
            const id = b.invGetSlot(93, slot)!.id;
            assert.ok(opt === 2 || (opt === 1 && id === 385 && !limits.noFood));
            action(opt === 2 ? 'equips' : 'meals');
            b.inbox.push(() => new OpHeldHandler().handle(new OpHeld(opt, id, slot, 3214), b));
            return true;
        },
        walkTo(x, z) {
            assert.ok(!stationary && arena?.inside(x, z));
            action('moves');
            b.inbox.push(() => new MoveClickHandler().handle(new MoveClick([{ x, z }], 1, false), b));
            return { moved: true };
        }
    };
    const output = process.env.DUEL_CAPTURE_DIR;
    if (output) {
        game.duelCapture = duelCapture(b.username, 'local', duel => {
            assert.equal(duel.frames.length, t + 1);
            assert.ok(duel.frames.some(f => f.orders.some(o => o.result === 'sent')));
            // Exercise the serialized Browser payload. Optional observations are absent on the wire.
            archiveDuel(output, JSON.parse(JSON.stringify(duel)), duel.id);
        });
        game.duelCapture.settings('full', 'break-contact', 50);
    }
    const assistant = duelCombat(
        game,
        { byKit: {}, fallback: { eat: 60, overhead: 'close', boost: false, swap: false } },
        current
    );
    World.benchClock = {
        begin() {},
        refuseLogin: () => false,
        holdInput: () => false,
        beforePlayers() {
            Math.random = randomStream(mix(seed, t));
            seedRolls(seed, t);
        },
        directFrame() {
            if (a.masks & PlayerInfoProt.FACE_ENTITY) face = a.faceEntity;
            current = snapshot();
            return false;
        }
    };
    try {
        for (; [a, b].every(p => p.varp('duelstatus') === STARTED && p.levels[3] > 0); t++) {
            // A fixed attacker opens and reissues Fight. Native retaliation is off on both sides.
            if (t % 4 === 0) a.inbox.push(() => new OpPlayerHandler().handle(new OpPlayer(2, b.slot), a));
            game.duelCapture?.tick(current);
            const decision = assistant.step(current);
            if (!decision.off) game.duelCapture?.decision(decision.record, decision.decision);
            assert.equal(decision.off, undefined, JSON.stringify({ name, t, decision }));
            sim.tick();
        }
    } finally {
        assistant.stop();
        World.benchClock = priorClock;
        endRolls();
    }
    const winner = b.levels[3] > a.levels[3] ? b : a;
    const result = {
        seed,
        name,
        ticks: t,
        contact,
        first,
        given,
        taken,
        sharksUsed: 2 - b.count('shark'),
        ...stats,
        ...observed,
        won: winner === b
    };
    assert.ok(contact >= 0 && first >= contact && given > 0, JSON.stringify(result));
    if (name === 'special') assert.ok(stats.specials && Number(b.getVar(300)) < 1000, JSON.stringify(result));
    if (name === 'bolt' || ancient) assert.ok(stats.casts && b.count(ancient ? 'bloodrune' : 'chaosrune') < 250);
    if (name === 'blade' || name === 'bow') assert.ok(stats.attacks && !stats.casts);
    if (name === 'bolt') assert.ok(observed.weaponChanges);
    if (name === 'goondelf') assert.ok(observed.weaponChanges && observed.armourChanges);
    if (name === 'kite') assert.ok(observed.movedTicks && stats.moves);
    if (name === 'bow') assert.ok(observed.rapidTicks && observed.prayerTicks && stats.rapid);
    if (stationary) assert.equal(observed.movedTicks, 0);
    if (limits.noPrayer) assert.equal(observed.prayerTicks, 0);
    if (limits.noFood) assert.equal(result.sharksUsed, 0);
    game.duelCapture?.tick(current);
    end(winner, winner === a ? b : a);
    game.duelCapture?.result(winner === b ? 'victory' : 'death');
    console.log(JSON.stringify(result));
}
sim.done('Fleet Desk Full Combat with mixed Duel Arena equipment');
