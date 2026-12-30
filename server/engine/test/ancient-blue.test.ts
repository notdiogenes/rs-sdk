import { expect, test } from 'bun:test';
import { ICE, castWindow, iceAction, iceClock, iceEffect, iceBait, iceSeparation, type IcePlan } from '../tools/lockstep/ice.js';
import { kitAction } from '../tools/lockstep/saradomin.js';
import type { MobileView } from '../tools/lockstep/tactics.js';

const plan: IcePlan = { spell: 'barrage', guard: 3, reserve: true, opener: true, under: true, range: true };
const v = {
    x: 3100, z: 3690, foeX: 3100, foeZ: 3691, foe: { index: 2, distance: 1 },
    pack: [[3, 560, 4], [4, 565, 2], [5, 555, 6]], overhead: 32
} as MobileView;

test('magic protection and repeat ice graphics do not shorten or extend the hold', () => {
    for (const spell of Object.values(ICE)) {
        const timer = iceClock();
        const frozen = { ...v, iceImpact: iceEffect(spell.effect) };
        expect(timer(1, frozen)).toBe(spell.duration - 1);
        expect(timer(10, frozen)).toBe(spell.duration - 10);
        expect(timer(spell.duration, frozen)).toBe(0);
        expect(timer(spell.duration + 5, frozen)).toBe(-5);
        expect(timer(spell.duration + 6, frozen)).toBe(spell.duration - 1);
        expect(timer(spell.duration + 7, { ...v, foeZ: 3690 })).toBe(0);
    }
    expect(iceEffect(179)).toBe(0);
});

test('both Ancient spells use their own button and rune costs with the same kit', () => {
    const cast = (p: IcePlan, input: MobileView) => kitAction(iceAction(p,input,-5,0,0,true,() => {}));
    const blitz = { ...plan, spell: 'blitz' as const };
    const small = { ...v, pack: [[3, 560, 2], [4, 565, 2], [5, 555, 3]] };
    expect(cast(plan,v)).toEqual({ cast: 2, component: 12891 });
    expect(cast(blitz,small)).toEqual({ cast: 2, component: 12871 });
    expect(cast(plan,small)).toEqual({ attack: 2 });
    for (const id of [560,565,555]) {
        expect(cast(blitz,{ ...v, pack: v.pack!.filter(r => r[1] !== id) })).toEqual({ attack: 2 });
    }
});

test('cooldown reservation only applies during a pursuit', () => {
    const act = (left: number, chasing: boolean, ticks = 0) =>
        iceAction(plan,v,left,ticks,3,chasing,() => {},() => true);
    expect(act(-3,true)).toBeNull();
    expect(act(-3,false)).toEqual({ attack: 2 });
    expect(act(-5,true)).toEqual({ cast: 2, component: 12891 });
    expect(act(14,true,3)).toEqual({ walk: [3100,3691] });
});

test('mirrored approaches separate, even with the south exit blocked', () => {
    const stack = { ...v, foe: { ...v.foe, distance: 0 }, foeZ: v.z };
    const open = () => true;
    for (const dx of [-1, 1]) {
        const step = iceSeparation();
        step({ ...v, foeX: v.x - dx },open);
        expect(step(stack,open)).toBeUndefined();
        expect(step(stack,open)).toBeUndefined();
        expect(step(stack,open)).toEqual([v.x + dx, v.z]);
    }
    const leave = (east: boolean) => iceAction(plan,stack,-10,0,0,false,() => {},
        (_level,_x,_z,X,Z) => east && X > v.x && Z === v.z);
    expect(leave(true)).toEqual({ walk: [v.x+1, v.z] });
    expect(leave(false)).toBeNull();
});

test('prayer bait resets on a switch and tracks only our visible protection', () => {
    const change = iceBait(3);
    const query = (p: number) => change({ ...v, active: [p] });
    expect([14,14,12,14,14,14,12,14].map(query)).toEqual([false,false,false,false,false,true,false,false]);
});

test('close the gap when free, cast with the whip when rooted or chasing', () => {
    const policy: IcePlan = { ...plan, duel: { prayer: 'weapon', hide: true, close: true } };
    const input = { ...v, foe: { ...v.foe, distance: 3 } };
    const act = (rooted: boolean, chasing: boolean) => {
        const changes: number[] = [];
        const action = iceAction(policy,input,-7,0,0,chasing,id => changes.push(id),undefined,rooted);
        expect(changes.at(-1)).toBe(4151);
        return action;
    };
    expect(act(false,false)).toEqual({ attack: 2 });
    expect(act(true,false)).toEqual({ cast: 2, component: 12891 });
    expect(act(false,true)).toEqual({ cast: 2, component: 12891 });
});

test('adjacent cooldown display yields to attacks and never replaces pursuit or a refreeze', () => {
    function decide(ready: number, chase = false, left = 1, displayTicks?: number) {
        const swaps: number[] = [];
        const order = iceAction({ ...plan, under: false, displayTicks }, v, left, ready, 0, chase, id => swaps.push(id));
        return { order, swaps };
    }
    expect(decide(3, false, 1, 3)).toEqual({ order: null, swaps: [2503, 4087, 2417] });
    expect(decide(4, false, 1, 3)).toEqual(decide(4));
    expect(decide(0, false, 1, 3)).toEqual({ order: { attack: 2 }, swaps: [2503, 4087, 4151] });
    for (const left of [-5, -2, 4]) {
        for (const ready of [0, 1, 2, 3]) {
            expect(decide(ready, true, left, 3)).toEqual(decide(ready, true, left));
        }
    }
    expect(decide(0, true, -5, 3).order).toEqual({ cast: 2, component: ICE.barrage.component });
});

test('staff timing needs consecutive contact and visible melee protection', () => {
    const expectCast = iceBait(5, 3);
    const read = (weapon = 2417, distance = 1, active = [14]) =>
        expectCast({ ...v, active, foe: { ...v.foe, weapon, distance } });
    expect([read(), read(), read()]).toEqual([false, false, false]);
    expect(read(4151)).toBe(false);
    expect([read(), read(), read(2417, 2)]).toEqual([false, false, false]);
    expect([read(), read(), read(), read()]).toEqual([false, false, true, false]);
    expect(read(4151, 1, [12])).toBe(false);
    expect([read(), read(), read()]).toEqual([false, false, false]);
});

test('Timed reacts once to a visible magic-to-melee prayer switch at contact', () => {
    const opening = castWindow(1);
    const melee = { ...v, overhead: 8 };
    expect(opening(1, melee)).toBeFalse();
    expect(opening(2, v)).toBeFalse();
    expect(opening(3, melee)).toBeTrue();
    expect(opening(4, melee)).toBeFalse();
    opening(5, v);
    expect(opening(7, melee)).toBeFalse();
    const longer = castWindow(2);
    for (const gap of [{ ...v, overhead: 0 }, { ...v, overhead: 16 },
                       { ...v, foe: { ...v.foe, distance: 2 } }]) {
        longer(1, v);
        expect(longer(2, gap)).toBeFalse();
        expect(longer(3, melee)).toBeFalse();
    }
    longer(4, v);
    expect(longer(5, melee)).toBeTrue();
    expect(longer(6, melee)).toBeTrue();
    expect(longer(7, melee)).toBeFalse();
});
