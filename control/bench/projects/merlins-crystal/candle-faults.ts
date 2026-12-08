import { BotSDK } from '../../../../sdk';
import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import type { ActionResult, BotAction, BotWorldState } from '../../../../sdk/types';

const scenario = process.env.RS_MERLINS_CANDLE_FAULT;
const blackCandle = /^have you got any black candles\?$/i;
const waxOffer = /if you can bring me a bucket\s+full of wax/i;
const waxReminder = /have you got any wax yet\?/i;

function text(state: BotWorldState | null | undefined) {
    const dialog = state?.dialog;
    return [dialog?.text, ...(dialog?.allComponents ?? []).map(component => component.text)].join(' ').replace(/\s+/g, ' ');
}

function observe(effect: string, details: object) {
    auditEvent('check', 'merlins-crystal-candle-stimulus', { scenario, effect, ...details });
}

type SDKHooks = {
    sendAction(this: BotSDK, action: BotAction): Promise<ActionResult>;
    handleMessage(this: BotSDK, data: string): void;
};

if (scenario) {
    const hooks = BotSDK.prototype as unknown as SDKHooks;
    const send = hooks.sendAction;
    let talkAttempts = 0;
    let requestAttempts = 0;
    let withheld = false;
    let heldChoice = false;
    let heldReminder = false;
    let frozen: { phase: string; tick: number; until: number; dropped: number } | undefined;

    if (scenario === 'R02') {
        const receive = hooks.handleMessage;
        hooks.handleMessage = function (data) {
            const message = JSON.parse(data) as { type: string; state?: BotWorldState };
            const state = message.state;
            if (message.type === 'sdk_state' && state) {
                const dialog = state.dialog;
                let phase: string | undefined;
                if (!heldChoice && dialog?.isOpen && !dialog.isWaiting && dialog.options.some(o => blackCandle.test(o.text))) {
                    heldChoice = true;
                    phase = 'first-choice-frame';
                } else if (!heldReminder && dialog?.isOpen && !dialog.isWaiting && waxReminder.test(text(state))) {
                    heldReminder = true;
                    phase = 'first-reminder-frame';
                }
                if (phase) frozen = { phase, tick: this.getState()?.tick ?? state.tick,
                    until: performance.now() + 1_400, dropped: 0 };
                if (frozen) {
                    if (performance.now() < frozen.until) {
                        if (state.tick > frozen.tick) frozen.dropped++;
                        return;
                    }
                    observe('state-released', { phase: frozen.phase, fromTick: frozen.tick, toTick: state.tick,
                        heldFrames: frozen.dropped, pageId: dialog?.pageId, state: auditFrame(state) });
                    frozen = undefined;
                }
            }
            return receive.call(this, data);
        };
    }

    hooks.sendAction = async function (action) {
        if (frozen && (action.type === 'talkToNpc' || action.type === 'clickDialogOption' || action.type === 'closeModal')) {
            observe('action-while-frozen', { phase: frozen.phase, action: action.type });
            throw new Error('A candle request action was issued during a state hold.');
        }
        const before = this.getState();
        if (scenario === 'T01' && action.type === 'talkToNpc' && ++talkAttempts === 1 &&
            before?.nearbyNpcs.some(npc => npc.id === 562 && npc.index === action.npcIndex)) {
            observe('candle-maker-unavailable', { before: auditFrame(before), npcId: 562, npcIndex: action.npcIndex });
            return { success: false, reason: 'target_not_found', message: 'Fixture withheld the candle maker from the first Talk-to' };
        }
        if (action.type === 'clickDialogOption' && action.guard) {
            const option = before?.dialog?.options.find(entry => entry.componentId === action.guard?.componentId);
            if (blackCandle.test(option?.text ?? '')) {
                requestAttempts++;
                if (scenario === 'D01' && requestAttempts === 1) {
                    const rejected = await send.call(this, { ...action, guard: { ...action.guard, pageId: 'expired-candle-choice' } });
                    observe('stale-candle-choice', { before: auditFrame(before), reason: rejected.reason, success: rejected.success });
                    return rejected;
                }
                if (scenario === 'A01' && requestAttempts <= 2) {
                    const acknowledged = requestAttempts === 1;
                    observe(acknowledged ? 'request-acknowledged-without-effect' : 'request-rejected',
                        { before: auditFrame(before), pageId: action.guard.pageId });
                    return { success: acknowledged, reason: acknowledged ? undefined : 'client_rejected',
                        message: 'Fixture intercepted the black candle choice' };
                }
            }
            if (scenario === 'R01' && !withheld && /^click here to continue$/i.test(option?.text ?? '') &&
                waxOffer.test(text(before))) {
                const dispatched = await send.call(this, action);
                if (!dispatched.success) return dispatched;
                withheld = true;
                const finished = await this.waitForCondition(next => !next.dialog.isOpen && !next.dialog.isWaiting, 5_000);
                observe('request-dialogue-closed-before-acknowledgment', {
                    before: auditFrame(before), finished: auditFrame(finished), option: option?.text,
                });
                return { success: false, reason: 'timeout', message: 'Fixture withheld the result after the wax offer completed' };
            }
        }
        return send.call(this, action);
    };
}
