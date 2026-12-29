import { expect, test } from 'bun:test';
import { ICE, iceAction, iceClock, iceEffect, type IcePlan } from '../tools/lockstep/ice.js';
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
