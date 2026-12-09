import { BotSDK } from '../../../../sdk';
import { BotActions } from '../../../../sdk/actions';
import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import type { ActionResult, BotAction, BotWorldState } from '../../../../sdk/types';
import { observedHandoff, pairHandoff } from './pair-observation';

const scenario = process.env.RS_MERLINS_EXCALIBUR_FAULT;
const seek = /^i seek the sword excalibur\.$/i;
const finalLine = /that seems easy enough/i;
const continueChoice = /^click here to continue$/i;

function text(state: BotWorldState | null | undefined) {
    const dialog = state?.dialog;
    return [dialog?.text, ...(dialog?.allComponents ?? []).map(component => component.text)].join(' ');
}

function observe(effect: string, details: object) {
    auditEvent('check', 'merlins-crystal-excalibur-stimulus', { scenario, effect, ...details });
}

type SDKHooks = {
    sendAction(this: BotSDK, action: BotAction): Promise<ActionResult>;
    handleMessage(this: BotSDK, data: string): void;
};

if (scenario) {
    const hooks = BotSDK.prototype as unknown as SDKHooks;
    const send = hooks.sendAction;
    let firstWalk = true;
    let firstTalk = true;
    let requests = 0;
    let withheld = false;
    let heldChoice = false;
    let sawFinal = false;
    let heldFinish = false;
    let frozen: { phase: string; tick: number; until: number; frames: number } | undefined;
    const pairedApproach = pairHandoff === 'light-candle';

    if (pairedApproach && (scenario === 'N01' || scenario === 'N02')) {
        const travel = BotActions.prototype.travelTo;
        BotActions.prototype.travelTo = async function (destination, options) {
            const { x, z, level } = destination;
            if (observedHandoff && firstWalk && x === 2924 && z === 3405 && level === 0) {
                firstWalk = false;
                const acknowledged = scenario === 'N02';
                observe(acknowledged ? 'walk-acknowledged-without-effect' : 'walk-rejected',
                    { before: auditFrame(this['sdk'].getState()), requestedTile: [x, z] });
                return { success: acknowledged, reason: acknowledged ? undefined : 'client_rejected',
                    message: 'Fixture intercepted travel to the Lady’s lake' };
            }
            return travel.call(this, destination, options);
        };
    }

    if (scenario === 'R02') {
        const receive = hooks.handleMessage;
        hooks.handleMessage = function (data) {
            const message = JSON.parse(data) as { type: string; state?: BotWorldState };
            const state = message.state;
            if (message.type === 'sdk_state' && state) {
                const dialog = state.dialog;
                let phase: string | undefined;
                if (!heldChoice && dialog.isOpen && !dialog.isWaiting && dialog.options.some(o => seek.test(o.text))) {
                    heldChoice = true;
                    phase = 'first-request-choice-frame';
                } else if (sawFinal && !heldFinish && !dialog.isOpen && !dialog.isWaiting) {
                    heldFinish = true;
                    phase = 'first-closed-test-frame';
                }
                if (dialog.isOpen && finalLine.test(text(state))) sawFinal = true;
                if (phase) frozen = { phase, tick: this.getState()?.tick ?? state.tick,
                    until: performance.now() + 1_400, frames: 0 };
                if (frozen) {
                    if (performance.now() < frozen.until) {
                        if (state.tick > frozen.tick) frozen.frames++;
                        return;
                    }
                    observe('state-released', { phase: frozen.phase, fromTick: frozen.tick, toTick: state.tick,
                        heldFrames: frozen.frames, pageId: dialog.pageId, state: auditFrame(state) });
                    frozen = undefined;
                }
            }
            return receive.call(this, data);
        };
    }

    hooks.sendAction = async function (action) {
        if (frozen && (action.type === 'walkTo' || action.type === 'talkToNpc' ||
            action.type === 'clickDialogOption' || action.type === 'closeModal')) {
            observe('action-while-frozen', { phase: frozen.phase, action: action.type });
            throw new Error('An Excalibur request action was sent during the state hold.');
        }
        const before = this.getState();
        if (!pairedApproach && (scenario === 'N01' || scenario === 'N02') && action.type === 'walkTo' && firstWalk) {
            firstWalk = false;
            const acknowledged = scenario === 'N02';
            observe(acknowledged ? 'walk-acknowledged-without-effect' : 'walk-rejected',
                { before: auditFrame(before), requestedTile: [action.x, action.z] });
            return { success: acknowledged, reason: acknowledged ? undefined : 'client_rejected',
                message: 'Fixture intercepted the first approach walk' };
        }
        if (scenario === 'T01' && action.type === 'talkToNpc' && firstTalk &&
            before?.nearbyNpcs.some(npc => npc.id === 250 && npc.index === action.npcIndex)) {
            firstTalk = false;
            observe('lady-unavailable', { before: auditFrame(before), npcId: 250, npcIndex: action.npcIndex });
            return { success: false, reason: 'target_not_found', message: 'Fixture withheld the Lady from the first Talk-to' };
        }
        if (action.type === 'clickDialogOption' && action.guard) {
            const option = before?.dialog?.options.find(o => o.componentId === action.guard?.componentId);
            if (seek.test(option?.text ?? '')) {
                requests++;
                if (scenario === 'D01' && requests === 1) {
                    const rejected = await send.call(this, { ...action, guard: { ...action.guard, pageId: 'expired-excalibur-choice' } });
                    observe('stale-excalibur-choice', { before: auditFrame(before), reason: rejected.reason, success: rejected.success });
                    return rejected;
                }
                if (scenario === 'A01' && requests <= 2) {
                    const acknowledged = requests === 1;
                    observe(acknowledged ? 'request-acknowledged-without-effect' : 'request-rejected',
                        { before: auditFrame(before), pageId: action.guard.pageId });
                    return { success: acknowledged, reason: acknowledged ? undefined : 'client_rejected',
                        message: 'Fixture intercepted the Excalibur choice' };
                }
            }
            if (scenario === 'R01' && !withheld && finalLine.test(text(before)) && continueChoice.test(option?.text ?? '')) {
                const dispatched = await send.call(this, action);
                if (!dispatched.success) return dispatched;
                withheld = true;
                const finished = await this.waitForCondition(next => !next.dialog.isOpen && !next.dialog.isWaiting, 5_000);
                observe('test-closed-before-acknowledgment', { before: auditFrame(before), finished: auditFrame(finished) });
                return { success: false, reason: 'timeout', message: 'Fixture withheld the result after the Lady’s test dialogue closed' };
            }
        }
        return send.call(this, action);
    };
}
