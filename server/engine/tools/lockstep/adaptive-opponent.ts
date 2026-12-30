import type { Kit } from './gear.js';
import { ANCIENT_STAFF, kitAction, onKit } from './saradomin.js';
import { decisionLog, successor, type Successor } from './successor.js';
import { tactics, type MobileAction, type Tactic } from './tactics.js';

// Single entry point for the two Lite clients, packaged Arena and direct replay.
export function arenaOpponent(
    plan: Tactic & { adaptive?: Successor },
    seat: number,
    kit: Kit | undefined,
    send: (a: MobileAction) => void
) {
    const base = tactics(plan, seat);
    if (!kit?.goondelf) {
        if (plan.adaptive) throw Error('Adaptive requires the observed Saradomin kit');
        return base;
    }
    // Preserve the trained magic-staff role, but equip the real kit's staff.
    const staff = kit.spare === ANCIENT_STAFF ? ANCIENT_STAFF : undefined;
    if (!plan.adaptive) return onKit(base, staff);
    return onKit(
        successor(plan.adaptive, !!kit.deathmatch, base, { changes: 0 }, decisionLog(), a => send(kitAction(a, staff))),
        staff
    );
}
