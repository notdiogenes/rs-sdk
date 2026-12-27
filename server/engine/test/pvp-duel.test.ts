import { expect, test } from 'bun:test';
import { fighter, type View } from '../tools/lockstep/duel.js';
import { NpcList } from '../src/engine/entity/EntityList.js';
import type Npc from '../src/engine/entity/Npc.js';

const low: View = {
    dead: false,
    hp: 12,
    maxHp: 99,
    weapon: 1333,
    food: [4, 5],
    foe: { index: 2, distance: 1, weapon: 1333, hp: null, maxHp: null },
    hits: []
};

test('normal food: eat, resume, wait, eat again from another slot', () => {
    const play = fighter(50);
    expect(play(0, { ...low, hp: 99 })).toEqual({ attack: 2 });
    expect(play(1, low)).toEqual({ eat: 4 });
    const after = { ...low, food: [5], hp: 32 };
    expect(play(2, after)).toEqual({ attack: 2 });
    expect(play(3, after)).toBeNull();
    expect(play(4, after)).toEqual({ eat: 5 });
    expect(play(5, { ...low, food: [] })).toEqual({ attack: 2 });
    expect(play(8, { ...low, food: [] })).toBeNull();
    expect(low.foe.hp).toBeNull();
});

test('safety is per fighter and positive HP with a death animation ends decisions', () => {
    expect(fighter(0)(0, { ...low, hp: 40 })).toEqual({ attack: 2 });
    expect(fighter(100)(0, { ...low, hp: 40 })).toEqual({ eat: 4 });
    expect(fighter(100)(0, { ...low, hp: 1, dead: true })).toBeNull();
    expect(fighter(100)(0, { ...low, hp: 0 })).toBeNull();
    expect(() => fighter(-1)).toThrow();
    expect(() => fighter(101)).toThrow();
});

test('empty NPC iteration resumes after insert, removal and reset', () => {
    const list = new NpcList(16);
    const npc = {} as Npc;
    expect([...list]).toEqual([]);
    list.set(10, npc);
    expect([...list]).toEqual([npc]);
    list.remove(10);
    expect([...list]).toEqual([]);
    list.reset();
    expect(list.empty).toBe(true);
    list.set(8, npc);
    expect(list.empty).toBe(false);
    expect([...list]).toEqual([npc]);
});

test('learned second threshold uses only visible foe HP at the first meal', () => {
    for (const hp of [null, 45, 46]) {
        const play = fighter(100, [32, 74, 46]);
        expect(play(0, { ...low, hp: 99 })).toEqual({ attack: 2 });
        expect(play(1, { ...low, hp: 32, foe: { ...low.foe, hp } })).toEqual({ eat: 4 });
        const healed = { ...low, hp: 52, food: [5] };
        expect(play(2, healed)).toEqual({ attack: 2 });
        expect(play(3, healed)).toBeNull();
        expect(play(4, healed)).toEqual(hp === 45 ? { eat: 5 } : null);
    }
});
