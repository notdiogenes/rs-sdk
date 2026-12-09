import { BotSDK } from '../../../../sdk';
import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import type { ActionResult, BotAction, BotWorldState } from '../../../../sdk/types';
import { observedHandoff, pairHandoff } from './pair-observation';

const scenario = process.env.RS_MERLINS_LIGHT_CANDLE_FAULT;
const tinderbox = 590;
const unlit = 38;
const lit = 32;

const count = (state: BotWorldState | null | undefined, itemId: number) => state?.inventory
    .reduce((total, item) => total + (item.id === itemId ? item.count : 0), 0) ?? 0;
const counts = (state: BotWorldState | null | undefined) =>
    ({ tinderbox: count(state, tinderbox), unlit: count(state, unlit), lit: count(state, lit) });
const observe = (effect: string, evidence: object) =>
    auditEvent('check', 'merlins-crystal-candle-light-stimulus', { scenario, effect, ...evidence });

type Hooks = {
    handleMessage(this: BotSDK, data: string): void;
    sendAction(this: BotSDK, action: BotAction): Promise<ActionResult>;
};

if (scenario) {
    const hooks = BotSDK.prototype as unknown as Hooks;
    const send = hooks.sendAction;
    let requests = 0;
    let journalSeen = false;
    let heldReady = false;
    let heldLit = false;
    let hold: { phase: string; fromTick: number; until: number; frames: number } | undefined;

    if (scenario === 'R02') {
        const receive = hooks.handleMessage;
        hooks.handleMessage = function (data) {
            const message = JSON.parse(data) as { type: string; state?: BotWorldState };
            const state = message.state;
            if (message.type === 'sdk_state' && state) {
                journalSeen ||= !!state.openQuestJournal;
                const lightingReady = pairHandoff === 'trade-wax' ? observedHandoff : journalSeen;
                let phase: string | undefined;
                if (!heldReady && lightingReady && !state.openQuestJournal && state.modalInterface === -1 &&
                    count(state, tinderbox) === 1 && count(state, unlit) === 1) {
                    heldReady = true;
                    phase = 'before-lighting';
                } else if (!heldLit && count(state, lit) === 1) {
                    heldLit = true;
                    phase = 'after-lighting';
                }
                if (phase) hold = { phase, fromTick: this.getState()?.tick ?? state.tick,
                    until: performance.now() + 1_400, frames: 0 };
                if (hold) {
                    if (performance.now() < hold.until) {
                        if (state.tick > hold.fromTick) hold.frames++;
                        return;
                    }
                    observe('state-released', { phase: hold.phase, fromTick: hold.fromTick, toTick: state.tick,
                        heldFrames: hold.frames, state: auditFrame(state), ...counts(state) });
                    hold = undefined;
                }
            }
            receive.call(this, data);
        };
    }

    hooks.sendAction = async function (action) {
        if (action.type !== 'useItemOnItem') return send.call(this, action);
        if (hold) {
            observe('use-while-state-held', { phase: hold.phase });
            throw new Error('The controller used an inventory item while candle state was held.');
        }
        const state = this.getState();
        const source = state?.inventory.find(item => item.slot === action.sourceSlot);
        const target = state?.inventory.find(item => item.slot === action.targetSlot);
        if (source?.id !== tinderbox || target?.id !== unlit) return send.call(this, action);
        requests++;
        if (scenario === 'A01' && requests <= 2) {
            const accepted = requests === 1;
            observe(accepted ? 'use-acknowledged-without-effect' : 'use-rejected',
                { before: auditFrame(state), ...counts(state) });
            return { success: accepted, reason: accepted ? undefined : 'client_rejected',
                message: 'Fixture intercepted the tinderbox use' };
        }
        if (scenario === 'R01' && requests === 1) {
            const before = counts(state);
            const result = await send.call(this, action);
            if (!result.success) return result;
            const committed = await this.waitForCondition(next => count(next, unlit) === before.unlit - 1 &&
                count(next, lit) === before.lit + 1 && count(next, tinderbox) === before.tinderbox, 5_000);
            observe('candle-lit-before-acknowledgment', { before: auditFrame(state), committed: auditFrame(committed),
                ...counts(committed), reason: 'timeout' });
            return { success: false, reason: 'timeout', message: 'Fixture withheld the result after the candle was lit' };
        }
        return send.call(this, action);
    };
}
