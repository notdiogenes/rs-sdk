// A single head shared by the Arena and the authorized Wilderness session.
// The default action retains the inherited order. Food has a neutral band.
import { DEEP, EDGE_Z, detourStep, southStep, type EscapeRoute } from './arena-map.js';
import { supplies } from './combat-loadout.js';
import { crossKit, PARAMETERS } from './cross-kit.js';
import type { CombatConfig, CombatFrame, Orders } from './full-combat.js';

const WIDTH = 18;
export const TIDE_PARAMETERS = PARAMETERS + 6 * WIDTH;

export function tide(config: CombatConfig, weights: number[]) {
    let nextMeal = 0;
    let lastWalk = -Infinity;
    let route: EscapeRoute | undefined;
    return (t: number, v: CombatFrame, original: Orders): Orders => {
        const kit = supplies(v, v);
        const gap = v.foe.distance;
        const escape = config.mode === 'escape' && !config.duel;
        const features = [
            1,
            +escape,
            +v.ancient,
            v.hp / v.maxHp,
            (v.foe.hp ?? v.maxHp) / (v.foe.maxHp || v.maxHp),
            Math.min(gap / 12, 1),
            +(gap === 1),
            Math.min(kit.healing / 80, 1),
            v.points / 99,
            +(kit.melee.length > 0),
            +(kit.ranged.length > 0),
            +(kit.magic.length > 0),
            +((v.weapon ?? -1) === -1),
            +(v.caught || false),
            +(t - lastWalk <= 3),
            +(v.z > 3706),
            +(v.overhead === 8),
            +(v.overhead === 16)
        ];
        const score = (head: number) => {
            let sum = 0;
            for (let i = 0; i < WIDTH; i++) sum += weights[PARAMETERS + head * WIDTH + i]! * features[i]!;
            return sum;
        };
        const out = score(5) > 0 ? crossKit(config, v, original, weights) : original;
        if (score(4) > 0) out.extras = out.extras.filter(a => a && !('pray' in a));
        const meal = kit.meals[0];
        const inheritedMeal = out.primary && 'eat' in out.primary;
        const foodScore = score(3);
        if (inheritedMeal && (foodScore < -1 || t < nextMeal)) out.primary = null;
        if (meal && t >= nextMeal && v.hp < v.maxHp && foodScore > 1) out.primary = { eat: meal[0], id: meal[1] };
        if (out.primary && 'eat' in out.primary) {
            nextMeal = t + 3;
            return { primary: out.primary, extras: out.extras.filter(a => a && 'pray' in a) };
        }
        if (v.rules.noMovement || v.caught || gap < 0) return out;
        // Legal map destinations, selected each tick. No gear or health trigger.
        const corridor = escape && v.z >= EDGE_Z && v.z <= DEEP.z + 6 && v.x >= 3060 && v.x <= 3133;
        const direct = corridor ? score(0) : -Infinity;
        const alternate = corridor ? score(1) : -Infinity;
        const local = score(2);
        const best = Math.max(direct, alternate, local);
        if (best <= 0) return out;
        let dest: [number, number] | undefined;
        if (best === local) {
            const x = v.x + Math.sign(v.x - v.foeX!);
            const z = v.z + Math.sign(v.z - v.foeZ!);
            if ((x !== v.x || z !== v.z) && (config.duel ? config.duel.inside(x, z) : z >= EDGE_Z && z <= DEEP.z + 6 && x >= 3089 && x <= 3110) && config.map.walk(0, v.x, v.z, x, z)) dest = [x, z];
        } else {
            if (best === alternate) {
                if (!route) route = v.z === DEEP.z ? 'wideWest' : v.z === 3689 ? 'east' : undefined;
                if (route) dest = detourStep(route, v.x, v.z);
            }
            dest ??= southStep(v.x, v.z);
            dest = [v.x + Math.max(-24, Math.min(24, dest[0] - v.x)), dest[1]];
        }
        if (!dest || (dest[0] === v.x && dest[1] === v.z)) return out;
        lastWalk = t;
        return { primary: { walk: dest }, extras: out.extras.filter(a => a && 'pray' in a) };
    };
}
