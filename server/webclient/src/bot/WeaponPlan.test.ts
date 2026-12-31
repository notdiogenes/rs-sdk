import { expect, test } from 'bun:test';
import { weaponOrders } from '../../../engine/tools/lockstep/weapon-plan';
import type { CombatFrame, Orders } from '../../../engine/tools/lockstep/full-combat';

function act(held: number, special: number, energy: number, patch = {}, timing = [1, 0, 0], primary: Orders['primary'] = { attack: 1 }) {
    const v = {
        worn: [-1, -1, -1, held],
        pack: [
            [1, 4151, 1],
            [3, 1231, 1],
            [5, 1305, 1]
        ].filter(([, k]) => k !== held),
        energy,
        foe: { hp: 50, distance: 1 },
        rules: {},
        canWear: () => true,
        ...patch
    } as unknown as CombatFrame;
    return weaponOrders({ regular: 4151, special, timing }, v, { primary, extras: [] }, 0);
}

test('only a confirmed weapon can spend energy', () => {
    for (const [id, cost] of [
        [4151, 50],
        [1231, 25],
        [1305, 25]
    ]) {
        expect(act(id, id, cost - 1).extras.some(a => a && 'special' in a)).toBe(false);
        expect(act(id, id, cost).extras).toEqual([
            id === 4151 ? { special: true, whip: true } : id === 1305 ? { special: true, cleave: true } : { special: true }
        ]);
    }
    expect(act(4151, 1231, 100).extras).toEqual([{ equip: 1231, slot: 3 }]);
    expect(act(1231, 4151, 100).extras).toEqual([{ equip: 4151, slot: 1 }]);
});

test('rules, intent and learned timing limit spending', () => {
    for (const patch of [{ rules: { noSpecial: true } }, { rules: { noMelee: true } }, { armed: true }, { foe: { distance: 2, hp: 50 } }])
        expect(act(4151, 4151, 100, patch).extras).toEqual([]);
    expect(act(4151, 0, 100).extras).toEqual([]);
    expect(act(4151, 4151, 100, {}, [0.4, -1, 0]).extras).toEqual([]);
    const cast = { cast: 1, component: 1582 };
    expect(act(4151, 1231, 100, {}, [1, 0, 0], cast)).toEqual({ primary: cast, extras: [] });
});
