import { expect, test } from 'bun:test';
import { DISTILL_PARAMETERS, routeScores, UNIFIED_PARAMETERS } from '../tools/lockstep/tide.js';
import checkpoint from '../../../control/bench/pvp/distill/model.json';
import parent from '../../../control/bench/pvp/unified/model.json';

test('the distilled model retains every parent coefficient', () => {
    expect(checkpoint.weights.length).toBe(DISTILL_PARAMETERS);
    expect(checkpoint.weights.slice(0, UNIFIED_PARAMETERS)).toEqual(parent.weights);
});

test('the same tree can independently rank either route and change its horizon', () => {
    const w = Array<number>(UNIFIED_PARAMETERS).fill(0);
    w.push(1, 0, 2, 0, 0, 0, -1, -1, 0.25, 0.1, 0.7, 0.2, -1, -1, 0.25, 0.1, 0.2, 0.7);
    expect(routeScores(w, [1, -1])).toEqual([0.1, 0.7, 0.2, -1.25]);
    expect(routeScores(w, [1, 1])).toEqual([0.1, 0.2, 0.7, -0.75]);
    expect(() => routeScores(w, [1])).toThrow();
    w[UNIFIED_PARAMETERS + 2] = 0;
    expect(() => routeScores(w, [1, 1])).toThrow();
});
