import { BotSDK } from '../../../../sdk';
import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import type { ActionResult, BotAction, BotWorldState } from '../../../../sdk/types';
import { observedHandoff, pairHandoff } from './pair-observation';

const scenario = process.env.RS_MERLINS_GIVE_BREAD_FAULT;
const bread = 2309;
const sword = 35;
const door = [59, 3016, 3246, 0] as const;
const affirmative = /^(?:yes certainly\.|yes, here you go\.)$/i;
const finalPage = /here is excalibur, guard it well/i;
const count = (state: BotWorldState | null | undefined, id: number) =>
    state?.inventory.reduce((total, item) => total + (item.id === id ? item.count : 0), 0) ?? 0;
const items = (state: BotWorldState | null | undefined) => ({ bread: count(state, bread), swords: count(state, sword) });
const pageText = (state: BotWorldState | null | undefined) =>
    [state?.dialog.text, ...(state?.dialog.allComponents?.map(component => component.text) ?? [])]
        .join(' ').replace(/\s+/g, ' ');
const observe = (effect: string, proof: object) =>
    auditEvent('check', 'merlins-crystal-bread-stimulus', { scenario, effect, ...proof });

type Hooks = {
    handleMessage(this: BotSDK, data: string): void;
    sendAction(this: BotSDK, action: BotAction): Promise<ActionResult>;
};

if (scenario === 'T01') {
    const scan = BotSDK.prototype.scanNearbyLocs;
    let scans = 0;
    BotSDK.prototype.scanNearbyLocs = async function (radius) {
        const locs = await scan.call(this, radius);
        if (pairHandoff === 'climb-jeweller' && !observedHandoff) return locs;
        const isDoor = (loc: typeof locs[number]) =>
            loc.id === door[0] && loc.x === door[1] && loc.z === door[2] && loc.level === door[3];
        if (!locs.some(isDoor)) return locs;
        scans++;
        if (scans === 1) {
            observe('jeweller-door-hidden', { target: door, state: auditFrame(this.getState()) });
            return locs.filter(loc => !isDoor(loc));
        }
        if (scans === 2) observe('jeweller-door-restored', { target: door, state: auditFrame(this.getState()) });
        return locs;
    };
}

if (scenario) {
    const hooks = BotSDK.prototype as unknown as Hooks;
    const send = hooks.sendAction;
    let interceptedMovement = false;
    let offers = 0;
    let lostResult = false;
    let heldOffer = false;
    let heldSword = false;
    let hold: { phase: string; fromTick: number; until: number; frames: number } | undefined;

    if (scenario === 'R02') {
        const receive = hooks.handleMessage;
        hooks.handleMessage = function (data) {
            const message = JSON.parse(data) as { type: string; state?: BotWorldState };
            const state = message.state;
            if (message.type === 'sdk_state' && state) {
                let phase: string | undefined;
                if (!heldOffer && state.dialog.isOpen && !state.dialog.isWaiting &&
                    state.dialog.options.some(option => affirmative.test(option.text))) {
                    heldOffer = true;
                    phase = 'first-offer-frame';
                } else if (!heldSword && count(state, sword) === 1) {
                    heldSword = true;
                    phase = 'first-sword-frame';
                }
                if (phase) hold = { phase, fromTick: this.getState()?.tick ?? state.tick,
                    until: performance.now() + 1_400, frames: 0 };
                if (hold) {
                    if (performance.now() < hold.until) {
                        if (state.tick > hold.fromTick) hold.frames++;
                        return;
                    }
                    observe('state-released', { phase: hold.phase, fromTick: hold.fromTick, toTick: state.tick,
                        heldFrames: hold.frames, pageId: state.dialog.pageId, state: auditFrame(state), ...items(state) });
                    hold = undefined;
                }
            }
            return receive.call(this, data);
        };
    }

    hooks.sendAction = async function (action) {
        if (hold && (action.type === 'clickDialogOption' || action.type === 'interactLoc' ||
            action.type === 'talkToNpc' || action.type === 'walkTo' || action.type === 'closeModal')) {
            observe('action-while-held', { phase: hold.phase, action: action.type });
            throw new Error('The controller dispatched a bread exchange action while the state was held.');
        }
        const state = this.getState();
        if (scenario === 'N01' && !interceptedMovement && action.type === 'interactLoc' &&
            action.locId === 1746 && action.x === 3013 && action.z === 3244 && state?.player?.level === 1) {
            interceptedMovement = true;
            observe('descent-rejected', { target: [action.locId, action.x, action.z, action.optionIndex], before: auditFrame(state) });
            return { success: false, reason: 'client_rejected', message: 'Fixture held the first Climb-down on the jeweller ladder' };
        }
        if (scenario === 'N02' && !interceptedMovement && action.type === 'walkTo' && action.x === 3017 && action.z === 3246) {
            interceptedMovement = true;
            observe('walk-acknowledged-without-effect', { destination: [action.x, action.z], before: auditFrame(state) });
            return { success: true, message: 'Fixture acknowledged the first walk without sending it to the game' };
        }
        if (action.type === 'clickDialogOption' && action.guard) {
            const option = state?.dialog.options.find(entry => entry.componentId === action.guard?.componentId);
            if (affirmative.test(option?.text ?? '')) {
                offers++;
                if (scenario === 'D01' && offers === 1) {
                    const stale = await send.call(this, { ...action, guard: { ...action.guard, pageId: 'expired-bread-offer' } });
                    observe('stale-bread-offer', { before: auditFrame(state), option: option?.text,
                        success: stale.success, reason: stale.reason });
                    return stale;
                }
                if (scenario === 'A01' && offers <= 2) {
                    const accepted = offers === 1;
                    observe(accepted ? 'offer-acknowledged-without-effect' : 'offer-rejected',
                        { before: auditFrame(state), pageId: action.guard.pageId, option: option?.text, ...items(state) });
                    return { success: accepted, reason: accepted ? undefined : 'client_rejected',
                        message: 'Fixture intercepted the bread offer' };
                }
            }
            if (scenario === 'R01' && !lostResult && /^click here to continue$/i.test(option?.text ?? '') && finalPage.test(pageText(state))) {
                lostResult = true;
                const actual = await send.call(this, action);
                if (!actual.success) return actual;
                const committed = await this.waitForCondition(next => count(next, sword) === 1 && !next.dialog.isOpen, 5_000);
                observe('reward-committed-before-acknowledgment', { before: auditFrame(state), committed: auditFrame(committed),
                    ...items(committed), reason: 'timeout' });
                return { success: false, reason: 'timeout', message: 'Fixture withheld the final Continue result after the sword award' };
            }
        }
        return send.call(this, action);
    };
}
