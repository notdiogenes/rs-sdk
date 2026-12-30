// A shared residual policy. The reference order has score zero. All other
// coefficients are trained on terminal returns, including the choice to switch.
import type { CombatFrame, CombatConfig, Orders } from './full-combat.js';
import { supplies } from './combat-loadout.js';
import { items } from './combat-items.js';

export const FEATURES = 14;
export const PARAMETERS = FEATURES * 4 + 3;

export function crossKit(config: CombatConfig, v: CombatFrame, orders: Orders, weights: number[], allowSwitch = true): Orders {
    const action = orders.primary;
    if (!action || !('attack' in action || 'cast' in action)) return orders;
    const gap = v.foe.distance;
    if (gap < 1 || gap > 9 || !config.map.sight(0, v.x, v.z, v.foeX!, v.foeZ!)) return orders;
    const kit = supplies(v, v);
    const x = [
        1,
        +v.ancient,
        +(config.mode === 'deathmatch'),
        gap / 9,
        +(gap === 1),
        v.hp / v.maxHp,
        (v.foe.hp ?? v.maxHp) / (v.foe.maxHp || v.maxHp),
        +(v.overhead === 8),
        +(v.overhead === 16),
        +(v.overhead === 32),
        +('cast' in action),
        +(kit.melee.length > 0),
        +(kit.ranged.length > 0),
        +(kit.magic.length > 0)
    ];
    const score = (row: number) => {
        let sum = 0;
        for (let i = 0; i < FEATURES; i++) sum += weights[row * FEATURES + i]! * x[i]!;
        return sum;
    };
    let best = 0,
        result = orders;
    const consider = (value: number, weapon: number, component?: number) => {
        value += weights[PARAMETERS - 1]! * +(weapon === v.weapon);
        if (!allowSwitch && (weapon !== v.weapon || orders.extras.some(a => a && 'equip' in a && items[a.equip]?.[0] === 3))) return;
        if (value <= best) return;
        // Historical 59-weight checkpoints keep their recorded semantics.
        const compatible = weights.length > PARAMETERS && 'attack' in action && component === undefined && weapon === v.weapon && !orders.extras.some(a => a && 'equip' in a && items[a.equip]?.[0] === 3 && a.equip !== weapon);
        const extras = orders.extras.filter(a => a && !((!compatible && ('special' in a || 'rapid' in a)) || ('special' in a && v.rules.noSpecial) || ('equip' in a && items[a.equip]?.[0] === 3)));
        if (weapon !== (v.weapon ?? -1)) {
            const item = v.pack!.find(s => s[1] === weapon);
            if (!item || v.rules.noEquipment || !v.canWear(weapon) || extras.length >= 4) return;
            extras.push({ equip: weapon, slot: item[0] });
        }
        best = value;
        result = { extras, primary: component === undefined ? { attack: config.opponent } : { cast: config.opponent, component } };
    };
    if (gap === 1 && kit.melee.length) consider(score(0), kit.melee[0]!);
    for (const id of kit.ranged) if (gap <= items[id]![3]) consider(score(1), id);
    for (const { spell, weapon } of kit.magic) {
        consider(score(spell.freeze ? 2 : 3) + (weights[PARAMETERS - 3]! * spell.hit) / 30 + (weights[PARAMETERS - 2]! * spell.freeze) / 32, weapon, spell.component);
    }
    return result;
}
