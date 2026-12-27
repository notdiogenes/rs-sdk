import type { BotWorldState } from '../../sdk/types';

/** The client can retain inCombat after the last target has disappeared.
 * Preserve the flag for real targets, uncertain state and recent damage. */
export function combatStillActive(state: Pick<BotWorldState, 'tick' | 'player'>): boolean {
    const combat = state.player?.combat;
    if (!combat?.inCombat) return false;
    if (combat.targetType !== 'none' || combat.targetIndex !== -1) return true;
    return !(combat.lastDamageTick === -1 || state.tick - combat.lastDamageTick > 8);
}
