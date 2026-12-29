import type { MobileView, MobileAction } from './tactics.js';

// Human-inspired local fixture. Run off the scripted lane, double back
// two tiles, then fight to a KO. A caught fighter can trade during a hold.
export function turnFighter(start: number, dm: boolean, walkable: (level: number, x: number, z: number, X: number, Z: number) => boolean) {
    let origin = 0, low = Infinity, meal = -3, held = -1, phase = 0;
    return (t: number, v: MobileView): MobileAction => {
        origin ||= v.z;
        low = Math.min(low, v.z);
        if (v.caught) held = t + (v.active.includes(12) ? 11 : 23);
        if (t >= start && !phase) phase = 1;
        if (phase === 1 && (origin - v.z >= (dm ? 4 : 10) || t >= start + 36)) phase = 2;
        if (phase === 2 && (v.z >= low + 2 || t >= start + 72)) phase = 3;
        if (v.food.length && v.hp <= 58 && t - meal >= 3) {
            meal = t;
            return { eat: v.food[0] };
        }
        if (v.points) for (const pray of [14,10,11,9]) if (!v.active.includes(pray)) return { pray };
        if ((phase === 1 || phase === 2) && t >= held) {
            const dz = phase === 1 ? -1 : 1;
            for (const delta of [2, 1]) {
                const z = v.z + delta * dz;
                if (walkable(0, v.x, v.z, v.x, z)) return { walk: [v.x, z] };
            }
            phase = phase === 1 ? 2 : 3;
        }
        return { attack: v.foe.index };
    };
}
