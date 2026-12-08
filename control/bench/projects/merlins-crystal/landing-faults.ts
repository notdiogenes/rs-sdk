import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import { BotSDK } from '../../../../sdk';
import type { ActionResult, BotAction, BotWorldState } from '../../../../sdk/types';

const scenario = process.env.RS_MERLINS_LANDING_FAULT;

function observe(effect: string, details: object) {
    auditEvent('check', 'merlins-crystal-landing-stimulus', { scenario, effect, ...details });
}

if (scenario === 'T01') {
    const scan = BotSDK.prototype.scanNearbyLocs;
    let hidden = false;
    BotSDK.prototype.scanNearbyLocs = async function (radius) {
        const locations = await scan.call(this, radius);
        if (!hidden && locations.some(loc => loc.id === 65)) {
            hidden = true;
            observe('wall-hidden', { before: auditFrame(this.getState()), wallId: 65 });
            return locations.filter(loc => loc.id !== 65);
        }
        return locations;
    };
}

type SDKHooks = {
    sendAction(this: BotSDK, action: BotAction): Promise<ActionResult>;
    handleMessage(this: BotSDK, data: string): void;
};

if (scenario && ['N01', 'N02', 'D01', 'A01', 'R02'].includes(scenario)) {
    const hooks = BotSDK.prototype as unknown as SDKHooks;
    const send = hooks.sendAction;
    let wallAttempts = 0;
    let exitChoices = 0;
    let frozeBeforeDispatch = false;
    let frozen: { phase: string; until: number; tick: number; dropped: number } | undefined;

    function freeze(phase: string, tick: number) {
        frozen = { phase, tick, until: performance.now() + 1_400, dropped: 0 };
    }

    if (scenario === 'R02') {
        const receive = hooks.handleMessage;
        hooks.handleMessage = function (data) {
            if (frozen) {
                const message = JSON.parse(data) as { type: string; state?: BotWorldState };
                if (message.type === 'sdk_state' && message.state) {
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
            const state = this.getState();
            if (!frozeBeforeDispatch && state?.player?.worldX === 2778 && state.player.worldZ === 9839 &&
                !state.dialog?.isOpen) {
                frozeBeforeDispatch = true;
                freeze('before-wall', state.tick);
            }
            return wait.call(this, ticks);
        };
    }

    hooks.sendAction = async function (action) {
        if (frozen && (action.type === 'interactLoc' || action.type === 'clickDialogOption')) {
            observe('action-while-frozen', { phase: frozen.phase, action: action.type });
            throw new Error("A crate action was issued while the fixture was holding world state.");
        }

        if (action.type === 'interactLoc' && action.locId === 65 && ++wallAttempts === 1 &&
            (scenario === 'N01' || scenario === 'N02')) {
            const effect = scenario === 'N01' ? 'wall-rejected' : 'wall-acknowledged-without-effect';
            observe(effect, { before: auditFrame(this.getState()), wallId: action.locId, option: action.optionIndex });
            return { success: scenario === 'N02', reason: scenario === 'N01' ? 'client_rejected' : undefined, message: effect };
        }

        if (action.type === 'clickDialogOption' && action.guard) {
            const state = this.getState();
            const dialog = this.getDialog();
            const option = dialog?.options.find(entry => entry.componentId === action.guard?.componentId);
            // The seeded exit has one narration page after the confirmed Yes.
            if (scenario === 'R02' && state && exitChoices === 1 && /^click here to continue$/i.test(option?.text ?? '')) {
                freeze('after-final-continue', state.tick);
            }
            if (/^yes\.?$/i.test(option?.text ?? '')) {
                exitChoices++;
                if (scenario === 'D01' && exitChoices === 1) {
                    const rejected = await send.call(this, { ...action, guard: { ...action.guard, pageId: 'expired-landing-page' } });
                    observe('stale-choice', { reason: rejected.reason, success: rejected.success, before: auditFrame(state) });
                    return rejected;
                }
                if (scenario === 'A01' && exitChoices <= 2) {
                    const effect = exitChoices === 1 ? 'choice-acknowledged-without-effect' : 'choice-rejected';
                    observe(effect, { before: auditFrame(state), pageId: action.guard.pageId });
                    return { success: exitChoices === 1, reason: exitChoices === 2 ? 'client_rejected' : undefined, message: effect };
                }
            }
        }
        return send.call(this, action);
    };
}
