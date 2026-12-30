import { test, expect } from 'bun:test';
import { Agent, dimension, rng, type Obs, type Option } from './actor';
import { fresh } from '../policy';
import { episode } from './fast';

const state: Obs = { x: 2655, z: 3285, food: 2, gp: 8500, hp: 57, bank: true, stun: false };
const options: Option[] = [{ kind: 'wait' }, { kind: 'close' }, { kind: 'withdraw', amount: 5, id: 385 }];
const make = () => ({ ...fresh(), extra: Array<number>(dimension).fill(0) });

test('sampling without learning preserves a frozen checkpoint', () => {
    const m = make(),
        a = new Agent(m);
    const draw = rng(313);
    for (let i = 0; i < 100; i++) a.choose(state, options, draw, 0.1);
    expect(m).toEqual(make());
    expect(episode(m, 123, 200, 3)).toEqual(episode(m, 123, 200, 3));
    expect(m).toEqual(make());
});
test('resume advances the policy and keeps inherited pilot weights', () => {
    const m = make();
    m.updates = 123;
    const a = new Agent(m, true);
    a.choose(state, options, rng(45), 0.1);
    a.learn(1, 2);
    expect(m.updates).toBe(124);
    expect(m.extra).not.toEqual(make().extra);
    expect(m.weights).toEqual(make().weights);
});
test('a starting purse alone earns no new coins', () => {
    expect(episode(make(), 5678, 0, 0).earned).toBe(0);
});
