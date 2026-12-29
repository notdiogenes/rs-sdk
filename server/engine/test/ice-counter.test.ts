import { expect, test } from 'bun:test';
import { counterplay } from '../tools/lockstep/ice-counter.js';
import type { MobileView } from '../tools/lockstep/tactics.js';

const plan = { spells: 2, bait: 5, guard: 7, cycle: 0, forget: 32 };
function frame(overhead = 8, weapon = 4151, iceCaught = 0, distance = 1) {
    return { active: [14], overhead, foe: { distance, weapon }, iceCaught } as MobileView;
}

test('ignore staff displays, count a single cast once, then forget stale evidence', () => {
    const read = counterplay(plan);
    for (let t = 0; t < 12; t++)
        expect(read(t, frame(8, t % 5 ? 4151 : 2417)).replying).toBeFalse();
    expect(read(12,frame(8,2417,32)).replying).toBeFalse();
    expect(read(13,frame(8,4151,32)).replying).toBeFalse();
    expect(read(17,frame(8,2417)).protect).toBeTrue();
    expect(read(18,frame(8,4151,0,3)).protect).toBeFalse();
    expect(read(45,frame()).replying).toBeFalse();
    expect(counterplay(plan)(0,frame()).protect).toBeFalse();
});

test('require two nearby switches to change the cast threshold', () => {
    const read = counterplay(plan);
    for (let i = 0; i < 9; i++) {
        const decision = read(i, frame(i % 3 === 2 ? 32 : 8,4151,0,i < 3 ? 3 : 1));
        expect(decision.guard).toBe(i === 8 ? 7 : undefined);
        expect(decision.protect).toBeFalse();
    }
    expect(read(38,frame()).guard).toBeUndefined();
});

test('confirmation gates only the timed prayer, split decisions can overlap', () => {
    const original = counterplay(plan);
    const confirm = counterplay({ ...plan, variant: 'confirm' });
    const split = counterplay({ ...plan, variant: 'split', bait: 8 });
    for (let t = 0; t <= 11; ++t) {
        const v = frame(t === 8 || t === 11 ? 32 : 8, 4151, t === 1 || t === 5 ? 32 : 0);
        const a = original(t, v), b = confirm(t, v), c = split(t, v);
        expect(b.guard).toBe(a.guard);
        expect(a.protect).toBe(t >= 5 && t < 11);
        expect(b.protect).toBe(t === 11);
        expect(c.protect).toBe(t >= 7);
        expect(c.guard).toBe(t === 11 ? 7 : undefined);
    }
    const offense = counterplay({ ...plan, variant: 'split' });
    for (let t = 0; t < 6; ++t) {
        const r = offense(t, frame(t % 3 === 2 ? 32 : 8));
        expect(r.protect).toBeFalse();
        expect(r.guard).toBe(t === 5 ? 7 : undefined);
    }
});

test('reserve suspension requires five consecutive active ticks and clears at parity', () => {
    const read = counterplay({ ...plan, variant: 'reserve' });
    for (let t = 0; t < 16; ++t) {
        const v = frame(t === 2 || t === 5 ? 32 : 8, 4151, t === 1 || t === 5 ? 32 : 0);
        const lead = t === 9 ? -9 : t === 15 ? -1 : -10;
        const r = read(t, v, lead);
        expect(r.suspended).toBe(t >= 14);
        expect(r.guard).toBe(t >= 5 && t < 14 ? 7 : undefined);
    }
    expect(read(16,frame(),0).guard).toBe(7);
    expect(read(17,frame(),-12).suspended).toBeFalse();
    expect(() => read(18,frame())).toThrow('visible HP');
});

test('reserveSplit pauses both independent responses and restores them at parity', () => {
    const read = counterplay({ ...plan, variant: 'reserveSplit', bait: 8 });
    for (let t = 0; t <= 14; ++t) {
        const v = frame(t === 2 || t === 5 ? 32 : 8, 4151, t === 1 || t === 5 ? 32 : 0);
        const r = read(t, v, t === 14 ? 0 : t > 9 ? -1 : -10);
        const paused = t >= 9 && t < 14;
        expect(r.suspended).toBe(paused);
        expect(r.guard).toBe(t >= 5 && !paused ? 7 : undefined);
        expect(r.protect).toBe(t >= 7 && !paused);
    }
});
