import { executionWait, throwIfExecutionAborted } from '../../../../sdk/execution-context';
import type { BotWorldState, PlayerState } from '../../../../sdk/types';
import type { QuestContext } from '../shared';

export function visibleHeroesPlayer(state: BotWorldState | null | undefined):
    state is BotWorldState & { player: PlayerState } {
    return !!(state?.inGame && state.player);
}

// Wait through a reconnect before choosing a route. The controller's life scope
// aborts this listener on death, so its next observation cannot drive a new life.
export async function freshHeroesState({ sdk }: QuestContext) {
    for (;;) {
        throwIfExecutionAborted();
        const state = sdk.getState();
        if (visibleHeroesPlayer(state) && sdk.getStateAge() < 2000) {
            if (state.player.isDead || state.player.hp <= 0) throw new Error('Life ended during Heroes’ Quest.');
            return state;
        }
        await executionWait<void>(resolve => sdk.onStateUpdate(() => resolve()));
    }
}
