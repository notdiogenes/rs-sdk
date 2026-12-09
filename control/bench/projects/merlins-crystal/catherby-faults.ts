import { BotSDK } from '../../../../sdk';
import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import type { ActionResult, BotAction, BotWorldState } from '../../../../sdk/types';
import { observedHandoff, pairHandoff } from './pair-observation';

const scenario = process.env.RS_MERLINS_CATHERBY_FAULT;
const paired = pairHandoff === 'board-return';

function atTile(state: BotWorldState | null | undefined, x: number, z: number) {
    return state?.player?.level === 0 && state.player.worldX === x && state.player.worldZ === z;
}

function observe(effect: string, details: object) {
    auditEvent('check', 'merlins-crystal-catherby-stimulus', { scenario, effect, ...details });
}

type SDKHooks = {
    sendAction(this: BotSDK, action: BotAction): Promise<ActionResult>;
    handleMessage(this: BotSDK, data: string): void;
};

const hooks = BotSDK.prototype as unknown as SDKHooks;
const send = hooks.sendAction;

if (scenario === 'R01') {
    let withheld = false;
    hooks.sendAction = async function (action) {
        const before = this.getState();
        const dialog = before?.dialog;
        const text = [dialog?.text, ...(dialog?.allComponents ?? []).map(component => component.text)].join(' ');
        if (!withheld && action.type === 'clickDialogOption' && action.guard &&
            atTile(before, 2778, 9839) && /you climb out of the crate/i.test(text)) {
            const dispatched = await send.call(this, action);
            if (!dispatched.success) return dispatched;
            withheld = true;
            const landed = await this.waitForCondition(state => atTile(state, 2802, 3441), 5_000);
            observe('landing-before-acknowledgment', { before: auditFrame(before), landed: auditFrame(landed) });
            return { success: false, reason: 'timeout', message: 'Fixture withheld the result after landing in Catherby' };
        }
        return send.call(this, action);
    };
}

if (scenario === 'R02') {
    let frozen: { phase: string; tick: number; until: number; dropped: number } | undefined;
    let heldInside = false;
    let heldLanding = false;
    function hold(phase: string, tick: number) {
        frozen = { phase, tick, until: performance.now() + 1_400, dropped: 0 };
    }

    const receive = hooks.handleMessage;
    hooks.handleMessage = function (data) {
        const message = JSON.parse(data) as { type: string; state?: BotWorldState };
        if (message.type === 'sdk_state' && message.state) {
            const state = message.state;
            if (!heldLanding && atTile(state, 2802, 3441)) {
                heldLanding = true;
                hold('first-catherby-frame', this.getState()?.tick ?? state.tick);
            }
            if (frozen) {
                if (performance.now() < frozen.until) {
                    if (state.tick > frozen.tick) frozen.dropped++;
                    return;
                }
                observe('state-released', { phase: frozen.phase, fromTick: frozen.tick, toTick: state.tick,
                    heldFrames: frozen.dropped, state: auditFrame(state) });
                frozen = undefined;
            }
        }
        return receive.call(this, data);
    };

    const wait = BotSDK.prototype.waitForTicks;
    BotSDK.prototype.waitForTicks = function (ticks) {
        const state = this.getState();
        if (!heldInside && state && atTile(state, 2778, 9839) &&
            (paired ? observedHandoff : !state.dialog?.isOpen && state.modalInterface === -1)) {
            heldInside = true;
            hold(paired ? 'before-voyage' : 'before-wall', state.tick);
        }
        return wait.call(this, ticks);
    };

    hooks.sendAction = async function (action) {
        if (frozen && (action.type === 'walkTo' || action.type === 'interactLoc' || action.type === 'clickDialogOption')) {
            observe('action-while-frozen', { phase: frozen.phase, action: action.type });
            throw new Error('A crate action was issued while the fixture was holding world state.');
        }
        return send.call(this, action);
    };
}
