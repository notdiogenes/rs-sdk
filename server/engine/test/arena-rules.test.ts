import { expect, test } from 'bun:test';
import { containDeathmatch, EscapeWindow, escapeResult, escapeScores } from '../tools/lockstep/arena-rules.js';
import { spawn, type Pair } from '../tools/lockstep/gear.js';

for (const studyLevel of [22, 30] as const) {
    test(`Level ${studyLevel} keeps the ring edges and resets each seat only when outside`, () => {
        const kit = { deep: true, deathmatch: true, studyLevel, spare: 4675, worn: { 3: 4151 } };
        const gear: Pair = [kit, kit];
        const center = spawn(kit, 0);
        const actions: number[][] = [];
        const fighter = (side: number, dx: number, dz: number) => ({
            x: center.x + 1 + dx,
            z: center.z + dz,
            clearWaypoints() { actions.push([side]); },
            teleport(x: number, z: number, level: number) { actions.push([side, x, z, level]); }
        });
        const check = (dx: number, dz: number) => {
            actions.length = 0;
            const pair = [fighter(0, dx, dz), fighter(1, -dx, -dz)];
            containDeathmatch(pair as unknown as Parameters<typeof containDeathmatch>[0], gear);
            return actions;
        };
        expect(check(6, 5)).toEqual([]);
        expect(check(-6, -5)).toEqual([]);
        for (const [dx, dz] of [[7, 0], [0, 6], [-7, 0], [0, -6]] as const) {
            expect(check(dx, dz)).toEqual([[0], [0, center.x, center.z, 0], [1], [1, center.x + 3, center.z, 0]]);
        }
    });
}

test('Escape requires contact and eleven uninterrupted clear ticks after combat', () => {
    const window = new EscapeWindow();
    for (let i = 0; i < 20; i++) expect(window.observe(false, true)).toBe(false);
    expect(window.observe(true, false)).toBe(false);
    for (const [lock, gap] of [[false, false], [true, true]] as const) {
        for (let i = 0; i < 10; i++) expect(window.observe(false, true)).toBe(false);
        expect(window.observe(lock, gap)).toBe(false);
        expect(window.clearTicks).toBe(0);
    }
    for (let i = 0; i < 10; i++) expect(window.observe(false, true)).toBe(false);
    expect(window.observe(false, true)).toBe(true);
    expect(new EscapeWindow().observe(false, true)).toBe(false);
});

test('Escape scores survival separately from disengagement and knockout wins', () => {
    expect(escapeResult(false, false)).toBeUndefined();
    expect(escapeResult(true, false)).toBe('You escaped');
    expect(escapeResult(false, true)).toBe('Bot escaped');
    expect(escapeResult(true, true)).toBe('Both escaped');
    for (const safety of [0, 25, 50, 75, 100]) {
        const s = safety / 100;
        expect(escapeScores('You escaped', safety)).toEqual({human: 1, bot: s});
        expect(escapeScores('Bot escaped', safety)).toEqual({human: s, bot: 1});
        expect(escapeScores('Both escaped', safety)).toEqual({human: 1, bot: 1});
        expect(escapeScores('You win by KO', safety)).toEqual({human: s, bot: 0});
        expect(escapeScores('Bot wins by KO', safety)).toEqual({human: 0, bot: s});
        expect(escapeScores('Double KO', safety)).toEqual({human: 0, bot: 0});
        expect(escapeScores('Player disconnected', safety)).toBeUndefined();
        expect(escapeScores('Round reset', safety)).toBeUndefined();
    }
});
