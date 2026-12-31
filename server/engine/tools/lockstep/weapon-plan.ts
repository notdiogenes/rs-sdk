import { contextual, type ContextHead } from './context-weapons.js';
import type { CombatFrame, Orders } from './full-combat.js';
import { equipment } from './equipment-data.js';
import { weaponStyle } from './combat-read.js';

export type WeaponPlan = {
    context?: ContextHead;
    regular: number;
    special: number; // 0 keeps energy
    // Signed policy coefficients over observed target health and energy.
    timing: readonly number[];
    record?: (event: 'opportunity' | 'armed' | 'save' | 'switch', id: number) => void;
};

export function weaponOrders(plan: WeaponPlan, v: CombatFrame, orders: Orders, cooldown: number): Orders {
    if (plan.context) return contextual(plan.context,v,orders,cooldown);
    const { regular, special, timing, record } = plan;
    const pack = v.pack!,
        held = v.worn![3];
    const available = (id: number) => held === id || (!v.rules.noEquipment && v.canWear(id) && pack.some(([, k, n]) => k === id && n > 0));
    if (v.rules.noMelee || v.armed || !available(regular)) return orders;
    const p = orders.primary;
    const swap = orders.extras.find(a => a && 'equip' in a && equipment[a.equip]?.[0] === 3);
    const intended = swap && 'equip' in swap ? swap.equip : held;
    const adjacent = v.foe.distance === 1;
    const hit = p && 'attack' in p && weaponStyle(intended) !== 'ranged';
    const prep = !p && cooldown > 0 && adjacent;
    if ((!hit && !prep) || orders.extras.some(a => a && ('eat' in a || 'charge' in a))) return orders;
    const energy = v.energy ?? 0;
    const legal = special && !v.rules.noSpecial && energy >= (special === 4151 ? 50 : 25) && available(special);
    const take = legal && timing[0] + timing[1] * ((v.foe.hp ?? 100) / 100) + (timing[2] * energy) / 100 >= 0;
    const id = take ? special : regular;
    const extras = orders.extras.filter(a => a && !('special' in a) && !('equip' in a && equipment[a.equip]?.[0] === 3));
    if (extras.length >= 4) return orders;
    if (legal) record?.(take ? 'opportunity' : 'save', special);
    if (held !== id) {
        extras.push({ equip: id, slot: pack.find(([, k, n]) => k === id && n > 0)![0] });
        record?.('switch', id);
    } else if (take && hit && adjacent) {
        extras.push(id === 4151 ? { special: true, whip: true } : id === 1305 ? { special: true, cleave: true } : { special: true });
        record?.('armed', id);
    }
    return { extras, primary: p };
}
