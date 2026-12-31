// Installed in the temporary lockstep fixture only. The same option controller
// drives paired rollouts, ordinary validation and qualification.
export const ids = [0, 1231, 1305, 4151, 1231, 1305, 4151, 4153];
export type Sequence = {
    policy: number[][];
    margin: number;
    trial?: number;
    opening?: number;
    delay?: number;
    pending?: { j: number; until: number };
    started?: boolean;
    clock: () => number;
    trace: (event: string, ...data: unknown[]) => void;
};

export function features(x: number[]) {
    const ready = x[6] * x[7];
    return [...x, ready, ...x.slice(14, 18).map(h => h * ready), ...[0.25, 0.5, 0.75].map(e => +(x[4] >= e)), ready * x[4], x[3] * ready, x[1] * ready, x[2] * +(x[3] < 0.35)];
}

export function selectOption(s: Sequence, x: number[], mask: number, held: number) {
    const now = s.clock();
    const ready = x[6] && x[7];
    const legal = (j: number) => !!(mask & (1 << j));
    let j = 0;
    if (s.pending && (now > s.pending.until || !legal(s.pending.j))) {
        s.trace('cancel', s.pending.j);
        s.pending = undefined;
    }
    if (s.pending) {
        j = s.pending.j;
    } else {
        // Replay identical exploratory prefixes. Waiting for a ready attack
        // uses a temporary equip only. The prior can still eat, cast or move.
        if (s.trial !== undefined && !s.started) {
            const prep = s.opening!;
            if (s.delay! > 0 || (prep && (!ready || held !== ids[prep]))) {
                s.delay = Math.max(0, s.delay! - 1);
                const a = prep && legal(prep) ? prep : 0;
                s.trace('prefix', a, held, mask);
                return a;
            }
            s.started = true;
            s.trace('branch', x, mask, held);
            j = legal(s.trial) ? s.trial : 0;
        } else {
            const z = features(x);
            let best = s.margin;
            for (let k = 1; k < ids.length; k++) {
                if (!legal(k)) continue;
                const w = s.policy[k - 1];
                if (w.length !== z.length) throw Error('Invalid sequence features');
                const q = w.reduce((n, v, i) => n + v * z[i], 0);
                if (q > best) {
                    best = q;
                    j = k;
                }
            }
        }
        s.trace('select', j, mask, held);
        if (j) s.pending = { j, until: now + 8 };
    }
    if (j && ready && held === ids[j]) {
        s.trace('ready', j);
        s.pending = undefined;
    }
    return j;
}
