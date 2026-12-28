import { DEEP, EDGE_START } from './arena-map.js';
import type { MobileAction, MobileView } from './tactics.js';

export type Field = 'pressure' | 'under' | 'hug' | 'kite' | 'catch';

// Decisions use Lite-visible graphics, inventory deltas and map landmarks.
// undefined hands control back to the learned combat policy. null holds position.
export function fieldController(initial: Field) {
    let thaw = 0,
        retry = 0,
        root = 0,
        cast = 0,
        lastAir = 0;
    let x = 0,
        z = 0,
        start = 0,
        attempts = 0;
    let hidden = false,
        nature = 0,
        pending = 0;
    return {
        observe(t: number, v: MobileView) {
            if (v.foeX === undefined || v.foeZ === undefined) throw Error('Missing target tile');
            // A simultaneous cast may overwrite our own impact graphic.
            if (v.caught || (v.incoming && v.impact)) root = t + (v.active.includes(12) ? 13 : 25);
            if (v.impact) {
                x = v.foeX;
                z = v.foeZ;
                start = t;
                thaw = t + (v.overhead === 32 ? 12 : 24);
                retry = thaw + 6;
                cast = t + 4;
                hidden = false;
            }
            if (x !== v.foeX || z !== v.foeZ || v.foe.distance > 10) thaw = 0;
            const air = v.pack!.find(it => it[1] === 556)?.[2] ?? 0;
            if (air < lastAir && t < thaw) cast = t + 4;
            lastAir = air;
            return t < root;
        },
        act(t: number, v: MobileView, mode = initial): MobileAction | undefined {
            if (mode === 'pressure') return;
            const item = (id: number) => v.pack!.find(it => it[1] === id);
            const enough = (id: number, n: number) => (item(id)?.[2] ?? 0) >= n;
            if (t < pending && enough(561, nature)) return null;
            pending = 0;
            if (t >= thaw) {
                if (
                    t < retry ||
                    attempts >= 3 ||
                    v.foe.distance > 9 ||
                    !v.foe.distance ||
                    (mode === 'catch' && (v.foe.hp ?? 100) > 55) ||
                    (v.foe.hp ?? 100) <= 22 ||
                    !enough(561, 4) ||
                    !enough(555, 5) ||
                    !enough(557, 5)
                )
                    return;
                for (const id of [4091, 4093, 2417]) {
                    const swap = item(id);
                    if (swap) return { equip: id, slot: swap[0] };
                }
                nature = item(561)![2];
                pending = t + 6;
                retry = t + 14;
                attempts++;
                return { cast: v.foe.index, component: 1592 };
            }
            if (t < root || !lastAir || !enough(554, 4) || !enough(565, 2)) return;
            const deep = z === DEEP.z;
            const left = deep ? DEEP.x : EDGE_START.x;
            if ((!deep && z !== EDGE_START.z) || x < left || x > left + 3) return;
            const step = x <= left + 1 ? 1 : -1;
            // From either spawn the opposite north pocket blocks both rays.
            const hug = mode === 'hug' && deep && (x === left || x === left + 3);
            const kite = mode === 'kite' || mode === 'catch';
            const peek = x + step * (hug ? 3 : kite ? 2 : 1);
            const walk = (a: number, b: number): MobileAction => ({ walk: [a, b] });
            if (t >= thaw - 1) {
                if (hidden && (v.x !== peek || v.z !== z)) return walk(peek, z);
                return;
            }
            if (!kite && t < cast - 1 && (t === start || hidden || t + 2 < cast)) {
                const a = hug ? peek : x,
                    b = hug ? z + 2 : z;
                hidden = true;
                return v.x === a && v.z === b ? null : walk(a, b);
            }
            hidden = false;
            if (v.x !== peek || v.z !== z) return walk(peek, z);
            if (t < cast) return null;
            if (v.weapon !== 2417) return;
            cast = t + 2;
            return { cast: v.foe.index, component: 1192 };
        }
    };
}
