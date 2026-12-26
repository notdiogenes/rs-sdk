import type { BotWorldState } from '../../../sdk/types';

export const mercenaryCaptainId = 830;

export function captainDuelActive(state: BotWorldState | null | undefined) {
    if (!state) return false;
    const combat = state.player?.combat;
    return !!combat?.inCombat && combat.targetType === 'npc' && state.nearbyNpcs.some(npc =>
        npc.id === mercenaryCaptainId && npc.index === combat.targetIndex && npc.inCombat && npc.hp !== 0);
}

export function captainDefeatedSince(state: BotWorldState | null | undefined, tick: number) {
    return state?.gameMessages.some(message => message.tick >= tick && message.type === 0 && !message.sender &&
        message.text === 'You kill the captain!') ?? false;
}

// The client hitbar can outlive a completed duel. Permit dialogue only
// inside the camp, with the key and a quiet interval after reaching safety.
export function campDialogueSafe(state: BotWorldState | undefined | null, arrived: number) {
    const p = state?.player;
    if (!state || !p || p.isDead) return false;
    if (!p.combat.inCombat) return true;
    return state.tick - arrived >= 12 && p.combat.lastDamageTick < arrived &&
        p.combat.targetType === 'none' &&
        !state.combatEvents.some(e => e.tick >= arrived && (e.targetType === 'player' || e.sourceType === 'player')) &&
        !state.nearbyNpcs.some(n => n.distance <= 2 && n.inCombat && n.hp !== 0 && n.options.includes('Attack'));
}
