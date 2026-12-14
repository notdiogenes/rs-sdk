import type { BotSDK } from './index';
import type { BotWorldState } from './types';

function sameActionOrigin(before: BotWorldState | null | undefined, now: BotWorldState): boolean {
    const start = before?.player;
    const player = now.player;
    return !!before && !!start && !start.isDead && !!player && !player.isDead && now.inGame && now.tick >= before.tick &&
        player.lifeId === start.lifeId && player.level === start.level &&
        player.worldX === start.worldX && player.worldZ === start.worldZ &&
        !now.dialog?.isOpen && !now.interface?.isOpen && !now.modalOpen && !now.bank?.isOpen && !now.shop?.isOpen;
}

/** UNSET_MAP_FLAG is ambiguous. Only consider fresh feedback while stationary. */
export function actionRetryTick(before: BotWorldState | null | undefined, now: BotWorldState | null | undefined): number | undefined {
    const feedback = now?.opFeedback;
    if (!before?.opFeedback || !now || !feedback || !sameActionOrigin(before, now) ||
        feedback.opRejectedCount <= before.opFeedback.opRejectedCount ||
        feedback.lastOpRejectedTick < before.tick || feedback.lastOpRejectedTick > before.tick + 2 ||
        feedback.lastOpRejectedTick > now.tick) return;

    // A short action lock can still be active when the rejection appears.
    return feedback.lastOpRejectedTick + 4;
}

export async function waitForActionRetry(
    sdk: Pick<BotSDK, 'getState' | 'waitForCondition'>,
    before: BotWorldState | null | undefined,
    retryTick: number,
    complete: (state: BotWorldState) => boolean,
    timeout = 5_000,
): Promise<boolean> {
    await sdk.waitForCondition(state => complete(state) || !sameActionOrigin(before, state) ||
        state.tick >= retryTick, timeout, { expectedTimeout: true });
    const now = sdk.getState();
    return !!now && sameActionOrigin(before, now) && now.tick >= retryTick && !complete(now);
}
