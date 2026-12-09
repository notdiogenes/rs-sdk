import { BotSDK } from '../../../../sdk';
import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import type { ActionResult, BotAction, BotWorldState } from '../../../../sdk/types';
import { observedHandoff, pairHandoff } from './pair-observation';

const scenario = process.env.RS_MERLINS_JEWELLER_FAULT;
const continueOption = /^click here to continue$/i;
const arrivingFromLake = pairHandoff === 'request-excalibur';

function atTile(state: BotWorldState | null | undefined, x: number, z: number, plane: number) {
    return state?.player?.level === plane && state.player.worldX === x && state.player.worldZ === z;
}

function observe(effect: string, details: object) {
    auditEvent('check', 'merlins-crystal-jeweller-stimulus', { scenario, effect, ...details });
}

if (scenario === 'T01') {
    const scan = BotSDK.prototype.scanNearbyLocs;
    let hidden = false;
    BotSDK.prototype.scanNearbyLocs = async function (radius) {
        const locs = await scan.call(this, radius);
        if (!hidden && atTile(this.getState(), 3014, 3244, 0) &&
            locs.some(loc => loc.id === 60 && loc.level === 0 && loc.x === 3013 && loc.z === 3244)) {
            hidden = true;
            observe('ladder-hidden', { state: auditFrame(this.getState()), ladder: [60, 3013, 3244, 0] });
            return locs.filter(loc => !(loc.id === 60 && loc.level === 0 && loc.x === 3013 && loc.z === 3244));
        }
        return locs;
    };
}

type SDKHooks = {
    sendAction(this: BotSDK, action: BotAction): Promise<ActionResult>;
    handleMessage(this: BotSDK, data: string): void;
};

if (scenario) {
    const hooks = BotSDK.prototype as unknown as SDKHooks;
    const send = hooks.sendAction;
    let climbs = 0;
    let continues = 0;
    let heldGround = false;
    let heldUpstairs = false;
    let frozen: { phase: string; tick: number; until: number; frames: number } | undefined;

    function hold(phase: string, tick: number) {
        frozen = { phase, tick, until: performance.now() + 1_400, frames: 0 };
    }

    if (scenario === 'R02') {
        const receive = hooks.handleMessage;
        hooks.handleMessage = function (data) {
            const message = JSON.parse(data) as { type: string; state?: BotWorldState };
            const state = message.state;
            if (message.type === 'sdk_state' && state) {
                if (arrivingFromLake && observedHandoff && !heldGround && atTile(state, 3014, 3244, 0) &&
                    state.modalInterface === -1 && !state.dialog.isOpen) {
                    heldGround = true;
                    hold('before-ladder', this.getState()?.tick ?? state.tick);
                } else if (!heldUpstairs && atTile(state, 3013, 3245, 1)) {
                    heldUpstairs = true;
                    hold('first-upstairs-frame', this.getState()?.tick ?? state.tick);
                }
                if (frozen) {
                    if (performance.now() < frozen.until) {
                        if (state.tick > frozen.tick) frozen.frames++;
                        return;
                    }
                    observe('state-released', { phase: frozen.phase, fromTick: frozen.tick, toTick: state.tick,
                        heldFrames: frozen.frames, state: auditFrame(state) });
                    frozen = undefined;
                }
            }
            return receive.call(this, data);
        };
        const wait = BotSDK.prototype.waitForTicks;
        BotSDK.prototype.waitForTicks = function (ticks) {
            const state = this.getState();
            if (!arrivingFromLake && !heldGround && state && atTile(state, 3014, 3244, 0) &&
                state.modalInterface === -1 && !state.dialog.isOpen) {
                heldGround = true;
                hold('before-ladder', state.tick);
            }
            return wait.call(this, ticks);
        };
    }

    hooks.sendAction = async function (action) {
        if (frozen && (action.type === 'walkTo' || action.type === 'interactLoc' || action.type === 'clickDialogOption')) {
            observe('action-while-frozen', { phase: frozen.phase, action: action.type });
            throw new Error('A jeweller stage action was issued during the state hold.');
        }
        const state = this.getState();
        if (action.type === 'interactLoc' && action.locId === 60 && ++climbs === 1) {
            const before = auditFrame(state);
            const target = [action.locId, action.x, action.z, action.optionIndex];
            if (scenario === 'N01' || scenario === 'N02') {
                const acknowledged = scenario === 'N02';
                observe(acknowledged ? 'climb-acknowledged-without-effect' : 'climb-rejected', { before, target });
                return { success: acknowledged, reason: acknowledged ? undefined : 'client_rejected',
                    message: 'Fixture intercepted the first jeweller ladder climb' };
            }
            if (scenario === 'R01') {
                const dispatched = await send.call(this, action);
                if (!dispatched.success) return dispatched;
                const upstairs = await this.waitForCondition(next => atTile(next, 3013, 3245, 1), 5_000);
                observe('upstairs-before-acknowledgment', { before, target, upstairs: auditFrame(upstairs) });
                return { success: false, reason: 'timeout', message: 'Fixture withheld the result after the upstairs landing' };
            }
        }
        if (action.type === 'clickDialogOption' && action.guard && atTile(state, 3013, 3245, 1)) {
            const option = state?.dialog.options.find(o => o.componentId === action.guard?.componentId);
            if (continueOption.test(option?.text ?? '')) {
                continues++;
                if (scenario === 'D01' && continues === 1) {
                    const rejected = await send.call(this, { ...action, guard: { ...action.guard, pageId: 'expired-jeweller-page' } });
                    observe('stale-upstairs-continue', { before: auditFrame(state), success: rejected.success, reason: rejected.reason });
                    return rejected;
                }
                if (scenario === 'A01' && continues <= 2) {
                    const acknowledged = continues === 1;
                    observe(acknowledged ? 'continue-acknowledged-without-effect' : 'continue-rejected',
                        { before: auditFrame(state), pageId: action.guard.pageId });
                    return { success: acknowledged, reason: acknowledged ? undefined : 'client_rejected',
                        message: 'Fixture intercepted the upstairs Continue' };
                }
            }
        }
        return send.call(this, action);
    };
}
