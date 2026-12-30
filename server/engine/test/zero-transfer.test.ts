import { expect, test } from 'bun:test';
import { advantages, Exchange, validateDiscovery, type Discovery } from '../tools/lockstep/zero-transfer.js';
import { INPUT, type Frame } from '../tools/lockstep/zero-net.js';

const input = Array(INPUT).fill(0);
const a = { main: null, extras: [] };
const b = { main: { attack: 3 }, extras: [] };

test('bundle selection is atomic, uses visible inputs and intervenes at most once', () => {
    const trial = new Exchange({ at: 2 });
    expect(trial.decide(0, input, a, b)).toBe(a);
    expect(trial.decide(2, input, a, b)).toBe(b);
    expect(trial.log.x?.length).toBe(53);
    expect(trial.decide(3, input, a, b)).toBe(a);
    expect(trial.log.swapped).toBe(2);
    const weights = Array(53).fill(0);
    const reject = new Exchange({ weights: weights.slice() });
    expect(reject.decide(0, input, a, b)).toBe(a);
    weights[0] = 1;
    const accept = new Exchange({ weights });
    expect(accept.decide(0, input, a, a)).toBe(a);
    expect(accept.log.swapped).toBe(-1);
    expect(accept.decide(1, input, a, b)).toBe(b);
    expect(accept.decide(2, input, a, b)).toBe(a);
    expect(() => new Exchange({ weights: [] })).toThrow();
    expect(() => new Exchange({ at: -2 })).toThrow();
});

const centers = Array.from({ length: 16 }, (_, j) => ({
    x: Array(INPUT).fill(j / 16),
    goal: j === 1,
    value: j === 1 ? 0.75 : 0.5
}));
const frames: Frame[] = [0, 1, 1].map(j => ({ input: centers[j].x, hidden: [], p: [], labels: [] }));

test('a first subgoal visit redistributes a single payment without counting repeat visits', () => {
    const d: Discovery = { centers: [centers, centers], method: 'subgoal' };
    validateDiscovery(d);
    expect([...advantages(d, frames, 0, 1, 0.5)]).toEqual([0.5, 0.25, 0.25]);
    expect([...advantages(d, frames, 1, 0, 0.5)]).toEqual([-0.5, -0.75, -0.75]);
    expect(() => validateDiscovery({ ...d, centers: [centers] })).toThrow();
});

test('temporal credit zeroes the terminal bootstrap and uses only earlier observations', () => {
    const d: Discovery = { centers: [centers, centers], method: 'credit' };
    const g = advantages(d, frames, 1, 1, 0.5);
    expect(g[2]).toBe(0.25);
    expect(g[1]).toBeCloseTo(0.95 * 0.25);
    expect(g[0]).toBeCloseTo(0.25 + 0.95 ** 2 * 0.25);
});
