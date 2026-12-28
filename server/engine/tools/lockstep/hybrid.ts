import type { Field } from './field.js';
import type { MobileView } from './tactics.js';

export type Hybrid = { opening: Field; signal: 'weapon' | 'either' };
export type Switch = { tick: number; cue: 'weapon' | 'prayer' | 'spell' };

// Start with Tactical. A whip or dagger alone is ambiguous. Once the
// rival shows another style, keep the feint through later whip switches.
export function readRival(plan: Hybrid, log?: { switch?: Switch }) {
    let feint = false;
    return (tick: number, v: MobileView) => {
        if (!feint) {
            const weapon = v.foe.weapon;
            const cue = weapon === 2417 || weapon === 811 || weapon === 861 ? 'weapon'
                : v.incoming || v.caught ? 'spell'
                : plan.signal === 'either' && (v.overhead === 16 || v.overhead === 32) ? 'prayer'
                : undefined;
            if (cue) {
                feint = true;
                if (log) log.switch = { tick, cue };
            }
        }
        return feint;
    };
}
