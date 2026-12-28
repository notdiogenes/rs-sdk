import type { MobileAction, MobileView } from './tactics.js';

export type Offense = 'whip' | 'darts' | 'flames' | 'feint' | 'switch' | 'counter' | 'wave' | 'weave';
export const weapons = { whip: 4151, darts: 811, flames: 2417 } as const;
export type Style = keyof typeof weapons;

export function equip(v: MobileView, id: number): MobileAction | undefined {
    const item = v.pack?.find(item => item[1] === id);
    return item ? { equip: id, slot: item[0] } : undefined;
}

// One input per tick. Only use visible attack animations to time a feint.
// Leave healing, defense, escaping and the Entangle queue to the caller.
export function offense(base: Offense) {
    let swing = -100;
    let air = 0, lastWave = -100;
    return {
        observe(t: number, v: MobileView) {
            if (base === 'weave') {
                const left = v.pack!.find(it => it[1] === 556)?.[2] ?? 0;
                if (air - left === 5) lastWave = t;
                air = left;
            }
            if (v.swing === 4151) swing = t - 1;
        },
        act(t: number, v: MobileView, chase: boolean, override?: 'whip' | 'darts' | 'flames' | 'switch', locked?: Style): MobileAction | undefined {
            const policy = override ?? base;
            if (v.armed) return;
            const target = v.foe.index;
            const distance = v.foe.distance;
            const near = distance <= 1;
            // Manual-cast sparring fixtures. Stay on the whip and use normal packets.
            if (policy === 'wave' || policy === 'weave') {
                const have = [554, 565, 556].every((id, j) =>
                    (v.pack!.find(it => it[1] === id)?.[2] ?? 0) >= [7, 1, 5][j]);
                if (have && distance <= 9 && (policy === 'wave' || t >= lastWave + 9))
                    return { cast: target, component: 1189 };
                return { attack: target };
            }
            const swap = (id: number) => equip(v, id);
            const age = t - swing;
            if (policy === 'feint' && near && age === 1 && v.weapon === 4151) return swap(811);
            let style: Style;
            if (locked) style = locked;
            else if (chase || distance > 9) style = 'whip';
            else if (policy === 'flames') style = 'flames';
            else if (policy === 'darts') style = distance <= 3 ? 'darts' : 'flames';
            else if (policy === 'switch') {
                // Attack into a different protection without changing armor first.
                style = !near || v.overhead === 8 ? 'flames' : 'whip';
            } else if (policy === 'counter') {
                // Use the old policy until in a position to finish.
                if ((v.foe.hp ?? 100) > 45 && distance <= 1) return;
                style = near ? 'whip' : distance <= 3 ? 'darts' : 'flames';
            } else style = near ? 'whip' : 'flames';
            if (style === 'flames' && ![554, 565, 556].every((id, j) =>
                (v.pack?.find(q => q[1] === id)?.[2] ?? 0) >= [4, 2, 1][j])) return;
            if (v.weapon !== weapons[style]) return swap(weapons[style]);
            if (style === 'flames') return { cast: target, component: 1192 };
            if (style === 'whip' && v.points && !v.active.includes(10) && v.foe.distance <= 1)
                return { pray: 10 };
            return { attack: target };
        }
    };
}
