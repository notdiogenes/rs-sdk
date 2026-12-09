import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import { BotSDK } from '../../../../sdk';
import type { ActionResult, BotAction, BotWorldState } from '../../../../sdk/types';
import { observedHandoff, pairHandoff } from './pair-observation';

const outbound = process.env.RS_MERLINS_OUTBOUND_BOARD_FAULT;
const scenario = outbound ?? process.env.RS_MERLINS_RETURN_BOARD_FAULT;
const route = outbound
    ? { crateId: 63, approach: [2802, 3441], name: 'outbound' }
    : { crateId: 64, approach: [2778, 3401], name: 'return-board' };

function observe(effect: string, details: object) {
    auditEvent('check', `merlins-crystal-${route.name}-stimulus`, { scenario, effect, ...details });
}

function outsideBoardingStep() {
    return outbound ? pairHandoff === 'lancelot' && !observedHandoff : pairHandoff === 'board-return' && observedHandoff;
}

type SDKHooks = {
    sendAction(this: BotSDK, action: BotAction): Promise<ActionResult>;
    handleMessage(this: BotSDK, data: string): void;
};

if (scenario) {
    const hooks = BotSDK.prototype as unknown as SDKHooks;
    const send = hooks.sendAction;
    let hideAttempts = 0;
    let yesAttempts = 0;
    let heldBefore = false;
    let heldAfter = false;
    let frozen: { phase: string; tick: number; until: number; dropped: number } | undefined;

    function hold(phase: string, tick: number) {
        frozen = { phase, tick, until: performance.now() + 1_400, dropped: 0 };
    }

    if (scenario === 'R02') {
        const receive = hooks.handleMessage;
        hooks.handleMessage = function (data) {
            if (outsideBoardingStep()) return receive.call(this, data);
            const message = JSON.parse(data) as { type: string; state?: BotWorldState };
            if (message.type === 'sdk_state' && message.state) {
                const player = message.state.player;
                if (!heldAfter && player?.level === 0 && player.worldX === 2778 && player.worldZ === 9839) {
                    heldAfter = true;
                    hold('after-boarding-continue', this.getState()?.tick ?? message.state.tick);
                }
                if (frozen) {
                    if (performance.now() < frozen.until) {
                        if (message.state.tick > frozen.tick) frozen.dropped++;
                        return;
                    }
                    observe('state-released', {
                        phase: frozen.phase, fromTick: frozen.tick, toTick: message.state.tick,
                        heldFrames: frozen.dropped, state: auditFrame(message.state),
                    });
                    frozen = undefined;
                }
            }
            return receive.call(this, data);
        };

        const wait = BotSDK.prototype.waitForTicks;
        BotSDK.prototype.waitForTicks = function (ticks) {
            if (outsideBoardingStep()) return wait.call(this, ticks);
            const state = this.getState();
            const player = state?.player;
            if (!heldBefore && state && player?.level === 0 &&
                player.worldX === route.approach[0] && player.worldZ === route.approach[1]) {
                heldBefore = true;
                hold('before-hide-in', state.tick);
            }
            return wait.call(this, ticks);
        };
    }

    hooks.sendAction = async function (action) {
        if (outsideBoardingStep()) return send.call(this, action);
        if (frozen && (action.type === 'walkTo' || action.type === 'interactLoc' || action.type === 'clickDialogOption')) {
            observe('action-while-frozen', { phase: frozen.phase, action: action.type });
            throw new Error('A boarding action was issued while the fixture was holding state.');
        }
        const state = this.getState();
        if (action.type === 'interactLoc' && action.locId === route.crateId && action.optionIndex === 2) {
            hideAttempts++;
            const target = { id: action.locId, tile: [action.x, action.z], option: action.optionIndex };
            const before = auditFrame(state);
            if (hideAttempts === 1 && scenario === 'N01') {
                observe('hide-in-rejected', { before, target });
                return { success: false, reason: 'client_rejected', message: 'Fixture rejected the first Hide-in' };
            }
            if (hideAttempts === 1 && scenario === 'N02') {
                observe('hide-in-acknowledged-without-effect', { before, target });
                return { success: true, message: 'Fixture acknowledged Hide-in without opening the crate prompt' };
            }
            if (scenario === 'T01' && hideAttempts <= 2) {
                observe(hideAttempts === 1 ? 'crate-unavailable' : 'crate-restored', { before, target });
                if (hideAttempts === 1) {
                    return { success: false, reason: 'target_not_found', message: 'Fixture withheld the crate from the first interaction' };
                }
            }
        }
        if (action.type === 'clickDialogOption' && action.guard) {
            const choice = this.getDialog()?.options.find(entry => entry.componentId === action.guard?.componentId);
            if (/^yes\.?$/i.test(choice?.text ?? '')) {
                yesAttempts++;
                if (scenario === 'D01' && yesAttempts === 1) {
                    const pageId = outbound ? 'expired-outbound-crate-prompt' : 'expired-return-crate-prompt';
                    const result = await send.call(this, { ...action, guard: { ...action.guard, pageId } });
                    observe('stale-boarding-choice', { reason: result.reason, before: auditFrame(state) });
                    return result;
                }
                if (scenario === 'A01' && yesAttempts <= 2) {
                    const accepted = yesAttempts === 1;
                    observe(accepted ? 'yes-acknowledged-without-effect' : 'yes-rejected', { before: auditFrame(state) });
                    return { success: accepted, reason: accepted ? undefined : 'client_rejected', message: 'Fixture intercepted Yes' };
                }
            }
            const dialog = state?.dialog;
            const text = [dialog?.text, ...(dialog?.allComponents ?? []).map(component => component.text)].join(' ');
            if (scenario === 'R01' && /^click here to continue$/i.test(choice?.text ?? '') &&
                /you climb inside the crate and wait/i.test(text)) {
                const dispatched = await send.call(this, action);
                if (!dispatched.success) return dispatched;
                const boarded = await this.waitForCondition(s => s.player?.level === 0 && s.player.worldX === 2778 &&
                    s.player.worldZ === 9839, 5_000);
                observe('interior-before-acknowledgment', { before: auditFrame(state), boarded: auditFrame(boarded) });
                return { success: false, reason: 'timeout', message: 'Fixture withheld confirmation after boarding' };
            }
        }
        return send.call(this, action);
    };
}
