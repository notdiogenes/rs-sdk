import { weapon } from './forecast.js';
import type { MobileView } from './tactics.js';

// The default option in each head has score zero. Keep Rush on ties.
const attacks = [undefined, 'whip', 'darts', 'flames', 'switch'] as const;
const prayers = [undefined, 12, 13, 14] as const;
export type TickModel = { attack: number[][]; protect: number[][] };
export type TickStats = { ticks: number; attacks: number[]; prayers: number[]; attackChanges: number; prayerChanges: number };

function pick(weights: number[][], x: number[]) {
    let best = 0, choice = 0;
    for (const [i, w] of weights.entries()) {
        const score = x.reduce((sum, value, j) => sum + value * w[j], 0);
        if (score > best) {
            best = score;
            choice = i + 1;
        }
    }
    return choice;
}

export function tickReply(model: TickModel, log?: { tickStats?: TickStats }) {
    if (model.attack.length !== attacks.length - 1 || model.protect.length !== prayers.length - 1 ||
        [...model.attack, ...model.protect].some(w => w.length !== 18 || !w.every(Number.isFinite)))
        throw Error('Invalid tick reply weights');
    const stats: TickStats = { ticks: 0, attacks: attacks.map(() => 0), prayers: prayers.map(() => 0),
        attackChanges: 0, prayerChanges: 0 };
    let previous = -1, lastSpell = -100, lastStyle = -100;
    let attack = 0, prayer = 0;
    return (t: number, v: MobileView) => {
        const style = weapon(v.foe.weapon);
        if (v.elementalCast || v.incoming) lastSpell = t;
        if (style !== previous) lastStyle = t;
        previous = style;
        const x = [
            1, +(style === 1), +(style === 2), +(v.foe.weapon === 1231),
            +(v.overhead === 8), +(v.overhead === 16), +(v.overhead === 32),
            +(v.weapon === 811), +(v.weapon === 2417), +(v.foe.distance > 1),
            +(v.hp <= 45), +((v.foe.hp ?? 100) <= 45), +(t - lastSpell <= 3),
            +(t - lastStyle <= 1), +(v.swing === 4151), +v.active.includes(12),
            +v.active.includes(13), +v.active.includes(14)
        ];
        const a = pick(model.attack, x), p = pick(model.protect, x);
        if (stats.ticks && a !== attack) stats.attackChanges++;
        if (stats.ticks && p !== prayer) stats.prayerChanges++;
        stats.attacks[a]++;
        stats.prayers[p]++;
        stats.ticks++;
        if (log) log.tickStats = stats;
        attack = a;
        prayer = p;
        return { attack: attacks[a], protect: prayers[p] };
    };
}
