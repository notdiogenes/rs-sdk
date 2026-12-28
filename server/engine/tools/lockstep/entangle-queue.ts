import type { MobileView } from './tactics.js';

export type QueueMode = 'current' | 'retry' | 'delay';
export type QueueLog = { estimate: number; prayer?: number; first?: number; retry?: number };

const protection = (v: MobileView) => v.active.find(n => n >= 12 && n <= 14);
const blood = (v: MobileView) => v.pack!.find(item => item[1] === 565)?.[2] ?? 0;

// Observation t follows input t-1. Estimate readiness from the existing
// client view. An outgoing hitmark can be delayed or missing. Keep the
// estimate separate from the referee's authoritative action delay.
export function entangleQueue(mode: QueueMode) {
    let prior: MobileView | undefined;
    let ready = 0;
    let record: QueueLog | undefined;
    let cancelled = false;
    return {
        observe(tick: number, v: MobileView) {
            if (prior) {
                // Flames spends two blood runes. Charge spends three.
                if (blood(prior) - blood(v) === 2) ready = tick + 4;
                else if (v.energy! < prior.energy!) ready = tick + 3;
                else if (ready <= tick && v.hits.some(h => h.type === 'damage_dealt')) {
                    // Melee and dart hitmarks arrive after the attack input.
                    if ((v.weapon === 4151 || v.weapon === 1231) && v.foe.distance <= 1) ready = tick + 2;
                    else if (v.weapon === 811) ready = tick + 1;
                }
                if (v.food.length < prior.food.length) ready = Math.max(tick, ready + 3);
                if (record && protection(v) !== undefined && protection(v) !== protection(prior))
                    record.prayer ??= tick - 1;
            }
            if (v.impact) cancelled = true;
            prior = v;
        },
        start(tick: number) {
            record = { estimate: Math.max(ready - tick, 0) };
            if (mode !== 'delay' || ready <= tick) record.first = tick;
            return record;
        },
        send(tick: number) {
            if (!record || cancelled || tick < ready) return false;
            if (mode === 'delay' && record.first === undefined) {
                record.first = tick;
                return true;
            }
            if (mode === 'retry' && record.prayer !== undefined && record.retry === undefined) {
                record.retry = tick;
                return true;
            }
            return false;
        }
    };
}
