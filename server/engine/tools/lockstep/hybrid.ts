import type { Offense } from './style-offense.js';
import type { Timing } from './timing.js';
import type { Field } from './field.js';
import type { MobileView } from './tactics.js';

export type Hybrid = {
    opening: Field;
    signal: 'weapon' | 'either' | 'probe';
    pressure?: 'advance' | 'guard' | 'rush';
    timing?: Timing;
    // Escape sparring only. Keep the opening and all combat timers intact.
    pivot?: {
        tick: number;
        attack: Offense | 'network';
        second?: { tick: number; attack: Offense };
    };
};
export type Switch = { tick: number; cue: 'weapon' | 'prayer' | 'spell' | 'probe'; fallback?: number };

// The first experiment commits on a single signal. Probe enters early
// against a stationary protected rival, but expires without corroboration.
export function readRival(plan: Hybrid, log?: { switch?: Switch }) {
    let feint = false, confirmed = false, lastStyle = -2, deadline = -1;
    let previousGap = 0;
    return (tick: number, v: MobileView, reserved = false, repeatedCast = false) => {
        const weapon = v.foe.weapon;
        const style = weapon === 2417 || weapon === 811 || weapon === 861;
        const probe = plan.signal === 'probe';
        const holding = v.foe.distance > 1 && v.foe.distance === previousGap;
        previousGap = v.foe.distance;
        const cue = repeatedCast || v.incoming || v.caught ? 'spell'
            : style ? 'weapon'
            : plan.signal === 'either' && (v.overhead === 16 || v.overhead === 32) ? 'prayer'
            : probe && tick === 1 && holding && v.overhead === 8 ? 'probe'
            : undefined;
        if (cue) {
            if (!feint) {
                if (log) log.switch = { tick, cue };
                deadline = tick + 5;
            }
            feint = true;
            if (!probe || cue === 'spell' || (style && lastStyle === tick - 1)) confirmed = true;
            if (style) lastStyle = tick;
        }
        if (feint && !confirmed && tick >= deadline && !style && !v.armed && !reserved) {
            feint = false;
            if (log?.switch) log.switch.fallback = tick;
        }
        return feint;
    };
}

// Observe actual Flames expenditure. A Charge spends three blood runes.
// One short commitment prevents gear oscillation if the approach fails.
export function castPressure() {
    let blood = 0, rootedUntil = 0, closeUntil = -1;
    return (tick: number, v: MobileView, enabled: boolean) => {
        const left = v.pack!.find(item => item[1] === 565)?.[2] ?? 0;
        if (v.caught || (v.incoming && v.impact)) rootedUntil = tick + (v.active.includes(12) ? 13 : 25);
        const gap = v.foe.distance;
        if (!enabled || gap < 2 || gap > 3 || v.armed || tick < rootedUntil) closeUntil = -1;
        else if (blood - left === 2 && v.overhead === 32) closeUntil = tick + 4;
        blood = left;
        return tick < closeUntil;
    };
}
