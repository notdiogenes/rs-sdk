import type { MobileView } from './tactics.js';

export type AdaptPlan = 'hold' | 'release' | { weights: number[] };
export type Readout = { tick: number; features: number[]; release: boolean };

// All signals come from the actor's own Lite projection. A hitmark is
// evidence of combat activity, not proof of a new click or its exact timing.
export function response(plan: AdaptPlan, safety: number) {
    let first = -1,
        seen = false,
        fast = false,
        hit = false,
        dealt = false,
        incoming = false;
    let prayer = false,
        swapped = false,
        recovered = false,
        turned = false;
    let previous: MobileView | undefined;
    return (tick: number, v: MobileView, separated: boolean, remaining: number): Readout | undefined => {
        if (seen) return;
        if (previous) {
            prayer ||= previous.overhead !== v.overhead;
            swapped ||= previous.foe.weapon !== v.foe.weapon;
            recovered ||= previous.foe.hp !== null && v.foe.hp !== null && v.foe.hp > previous.foe.hp;
        }
        previous = v;
        if (first < 0 && separated) first = tick;
        if (first < 0) return;
        const age = tick - first;
        incoming ||= !!v.incoming;
        for (const mark of v.hits) {
            if (mark.type === 'damage_taken') {
                turned = true;
                fast ||= age <= 1;
                hit ||= mark.damage > 0;
            } else if (mark.damage > 0) dealt = true;
        }
        if (age < 3) return;
        seen = true;
        const hp = v.foe.hp ?? 100;
        const features = [
            1,
            safety / 100,
            +!v.breakContact,
            +(hp <= 20),
            +(hp <= 35),
            +(v.hp < 40),
            +(v.hp >= hp),
            +(v.food.length > 0),
            +(remaining <= 6),
            +(v.overhead === 32),
            +(v.foe.weapon === 2417),
            +(v.foe.weapon === 811),
            +turned,
            +fast,
            +hit,
            +dealt,
            +incoming,
            +prayer,
            +swapped,
            +recovered,
            +(turned && !dealt),
            +(hp <= 35 && !turned)
        ];
        if (typeof plan === 'object' && features.length !== plan.weights.length) throw Error('Bad response weights');
        const release =
            typeof plan === 'object'
                ? features.reduce((sum, x, i) => sum + x * plan.weights[i], 0) > 0
                : plan === 'release';
        return { tick, features, release };
    };
}
