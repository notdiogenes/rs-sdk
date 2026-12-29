import type { MobileView } from './tactics.js';

// One option per fight, chosen at the first actionable freeze. Index the
// learned table using only the same public cues as the combat policy.
export type RangeOption = 'base' | 'wait' | 'step' | 'patient';
export type RangePolicy = Record<'staff' | 'melee', Record<'behind' | 'even', RangeOption>>;
export type RangeLog = { rangeChoice?: [number, number, number, RangeOption]; rangeMoves?: number[] };

export function frozenRange(plan: RangePolicy, log: RangeLog) {
    let staff = false;
    let choice: RangeOption | undefined;
    return (t: number, v: MobileView, lead: number, guarded: number, left: number, delay: number,
            rooted: boolean, pursuing: boolean) => {
        staff ||= v.foe.weapon === 2417 || !!v.iceCaught;
        const gap = v.foe.distance;
        if (pursuing || guarded < 4 || gap < 1 || gap > 9 || left <= 0 || delay <= 0) return;
        if (gap === 1 && (rooted || delay <= 1 || left <= 3)) return;
        if (!choice) {
            const behind = lead < -10;
            choice = plan[staff ? 'staff' : 'melee'][behind ? 'behind' : 'even'];
            log.rangeChoice = [t, +staff, +behind, choice];
        }
        if (choice === 'base' || (choice === 'patient' && guarded < 10)) return;
        if (gap > 1) return 'wait';
        if (choice !== 'wait') return 'step';
    };
}
