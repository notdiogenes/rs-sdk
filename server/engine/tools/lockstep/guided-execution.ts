import { supplies } from './combat-loadout.js';
import { EDGE_Z } from './arena-map.js';
import type { CombatConfig, CombatFrame, Orders } from './full-combat.js';

// A policy chooses the patience before forcing a legal hold, and how much
// cooldown to reserve for stepping back out. Only public observations enter.
export type Guidance = { patience: number; exit: number; recovery?: boolean };
export type Execution = { reason: string; readyIn: number; left: number; opportunity: boolean; window: boolean };
export function guidedExecution(config: CombatConfig, policy: Guidance) {
    let skipped = 0;
    let origin: [number, number] | undefined;
    return (v: CombatFrame, base: Orders, readyIn: number, rooted: boolean, report: (e: Execution) => void): Orders => {
        const left = v.freezeLeft ?? 0;
        const gap = v.foe.distance;
        const X = v.foeX!,
            Z = v.foeZ!;
        const kit = supplies(v, v);
        const hold = kit.magic.find(m => m.spell.freeze > 0);
        const opportunity =
            !!hold && !v.rules.noMovement && left < -5 && readyIn === 0 && gap >= 1 && gap <= 9 && config.map.sight(0, v.x, v.z, X, Z);
        const path = (x: number, z: number, a: number, b: number) =>
            (config.duel ? config.duel.inside(a, b) : b >= EDGE_Z) && config.map.walk(0, x, z, a, b);
        const exits: [number, number][] = [
            [X, Z - 1],
            [X + 1, Z],
            [X - 1, Z],
            [X, Z + 1]
        ];
        if (origin && Math.max(Math.abs(origin[0] - X), Math.abs(origin[1] - Z)) === 1) exits.unshift(origin);
        const exit = exits.find(([a, b]) => path(X, Z, a, b));
        const window = !rooted && !v.rules.noMovement && gap === 1 && left > 3 && readyIn > policy.exit && !!exit && path(v.x, v.z, X, Z);
        const end = (reason: string, orders = base) => {
            report({ reason, left, readyIn, opportunity, window });
            return orders;
        };
        const extras = base.extras.filter(a => a && 'pray' in a);
        if (base.primary && 'eat' in base.primary) return end('food');
        if (v.rules.noMovement) return end('movement disabled');
        if (left > 0) {
            skipped = 0;
            if (rooted) return end('self held');
            // A valid inherited movement has already accounted for spacing.
            // Only repair a missed opportunity. Preserve gear and prayer orders.
            if (policy.recovery && base.primary && 'walk' in base.primary) {
                const [a, b] = base.primary.walk;
                return end(!gap ? 'step out' : a === X && b === Z ? 'walk under' : 'inherited movement');
            }
            if (!gap && exit) {
                if (readyIn <= policy.exit || left <= 2) return end('step out', { extras, primary: { walk: exit } });
                return end('wait under', { extras, primary: null });
            }
            if (window) {
                origin = [v.x, v.z];
                return end('walk under', {
                    extras: policy.recovery ? base.extras.filter(a => a && ('pray' in a || 'equip' in a)) : extras,
                    primary: { walk: [X, Z] }
                });
            }
            return end('hold active');
        }
        origin = undefined;
        if (!opportunity || !hold) return end(left >= -5 ? 'immunity' : !hold ? 'no legal hold' : readyIn ? 'cooldown' : 'range or sight');
        const requested = base.primary && 'cast' in base.primary && base.primary.component === hold.spell.component;
        if (policy.recovery) {
            if (requested) {
                skipped = 0;
                return end('inherited hold');
            }
            if (gap !== 1 || v.overhead === 32 || rooted || (base.primary && 'walk' in base.primary)) return end('retain attack plan');
            if (skipped++ < policy.patience) return end('prefer strike');
        } else if (!requested && gap === 1 && v.overhead !== 8 && skipped++ < policy.patience) return end('prefer strike');
        if (hold.weapon !== v.weapon) {
            const item = v.pack!.find(s => s[1] === hold.weapon);
            if (!item || v.rules.noEquipment || !v.canWear(hold.weapon) || extras.length >= 4) return end('staff unavailable');
            extras.push({ equip: hold.weapon, slot: item[0] });
        }
        skipped = 0;
        return end('cast hold', { extras, primary: { cast: config.opponent, component: hold.spell.component } });
    };
}
