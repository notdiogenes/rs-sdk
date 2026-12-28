import type { MobileView } from './tactics.js';

export type ReleasePlan = 'return' | 'press' | { weights: number[] };
export type ReleaseDecision = {
    tick: number;
    features: number[];
    low: boolean;
    retreat: boolean;
    south: boolean;
    hp: number | null;
    press: boolean;
};

export function shouldPress(plan: ReleasePlan, x: number[]) {
    if (typeof plan === 'string') return plan === 'press';
    if (x.length !== plan.weights.length) throw Error('Wrong pressure feature count');
    const delta = x.reduce((total, value, j) => total + value * plan.weights[j], 0);
    if (!Number.isFinite(delta)) throw Error('Invalid pressure prediction');
    return delta > 0;
}

// Only visible movement, the existing opponent forecast and the first
// exchange. A held opponent can no longer visibly run south, so retain
// the last eight ticks of evidence leading into impact.
export function pressureChoice(plan: ReleasePlan) {
    let lastZ: number | undefined;
    let lastSouth = -Infinity;
    const history: number[] = [];
    let impact: number | undefined;
    let stepped = false;
    let peak = 0;
    let dealt = 0, taken = 0;
    let hpRose = false, changed = false;
    let prior: MobileView | undefined;
    let decided = false;
    return {
        observe(t: number, v: MobileView, forecast: number, separated: boolean) {
            if (decided) return;
            if (lastZ !== undefined && v.foeZ !== undefined && v.foeZ < lastZ) lastSouth = t;
            lastZ = v.foeZ;
            if (impact === undefined) {
                if (!v.impact) {
                    history.push(forecast);
                    if (history.length > 8) history.shift();
                    return;
                }
                impact = t;
                peak = Math.max(0, ...history);
            }
            peak = Math.max(peak, forecast);
            stepped ||= separated;
            if (prior) {
                const hp = v.foe.hp;
                hpRose ||= hp !== null && prior.foe.hp !== null && hp > prior.foe.hp;
                changed ||= prior.overhead !== v.overhead || prior.foe.weapon !== v.foe.weapon;
                for (const h of v.hits) {
                    if (h.type === 'damage_taken') taken += h.damage;
                    else if (h.type === 'damage_dealt') dealt += h.damage;
                }
            }
            prior = v;
        },
        decide(tick: number, v: MobileView, remaining: number, wait: number): ReleaseDecision | undefined {
            if (!stepped || decided || impact === undefined) return;
            decided = true;
            const hp = v.foe.hp;
            const low = hp !== null && hp > 0 && hp <= 35;
            const south = lastSouth >= impact - 8;
            const retreat = south || peak >= 0.15;
            const features = [
                1, +low, +retreat, +(low && retreat), +south, peak,
                +(hp !== null && hp > 0 && hp <= 20), (hp ?? 100) / 100, +(hp === null),
                v.hp / 99, +!v.food.length, +(v.hp < 40), +((v.energy ?? 0) >= 25),
                +(v.overhead === 32), +(v.overhead === 8), +(v.foe.weapon === 2417),
                +(v.foe.weapon === 811), +(v.foe.weapon === 1231), +!!v.incoming,
                +hpRose, +changed, dealt / 30, taken / 30, +(taken > 0), +(dealt > 0),
                remaining / 24, wait / 5, +(remaining <= 6), +(low && !taken), +(retreat && !taken)
            ];
            return { tick, features, low, retreat, south, hp, press: shouldPress(plan, features) };
        }
    };
}
