import { equipment } from './equipment-data.js';
import { items } from './combat-items.js';
import { weaponStyle, type Style } from './combat-read.js';
import type { CombatFrame, Orders } from './full-combat.js';
import type { Limits } from './combat-loadout.js';
import type { MobileAction } from './tactics.js';
import data from './combat-data.js';

export function denied(id: number, rules: Limits, levels?: readonly number[], quest?: (id: number) => number) {
    const row = equipment[id];
    if (!row || !row[1]) return 'no equip action';
    const [slot, , , skills, [flag, need]] = row;
    if (rules.noEquipment) return 'equipment disabled';
    if (slot === 3 ? rules.noWeapons : slot === 2 || slot === 12 ? rules.noJewelry : slot !== 13 && rules.noArmour)
        return 'duel restriction';
    for (let i = 0; i < skills.length; i += 2) {
        const k = skills[i],
            n = skills[i + 1];
        if (!((levels?.[k] ?? 0) >= n))
            return ['Attack', 'Defence', 'Strength', 'HP', 'Ranged', 'Prayer', 'Magic'][k] + ' ' + n + ' required';
    }
    if (flag) {
        const state = quest?.(flag) ?? 0;
        if (!((flag === 440 ? state & 0x7fff : state) >= need)) return 'quest ' + flag + ' required';
    }
}

export function needsAmmo(weapon: number) {
    return (
        ['bow', 'crossbow'].includes(items[weapon]?.[1]) &&
        !data.weapons[weapon as keyof typeof data.weapons]?.[1].startsWith('Crystal bow')
    );
}
export function fits(weapon: number, id: number) {
    const bow = items[weapon],
        ammo = items[id];
    if (!bow || !needsAmmo(weapon) || ammo?.[0] !== 13 || ammo[4] > bow[4]) return false;
    return bow[1] === 'crossbow'
        ? ammo[1] === 'bolts' && (id === 4740) === (weapon === 4734)
        : ammo[1] === (weapon === 2883 ? 'ogre_arrows' : 'arrows');
}

// All scores are local tie-breakers. The frozen policy selects the weapon,
// spell, target and movement. Never infer an equip from an outgoing packet.
function value(id: number, style: Style, incoming?: Style) {
    const row = equipment[id];
    if (!row) return 0;
    const [stab, slash, crush, str, magic, range, power, a, b, c, m, r, prayer] = row[5];
    const damage = style === 'magic' ? magic : style === 'ranged' ? range + power : Math.max(stab, slash, crush) + str;
    const defence =
        incoming === 'magic' ? m : incoming === 'ranged' ? r : incoming === 'melee' ? (a + b + c) / 3 : (a + b + c + m + r) / 5;
    return damage * 4 + defence + prayer + (a + b + c + m + r) / 50;
}
type Equip = Extract<MobileAction, { equip: number }>;
export function loadoutManager(trace?: (s: string) => void) {
    const pending = new Map<number, { id: number; tick: number }>();
    const failed = new Set<number>();
    const changed = new Map<number, number>();
    let notes: string[] = [];
    function observe(t: number, v: CombatFrame): CombatFrame {
        notes = [];
        for (const [slot, { id, tick }] of pending) {
            if (v.worn![slot] === id) {
                notes.push('confirmed #' + id);
                changed.set(slot, t);
            } else if (t - tick >= 3) {
                notes.push('unconfirmed #' + id);
                failed.add(id);
            } else continue;
            pending.delete(slot);
        }
        for (const id of failed) if (v.worn!.includes(id)) failed.delete(id);
        return {
            ...v,
            loadout: true,
            canWear: id => !failed.has(id) && !denied(id, v.rules, v.levels, v.quest) && v.canWear(id)
        };
    }
    function plan(t: number, v: CombatFrame, orders: Orders, calibrated: boolean) {
        const pack = v.pack!,
            worn = v.worn!;
        // Let Stride time its existing torso and leg switches. Filling an
        // empty slot, or using armour absent from the older catalog, still
        // goes through the full ranking pass.
        const inherited = (slot: number, id: number) =>
            (slot === 4 || slot === 7) && (calibrated || !!(items[worn[slot]] && items[id]));
        const primary = orders.primary;
        const planned = [...orders.extras, primary].filter((a): a is Equip => !!a && 'equip' in a);
        const swap = planned.find(a => equipment[a.equip]?.[0] === 3);
        const weapon = swap?.equip ?? worn[3];
        const style = primary && 'cast' in primary ? 'magic' : (weaponStyle(weapon) ?? 'melee');
        const busy = (!!primary && ('eat' in primary || 'walk' in primary)) || orders.extras.some(a => a && 'eat' in a);
        const extras: MobileAction[] = [];
        const reasons = new Map<number, string>();
        let blocked = false;
        function request(a: Equip) {
            const id = a.equip,
                slot = equipment[id]?.[0];
            if (worn[slot] === id) return false;
            if (equipment[id]?.[2] && worn[5] >= 0 && pack.length >= 28) return false;
            if (!v.canWear(id) || !pack.some(([s, k, n]) => s === a.slot && k === id && n > 0)) return false;
            if (pending.has(slot)) return false;
            pending.set(slot, { id, tick: t });
            reasons.set(id, 'requested');
            return true;
        }
        for (const a of orders.extras) {
            if (!a || !('equip' in a)) {
                extras.push(a);
                continue;
            }
            if (a !== swap && !inherited(equipment[a.equip]?.[0], a.equip)) continue;
            if (worn[equipment[a.equip]?.[0]] === a.equip) continue;
            if (request(a)) extras.push(a);
            else if (a === swap) blocked = true;
        }
        if (primary && 'equip' in primary && !request(primary)) blocked = true;
        const best = new Map<number, { gain: number; action: Equip }>();
        for (const [s, id] of pack) {
            const row = equipment[id];
            if (!row || reasons.has(id)) continue;
            const slot = row[0],
                current = worn[slot];
            const problem = denied(id, v.rules, v.levels, v.quest);
            if (problem) reasons.set(id, problem);
            else if (failed.has(id)) reasons.set(id, 'previously unconfirmed');
            else if (!v.canWear(id)) reasons.set(id, 'unavailable');
            else if (blocked) reasons.set(id, 'weapon switch blocked');
            else if (pending.has(slot)) reasons.set(id, 'awaiting slot ' + slot);
            else if (slot === 3)
                reasons.set(id, row[2] && worn[5] >= 0 && pack.length >= 28 ? 'no room for shield' : 'weapon held by policy');
            else if (slot === 5 && (equipment[weapon]?.[2] || equipment[pending.get(3)?.id ?? -1]?.[2]))
                reasons.set(id, 'two-handed weapon');
            else if (slot === 13 && (v.rules.noRanged || !fits(weapon, id))) reasons.set(id, 'no compatible bow selected');
            else if (inherited(slot, id)) reasons.set(id, 'Stride armour timing');
            else if (busy || (primary && 'equip' in primary)) reasons.set(id, 'priority action');
            else if (current >= 0 && !equipment[current]) reasons.set(id, 'unknown worn item');
            else {
                const required = slot === 13 && !fits(weapon, current);
                const gain = required
                    ? 10000 + value(id, 'ranged')
                    : value(id, style, v.incomingStyle) - value(current, style, v.incomingStyle);
                if (gain <= (current >= 0 ? 4 : 0)) reasons.set(id, 'no upgrade for ' + style);
                else if (!required && current >= 0 && t - (changed.get(slot) ?? -Infinity) < 3) reasons.set(id, 'recent switch');
                else {
                    reasons.set(id, 'lower priority');
                    if ((best.get(slot)?.gain ?? 0) < gain) best.set(slot, { gain, action: { equip: id, slot: s } });
                }
            }
        }
        for (const { action } of [...best.values()].sort((a, b) => b.gain - a.gain)) {
            if (extras.length >= 4) break;
            if (request(action)) extras.push(action);
        }
        if (
            primary &&
            'attack' in primary &&
            needsAmmo(weapon) &&
            !fits(weapon, worn[13]) &&
            !extras.some(a => a && 'equip' in a && fits(weapon, a.equip))
        )
            blocked = true;
        if (trace)
            trace(
                [
                    'worn ' +
                        worn
                            .map((id, i) => (id >= 0 ? i + '=#' + id : ''))
                            .filter(Boolean)
                            .join(' '),
                    ...notes,
                    ...Array.from(reasons, ([id, why]) => '#' + id + ' ' + why)
                ].join(', ')
            );
        return { extras, primary: blocked ? null : primary };
    }
    return { observe, plan };
}
