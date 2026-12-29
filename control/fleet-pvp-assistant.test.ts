import { describe, expect, test } from 'bun:test';
import {
    Assistant,
    capabilities,
    classify,
    type Input,
    type Model,
    type Reading
} from '../server/engine/tools/lockstep/assistant';
import { helper } from './fleet-pvp-assistant';
import models from './bench/pvp/assistant/policies.json';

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
    const v = { ...frame(), cycles: [10, 0, 0, 0], types: [1, 0, 0, 0], visible: new Set([enemy.key]) };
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
        game.clickComponent = (id) => {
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

test('trained policies leave automatic settings, inventory switches and movement alone', () => {
    for (const m of Object.values(models)) {
        for (const weapon of [-1, 811, 1351, 4151, 2415, 4675]) {
            const a = new Assistant('retaliate', m as Model);
            const input: Input[] = [];
            a.arm();
            for (let tick = 0; tick < 40; tick++) a.step({ ...frame(), weapon, tick }, (i) => input.push(i));
            expect(input.length).toBeGreaterThan(0);
            expect(input.every((i) => 'pray' in i || 'eat' in i)).toBe(true);
        }
    }
});

test('no equipment or food is needed, and death or stale observations latch off', () => {
    for (const invalid of [{ hp: 0, tick: 3 }, { tick: 0 }]) {
        const a = new Assistant('retaliate', model);
        const v = { ...frame(), weapon: -1, pack: [], prayer: 0 };
        const input: Input[] = [];
        a.arm();
        a.step(v, (i) => input.push(i));
        expect(a.phase).toBe('defending');
        a.step({ ...v, ...invalid }, (i) => input.push(i));
        a.step({ ...frame(), tick: 4 }, (i) => input.push(i));
        expect(a.phase).toBe('disabled');
        expect(input).toEqual([]);
    }
});
