import { expect, test } from 'bun:test';
import { contextual, inputs } from '../../../engine/tools/lockstep/context-weapons';
import type { CombatFrame } from '../../../engine/tools/lockstep/full-combat';

const attack = { primary: { attack: 1 }, extras: [] };
function frame(extra = {}) {
    return {
        hp: 99,
        maxHp: 99,
        energy: 50,
        foe: { distance: 1, hp: 80, maxHp: 99 },
        worn: [-1, -1, -1, 4151, -1, 1183],
        pack: [[7, 4153, 1]],
        canWear: () => true,
        rules: {},
        food: [],
        ...extra
    } as unknown as CombatFrame;
}
const head = { weights: Array.from({ length: 7 }, (_, j) => Array.from({ length: 27 }, (_, i) => +(j === 6 && i === 0))) };
test('maul switch and activation require separate observations', () => {
    expect(contextual(head, frame(), attack, 0).extras).toEqual([{ equip: 4153, slot: 7 }]);
    expect(contextual(head, frame({ worn: [-1, -1, -1, 4153] }), attack, 0).extras).toEqual([{ special: true, maul: true }]);
});
test('illegal maul alternatives preserve the baseline', () => {
    for (const extra of [
        { energy: 49 },
        { rules: { noSpecial: true } },
        { rules: { noMelee: true } },
        { rules: { noEquipment: true } },
        { armed: true },
        { pack: Array(28).fill([7, 4153, 1]) }
    ])
        expect(contextual(head, frame(extra), attack, 0)).toBe(attack);
});

test('health visibility, opponent armour, overhead and cooldown are separate observations', () => {
    const a = inputs(frame(), 0, true);
    const b = inputs(frame({ foe: { distance: 1, hp: null }, overhead: 8, foeWorn: [-1, -1, -1, -1, 1127] }), 2, false);
    expect(a.length).toBe(27);
    expect(b[2]).toBe(0);
    expect(b[5]).toBeGreaterThan(0);
    expect(b[8]).toBe(1);
    expect(b[20]).toBeGreaterThan(0);
});
