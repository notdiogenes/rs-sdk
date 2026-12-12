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

// set_sail hides the side tabs while ship_journey is visible. The client
// omits both fields until the journal tab returns. No actions are safe in
// that interval. A partial or changed observation must reach the verifier.
export async function freshHeroesVoyageState(ctx: QuestContext, lifeId: number) {
    for (;;) {
        const state = await freshHeroesState(ctx);
        throwIfExecutionAborted();
        if (state.player.lifeId !== lifeId) throw new Error('Life changed during the Entrana crossing.');
        if (state.questJournal !== undefined || state.questPoints !== undefined || state.modalInterface !== 3281)
            return state;
        await executionWait<void>(resolve => ctx.sdk.onStateUpdate(() => resolve()));
    }
}
