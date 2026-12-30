import { expect, test } from 'bun:test';
import { routeProgress } from '../tools/lockstep/route-progress.js';

test('A pathfinder excursion between east waypoints keeps the original turn', () => {
    const path = routeProgress();
    expect(path.advance('east', 3101, 3689, true)).toEqual([3109, 3699]);
    expect(path.via).toEqual([3109, 3689]);
    expect(path.advance('east', 3101, 3691, true)).toEqual([3109, 3699]);
    expect(path.via).toEqual([3109, 3689]);
    expect(path.advance('east', 3109, 3690, true)).toEqual([3133, 3699]);
    expect(path.via).toEqual([3109, 3699]);
    expect(path.advance('east', 3110, 3699, true)).toEqual([3133, 3699]);
    expect(path.via).toBeUndefined();
});

test('Alternating two-tile movement suppresses lookahead until the turn is reached', () => {
    const path = routeProgress();
    for (const z of [3689, 3691, 3691, 3689, 3691, 3689, 3691]) path.advance('east', 3101, z, true);
    expect(path.oscillating).toBe(true);
    expect(path.via).toBeUndefined();
    expect(path.advance('east', 3101, 3691, true)).toEqual([3109, 3689]);
    path.advance('east', 3109, 3689, true);
    expect(path.oscillating).toBe(false);
    expect(path.via).toEqual([3109, 3699]);
    path.advance(undefined, 3109, 3689, false);
    expect(path.via).toBeUndefined();
});

test('Bounds every turn and endpoint and never requests a second leg beyond the edge', () => {
    const path = routeProgress();
    for (const [x, z] of [
        [3108, 3753],
        [3078, 3753],
        [3060, 3753],
        [3060, 3748]
    ] as const) {
        const dest = path.advance('wideWest', x, z, true);
        for (const [a, b] of [dest, path.via ?? dest]) expect(Math.max(Math.abs(a - x), Math.abs(b - z))).toBeLessThanOrEqual(24);
    }
    expect(path.advance(undefined, 3092, 3521, true)).toEqual([3092, 3519]);
    expect(path.via).toBeUndefined();
});
