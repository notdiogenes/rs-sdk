import { BotSDK } from '../../../../sdk';
import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import type { ActionResult, BotAction, BotWorldState } from '../../../../sdk/types';
import { observedHandoff, pairHandoff } from './pair-observation';

const scenario = process.env.RS_MERLINS_LANCELOT_FAULT;
const missFirstTalk = process.env.RS_MERLINS_LANCELOT_MISS_FIRST_TALK === '1';
const inquiry = "Any ideas on how to get into Morgan Le Faye's stronghold?";
const seaEntrance = /there are two ways in that I know of/i;
const continueText = 'Click here to continue';

function narration(state: BotWorldState) {
    return [state.dialog.text, ...(state.dialog.allComponents ?? []).map(component => component.text)].join(' ');
}

function record(effect: string, details: object) {
    auditEvent('check', 'merlins-crystal-lancelot-stimulus', { scenario, effect, ...details });
}

function beforeGawainHandoff() {
    return pairHandoff === 'gawain' && !observedHandoff;
}

type Hooks = {
    sendAction(this: BotSDK, action: BotAction): Promise<ActionResult>;
    handleMessage(this: BotSDK, data: string): void;
};

if (scenario) {
    const hooks = BotSDK.prototype as unknown as Hooks;
    const send = hooks.sendAction;
    const receive = hooks.handleMessage;
    const nearby = BotSDK.prototype.getNearbyNpcs;
    let firstClimb = true;
    let firstTalk = missFirstTalk;
    let lookupCount = 0;
    let inquiryCount = 0;
    let withholdCommit = true;
    let heldOffer = false;
    let heldCommit = false;
    let hold: { phase: string; tick: number; until: number; frames: number } | undefined;

    if (scenario === 'T01' && !missFirstTalk) {
        BotSDK.prototype.getNearbyNpcs = function () {
            const npcs = nearby.call(this);
            if (beforeGawainHandoff()) return npcs;
            const lancelot = npcs.find(npc => npc.id === 239);
            if (lancelot && ++lookupCount <= 2) {
                record(lookupCount === 1 ? 'lancelot-hidden' : 'lancelot-restored',
                    { npcId: lancelot.id, npcIndex: lancelot.index, before: auditFrame(this.getState()) });
                if (lookupCount === 1) return npcs.filter(npc => npc !== lancelot);
            }
            return npcs;
        };
    }
    if (scenario === 'D01' || scenario === 'R02') {
        hooks.handleMessage = function (data) {
            if (beforeGawainHandoff()) return receive.call(this, data);
            const message = JSON.parse(data) as { type: string; state?: BotWorldState };
            const state = message.state;
            if (message.type !== 'sdk_state' || !state) return receive.call(this, data);
            const offer = state.dialog.isOpen && state.dialog.options.some(option => option.text === inquiry);
            const committed = state.questJournal?.[7368] === 'in-progress' &&
                state.dialog.isOpen && seaEntrance.test(narration(state));
            let phase: string | undefined;
            if (!heldOffer && offer) {
                heldOffer = true;
                phase = 'first-lancelot-inquiry';
            } else if (scenario === 'R02' && !heldCommit && committed) {
                heldCommit = true;
                phase = 'first-sea-entrance-page';
            }
            if (phase) hold = { phase, tick: this.getState()?.tick ?? state.tick,
                until: performance.now() + 1_400, frames: 0 };
            if (hold) {
                if (performance.now() < hold.until) {
                    if (state.tick > hold.tick) hold.frames++;
                    return;
                }
                record('state-released', { phase: hold.phase, fromTick: hold.tick, toTick: state.tick,
                    heldFrames: hold.frames, state: auditFrame(state), journal: state.questJournal?.[7368] });
                hold = undefined;
            }
            return receive.call(this, data);
        };
    }

    hooks.sendAction = async function (action) {
        if (beforeGawainHandoff()) return send.call(this, action);
        const state = this.getState();
        if (hold && (action.type === 'walkTo' || action.type === 'interactLoc' || action.type === 'talkToNpc' || action.type === 'clickDialogOption' ||
            action.type === 'clickComponent' || action.type === 'closeModal')) {
            record('action-while-frozen', { phase: hold.phase, action: action.type, before: auditFrame(state) });
            throw new Error('A Lancelot action started from a held state frame.');
        }
        if (firstTalk && action.type === 'talkToNpc' && state?.nearbyNpcs.some(npc => npc.id === 239 && npc.index === action.npcIndex)) {
            firstTalk = false;
            record('talk-acknowledged-without-dialogue', { npcId: 239, npcIndex: action.npcIndex, before: auditFrame(state) });
            return { success: true, message: 'Fixture acknowledged the first Talk-to without opening dialogue' };
        }
        if ((scenario === 'N01' || scenario === 'N02') && action.type === 'interactLoc' &&
            action.locId === 1725 && action.x === 2750 && action.z === 3510 && state?.player?.level === 0 && firstClimb) {
            firstClimb = false;
            const acknowledged = scenario === 'N02';
            record(acknowledged ? 'climb-acknowledged-without-effect' : 'climb-rejected',
                { before: auditFrame(state), locId: action.locId, stair: [action.x, action.z] });
            return { success: acknowledged, reason: acknowledged ? undefined : 'client_rejected',
                message: 'Fixture intercepted the first staircase operation' };
        }
        if (action.type === 'clickDialogOption' && action.guard && state?.dialog.isOpen) {
            const option = state.dialog.options.find(option => option.componentId === action.guard?.componentId);
            if (option?.text === inquiry) {
                inquiryCount++;
                if (scenario === 'D01' && inquiryCount === 1) {
                    const rejected = await send.call(this, { ...action, guard: { ...action.guard, pageId: 'fixture-expired-lancelot-choice' } });
                    record('stale-inquiry-choice', { reason: rejected.reason, before: auditFrame(state), pageId: state.dialog.pageId });
                    return rejected;
                }
                if (scenario === 'A01' && inquiryCount <= 2) {
                    const acknowledged = inquiryCount === 1;
                    record(acknowledged ? 'inquiry-acknowledged-without-effect' : 'inquiry-rejected',
                        { before: auditFrame(state), pageId: state.dialog.pageId, journal: state.questJournal?.[7368] });
                    return { success: acknowledged, reason: acknowledged ? undefined : 'client_rejected',
                        message: 'Fixture intercepted Lancelot’s inquiry option' };
                }
            }
            if (scenario === 'R01' && withholdCommit && option?.text === continueText && /big rock sticking out into the sea/i.test(narration(state))) {
                withholdCommit = false;
                const sent = await send.call(this, action);
                if (!sent.success) throw new Error(sent.message);
                const accepted = await this.waitForCondition(next => next.questJournal?.[7368] === 'in-progress' &&
                    next.dialog.isOpen && seaEntrance.test(narration(next)), 6_000);
                record('sea-entrance-before-acknowledgment', { before: auditFrame(state), accepted: auditFrame(accepted),
                    text: narration(accepted) });
                return { success: false, reason: 'timeout', message: 'Fixture withheld the Continue after Lancelot’s sea-entrance page opened' };
            }
        }
        return send.call(this, action);
    };
}
