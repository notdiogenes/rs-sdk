import { expect, test } from 'bun:test';
import { selectOption, features, type Sequence } from '../../../engine/tools/lockstep/sequence-weapons';

function state() {
    const x = Array(27).fill(0);
    x[0] = x[6] = x[7] = 1;
    const policy = Array.from({ length: 7 }, () => Array(39).fill(0));
    const events: string[] = [];
    const s: Sequence = { policy, margin: 0, clock: () => 0, trace: name => events.push(name) };
    return { s, x, events };
}
test('each option can carry through equip until the next eligible attack', () => {
    for (let j = 1; j <= 7; j++) {
        const { s, x, events } = state();
        s.policy[j - 1][0] = 1;
        expect(selectOption(s, x, 255, -1)).toBe(j);
        s.policy[j - 1][0] = -1;
        const weapon = [0, 1231, 1305, 4151, 1231, 1305, 4151, 4153][j];
        x[6] = 0;
        expect(selectOption(s, x, 255, weapon)).toBe(j);
        x[6] = 1;
        expect(selectOption(s, x, 255, weapon)).toBe(j);
        expect(events).toEqual(['select', 'ready']);
        expect(selectOption(s, x, 255, weapon)).toBe(0);
    }
});

test('expiry and legality cancel pending options', () => {
    for (const timeout of [false, true]) {
        const { s, x, events } = state();
        s.policy[6][0] = 1;
        expect(selectOption(s, x, 255, 4151)).toBe(7);
        if (timeout) {
            s.clock = () => 9;
            s.policy[6][0] = 0;
        }
        expect(selectOption(s, x, timeout ? 255 : 127, 4153)).toBe(0);
        expect(events).toEqual(['select', 'cancel', 'select']);
    }
});
test('masked intervention preserves inherited orders and only branches once', () => {
    const { s, x, events } = state();
    Object.assign(s, { trial: 7, opening: 0, delay: 1 });
    expect(features(x)).toHaveLength(39);
    for (const mask of [255, 127, 255]) expect(selectOption(s, x, mask, -1)).toBe(0);
    expect(events).toEqual(['prefix', 'branch', 'select', 'select']);
});
