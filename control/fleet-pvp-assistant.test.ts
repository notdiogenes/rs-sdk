import { describe, expect, test } from 'bun:test';
import combat from '../server/engine/tools/lockstep/combat-data.js';
import { weaponStyle } from '../server/engine/tools/lockstep/combat-read';
import {
    Assistant,
    capabilities,
    classify,
    type Input,
    type Model,
    type Reading
} from '../server/engine/tools/lockstep/assistant';
import type { DuelFactory } from '../server/engine/tools/lockstep/duel-port';
import { helper, installAssistant } from './fleet-pvp-assistant';
import models from './bench/pvp/assistant/policies.json';
import selected from './bench/pvp/breakout/policies.json';

const model: Model = { fallback: { eat: 60, overhead: 'close', boost: true, swap: true }, byKit: {} };
const enemy = { key: '9/first', weapon: 4151, distance: 1, overhead: 0 };
function frame(): Reading {
    return {
        tick: 1,
        hit: true,
        threats: [enemy],
        hp: 40,
        maxHp: 99,
        basePrayer: 70,
        prayer: 70,
        active: [],
        npc: false,
        blocked: false,
        x: 3107,
        z: 3753,
        surface: true,
        pack: [
            [2, 385, 1],
            [3, 811, 30]
        ],
        native: true,
        weapon: 4151,
        attack: 99,
        ranged: 99,
        magic: 99,
        ancient: false,
        autoSpell: '',
        special: false
    };
}

function setup() {
    const v = {
        ...frame(),
        nearby: [enemy],
        effect: -1,
        cycles: [10, 0, 0, 0],
        types: [1, 0, 0, 0],
        visible: new Set([enemy.key])
    };
    let now = 100;
    const clicks: unknown[] = [];
    const states: unknown[] = [];
    const game: Parameters<typeof helper>[0] = {
        ingame: true,
        pvpFrame: () => v,
        useInventoryItem(slot, option) {
            clicks.push([slot, option]);
            return true;
        },
        clickComponent(id) {
            clicks.push(id);
            return true;
        },
        walkTo() {
            throw Error('Unexpected movement');
        }
    };
    const control = helper(
        game,
        (...a) => states.push(a),
        () => now
    );
    const api = game.pvpAssistant!;
    const tick = (hit = true) => {
        if (hit) v.cycles[0]!++;
        api.tick();
    };
    return {
        v,
        game,
        api,
        control,
        clicks,
        states,
        tick,
        stall: () => {
            now += 2200;
        }
    };
}

describe('Fleet Desk browser assistant', () => {
    test('starts off, ignores old hits, observes without dispatch', () => {
        const { control, api, tick, clicks, states } = setup();
        expect(api.draft('stop')).toBe(false);
        tick();
        control.arm('observe', model);
        tick(false);
        expect(states.at(-1)).toContain('Watching for PvP');
        tick();
        expect(JSON.stringify(states.at(-1))).toContain('Proposed');
        expect(clicks).toEqual([]);
    });

    test('fresh zero hits count, poison and NPC hits cannot start support', () => {
        const { control, tick, clicks, v } = setup();
        control.arm('defend', model);
        v.types[0] = 2;
        tick();
        v.types[0] = 0;
        v.npc = true;
        tick();
        v.npc = false;
        v.threats = [];
        tick();
        expect(clicks).toEqual([]);
        v.threats = [enemy];
        tick();
        expect(clicks).toEqual([5623, [2, 1]]);
    });

    test('two attackers, an NPC, a modal and a reused slot all suspend input', () => {
        for (const mutation of [
            { threats: [enemy, { ...enemy, key: '8/new' }] },
            { blocked: true },
            { npc: true },
            { threats: [{ ...enemy, key: '9/new' }], visible: new Set(['9/new']) }
        ]) {
            const { control, tick, v, clicks } = setup();
            control.arm('retaliate', model);
            tick();
            const count = clicks.length;
            Object.assign(v, mutation);
            tick();
            expect(clicks).toHaveLength(count);
        }
    });

    test('disappearing opponent cannot reactivate from an old face, including after reconnect', () => {
        const { control, tick, v, game, clicks } = setup();
        control.arm('retaliate', model);
        tick(false);
        v.threats = [];
        v.visible.clear();
        tick();
        game.ingame = false;
        tick();
        game.ingame = true;
        v.threats = [enemy];
        tick();
        expect(clicks).toEqual([]);
    });

    test('at most two ticks of targeting history, never switch on that history', () => {
        for (const lag of [1, 2, 3]) {
            const { control, tick, v, clicks } = setup();
            v.hp = 95;
            v.threats = [{ ...enemy, distance: 3 }];
            control.arm('retaliate', model);
            tick(false);
            v.threats = [];
            for (let j = 1; j < lag; j++) tick(false);
            tick();
            expect(clicks.length > 0).toBe(lag <= 2);
            expect(clicks).not.toContainEqual([3, 2]);
        }
    });

    test('unsent stop stays disabled until rearmed and keeps draft contents private', () => {
        const { control, tick, api, clicks, states } = setup();
        control.arm('retaliate', model);
        tick();
        const count = clicks.length;
        expect(api.draft('please stop')).toBe(false);
        expect(api.draft(' StoP ')).toBe(true);
        tick();
        tick();
        expect(clicks).toHaveLength(count);
        expect(JSON.stringify(states)).not.toContain('please stop');
        control.arm('defend', model);
        tick();
        expect(clicks.length).toBeGreaterThan(count);
    });

    test('stop between actions invalidates the batch, and a stalled client disarms', () => {
        const { game, control, api, tick, clicks, stall } = setup();
        game.clickComponent = id => {
            clicks.push(id);
            api.draft('stop');
            return true;
        };
        control.arm('retaliate', model);
        tick();
        tick();
        expect(clicks).toEqual([5623]);
        control.arm('retaliate', model);
        stall();
        tick();
        expect(clicks).toEqual([5623]);
    });

    test('no native setting change, no targeting, no unknown or area autocast support', () => {
        for (const state of [
            { native: false },
            { autoSpell: 'Ice Barrage' },
            { autoSpell: 'unknown' },
            { autoSpell: 'Ice Blitz' }
        ]) {
            const { v, control, clicks, tick } = setup();
            Object.assign(v, state);
            control.arm('retaliate', model);
            tick();
            expect(clicks).toEqual([]);
        }
    });
    test('cannot eat a replacement item', () => {
        const { v, control, game, clicks, tick } = setup();
        game.clickComponent = () => {
            v.pack = [[2, 995, 1]];
            return true;
        };
        control.arm('retaliate', model);
        tick();
        expect(clicks).toEqual([]);
    });
});

test('actual inventory, rune counts and selected spell drive capability selection', () => {
    const v = frame();
    expect(classify(v)).toBe('switch');
    v.pack = [[0, 379, 1]];
    expect(classify(v)).toBe('melee');
    expect(capabilities(v).reserve).toBe(12);
    v.weapon = 811;
    expect(classify(v)).toBe('ranged');
    v.weapon = 4675;
    v.ancient = true;
    v.autoSpell = 'Ice Blitz';
    v.pack.push([1, 565, 2], [2, 555, 3], [3, 560, 2]);
    expect(classify(v)).toBe('spell');
    v.magic = 81;
    expect(capabilities(v).single).toBe(false);
    v.magic = 99;
    v.pack.pop();
    expect(capabilities(v).single).toBe(false);
    v.ancient = false;
    v.weapon = 1387;
    v.autoSpell = 'Fire Wave';
    v.pack.push([3, 556, 5]);
    expect(capabilities(v).single).toBe(true);
    v.pack = [];
    expect(classify(v)).toBe('depleted');
});

test('original policies leave automatic settings, inventory switches and movement alone', () => {
    for (const m of Object.values(models)) {
        for (const weapon of [-1, 811, 1351, 4151, 2415, 4675]) {
            const a = new Assistant('retaliate', m as Model);
            const input: Input[] = [];
            a.arm();
            for (let tick = 0; tick < 40; tick++) a.step({ ...frame(), weapon, tick }, i => input.push(i));
            expect(input.length).toBeGreaterThan(0);
            expect(input.every(i => 'pray' in i || 'eat' in i)).toBe(true);
        }
    }
});

test('no equipment or food is needed, and death or stale observations latch off', () => {
    for (const invalid of [{ hp: 0, tick: 3 }, { tick: 0 }]) {
        const a = new Assistant('retaliate', model);
        const v = { ...frame(), weapon: -1, pack: [], prayer: 0 };
        const input: Input[] = [];
        a.arm();
        a.step(v, i => input.push(i));
        expect(a.phase).toBe('defending');
        a.step({ ...v, ...invalid }, i => input.push(i));
        a.step({ ...frame(), tick: 4 }, i => input.push(i));
        expect(a.phase).toBe('disabled');
        expect(input).toEqual([]);
    }
});

describe('supply-aware Escape', () => {
    const escape = selected.escape as Model;

    function runner() {
        const s = setup();
        const moves: [number, number, boolean][] = [];
        s.v.weapon = -1;
        s.v.pack = [];
        s.v.prayer = 0;
        s.game.walkTo = (x, z, run) => {
            moves.push([x, z, run]);
            return { moved: true };
        };
        return { ...s, moves };
    }

    test('both seats can retreat on the triggering hit, including a same-tick meal', () => {
        for (const [x, z, dest] of [
            [3107, 3753, [3083, 3753]],
            [3110, 3753, [3086, 3753]],
            [3099, 3689, [3109, 3689]],
            [3102, 3689, [3109, 3689]],
            [3089, 3739, [3089, 3715]],
            [3092, 3520, [3092, 3519]]
        ] as const) {
            const { v, clicks, control, moves, tick } = runner();
            Object.assign(v, { x, z, weapon: 4151, hp: 64, prayer: 6, pack: [[0, 385, 1]] });
            control.arm('retaliate', escape);
            tick(false);
            expect(moves).toEqual([]);
            tick();
            expect(clicks).toEqual([5623, [0, 1]]);
            expect(moves).toEqual([[...dest, true]]);
        }
    });

    test('both mapped detours rejoin the south route and stay within local click range', () => {
        for (const [x, z, first, via] of [[3107, 3753, 3083, 3706], [3099, 3689, 3109, 3670]] as const) {
            const { v, control, moves, tick } = runner();
            Object.assign(v, { x, z });
            control.arm('retaliate', escape);
            tick();
            expect(moves[0]?.[0]).toBe(first);
            v.threats = [];
            v.nearby = [{ ...enemy, distance: 10 }];
            for (let i = 0; i < 20 && v.z >= via; i++) {
                const [toX, toZ, running] = moves[i]!;
                expect(running).toBe(true);
                expect(Math.abs(toX - v.x) + Math.abs(toZ - v.z)).toBeLessThanOrEqual(24);
                expect((toX === v.x) !== (toZ === v.z)).toBe(true);
                expect(toZ).toBeLessThanOrEqual(z === 3689 ? 3699 : z);
                v.x = toX;
                v.z = toZ;
                for (let j = 0; j < 3; j++) tick(false);
            }
            expect([v.x, v.z]).toEqual([3099, via - 24]);
        }
    });

    test('the outer lane needs continuous sight of the same attacker and never sends logout', () => {
        const { v, control, moves, tick, clicks, states } = runner();
        control.arm('retaliate', escape);
        tick();
        v.x = 3083;
        v.threats = [];
        v.nearby = [{ ...enemy, distance: 15 }];
        for (let i = 0; i < 3; i++) tick(false);
        expect(moves[1]).toEqual([3060, 3753, true]);
        v.visible.clear();
        v.nearby = [];
        for (let i = 0; i < 4; i++) tick(false);
        expect(JSON.stringify(states.at(-1))).toContain('check logout manually');
        v.visible.add(enemy.key);
        v.nearby = [enemy];
        tick(false);
        expect(JSON.stringify(states.at(-1))).not.toContain('check logout manually');
        v.threats = [enemy];
        tick();
        expect(moves.length).toBe(2);
        expect(clicks).not.toContain(2458);
    });

    test('a visible Barrage gets separate unarmed and tool protection timings', () => {
        for (const [weapon, guards, moveAt] of [
            [-1, [12, 25], 31],
            [1351, [12, 21, 30], 32],
            [4151, [], 31]
        ] as const) {
            const { v, game, control, moves, tick } = runner();
            Object.assign(v, { hp: 99, prayer: 70, weapon, effect: 369 });
            if (weapon === 1351) v.pack = [[0, 385, 1]];
            let elapsed = 0;
            const magic: number[] = [];
            game.clickComponent = id => {
                if (id === 5621) magic.push(elapsed);
                v.active = [id - 5609];
                return true;
            };
            control.arm('retaliate', escape);
            for (; elapsed <= moveAt; elapsed++) {
                tick(elapsed % 4 === 0);
                v.effect = -1;
                expect(moves.length).toBe(elapsed === moveAt ? 1 : 0);
                if (guards.some(t => elapsed === t + 1)) expect(v.active).toEqual([14]);
            }
            expect(magic).toEqual([...guards]);
        }
    });

    test('spell effects alone never trigger commands and Blitz does not start the Barrage timing', () => {
        for (const effect of [85, 367, 369]) {
            const { v, control, clicks, moves, tick } = runner();
            Object.assign(v, { hp: 99, prayer: 70, effect });
            control.arm('retaliate', escape);
            for (let i = 0; i < (effect === 367 ? 2 : 16); i++) tick(false);
            expect([...clicks, ...moves]).toEqual([]);
            if (effect === 367) {
                v.active = [14];
                for (let i = 0; i < 15; i++) tick();
                expect(clicks).not.toContain(5621);
            }
        }
    });

    test('an active duel cannot request a detour at matching coordinates', () => {
        const { v, control, moves, tick } = runner();
        v.duel = { slot: 9, opponent: enemy.key, started: true, noFood: false, noPrayer: false };
        control.arm('retaliate', escape);
        tick();
        expect(moves).toEqual([]);
    });

    test('only a confirmed attacker can sustain a retreat, bounded to 180 ticks after contact', () => {
        for (const opened of [true, false]) {
            const { v, control, moves, tick } = runner();
            control.arm('retaliate', escape);
            tick(opened);
            v.threats = [];
            for (let lag = 1; lag <= 185; lag++) tick(lag >= 3);
            expect(moves.length).toBe(opened ? 61 : 0);
        }
    });

    test('lose the player, encounter ambiguity, or stop locally while retreating', () => {
        for (const change of [
            { threats: [], visible: new Set<string>() },
            { threats: [], nearby: [{ ...enemy, distance: 16 }] },
            { threats: [{ ...enemy, key: '9/different' }] },
            { threats: [enemy, { ...enemy, key: '8/another' }] },
            { npc: true },
            { blocked: true },
            { native: false },
            { autoSpell: 'Ice Barrage' },
            null
        ]) {
            const { v, control, api, moves, tick } = runner();
            control.arm('retaliate', escape);
            tick();
            if (change) Object.assign(v, change);
            else expect(api.draft(' STOP ')).toBe(true);
            for (let i = 0; i < 5; i++) tick(false);
            expect(moves.length).toBe(1);
        }
    });

    test('withdrawal stays on the supported surface and leaves equipped starts alone', () => {
        for (const state of [
            { x: 3111 },
            { x: 3088 },
            { z: 3519 },
            { z: 3760 },
            { z: NaN },
            { surface: false },
            { weapon: 4151, prayer: 70, pack: [[0, 385, 1]] }
        ]) {
            const { v, moves, control, tick } = runner();
            Object.assign(v, state);
            control.arm('retaliate', escape);
            tick();
            expect(moves).toEqual([]);
        }
    });

    test('preview, defence and Deathmatch do not move the player', () => {
        for (const mode of ['observe', 'defend', 'retaliate'] as const) {
            const { v, control, moves, tick, states } = runner();
            v.weapon = 1351;
            v.pack = [[1, 385, 1]];
            v.prayer = 70;
            control.arm(mode, mode === 'retaliate' ? (selected.deathmatch as Model) : escape);
            tick();
            if (mode === 'observe') expect(JSON.stringify(states)).toContain('Proposed');
            expect(moves).toEqual([]);
        }
    });

    test('a stop while eating cancels the queued retreat', () => {
        const { v, api, game, control, moves, tick } = runner();
        v.pack = [[0, 385, 1]];
        game.useInventoryItem = () => api.draft('stop');
        control.arm('retaliate', escape);
        tick();
        tick();
        expect(moves).toEqual([]);
    });
});

test('an opening with supplies cannot turn into an automatic retreat on the last meal', () => {
    const { v, control, tick } = setup(); // walkTo throws on any movement
    control.arm('retaliate', selected.escape as Model);
    tick();
    v.pack = [];
    v.threats = [];
    for (let j = 0; j < 16; j++) tick(false);
    v.threats = [enemy];
    tick();
});

test('only the visible freeze effect delays retreat, with prayer shortening Entangle', () => {
    for (const [effect, magicPrayer, delay] of [
        [367, false, 23],
        [369, true, 31],
        [179, true, 11],
        [179, false, 23]
    ] as const) {
        const { v, game, control, tick, states } = setup();
        let moves = 0;
        v.pack = [];
        v.effect = effect;
        v.active = magicPrayer ? [12] : [];
        game.walkTo = () => {
            moves++;
            return { moved: true };
        };
        control.arm('retaliate', selected.escape as Model);
        tick();
        expect(states.at(-1)).toContain('Waiting for freeze to end');
        v.effect = -1;
        v.threats = [];
        v.nearby = [{ ...enemy, distance: 0 }];
        for (let t = 1; t < delay; t++) tick(false);
        expect(moves).toBe(0);
        tick(false);
        expect(moves).toBe(1);
    }
});

describe('game combat definitions', () => {
    test('every game weapon and combat spell is indexed and every autocast menu is checked', () => {
        expect(Object.keys(combat.weapons)).toHaveLength(301);
        expect(Object.keys(combat.spells)).toHaveLength(48);
        for (const [id, [style]] of Object.entries(combat.weapons)) {
            if (!style) throw Error('Missing style for ' + id);
            expect(weaponStyle(+id) === style).toBe(true);
        }
        const v = frame();
        for (const spell of Object.values(combat.spells)) {
            v.autoSpell = spell.name;
            v.pack = spell.runes.map(([rune, count], slot) => [slot, rune!, count!]);
            v.weapon = 1379;
            v.ancient = false;
            if (!spell.menus.length) expect(capabilities(v).single).toBe(false);
            for (const tab of spell.menus) {
                v.ancient = tab === 'zaros_staff_spells';
                v.weapon = v.ancient ? 4675 : tab === 'slayer_staff_spells' ? 4170 : 1379;
                v.magic = spell.level;
                expect(capabilities(v).single).toBe(!spell.area);
                v.magic--;
                expect(capabilities(v).single).toBe(false);
                v.magic++;
                const last = v.pack.pop()!;
                expect(capabilities(v).single).toBe(false);
                v.pack.push(last);
            }
        }
    });

    test('Wind Bolt, elemental staffs and Slayer restrictions use actual spell costs', () => {
        const v = frame();
        v.weapon = 1381;
        v.autoSpell = 'Wind Bolt';
        v.magic = 17;
        v.pack = [[0, 562, 1]];
        expect(capabilities(v).single).toBe(true);
        v.autoSpell = 'Air Bolt';
        expect(capabilities(v).single).toBe(true);
        v.weapon = 1379;
        expect(capabilities(v).single).toBe(false);
        v.pack.push([1, 556, 2]);
        expect(capabilities(v).single).toBe(true);
        v.weapon = 4170;
        expect(capabilities(v).single).toBe(false);
        v.magic = 99;
        v.autoSpell = 'Magic Dart';
        v.pack = [[0, 560, 1], [1, 558, 4]];
        expect(capabilities(v).single).toBe(true);
        v.weapon = 1381;
        expect(capabilities(v).single).toBe(false);
        v.weapon = 3053;
        v.autoSpell = 'Earth Bolt';
        v.pack = [[0, 562, 1], [1, 556, 2]];
        expect(capabilities(v).single).toBe(true);
        v.weapon = 4675;
        expect(capabilities(v).single).toBe(false);
    });

    test('Retaliate arms on Wind Bolt, disarms on missing runes, and Defend stays available', () => {
        const { v, clicks, control, tick, states } = setup();
        Object.assign(v, { hp: 99, weapon: 1381, autoSpell: 'Wind Bolt', pack: [[0, 562, 1]], surface: false,
            duel: { slot: 9, opponent: enemy.key, started: true, noFood: false, noPrayer: false } });
        control.arm('retaliate', selected.escape as Model);
        tick();
        expect(clicks).toEqual([5623]);
        v.pack = [];
        tick();
        expect(states.at(-1)).toEqual(['Off · Check runes for Wind Bolt', false]);
        control.arm('defend', selected.escape as Model);
        tick();
        expect(clicks).toEqual([5623, 5623]);
    });
});

describe('reading a marked opponent', () => {
    test('a defensive block leaves the crossbow estimate intact and a refused prayer is labelled', () => {
        const { v, game, control, states, tick } = setup();
        v.hp = 99;
        v.threats = [{ ...enemy, weapon: 837, animation: 424 }];
        game.clickComponent = () => false;
        control.arm('defend', selected.deathmatch as Model);
        tick();
        expect(JSON.stringify(states.at(-1))).toContain('Protect from Missiles · Request blocked');
    });

    for (const setting of ['escape', 'deathmatch'] as const) for (const mode of ['defend', 'retaliate', 'observe'] as const) {
        test(setting + ' ' + mode + ' follows adjacent switches, even with no food', () => {
            for (const stocked of [false, true]) {
                const { v, clicks, states, control, tick } = setup();
                const foe = { ...enemy, weapon: 1321 };
                Object.assign(v, { surface: false, threats: [foe], nearby: [foe], weapon: 1205, hp: 99,
                    pack: stocked ? [[0, 385, 2]] : [],
                    duel: { slot: 9, opponent: foe.key, started: true, noFood: false, noPrayer: false } });
                control.arm(mode, selected[setting] as Model);
                tick(false);
                expect(clicks).toEqual([]);
                expect(JSON.stringify(states.at(-1))).toContain('Waiting for contact');
                tick();
                v.active = [14, 10, 11];
                foe.weapon = 1381;
                tick(false);
                expect(JSON.stringify(states.at(-1))).toContain('Staff of air equipped');
                expect(JSON.stringify(states.at(-1))).toContain('Protect from Magic');
                v.active = [12, 10, 11];
                tick(false);
                expect(JSON.stringify(states.at(-1))).toContain('Active');
                foe.weapon = 837;
                tick(false);
                expect(JSON.stringify(states.at(-1))).toContain('Protect from Missiles');
                v.active = [13, 10, 11];
                foe.weapon = 1205;
                tick(false);
                expect(clicks.filter(n => typeof n === 'number' && n >= 5621)).toEqual(
                    mode === 'observe' ? [] : [5623, 5621, 5622, 5623]);
            }
        });
    }

    test('an actual staff swing overrides the staff, a fresh cast overrides the swing, a new weapon clears both', () => {
        const policy = new Assistant('defend', selected.deathmatch as Model);
        const v = frame();
        const foe: Reading['threats'][number] = { ...enemy, weapon: 1381, animation: 419 };
        Object.assign(v, { hp: 99, threats: [foe], nearby: [foe], surface: false });
        const inputs: Input[] = [];
        const step = () => { policy.step(v, x => inputs.push(x)); v.tick++; };
        policy.arm();
        step();
        v.active = [14];
        delete foe.animation;
        step();
        foe.castEffect = 117;
        step();
        expect(policy.decision).toContain('Wind Bolt cast');
        delete foe.castEffect;
        foe.weapon = 1321;
        v.active = [12];
        step();
        expect(inputs).toEqual([{ pray: 14 }, { pray: 12 }, { pray: 14 }]);
    });

    test('incoming cast survives a delayed hit but cannot start assistance by itself', () => {
        const { v, control, tick, clicks } = setup();
        v.hp = 99;
        v.threats = [{ ...enemy, animation: 711 }];
        control.arm('defend', selected.deathmatch as Model);
        tick(false);
        expect(clicks).toEqual([]);
        v.threats = [];
        tick();
        expect(clicks).toEqual([5621]);
    });
});

test('Full Combat locks the Escape preference when armed and resets it for Deathmatch', () => {
    const { game, v } = setup();
    const ok = () => ({ success: true });
    Object.assign(game, { pvpLine: () => true, interactPlayer: ok, spellOnPlayer: ok, setSpecialAttack: ok });
    const nodes = new Map<string, ReturnType<typeof node>>();
    function node() {
        return { value: '', disabled: false, hidden: false, setAttribute() {}, replaceChildren() {}, prepend() {}, onclick() {}, onchange() {} };
    }
    function get(id: string) {
        if (!nodes.has(id)) nodes.set(id, node());
        return nodes.get(id)!;
    }
    const globals = { window: globalThis.window, document: globalThis.document };
    const seen: unknown[] = [];
    try {
        Object.assign(globalThis, {
            document: { getElementById: get, querySelector: () => null, createElement: node },
            window: { addEventListener() {}, setInterval() {} }
        });
        const mode = get('pvp-mode'), settings = get('pvp-settings'), button = get('pvp-arm'), safety = get('pvp-safety');
        settings.value = 'escape';
        safety.value = '75';
        const factory = (name: string): DuelFactory => (_game, _model, _frame, policy, value) => {
            seen.push([name, policy, value]);
            return { contact: 0, delayed: false, rescue: false, confirmed: false, step: () => ({ status: 'active', record: 'decision' }), stop() {} };
        };
        const model = get('pvp-model');
        installAssistant(game, { stride: factory('stride'), guided: factory('guided'), loadout: factory('loadout'), switches: factory('switches'), v16: factory('v16'), v161: factory('v161'), v164: factory('v164'), v165: factory('v165'), 'break-contact': factory('v14') });
        expect(model.hidden).toBe(true);
        expect(get('pvp-preference').hidden).toBe(true);
        mode.value = 'full';
        mode.onchange();
        expect(get('pvp-preference').hidden).toBe(false);
        button.onclick();
        expect(model.hidden).toBe(false);
        expect(model.disabled).toBe(true);
        expect(safety.disabled).toBe(true);
        button.onclick();
        expect(model.disabled).toBe(false);
        model.value = 'break-contact';
        expect(safety.disabled).toBe(false);
        settings.value = 'deathmatch';
        settings.onchange();
        expect(get('pvp-preference').hidden).toBe(true);
        button.onclick();
        button.onclick();
        model.value = 'guided';
        button.onclick();
        button.onclick();
        model.value = 'loadout';
        button.onclick();
        button.onclick();
        model.value = 'switches';
        button.onclick();
        button.onclick();
        model.value = 'v16';
        button.onclick();
        button.onclick();
        model.value = 'v164';
        button.onclick();
        button.onclick();
        model.value = 'v165';
        button.onclick();
        game.pvpAssistant!.tick();
        expect(get('pvp-save-trace').hidden).toBe(true);
        v.duel = { started: true, slot: 9, opponent: enemy.key, noFood: false, noPrayer: false };
        game.pvpAssistant!.tick();
        expect(get('pvp-save-trace').hidden).toBe(false);
        delete v.duel;
        button.onclick();
        model.value = 'stride';
        button.onclick();
        button.onclick();
        model.value = 'v161';
        button.onclick();
        expect(seen).toEqual([['stride', 'escape', 75], ['v14', 'deathmatch', 50], ['guided', 'deathmatch', 50], ['loadout', 'deathmatch', 50], ['switches', 'deathmatch', 50], ['v16', 'deathmatch', 50], ['v164', 'deathmatch', 50], ['v165', 'deathmatch', 50], ['stride', 'deathmatch', 50], ['v161', 'deathmatch', 50]]);
        button.onclick();
    } finally {
        Object.assign(globalThis, globals);
    }
});
