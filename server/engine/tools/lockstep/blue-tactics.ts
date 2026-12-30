import type { MobileView } from './tactics.js';

// Mode-specific weights selected by mirrored full-fight returns.
export type Blue = {
    contact: number;
    still: number;
    under: number;
    guard: number;
    behind: number;
    ahead: number;
    reversal: number;
    selective?: boolean;
    deficit?: number;
    respond?: number;
};

// The health bar is stale between splats. Reconcile healing only on a new
// target update. A gap of 20 HP is one shark and at most two are carried.
// Never add an attributed hit to the same visible target splat.
export function targetReserve() {
    let hp = 99, meals = 2;
    return (v: MobileView) => {
        const damage = v.targetDamage ?? v.hits.reduce((sum,h) => sum + (h.type === 'damage_dealt' ? h.damage : 0),0);
        hp = Math.max(0, hp - damage);
        if (v.targetDamage !== undefined && v.foe.hp !== null) {
            meals -= Math.min(meals, Math.max(0,Math.round((v.foe.hp - hp) / 20)));
            hp = v.foe.hp;
        }
        return { damage, reserve: hp + 20 * meals, meals };
    };
}

export function blueTactics(rule: Blue) {
    const observe = targetReserve();
    let guarded = 0, switched = -100;
    let dealt = 0, recent = 0, south = -100, north = -100, previousZ = 0;
    return (t: number, v: MobileView) => {
        recent *= 0.9;
        for (const hit of v.hits) {
            if (hit.type === 'damage_dealt') {
                if (rule.selective) continue;
                dealt += hit.damage;
                recent += hit.damage;
            } else recent -= hit.damage;
        }
        if (previousZ && previousZ > v.foeZ!) south = t;
        if (previousZ && previousZ < v.foeZ!) north = t;
        previousZ = v.foeZ!;
        // The other fighter starts with 99 HP and two sharks. An unseen
        // meal transfers reserve into HP without changing the total.
        const target = rule.selective ? observe(v) : undefined;
        recent += target?.damage ?? 0;
        const lead = v.supplies ? v.hp + v.supplies.healing - v.supplies.target
            : v.hp + 20 * v.food.length - (target?.reserve ?? Math.max(0, 139 - dealt));
        if (v.overhead === 32 && guarded) switched = t;
        guarded = v.overhead === 8 ? guarded + 1 : 0;
        const risk = lead + 0.5 * recent;
        const change = risk < -10 ? rule.behind : risk > 10 ? rule.ahead : 0;
        const reversed = north > south && t - north <= 12;
        if (rule.selective) {
            // Combined is the default. Only use the trade guard timing on a
            // sustained prayer without a recent switch to magic protection.
            const trade = risk < -(rule.deficit ?? 12) || reversed;
            const react = t - switched <= 12;
            return {
                lead, meals: target!.meals,
                contact: trade ? Math.max(1, rule.contact - (reversed ? rule.reversal : 0)) : 5,
                still: trade ? rule.still : 4,
                under: trade ? rule.under : 4,
                guard: react ? (rule.respond ?? 5) : trade ? rule.guard : 5
            };
        }
        return {
            lead,
            contact: Math.max(1, rule.contact + change - (reversed ? rule.reversal : 0)),
            still: Math.max(1, rule.still + change),
            under: Math.max(3, rule.under + change),
            guard: Math.max(1, rule.guard + change)
        };
    };
}
