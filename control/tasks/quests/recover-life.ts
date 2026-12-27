import { StaleSupplyState } from '../supply-freshness';
import { auditEvent, auditState } from '../../../sdk/audit-trace';
import { executionContext, executionWait, throwIfExecutionAborted } from '../../../sdk/execution-context';
import type { ScriptContext } from '../../../sdk/runner';
import type { BotWorldState } from '../../../sdk/types';

function snapshot(state: BotWorldState) {
    return { ...auditState(state), tick: state.tick, life: state.player?.lifeId, hp: state.player?.hp,
        dead: state.player?.isDead, points: state.questPoints };
}

// Wait outside the interrupted action's scope. A replacement client can
// restart its tick counter and life IDs, even when the gateway stays up.
async function nextLife({sdk}: ScriptContext, previous: BotWorldState, reason: string) {
    let first: BotWorldState | undefined;
    let state = sdk.getState();
    for (;;) {
        throwIfExecutionAborted();
        const player = state?.player;
        if (state?.inGame && player && !player.isDead && player.hp > 0 &&
            (reason !== 'death' || player.lifeId !== previous.player?.lifeId) &&
            (reason !== 'stale' || (state !== previous && sdk.getStateAge() <= 10_000))) {
            if (first && first.player?.lifeId === player.lifeId && state.tick > first.tick) return state;
            first = state;
        } else {
            first = undefined;
            if (player?.isDead && state && (state.modalOpen || state.dialog.isOpen)) await sdk.sendCloseModal();
        }
        const seen = state;
        state = await executionWait<BotWorldState>(resolve => {
            const observe = (fresh: BotWorldState) => { if (fresh !== seen) resolve(fresh); };
            const off = sdk.onStateUpdate(observe);
            const latest = sdk.getState();
            if (latest) observe(latest);
            return off;
        });
    }
}

/** Run an idempotent journal controller again only after an observed interruption. */
export async function recoverQuestLife(ctx: ScriptContext, work: () => Promise<void>) {
    const { sdk } = ctx;
    const parent = executionContext.getStore();
    let last = await sdk.waitForReady();
    for (;;) {
        const attempt = new AbortController();
        const cancel = () => attempt.abort(parent?.signal.reason);
        let reason: string | undefined;
        const interrupt = (why: string, observed?: BotWorldState) => {
            if (attempt.signal.aborted) return;
            reason = why;
            auditEvent('setback', 'quest-interrupted', { reason, before: snapshot(last), observed: observed && snapshot(observed) });
            attempt.abort(new Error(why));
        };
        const off = sdk.onStateUpdate(state => {
            if (attempt.signal.aborted) return;
            if (!state.inGame || !state.player || state.tick < last.tick) interrupt('reattach', state);
            else if (state.player.isDead || state.player.lifeId !== last.player?.lifeId) interrupt('death', state);
            else last = state;
        });
        const connection = sdk.onConnectionStateChange(state => {
            if (state === 'disconnected' || state === 'reconnecting') interrupt('reattach');
        });
        parent?.signal.addEventListener('abort', cancel, { once: true });
        try {
            throwIfExecutionAborted();
            if (last.player?.isDead) interrupt('death', last);
            await executionContext.run({ ...parent, signal: attempt.signal }, async () => {
                throwIfExecutionAborted();
                await work();
                throwIfExecutionAborted();
            });
            return;
        } catch (error) {
            throwIfExecutionAborted();
            if (!reason && error instanceof StaleSupplyState) interrupt('stale', sdk.getState() ?? undefined);
            if (!reason) throw error;
        } finally {
            off();
            connection();
            parent?.signal.removeEventListener('abort', cancel);
        }
        last = await nextLife(ctx, last, reason);
        auditEvent('check', 'quest-resumed', { reason, state: snapshot(last) });
    }
}
