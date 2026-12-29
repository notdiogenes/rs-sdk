import type { MobileView } from './tactics.js';

export type CounterPlan = {
    // Visible responses to our melee protection, or repeated protection
    // changes at contact. Every trigger requires at least two observations.
    spells: number;
    bait: number;
    guard: number;
    cycle: number;
    forget: number;
    variant?: 'confirm' | 'reserve' | 'split' | 'reserveSplit';
};

export function counterplay(plan: CounterPlan) {
    let own = 0, theirs = 0, contact = false, staff = false, sawIce = false;
    let behind = 0, suspended = false;
    const casts: number[] = [];
    const turns: number[] = [];
    return (tick: number, v: MobileView, lead?: number) => {
        const close = v.foe.distance === 1;
        const showingStaff = v.foe.weapon === 2417;
        const lookback = tick - plan.forget;
        while (casts.length && casts[0] < lookback) casts.shift();
        while (turns.length && turns[0] < lookback) turns.shift();

        // A staff swap and an ice graphic may describe the same cast.
        // Require an actual ice effect before treating a staff as a spell cue.
        if (v.iceCaught) sawIce = true;
        if (contact && own && (v.iceCaught || (sawIce && showingStaff && !staff)) &&
            tick - (casts.at(-1) ?? -10) >= 4) casts.push(tick);
        if (contact && close && theirs >= 2 && v.overhead === 32) turns.push(tick);

        own = v.active.includes(14) ? own + 1 : 0;
        theirs = v.overhead === 8 ? theirs + 1 : 0;
        contact = close;
        staff = showingStaff;

        const cycling = turns.length >= 2;
        const replying = casts.length >= plan.spells;
        if (plan.variant === 'reserve' || plan.variant === 'reserveSplit') {
            if (lead === undefined) throw Error('Reserve counter requires a visible HP and food estimate');
            if (lead >= 0) suspended = false;
            behind = (replying || cycling) && lead <= -10 ? behind + 1 : 0;
            if (behind >= 5) suspended = true;
        }

        const originalWait = cycling ? plan.cycle : replying ? plan.bait : 0;
        let wait = originalWait;
        if (plan.variant === 'confirm') wait = cycling && replying ? plan.bait : 0;
        if (plan.variant === 'split' || plan.variant === 'reserveSplit') wait = replying ? plan.bait : 0;
        const protect = close && !suspended && wait > 0 && own >= wait;
        return {
            replying, cycling,
            protect, suspended,
            guard: cycling && !suspended ? plan.guard : undefined
        };
    };
}
