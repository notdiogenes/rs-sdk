import type { CombatFrame, Orders } from './full-combat.js';
import { equipment } from './equipment-data.js';
import { weaponStyle } from './combat-read.js';

// Zero keeps v16.5's order. Positive IDs choose ordinary attacks; negative IDs request a special.
export const alternatives = [0, 1231, 1305, 4151, -1231, -1305, -4151, -4153] as const;
export type ContextHead = {
    weights: number[][];
    record?: (action: number, features: number[], mask: number, held: number, button: boolean) => void;
};

export function inputs(v: CombatFrame, cooldown: number, hitting: boolean) {
    const armour = [0, 1, 2, 4, 5, 7, 9, 10].map(s => equipment[v.foeWorn?.[s] ?? -1]?.[5]);
    const style = weaponStyle(v.foe.weapon ?? -1);
    return [
        1,
        v.hp / v.maxHp,
        +(v.foe.hp != null),
        (v.foe.hp ?? 0) / Math.max(1, v.foe.maxHp ?? 99),
        (v.energy ?? 0) / 100,
        cooldown / 7,
        +hitting,
        +(v.foe.distance === 1),
        ...[8, 16, 32].map(k => +!!((v.overhead ?? 0) & k)),
        ...['magic', 'melee', 'ranged'].map(s => +(style === s)),
        ...[1231, 1305, 4151, 4153].map(id => +(v.worn![3] === id)),
        +(v.worn![5] >= 0),
        +(v.foeWorn !== undefined),
        ...[7, 8, 9, 10, 11].map(i => armour.reduce((n, a) => n + (a?.[i] ?? 0), 0) / 200),
        (v.freezeLeft ?? 0) / 32,
        Math.min(v.food.length, 10) / 10
    ];
}

export function contextual(head: ContextHead, v: CombatFrame, orders: Orders, cooldown: number): Orders {
    const p = orders.primary,
        held = v.worn![3],
        pack = v.pack!;
    if (v.armed || v.rules.noMelee || orders.extras.some(a => a && ('eat' in a || 'charge' in a))) return orders;
    const swap = orders.extras.find(a => a && 'equip' in a && equipment[a.equip]?.[0] === 3);
    const hit = !!p && 'attack' in p && weaponStyle(swap && 'equip' in swap ? swap.equip : held) !== 'ranged';
    const near = v.foe.distance === 1;
    if (!hit && !(!p && cooldown > 0 && near)) return orders;
    const x = inputs(v, cooldown, hit);
    let mask = 1,
        best = 0,
        max = 0;
    for (let j = 1; j < alternatives.length; j++) {
        const option = alternatives[j],
            id = Math.abs(option);
        if (option < 0 && (v.rules.noSpecial || (v.energy ?? 0) < (id >= 4151 ? 50 : 25))) continue;
        if (
            held !== id &&
            (v.rules.noEquipment ||
                !v.canWear(id) ||
                !pack.some(([, k, n]) => k === id && n > 0) ||
                (equipment[id][2] && v.worn![5] >= 0 && pack.length >= 28))
        )
            continue;
        mask |= 1 << j;
        const w = head.weights[j - 1];
        if (w.length !== x.length) throw Error('Weapon feature count mismatch');
        const value = x.reduce((n, f, i) => n + w[i] * f, 0);
        if (value > max) {
            best = j;
            max = value;
        }
    }
    if (mask === 1) return orders;
    const option = alternatives[best],
        id = Math.abs(option);
    const button = option < 0 && held === id && hit && near;
    const extras = orders.extras.filter(a => a && !('special' in a) && !('equip' in a && equipment[a.equip]?.[0] === 3));
    if (extras.length >= 4) return orders;
    head.record?.(best, x, mask, held, button);
    if (!best) return orders;
    if (held !== id) extras.push({ equip: id, slot: pack.find(([, k, n]) => k === id && n > 0)![0] });
    else if (button)
        extras.push(
            id === 4153
                ? { special: true, maul: true }
                : id === 4151
                  ? { special: true, whip: true }
                  : id === 1305
                    ? { special: true, cleave: true }
                    : { special: true }
        );
    return { extras, primary: p };
}
