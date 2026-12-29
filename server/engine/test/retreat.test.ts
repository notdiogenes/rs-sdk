import { expect, test } from 'bun:test';
import { retreat, type RetreatRule } from '../tools/lockstep/retreat.js';
import { pressure, type Pressure } from '../tools/lockstep/saradomin.js';
import type { MobileAction, MobileView } from '../tools/lockstep/tactics.js';

const rule: RetreatRule = { tiles: 3, window: 4, reverse: 2, returnMargin: 1 };
function signals(offsets: number[], config = rule) {
    const observe = retreat(config);
    return offsets.map(offset => observe(3753 - offset));
}

test('reject one dash, two one-tile steps and expired movement evidence', () => {
    for (const path of [[0, 2, 0], [0, 1, 2, 2], [0, 2, 2, 2, 2, 2, 4], [0, 4, 4]]) {
        expect(signals(path)).toEqual(path.map(() => false));
    }
});

test('confirm two moves in four ticks, hold through a freeze, then re-arm', () => {
    expect(signals([0, 1, 1, 1, 3])).toEqual([false, false, false, false, true]);
    const stopped = Array(25).fill(4);
    expect(signals([0, 2, 4, ...stopped, 1, 0, 2, 4]).slice(-5)).toEqual([true, false, false, false, true]);
});

test('keep chasing through the two-tile reversal at the west turn', () => {
    const path = [0, 2, 4, 6, 8, 10, 12, 14, 12, 12, 14, 14, 14];
    expect(signals(path, { ...rule, returnMargin: undefined }).slice(-5)).toEqual(Array(5).fill(false));
    expect(signals(path).slice(2)).toEqual(Array(path.length - 2).fill(true));
});

const kit: Pressure = {
    opener: true, cast: 'never', display: 3, closeGuard: true, guardTicks: 5,
    intercept: { lead: 0, prepare: 0, strike: 'never', reserve: false }, retreat: rule
};

function fight(escape: boolean, policy = kit) {
    const sample = { changes: 0, commits: 0, returns: 0, chaseTicks: 0 };
    const decide = pressure(policy, () => null, [], () => {}, sample);
    const view = {
        x: 3108, z: 3753, hp: 99, active: [10, 11, 14], points: 70,
        breakContact: escape, foe: { index: 2, distance: 1, weapon: 4151 }, foeX: 3108,
        pack: [[4, 561, 200], [5, 555, 250], [6, 557, 250]]
    } as MobileView;
    const actions: MobileAction[] = [0, 2, 0, 2, 4, 1].map((z, t) =>
        decide(t, { ...view, foeZ: 3753 - z }));
    return { sample, actions };
}

test('a feint preserves pressure, sustained retreat casts Entangle, a return restores the whip', () => {
    const { sample, actions } = fight(true);
    const attack = { attack: 2 };
    expect(actions).toEqual([attack, attack, attack, attack, { cast: 2, component: 1592 }, attack]);
    expect(sample).toMatchObject({ commits: 1, returns: 1, onset: 4, chaseTicks: 1 });
});

test('Deathmatch skips all pursuit decisions and the original trigger remains available', () => {
    const result = fight(false);
    expect(result.sample.commits).toBe(0);
    expect(result.actions.every(action => action && 'attack' in action)).toBe(true);
    const previous = fight(true, { ...kit, retreat: undefined });
    expect(previous.actions[1]).toEqual({ cast: 2, component: 1592 });
    expect(previous.sample.returns).toBe(0);
});
