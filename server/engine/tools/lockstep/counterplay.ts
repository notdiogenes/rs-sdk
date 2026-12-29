// Second spectator study. These wrappers receive only visible views and send
// ordinary client inputs. No timer, damage roll or schedule reaches a policy.
import { EDGE_Z } from './arena-map.js';
import { leadTile } from './breakaway.js';
import type { View } from './duel.js';
import { equip } from './style-offense.js';
import type { MobileAction, MobileView } from './tactics.js';

export type Method =
    'peek' | 'conceal' | 'adapt' | 'route' | 'spear' | 'recover' | 'commit' | 'earlyKit' | 'lateKit' | 'rapid';
type Decide = (tick: number, input: View) => MobileAction;
type Log = { changes: number };
type Send = (a: MobileAction) => void;
const robes = [4091, 4093, 2417];
const defence = [2503, 4087, 4151];

// Hold gear requests in a local plan. Let the policy finish choosing the
// spell against its planned loadout, then dispatch the actual swaps with
// the cast. Server frames, not this plan, determine what actually equipped.
export function concealed(base: Decide, log: Log, send: Send, mode: Method): Decide {
    // Two timing controls delay the spell equally, changing only the
    // visibility of its gear in the preceding frame.
    let waiting: MobileAction = null;
    const pending = new Set<number>();
    let restore = false;
    return (t, input) => {
        const v = input as MobileView;
        const worn = [...v.worn!];
        const pack = v.pack!.map(s => s.slice());
        for (const id of pending) {
            const slot = [4, 7, 3][robes.indexOf(id)];
            const item = pack.find(s => s[1] === id);
            if (item) [worn[slot], item[1]] = [id, worn[slot]];
        }
        const a = waiting ?? base(t, { ...v, worn, weapon: worn[3], pack } as MobileView);
        const swap = (ids: number[]) => {
            for (const id of ids) {
                const act = equip(v, id);
                if (act) {
                    send(act);
                    log.changes++;
                }
            }
        };
        const runes = (id: number) => v.pack!.find(s => s[1] === id)?.[2] ?? 0;
        if (a && 'cast' in a) {
            if (!waiting && (mode === 'earlyKit' || mode === 'lateKit')) {
                waiting = a;
                if (mode === 'earlyKit') swap(robes);
                log.changes++;
                return null;
            }
            waiting = null;
            swap(robes);
            pending.clear();
            restore = true;
            return a;
        }
        if (restore && !(a && 'special' in a) && !v.armed) {
            swap(
                defence.filter(
                    id =>
                        !(
                            a &&
                            'equip' in a &&
                            !robes.includes(a.equip) &&
                            (a.equip === id || (id === 4151 && [1231, 811].includes(a.equip)))
                        )
                )
            );
            restore = false;
        }
        if (mode !== 'rapid' && a && 'equip' in a && robes.includes(a.equip) && runes(556) > 0) {
            pending.add(a.equip);
            log.changes++;
            return null;
        }
        if (a && ('equip' in a || 'attack' in a || 'special' in a || 'walk' in a)) pending.clear();
        if (a && 'equip' in a) return equip(v, a.equip) ?? null;
        return a;
    };
}

export function counterplay(mode: Method, base: Decide, log: Log, send: Send): Decide {
    if (['conceal', 'earlyKit', 'lateKit', 'rapid'].includes(mode)) return concealed(base, log, send, mode);
    let end = -100,
        frozenX = 0,
        frozenZ = 0,
        rooted = -1;
    let ready = 0,
        nature = 200,
        air = 200,
        energy = 100,
        origin: number | undefined;
    let display = -100,
        next = -100,
        misses = 0,
        probe = 0;
    let shove = -100,
        recover = -100,
        used = false;
    return (t, input) => {
        const v = input as MobileView;
        const a = base(t, v);
        const x = v.foeX!,
            z = v.foeZ!,
            d = v.foe.distance;
        origin ??= z;
        const count = (id: number) => v.pack!.find(it => it[1] === id)?.[2] ?? 0;
        const cast = count(561) < nature || [1, 5].includes(air - count(556));
        const spent = v.energy! < energy;
        energy = v.energy!;
        nature = count(561);
        air = count(556);
        if (cast || v.swing === 4151) next = ready = t + (cast ? 4 : 3);
        if (v.shoved) recover = t;
        if (v.caught) rooted = t + (v.active.includes(12) ? 12 : 24);
        if (v.impact) {
            end = t + (v.overhead === 32 ? 12 : 24);
            frozenX = x;
            frozenZ = z;
        }
        if (t < end && (x !== frozenX || z !== frozenZ)) end = t - 1;
        const change = (act: MobileAction) => {
            if (JSON.stringify(a) !== JSON.stringify(act)) log.changes++;
            return act;
        };
        const attack = { attack: v.foe.index };
        const bind = { cast: v.foe.index, component: 1592 };
        const canBind = nature >= 4 && count(555) >= 5 && count(557) >= 5;
        if (mode === 'adapt' && t === display + 2) {
            misses = v.overhead === 32 ? 0 : misses + 1;
            if (misses >= 2) probe = t + 24;
        }
        if (v.hp <= 1 || (a && ('eat' in a || 'charge' in a || ('walk' in a && a.walk[1] < EDGE_Z)))) return a;
        if (mode === 'spear' || mode === 'recover') {
            // One shove per fight. Re-equip the shield displaced by a two-handed spear.
            if (t - recover < 10 && t - recover >= 4 && !cast && !v.armed) {
                if (v.swing || t - recover === 9) recover = -100;
                else return change(d > 1 && d <= 9 && canBind ? bind : attack);
            }
            if (mode === 'recover') return a;
            if (!used && t >= 6 && d === 1 && energy >= 25 && !v.armed && !spent && count(1249)) {
                used = true;
                shove = t;
                return change(equip(v, 1249)!);
            }
            if (v.weapon === 1249 && t - shove < 9 && !spent) {
                if (v.armed) return change(attack);
                return change({ special: true });
            }
            if (v.weapon === 1249) return change(equip(v, 4151) ?? a);
            if (used && v.shieldSlot! >= 0 && !v.armed) return change(equip(v, v.shield!) ?? a);
            return a;
        }
        if (v.armed || spent || (a && 'special' in a)) return a;
        if (mode === 'adapt') {
            if (t === display + 1 && v.weapon === 2417) return change(equip(v, 4151) ?? a);
            if (
                t === next - 1 &&
                d === 1 &&
                v.weapon === 4151 &&
                v.overhead === 8 &&
                (!a || 'attack' in a || 'equip' in a) &&
                count(2417)
            ) {
                if (t >= probe) {
                    display = t;
                    return change(equip(v, 2417)!);
                }
                // During the pause use a spell that does not require a staff.
                if (count(565) >= 1 && air >= 5 && count(554) >= 7)
                    return change({ cast: v.foe.index, component: 1189 });
            }
            return a;
        }
        if (a && 'pray' in a) return a;
        const left = end - t;
        if (
            (mode === 'peek' || mode === 'commit') &&
            left > 1 &&
            t >= rooted &&
            air &&
            count(565) >= 2 &&
            count(554) >= 4
        ) {
            const magic = mode === 'commit' || v.overhead !== 32;
            const weapon = magic ? 2417 : 4151;
            if (v.weapon !== weapon && count(weapon)) return change(equip(v, weapon)!);
            if (d === 0) {
                if (t < ready - 1) return change(null);
                return change({ walk: [x + (x >= 3110 ? -1 : 1), z] });
            }
            if (d > 1 || t < ready) return change({ walk: [x, z] });
            return change(magic ? { cast: v.foe.index, component: 1192 } : attack);
        }
        if (mode === 'route' && z <= origin - 2 && canBind) {
            if (left > 4) return a;
            if (left > 0) {
                // A scripted runner can take the deep route even against a Deathmatch policy.
                const target = leadTile(origin > 3540 ? { ...v, breakContact: true } : v, 2);
                if (target && (v.x !== target[0] || v.z !== target[1])) return change({ walk: target });
            }
            if (left > -5) return change(equip(v, 2417) ?? null);
            if (!d) return change(attack);
            if (d > 9 || (t < ready && d > 2)) return change({ walk: [x, z] });
            if (t < ready) return change(null);
            return change(bind);
        }
        return a;
    };
}
