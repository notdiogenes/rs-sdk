import type { Obs, Option } from '../leg2/actor';

// Prior observations and requested destinations, never simulator state.
export type Step = { x: number; z: number; tx?: number; tz?: number };
export const spatialWidth = 10;
export const quantityWidth = 10;

export function spatialScore(w: number[], past: Step[], x: number, z: number, tx: number, tz: number) {
    const first = past[0],
        prev = past.at(-1);
    if (!first || !prev) return 0;
    let originVisits = 0,
        targetVisits = 0,
        orders = 0,
        near = 0;
    for (const p of past) {
        if (p.x === x && p.z === z) originVisits++;
        if (p.x === tx && p.z === tz) targetVisits++;
        if (p.tx === tx && p.tz === tz) orders++;
        if (Math.max(Math.abs(p.x - tx), Math.abs(p.z - tz)) <= 1) near++;
    }
    const dx = tx - x,
        dz = tz - z;
    const norm = Math.max(1, Math.abs(dx), Math.abs(dz));
    return (
        (w[0]! * originVisits) / 4 +
        (w[1]! * targetVisits) / 4 +
        (w[2]! * orders) / 4 +
        (w[3]! * near) / 4 +
        w[4]! * Number(prev.tx === tx && prev.tz === tz) +
        w[5]! * Math.min(1, Math.max(Math.abs(x - first.x), Math.abs(z - first.z)) / 16) +
        w[6]! * Math.tanh(((x - prev.x) * dx) / (8 * norm)) +
        w[7]! * Math.tanh(((z - prev.z) * dz) / (8 * norm)) +
        w[8]! * Math.tanh(((x - first.x) * dx) / (16 * norm)) +
        w[9]! * Math.tanh(((z - first.z) * dz) / (16 * norm))
    );
}

// Equal capacity for every quantity in the bank menu, separately per item.
export function quantityScore(w: number[], s: Obs, a: Option) {
    const slot = [1, 5, 10, -1].indexOf(a.amount!);
    if (slot < 0) return 0;
    const j = (slot + (a.id === 995 ? 4 : 0)) * quantityWidth;
    return (
        w[j]! +
        (w[j + 1]! * (s.hp - 55)) / 45 +
        w[j + 2]! * Math.tanh(s.food / 4) +
        w[j + 3]! * Number(s.food > 0) +
        w[j + 4]! * Math.tanh(s.gp / 10000) +
        w[j + 5]! * Number(s.gp > 0) +
        w[j + 6]! * (s.pending?.[4] ?? 0) +
        w[j + 7]! * (s.pending?.[1] ?? 0) +
        w[j + 8]! * (s.history?.[7] ?? 0) +
        w[j + 9]! * (s.history?.[8] ?? 0)
    );
}
