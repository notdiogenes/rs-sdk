import { attackHold, type HoldMode, type HoldStats } from './attack-hold.js';
import { tickReply, type TickModel, type TickStats } from './tick-reply.js';
import type { Freeze } from './freeze.js';
import { profile } from './opponent.js';
import type { MobileView } from './tactics.js';

export type Reply = { attack?: 'whip' | 'darts' | 'flames' | 'switch'; protect?: 12 | 14 };
export type RushRead = {
    tick: number;
    delay: number;
    prefixes: number[][];
    recheck?: { tick: number; delay: number; cues: number[][]; reply?: Reply; dynamic?: TickModel; hold?: HoldMode };
    freeze: Extract<Freeze, { weights: number[] }>;
};

// The opener was fitted on Frontier. The optional second read was fitted
// separately on post-switch observations. Never re-enter after returning.
export function rushRead(plan: RushRead, log?: { rushTick?: number; backTick?: number; replyTick?: number; tickStats?: TickStats; holdStats?: HoldStats }) {
    const { tick, delay, prefixes, recheck } = plan;
    if (!Number.isInteger(tick) || tick < 0 || tick > 10 || ![0, 2].includes(delay) ||
        !prefixes.length || prefixes.some(p => p.length !== 5 * (tick + 1) || !p.every(Number.isFinite)))
        throw Error('Invalid Rush opening');
    if (recheck && (!Number.isInteger(recheck.tick) || recheck.tick <= tick + delay || recheck.tick > 24 ||
        ![0, 2, 6].includes(recheck.delay) || !recheck.cues.length ||
        recheck.cues.some(c => c.length !== 5 || !c.every(Number.isFinite))))
        throw Error('Invalid Rush recheck');
    const reply = recheck?.reply;
    if (reply && (recheck?.delay !== 0 || (!reply.attack && !reply.protect) ||
        (reply.attack !== undefined && !['whip', 'darts', 'flames', 'switch'].includes(reply.attack)) ||
        (reply.protect !== undefined && ![12, 14].includes(reply.protect))))
        throw Error('Invalid short Rush reply');
    if (recheck?.dynamic && (reply || recheck.delay !== 0)) throw Error('Conflicting Rush replies');
    if (recheck?.hold && !recheck.dynamic) throw Error('Hold requires a learned reply');
    const hold = recheck?.hold && attackHold(recheck.hold);
    const dynamic = recheck?.dynamic && tickReply(recheck.dynamic, log);
    let decision: ReturnType<ReturnType<typeof tickReply>> | undefined;
    const observe = profile();
    const cue = (t: number, v: MobileView) => {
        const x = observe(t, v);
        return [x[2], x[3], x[5], x[6], x[9]];
    };
    let backAt = Infinity;
    const seen: number[] = [];
    let match = false;
    let replyAt = Infinity;
    const read = (t: number, v: MobileView) => {
        if (t <= tick) {
            // Distance, weapon class, overhead, dagger and incoming spell.
            seen.push(...cue(t, v));
            if (t === tick && seen.length === 5 * (tick + 1))
                match = prefixes.some(p => p.every((value, i) => value === seen[i]));
        }
        if (!match || t < tick + delay) return;
        if (log) log.rushTick ??= t;
        if (recheck && t === recheck.tick) {
            const frame = cue(t, v);
            if (recheck.cues.some(c => c.every((x, i) => x === frame[i]))) {
                if (reply || dynamic) {
                    replyAt = t;
                    if (log) log.replyTick = t;
                } else backAt = t + recheck.delay;
            }
        }
        if (dynamic && t >= replyAt) {
            const next = dynamic(t, v);
            const locked = hold?.observe(v);
            if (log && hold) log.holdStats = hold.stats;
            decision = hold ? { attack: hold.active() ? locked ?? next.attack : undefined, protect: next.protect } : next;
        }
        if (t >= backAt) {
            if (log) log.backTick ??= t;
            return;
        }
        return plan.freeze;
    };
    // The fixed control expires after six ticks. The learned reply refreshes every observation.
    return Object.assign(read, { hold, reply: (t: number) => dynamic ? decision :
        t >= replyAt && t < replyAt + 6 ? reply : undefined });
}
