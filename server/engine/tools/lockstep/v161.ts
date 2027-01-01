import type { CombatConfig, CombatFrame, Orders } from './full-combat.js';
import { pursuitPolicy, type Pursuit } from './v165-pursuit.js';
import { EDGE_Z } from './arena-map.js';
import { weaponStyle } from './combat-read.js';
import { supplies } from './combat-loadout.js';

// A Bernoulli choice between executing the existing order and revising
// movement, followed by a distribution over all legal nearby destinations.
export const contextSize = 20;
export const geometrySize = 10;
export const movementSize = contextSize * (1 + geometrySize);
export type Motion = {
    version?: 'v16.1' | 'v16.4' | 'v16.5';
    weights: number[];
    pursuit?: Pursuit;
    random?: number;
    temperature?: number;
    record?: (revised: boolean, gradient?: number[]) => void;
};
const clip = (x: number) => Math.max(-1, Math.min(1, x));
export function locomotion(config: CombatConfig, policy: Motion) {
    const move = baseMovement(config, policy);
    if (!policy.pursuit) return move;
    const pursue = pursuitPolicy(config, policy.pursuit);
    return (v: CombatFrame, orders: Orders, delay: number, rooted: boolean) =>
        pursue(v, move(v, orders, delay, rooted), delay, rooted);
}

function baseMovement(config: CombatConfig, policy: Motion) {
    const w = policy.weights;
    if (w.length !== movementSize || !w.every(Number.isFinite)) throw Error('Invalid movement checkpoint');
    // Training supplies a private stream. In production seed once from
    // visible opening tiles so replay needs neither a server seed nor a clock.
    const training = policy.random !== undefined;
    const temperature = training ? 1 : (policy.temperature ?? 1);
    if (!Number.isFinite(temperature) || temperature <= 0) throw Error('Invalid movement temperature');
    let seed = policy.random;
    const draw = () => {
        seed = (Math.imul(1664525, seed!) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    let lastX: number | undefined, lastZ: number | undefined;
    return (v: CombatFrame, orders: Orders, delay: number, rooted: boolean): Orders => {
        const X = v.foeX!,
            Z = v.foeZ!;
        seed ??= (Math.imul(v.x, 73856093) ^ Math.imul(v.z, 19349663) ^ Math.imul(X, 83492791) ^ Math.imul(Z, 2654435761)) >>> 0;
        const vx = clip((X - (lastX ?? X)) / 2),
            vz = clip((Z - (lastZ ?? Z)) / 2);
        lastX = X;
        lastZ = Z;
        const a = orders.primary;
        if (
            rooted ||
            v.rules.noMovement ||
            v.armed ||
            (a && !('walk' in a)) ||
            orders.extras.some(e => e && !('pray' in e || 'equip' in e)) ||
            v.foe.distance > 15
        )
            return orders;
        const gap = v.foe.distance,
            kit = supplies(v, v);
        const own = weaponStyle(v.weapon ?? -1);
        const context = [
            1,
            +!!a,
            +(config.mode === 'escape'),
            +!!config.duel,
            +(gap === 0),
            +(gap === 1),
            gap / 15,
            +(delay > 0),
            clip(delay / 6),
            clip((v.freezeLeft ?? 0) / 30),
            +((v.freezeLeft ?? 0) > 0),
            v.hp / v.maxHp,
            Math.min(4, v.food.length) / 4,
            +v.ancient,
            +(own === 'ranged'),
            +(own === 'magic'),
            +!!kit.melee.length,
            +!!kit.ranged.length,
            +!!kit.magic.length,
            +(v.overhead === 8)
        ];
        const coefficients = Array.from({ length: geometrySize + 1 }, (_, j) =>
            context.reduce((s, c, i) => s + c * w[j * contextSize + i], 0)
        );
        const alter = 1 / (1 + Math.exp(-coefficients[0] / temperature));
        const change = draw() < alter;
        const grad = training ? Array(movementSize).fill(0) : undefined;
        const options: { x: number; z: number; features: number[]; score: number }[] = [];
        if (change || grad) {
            for (let dx = -2; dx <= 2; dx++)
                for (let dz = -2; dz <= 2; dz++) {
                    const x = v.x + dx,
                        z = v.z + dz;
                    if (a ? a.walk[0] === x && a.walk[1] === z : !dx && !dz) continue;
                    if (config.duel ? !config.duel.inside(x, z) : z < EDGE_Z - (config.mode === 'escape' ? 1 : 0)) continue;
                    if ((dx || dz) && !config.map.walk(0, v.x, v.z, x, z)) continue;
                    const d = Math.max(Math.abs(x - X), Math.abs(z - Z));
                    const features = [
                        dx / 2,
                        dz / 2,
                        Math.max(Math.abs(dx), Math.abs(dz)) / 2,
                        (d - gap) / 2,
                        +(d === 0),
                        +(d === 1),
                        +config.map.sight(0, x, z, X, Z),
                        (vx * dx + vz * dz) / 4,
                        (clip((X - v.x) / 4) * dx + clip((Z - v.z) / 4) * dz) / 4,
                        +(!dx && !dz)
                    ];
                    options.push({ x, z, features, score: features.reduce((s, c, i) => s + c * coefficients[i + 1], 0) });
                }
            if (!options.length) return orders;
        }
        if (grad) context.forEach((c, i) => (grad[i] = c * (+change - alter)));
        if (!change) {
            policy.record?.(false, grad);
            return orders;
        }
        const peak = Math.max(...options.map(o => o.score));
        const p = options.map(o => Math.exp((o.score - peak) / temperature)),
            total = p.reduce((s, c) => s + c, 0);
        let u = draw() * total;
        const chosen = options[p.findIndex(n => (u -= n) < 0)];
        if (grad) {
            chosen.features.forEach((f, j) => {
                const delta = f - options.reduce((s, o, k) => s + o.features[j] * p[k], 0) / total;
                context.forEach((c, i) => (grad[(1 + j) * contextSize + i] = delta * c));
            });
        }
        policy.record?.(true, grad);
        return { extras: orders.extras, primary: chosen.x === v.x && chosen.z === v.z ? null : { walk: [chosen.x, chosen.z] } };
    };
}
