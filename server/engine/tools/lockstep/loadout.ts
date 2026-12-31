import { weaponOrders, type WeaponPlan } from "./weapon-plan.js";
import { equipment } from './equipment-data.js';
import { items } from './combat-items.js';
import { weaponStyle, type Style } from './combat-read.js';
import type { CombatFrame, Orders } from './full-combat.js';
import { supplies, type Limits } from './combat-loadout.js';
import type { MobileAction } from './tactics.js';
import data from './combat-data.js';

export function denied(
    id: number,
    rules: Limits,
    levels?: readonly number[],
    quest?: (id: number) => number | undefined,
    allowUnknown = false
) {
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
        const state = quest?.(flag);
        if (state === undefined) return allowUnknown ? undefined : 'quest ' + flag + ' required';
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
export type EquipmentRetry = {
    limit: number;
    wait: number;
    record?: (event: 'miss' | 'retry' | 'recovered' | 'exhausted', id: number, attempt: number) => void;
};

export function loadoutManager(trace?: (s: string) => void, switches = false) {
    const pending = new Map<number, { id: number; tick: number }>();
    const removing = new Map<number, { id: number; tick: number }>();
    const refused = new Set<number>();
    let lastStyle: Style | undefined;
    const verified = new Set<number>();
    const failed = new Set<number>();
    // One budget per item and failed switch. Only observing it worn resets the budget.
    const attempts = new Map<number, number>();
    const eligible = new Map<number, number>();
    let weapons: WeaponPlan | undefined;
    let retry: EquipmentRetry | undefined;
    function setRetries(policy: EquipmentRetry) {
        if (![1, 2].includes(policy.limit) || ![0, 1, 2].includes(policy.wait))
            throw Error('Invalid equipment retry schedule');
        retry = policy;
    }
    const changed = new Map<number, number>();
    let notes: string[] = [];
    function observe(t: number, v: CombatFrame): CombatFrame {
        notes = [];
        for (const [slot, { id, tick }] of removing) {
            if (v.worn![slot] !== id) notes.push('removed #' + id);
            else if (t - tick >= 3) {
                refused.add(id);
                notes.push('removal unconfirmed #' + id);
            } else continue;
            removing.delete(slot);
        }
        if (switches) for (const id of v.worn!) if (id >= 0) verified.add(id);
        for (const [slot, { id, tick }] of pending) {
            if (v.worn![slot] === id) {
                notes.push('confirmed #' + id);
                changed.set(slot, t);
            } else if (t - tick >= 3) {
                notes.push('unconfirmed #' + id);
                const count = attempts.get(id) ?? 0;
                retry?.record?.('miss', id, count);
                if (retry && count < retry.limit) {
                    eligible.set(id, t + retry.wait);
                } else {
                    failed.add(id);
                    retry?.record?.('exhausted', id, count);
                }
            } else continue;
            pending.delete(slot);
        }
        if (retry) for (const id of v.worn!) {
            const count = attempts.get(id);
            if (count) retry.record?.('recovered', id, count);
            attempts.delete(id);
            eligible.delete(id);
        }
        for (const id of failed) if (v.worn!.includes(id)) failed.delete(id);
        return {
            ...v,
            loadout: true,
            canWear: id => !failed.has(id) && (eligible.get(id) ?? t) <= t && !denied(id, v.rules, v.levels, v.quest, switches) && v.canWear(id)
        };
    }
    function plan(t: number, v: CombatFrame, orders: Orders, calibrated: boolean, cooldown = 0) {
        const pack = v.pack!,
            worn = v.worn!;
        // Let Stride time its existing torso and leg switches. Filling an
        // empty slot, or using armour absent from the older catalog, still
        // goes through the full ranking pass.
        const inherited = (slot: number, id: number) =>
            (slot === 4 || slot === 7) && (calibrated || (!switches && !!(items[worn[slot]] && items[id])));
        if (weapons) orders = weaponOrders(weapons, v, orders, cooldown);
        const primary = orders.primary;
        // A confirmed root still covering the next attack is a useful
        // preparation window, including a tick spent underneath the rival.
        const preparing =
            switches &&
            !calibrated &&
            cooldown > 0 &&
            (v.freezeLeft ?? 0) > cooldown &&
            v.foe.distance <= 1 &&
            (v.foe.distance === 0 || cooldown <= 2) &&
            !v.rules.noMelee &&
            !v.rules.noEquipment &&
            !v.armed &&
            (!primary || 'walk' in primary) &&
            !orders.extras.some(a => a && ('eat' in a || 'equip' in a));
        // A single ordinary weapon can switch on the attack tick. Reserve
        // advance setup for a change of armour or a weapon needing confirmation.
        const candidate = preparing ? supplies(v, v).melee[0] : undefined;
        const next =
            candidate !== undefined &&
            (candidate === 1305 ||
                !!equipment[candidate]?.[4][0] ||
                pack.some(([, id]) => [4, 7].includes(equipment[id]?.[0]) && v.canWear(id)))
                ? candidate
                : undefined;
        const spare = next !== undefined && next !== worn[3] ? pack.find(([, id]) => id === next) : undefined;
        if (spare && orders.extras.length < 4 && !pending.has(3)) {
            orders = { ...orders, extras: [...orders.extras, { equip: spare[1], slot: spare[0] }] };
        }
        const planned = [...orders.extras, primary].filter((a): a is Equip => !!a && 'equip' in a);
        const swap = planned.find(a => equipment[a.equip]?.[0] === 3);
        const weapon = swap?.equip ?? worn[3];
        const striking = !!primary && 'attack' in primary;
        let style: Style =
            primary && 'cast' in primary
                ? 'magic'
                : switches && ((striking && weaponStyle(weapon) !== 'ranged') || next !== undefined)
                  ? 'melee'
                  : (weaponStyle(weapon) ?? 'melee');
        if (switches) {
            if (striking || next !== undefined || (primary && 'cast' in primary)) lastStyle = style;
            else style = lastStyle ?? style;
        }
        if (switches) notes.push((next !== undefined ? 'prepare ' : 'style ') + style);
        // A staff alone does not tell us if the opponent will cast or swing.
        const cue = switches ? weaponStyle(v.foe.weapon ?? -1) : undefined;
        const threat = v.incomingStyle ?? (cue === 'magic' ? undefined : cue);
        const idle = switches && !striking && next === undefined && !(primary && 'cast' in primary);
        const busy =
            (!!primary && ('eat' in primary || ('walk' in primary && next === undefined))) ||
            orders.extras.some(a => a && 'eat' in a);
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
            if (retry && eligible.has(id)) {
                const count = (attempts.get(id) ?? 0) + 1;
                eligible.delete(id);
                attempts.set(id, count);
                notes.push('retry #' + id + ' ' + count + '/' + retry.limit);
                retry.record?.('retry', id, count);
            }
            pending.set(slot, { id, tick: t });
            const flag = equipment[id][4][0];
            if (switches && flag && v.quest?.(flag) === undefined && !verified.has(id)) {
                reasons.set(id, 'quest unknown, awaiting server confirmation');
                if (slot === 3 && primary && ('attack' in primary || 'cast' in primary)) blocked = true;
            } else reasons.set(id, 'requested');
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
            else if (a === swap && (!switches || striking || (primary && 'cast' in primary))) blocked = true;
        }
        if (primary && 'equip' in primary && !request(primary)) blocked = true;
        const best = new Map<number, { gain: number; action: Equip }>();
        for (const [s, id] of pack) {
            const row = equipment[id];
            if (!row || reasons.has(id)) continue;
            const slot = row[0],
                current = worn[slot];
            const problem = denied(id, v.rules, v.levels, v.quest, switches);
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
            else if (switches && style === 'magic' && (slot === 0 || slot === 5) && row[5][4] < 0)
                reasons.set(id, 'casting penalty');
            else if (inherited(slot, id)) reasons.set(id, 'Stride armour timing');
            else if (busy || (primary && 'equip' in primary)) reasons.set(id, 'priority action');
            else if (idle && current >= 0) reasons.set(id, 'keep worn until next attack intent');
            else if (current >= 0 && !equipment[current]) reasons.set(id, 'unknown worn item');
            else {
                const required = slot === 13 && !fits(weapon, current);
                const gain = required ? 10000 + value(id, 'ranged') : value(id, style, threat) - value(current, style, threat);
                if (gain <= (current >= 0 ? 4 : 0)) reasons.set(id, 'no upgrade for ' + style);
                else if (
                    !required &&
                    current >= 0 &&
                    !(switches && (next !== undefined || striking || (primary && 'cast' in primary))) &&
                    t - (changed.get(slot) ?? -Infinity) < 3
                )
                    reasons.set(id, 'recent switch');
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
        // Spend only unused extra actions and already-free pack slots.
        // Keep the spell if a nonessential removal is refused.
        if (switches && !calibrated && primary && 'cast' in primary && !blocked && !v.rules.noEquipment) {
            let room = 28 - pack.length;
            for (const slot of [5, 0]) {
                const id = worn[slot];
                if (!(equipment[id]?.[5][4] < 0) || pending.has(slot) || removing.has(slot) || refused.has(id) || !v.canWear(id))
                    continue;
                // Keep a useful lone shield if the staff offsets its penalty.
                // A penalised helmet and shield together warrant both removals.
                if (
                    slot === 5 &&
                    !(equipment[worn[0]]?.[5][4] < 0) &&
                    (equipment[weapon]?.[5][4] ?? 0) + equipment[id][5][4] >= 0 &&
                    value(id, 'magic', threat) > 0
                )
                    continue;
                if (room <= 0 || extras.length >= 4) {
                    notes.push('keep #' + id + ' no free slot or action');
                    continue;
                }
                removing.set(slot, { id, tick: t });
                extras.push({ remove: id, slot });
                room--;
            }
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
    return { observe, plan, setRetries, setWeapons(policy: WeaponPlan) { weapons = policy; } };
}
