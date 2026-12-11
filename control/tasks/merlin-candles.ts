import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import type { BotWorldState } from '../../sdk/types';
import { prepareQuestStep, type QuestContext } from './quests/shared';

const lit = { id: 32, name: 'Lit black candle', count: 1 };
const unlit = { id: 38, name: 'Black candle', count: 1 };
const wax = { id: 30, name: 'Bucket of wax', count: 1 };

export function carriedCandle(state: BotWorldState) {
    return [lit, unlit].find(item => state.inventory.some(i => i.id === item.id && i.count > 0));
}

/** Reuse a finished candle first. Spend wax only if neither candle is available. */
export async function findMerlinCandle(ctx: QuestContext, keep: RegExp) {
    const { sdk } = ctx;
    const before = sdk.getState()!;
    const held = carriedCandle(before);
    if (held) return held;
    const hasWax = before.inventory.some(item => item.id === wax.id && item.count > 0);
    const candidates = hasWax ? [lit, unlit] : [lit, unlit, wax];
    let reason: string | undefined;
    try {
        await prepareQuestStep(ctx, { keep, bank: 'nearest', withdraw: candidates, withdrawAny: true });
    } catch (error) {
        throwIfExecutionAborted();
        reason = String(error);
    }
    const after = sdk.getState();
    if (!after?.player || after.player.isDead || after.player.lifeId !== before.player?.lifeId) {
        throw new Error('Player life changed while checking for a black candle.');
    }
    const found = candidates.find(i => after.inventory.some(item => item.id === i.id && item.count > 0));
    const acquired = Number(!!found);
    auditEvent(found ? 'milestone' : 'setback', 'requirement-source-outcome', {
        goal: 'candle', source: 'bank', itemId: found?.id, path: [{ goal: 'candle', source: 'bank' }],
        before: 0, after: acquired, requested: 1, acquired, remaining: 1 - acquired, target: 1,
        outcome: found ? 'complete' : 'failed', reason: reason ?? (found ? undefined : 'No banked candle or wax'),
        state: auditFrame(before), resultState: auditFrame(after),
    });
    return carriedCandle(after);
}
