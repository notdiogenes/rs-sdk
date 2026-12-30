// A single head shared by the Arena and the authorized Wilderness session.
// The default action retains the inherited order. Food has a neutral band.
import { DEEP, EDGE_Z, detourStep, southStep, type EscapeRoute } from './arena-map.js';
import { supplies } from './combat-loadout.js';
import { crossKit, PARAMETERS } from './cross-kit.js';
import type { CombatConfig, CombatFrame, Orders } from './full-combat.js';

const WIDTH = 18;
export const TIDE_PARAMETERS = PARAMETERS + 6 * WIDTH;

// Break Contact uses a joint linear residual over observable context and preference.
const CONTEXT = 8;
export const ADAPTIVE_PARAMETERS = TIDE_PARAMETERS + 7 * CONTEXT;

export function tide(config: CombatConfig, weights: number[]) {
    const adaptive = weights.length === ADAPTIVE_PARAMETERS;
    const safety = config.safety ?? 50;
    if (!Number.isFinite(safety) || safety < 0 || safety > 100) throw Error('Invalid safety');
    const preference = (safety - 50) / 50;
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
        const context = [1, +escape, +!!config.duel, preference, preference * features[3]!, preference * features[7]!, Math.min(1, gap / 12), +v.ancient];
        const residual = (head: number) => {
            let value = 0;
            if (adaptive) for (let i = 0; i < CONTEXT; i++) value += weights[TIDE_PARAMETERS + head * CONTEXT + i]! * context[i]!;
            return value;
        };
        const score = (head: number) => {
            let sum = 0;
            for (let i = 0; i < WIDTH; i++) sum += weights[PARAMETERS + head * WIDTH + i]! * features[i]!;
            return sum + residual(head);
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
            // The same learned horizon is available for either route. Preserve
            // the client's 24-tile bound and the original checkpoint's endpoints.
            if (adaptive && residual(6) > 0 && dest[1] >= EDGE_Z) {
                const next = (best === alternate && route && detourStep(route, ...dest)) || southStep(...dest);
                if (Math.max(Math.abs(next[0] - v.x), Math.abs(next[1] - v.z)) <= 24) dest = next;
            }
            dest = [v.x + Math.max(-24, Math.min(24, dest[0] - v.x)), dest[1]];
        }
        if (!dest || (dest[0] === v.x && dest[1] === v.z)) return out;
        lastWalk = t;
        return { primary: { walk: dest }, extras: out.extras.filter(a => a && 'pray' in a) };
    };
}
