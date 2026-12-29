// Observe the opponent's recent path only. Keep a hold through stationary
// frames. Turning back north cancels it and clears the old evidence.
export type RetreatRule = { tiles: number; window: number; reverse: number; returnMargin?: number };

export function retreat(rule: RetreatRule) {
    const history: number[] = [];
    let departure = 0;
    let low: number | undefined;
    return (z: number): boolean => {
        if (low !== undefined) {
            low = Math.min(low, z);
            // A runner can briefly reverse at a corner, then continue west.
            // Require a return to the departure latitude before cancelling.
            if (z - low < rule.reverse) return true;
            if (rule.returnMargin !== undefined && z < departure - rule.returnMargin) return true;
            low = undefined;
            history.length = 0;
        }
        // Require two separate southward moves, including the current one.
        let moves = 0;
        let high = z;
        for (let i = history.length - 1; i >= 0; i--) {
            if (history[i] > (history[i + 1] ?? z)) moves++;
            high = Math.max(high, history[i]);
        }
        if (moves >= 2 && history[history.length - 1] > z && high - z >= rule.tiles) {
            departure = high;
            low = z;
        }
        history.push(z);
        if (history.length > rule.window) history.shift();
        return low !== undefined;
    };
}

// A traded hit distinguishes a mid-fight break from an opening sprint.
// Only recent visible movement counts. Stop immediately on a reversal.
export function lateRetreat() {
    let traded = false, prior = 0, expiry = -1, previousTick = -2;
    return (t: number, v: import('./tactics.js').MobileView): boolean => {
        if (v.hits.some(h => h.type === 'damage_taken' || h.type === 'damage_dealt')) traded = true;
        const z = v.foeZ!;
        if (t !== previousTick + 1 || z > prior || v.foe.distance <= 1) expiry = -1;
        else if (traded && z < v.z && prior - z >= 2) expiry = t + 5;
        previousTick = t;
        prior = z;
        return t <= expiry;
    };
}
