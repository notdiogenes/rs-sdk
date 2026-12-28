import type { MobileAction, MobileView } from './tactics.js';
import type { Style } from './style-offense.js';

export type HoldMode = 'repeat' | 'once' | 'explicit';
export type HoldStats = { started: number; completed: number; heldTicks: number };

function requested(action: MobileAction, v: MobileView): Style | undefined {
    if (!action) return;
    if ('cast' in action) return action.component === 1192 ? 'flames' : undefined;
    const id = 'equip' in action ? action.equip : 'attack' in action ? v.weapon : undefined;
    if (id === 4151) return 'whip';
    if (id === 811) return 'darts';
    if (id === 2417 && 'equip' in action) return 'flames';
}

// Capture a concrete request after timing, never a score, a prayer or a blocked input.
// Observation t follows command t-1. Charge costs three blood runes, Flames two.
export function attackHold(mode: HoldMode) {
    if (!['once', 'repeat', 'explicit'].includes(mode)) throw Error('Invalid attack hold');
    let blood: number | undefined;
    let locked: Style | undefined;
    const stats: HoldStats = { started: 0, completed: 0, heldTicks: 0 };
    const active = () => mode !== 'once' || !stats.completed;
    return {
        stats, active,
        current: () => locked,
        observe(v: MobileView) {
            const left = v.pack?.find(x => x[1] === 565)?.[2] ?? 0;
            if (locked && (locked === 'flames' ? blood !== undefined && blood - left === 2 :
                v.swing === (locked === 'whip' ? 4151 : 811))) {
                locked = undefined;
                stats.completed++;
            }
            blood = left;
            if (locked) stats.heldTicks++;
            return locked;
        },
        dispatch(action: MobileAction, v: MobileView, override: boolean) {
            // An inherited feint can intentionally equip darts without throwing one.
            if (mode === 'explicit' && !override) return;
            if (active() && !locked) {
                locked = requested(action, v);
                if (locked) stats.started++;
            }
        }
    };
}
