import type { MobileView } from './tactics.js';

// Lead is measured in ticks before estimated spell readiness. The actual
// departure can be delayed by food, prayer or a weapon change.
export const leads = [1, 2, 0] as const;
export type Lead = (typeof leads)[number];
export type StrikePlan = Lead | { weights: number[][] };
export type Sortie = { out: number; final?: boolean; fired?: number; back?: number; covered?: number };
export type StrikeLog = { tick: number; features: number[]; hp: number | null; lead: Lead; trips: Sortie[]; stopped?: number };

export function selectLead(plan: StrikePlan, features: number[]): Lead {
    if (typeof plan === 'number') {
        if (!leads.includes(plan)) throw Error('Invalid step-out lead');
        return plan;
    }
    if (plan.weights.length !== leads.length) throw Error('Invalid timing policies');
    let best = -Infinity;
    let lead: Lead = 1;
    for (const [i, w] of plan.weights.entries()) {
        if (w.length !== features.length) throw Error('Invalid timing features');
        const value = w.reduce((s, weight, j) => s + features[j] * weight, 0);
        if (!Number.isFinite(value)) throw Error('Invalid timing prediction');
        if (value > best) {
            lead = leads[i];
            best = value;
        }
    }
    return lead;
}

// Remember evidence from the approach. The actor has no access to the
// enemy's retreat orders, true attack delay, or engine freeze timer.
export function strikeTiming(plan: StrikePlan) {
    let previousZ: number | undefined;
    let south = -Infinity, incoming = -Infinity, hit = -Infinity;
    const forecast: number[] = [];
    return {
        observe(t: number, v: MobileView, risk: number) {
            if (previousZ !== undefined && v.foeZ !== undefined && v.foeZ < previousZ) south = t;
            previousZ = v.foeZ;
            if (v.incoming) incoming = t;
            if (v.hits.some(h => h.type === 'damage_taken')) hit = t;
            forecast.push(risk);
            if (forecast.length > 12) forecast.shift();
        },
        choose(tick: number, v: MobileView, left: number, wait: number): StrikeLog {
            const hp = v.foe.hp;
            const peak = Math.max(0, ...forecast);
            const features = [
                1, +(hp !== null && hp > 0 && hp <= 35), +(tick - south < 12), peak,
                +(peak >= 0.15), (hp ?? 100) / 100, +(hp === null), v.hp / 99, +(v.hp < 40),
                +!v.food.length, +(v.overhead === 32), +(v.foe.weapon === 2417), +(v.foe.weapon === 811),
                +(v.foe.weapon === 1231), +(v.weapon === 2417), +(tick - hit <= 3), +(tick - incoming <= 3),
                left / 24, Math.max(0, wait) / 5
            ];
            return { tick, features, hp, lead: selectLead(plan, features), trips: [] };
        }
    };
}
