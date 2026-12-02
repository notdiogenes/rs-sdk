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
