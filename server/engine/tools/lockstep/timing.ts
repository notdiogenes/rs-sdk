import type { MobileAction, MobileView } from './tactics.js';

export type Timing = 'instant' | 'repeat' | 'paced' | 'quiet' | 'sustain' | 'window' | 'clock' | 'commit' | 'punish' | 'counter' | 'reserve';

// Inputs are the same public animation edges and inventory as Lite. A spell
// animation arrives after its roll. Only the NEXT roll can be defended.
export function timing(mode: Timing) {
    const press = mode === 'punish' || mode === 'counter';
    const long = mode === 'clock' || mode === 'commit' || mode === 'reserve' || press;
    const threshold = long ? 18 : mode === 'sustain' || mode === 'window' ? 9 : 2;
    let dartFrames = 0, lastCast = -100, magicUntil = -1;
    let blood = 0, nextFlames = -1, lastAttack = -100;
    return {
        pressure(t: number, v: MobileView) {
            return press && v.elementalCast && v.foe.weapon === 4151 && t <= magicUntil;
        },
        observe(t: number, v: MobileView) {
            const foe = v.foe.weapon;
            dartFrames = foe === 811 ? dartFrames + 1 : 0;
            if (v.elementalCast) {
                if (mode === 'instant' || t - lastCast <= 7) magicUntil = t + (mode === 'commit' ? 10 : 6);
                lastCast = t;
            }
            const left = v.pack?.find(item => item[1] === 565)?.[2] ?? 0;
            if (blood - left === 2) nextFlames = t + 4;
            blood = left;
            if (v.swing === 4151) lastAttack = t - 1;
            if (v.weapon !== 4151) lastAttack = -100;
            if (mode === 'quiet') return undefined;
            if (foe === 1231 && !long) return 14;
            if (dartFrames >= threshold) return 13;
            if ((mode === 'window' || long) && t - lastCast <= 1 && !v.active.includes(12)) return undefined;
            if (mode === 'counter' || (mode === 'reserve' && v.foe.distance <= 1 && v.hp > 20)) return undefined;
            if (foe === 4151 && t <= magicUntil) return 12;
            return undefined;
        },
        dispatch(t: number, v: MobileView, action: MobileAction): MobileAction {
            if (mode === 'instant' || mode === 'repeat' || !action) return action;
            if ('cast' in action && action.component === 1192 && t < nextFlames) return null;
            if ('attack' in action && v.weapon === 4151 && v.foe.distance === 1 && t < lastAttack + 4)
                return null;
            return action;
        }
    };
}
