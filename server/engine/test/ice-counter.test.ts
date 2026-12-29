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
