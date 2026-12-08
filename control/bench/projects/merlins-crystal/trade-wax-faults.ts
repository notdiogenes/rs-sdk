import { BotSDK } from '../../../../sdk';
import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import type { ActionResult, BotAction, BotWorldState } from '../../../../sdk/types';

const scenario = process.env.RS_MERLINS_TRADE_WAX_FAULT;
const maker = 562;
const wax = 30;
const candle = 38;
const reminder = /have you got any wax yet\?/i;
const answer = /yes,\s+i have some now\./i;
const exchange = /you exchange the wax with the candle maker for a black candle/i;
const stageActions = new Set(['talkToNpc', 'interactNpc', 'clickDialogOption', 'closeModal', 'walkTo']);
const count = (state: BotWorldState | null | undefined, id: number) =>
    state?.inventory.reduce((total, item) => total + (item.id === id ? item.count : 0), 0) ?? 0;
const observe = (effect: string, details: object) =>
    auditEvent('check', 'merlins-crystal-wax-trade-stimulus', { scenario, effect, ...details });
const text = (state: BotWorldState | null | undefined) =>
    [state?.dialog?.text, ...(state?.dialog?.allComponents?.map(component => component.text) ?? [])]
        .join(' ').replace(/\s+/g, ' ');

type Hooks = {
    handleMessage(this: BotSDK, data: string): void;
    sendAction(this: BotSDK, action: BotAction): Promise<ActionResult>;
};

if (scenario) {
    const hooks = BotSDK.prototype as unknown as Hooks;
    const send = hooks.sendAction;
    let talks = 0;
    let checkedAnswer = false;
    let exchangeAttempts = 0;
    let heldReminder = false;
    let heldSwap = false;
    let frozen: { phase: string; fromTick: number; until: number; heldFrames: number } | undefined;

    if (scenario === 'R02') {
        const receive = hooks.handleMessage;
        hooks.handleMessage = function (data) {
            const message = JSON.parse(data) as { type: string; state?: BotWorldState };
            const state = message.state;
            if (message.type === 'sdk_state' && state) {
                let phase: string | undefined;
                if (!heldReminder && state.dialog.isOpen && !state.dialog.isWaiting && reminder.test(text(state))) {
                    heldReminder = true;
                    phase = 'first-reminder-frame';
                } else if (!heldSwap && count(state, candle) > 0) {
                    heldSwap = true;
                    phase = 'first-candle-frame';
                }
                if (phase) frozen = { phase, fromTick: this.getState()?.tick ?? state.tick,
                    until: performance.now() + 1_400, heldFrames: 0 };
                if (frozen) {
                    if (performance.now() < frozen.until) {
                        if (state.tick > frozen.fromTick) frozen.heldFrames++;
                        return;
                    }
                    observe('state-released', { phase: frozen.phase, fromTick: frozen.fromTick, toTick: state.tick,
                        heldFrames: frozen.heldFrames, state: auditFrame(state), wax: count(state, wax), candle: count(state, candle) });
                    frozen = undefined;
                }
            }
            return receive.call(this, data);
        };
    }

    hooks.sendAction = async function (action) {
        const state = this.getState();
        if (frozen && stageActions.has(action.type)) {
            observe('action-while-frozen', { phase: frozen.phase, action: action.type });
            throw new Error('The controller dispatched a wax exchange action while state was held.');
        }
        if (scenario === 'T01' && action.type === 'talkToNpc' &&
            state?.nearbyNpcs.some(npc => npc.index === action.npcIndex && npc.id === maker)) {
            talks++;
            if (talks <= 2) {
                observe(talks === 1 ? 'maker-unavailable' : 'maker-restored',
                    { before: auditFrame(state), npcId: maker, npcIndex: action.npcIndex });
            }
            if (talks === 1) return { success: false, reason: 'target_not_found', message: 'Fixture withheld the first candle maker Talk-to' };
        }
        if (action.type === 'clickDialogOption' && action.guard) {
            const page = text(state);
            if (scenario === 'D01' && !checkedAnswer && answer.test(page)) {
                checkedAnswer = true;
                const result = await send.call(this, { ...action, guard: { ...action.guard, pageId: 'expired-wax-trade-answer' } });
                observe('stale-trade-answer', { before: auditFrame(state), reason: result.reason, success: result.success });
                return result;
            }
            if (exchange.test(page)) {
                exchangeAttempts++;
                if (scenario === 'A01' && exchangeAttempts <= 2) {
                    const accepted = exchangeAttempts === 1;
                    observe(accepted ? 'exchange-acknowledged-without-effect' : 'exchange-rejected',
                        { before: auditFrame(state), wax: count(state, wax), candle: count(state, candle) });
                    return { success: accepted, reason: accepted ? undefined : 'client_rejected',
                        message: 'Fixture intercepted Continue on the exchange page' };
                }
                if (scenario === 'R01' && exchangeAttempts === 1) {
                    const waxBefore = count(state, wax);
                    const candleBefore = count(state, candle);
                    const actual = await send.call(this, action);
                    if (!actual.success) return actual;
                    const committed = await this.waitForCondition(next => count(next, wax) === waxBefore - 1 &&
                        count(next, candle) === candleBefore + 1, 5_000);
                    observe('exchange-committed-before-acknowledgment', { before: auditFrame(state), committed: auditFrame(committed),
                        wax: count(committed, wax), candle: count(committed, candle), reason: 'timeout' });
                    return { success: false, reason: 'timeout', message: 'Fixture withheld the result after the candle exchange committed' };
                }
            }
        }
        return send.call(this, action);
    };
}
