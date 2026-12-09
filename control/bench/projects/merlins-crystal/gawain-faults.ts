import { BotSDK } from '../../../../sdk';
import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import type { ActionResult, BotAction, BotWorldState } from '../../../../sdk/types';
import { observedHandoff, pairHandoff } from './pair-observation';

const scenario = process.env.RS_MERLINS_GAWAIN_FAULT;
const inquiry = 'Do you know how Merlin got trapped?';
const thanks = 'Thank you for the information.';
const continueText = 'Click here to continue';

function narration(state: BotWorldState) {
    return [state.dialog.text, ...(state.dialog.allComponents ?? []).map(component => component.text)].join(' ');
}

function record(effect: string, details: object) {
    auditEvent('check', 'merlins-crystal-gawain-stimulus', { scenario, effect, ...details });
}

function beforeAcceptance() {
    return pairHandoff === 'start' && !observedHandoff;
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
    let firstWalk = true;
    let lookupCount = 0;
    let inquiryCount = 0;
    let withholdCommit = true;
    let heldOffer = false;
    let heldCommit = false;
    let hold: { phase: string; tick: number; until: number; frames: number } | undefined;

    if (scenario === 'T01') {
        BotSDK.prototype.getNearbyNpcs = function () {
            const npcs = nearby.call(this);
            if (beforeAcceptance()) return npcs;
            const gawain = npcs.find(npc => npc.id === 240);
            if (gawain && ++lookupCount <= 2) {
                record(lookupCount === 1 ? 'gawain-hidden' : 'gawain-restored',
                    { npcId: gawain.id, npcIndex: gawain.index, before: auditFrame(this.getState()) });
                if (lookupCount === 1) return npcs.filter(npc => npc !== gawain);
            }
            return npcs;
        };
    }
    if (scenario === 'D01' || scenario === 'R02') {
        hooks.handleMessage = function (data) {
            if (beforeAcceptance()) return receive.call(this, data);
            const message = JSON.parse(data) as { type: string; state?: BotWorldState };
            const state = message.state;
            if (message.type !== 'sdk_state' || !state) return receive.call(this, data);
            const offer = state.dialog.isOpen && state.dialog.options.some(option => option.text === inquiry);
            const committed = state.questJournal?.[7368] === 'in-progress' &&
                state.dialog.isOpen && state.dialog.options.some(option => option.text === thanks);
            let phase: string | undefined;
            if (!heldOffer && offer) {
                heldOffer = true;
                phase = 'first-gawain-inquiry';
            } else if (scenario === 'R02' && !heldCommit && committed) {
                heldCommit = true;
                phase = 'first-gawain-follow-up';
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
        if (beforeAcceptance()) return send.call(this, action);
        const state = this.getState();
        if (hold && (action.type === 'walkTo' || action.type === 'talkToNpc' || action.type === 'clickDialogOption' ||
            action.type === 'clickComponent' || action.type === 'closeModal')) {
            record('action-while-frozen', { phase: hold.phase, action: action.type, before: auditFrame(state) });
            throw new Error('A Gawain action started from a held state frame.');
        }
        if ((scenario === 'N01' || scenario === 'N02') && action.type === 'walkTo' && firstWalk) {
            firstWalk = false;
            const acknowledged = scenario === 'N02';
            record(acknowledged ? 'walk-acknowledged-without-effect' : 'walk-rejected',
                { before: auditFrame(state), requestedTile: [action.x, action.z] });
            return { success: acknowledged, reason: acknowledged ? undefined : 'client_rejected',
                message: 'Fixture intercepted the first approach walk' };
        }
        if (action.type === 'clickDialogOption' && action.guard && state?.dialog.isOpen) {
            const option = state.dialog.options.find(option => option.componentId === action.guard?.componentId);
            if (option?.text === inquiry) {
                inquiryCount++;
                if (scenario === 'D01' && inquiryCount === 1) {
                    const rejected = await send.call(this, { ...action, guard: { ...action.guard, pageId: 'fixture-expired-gawain-choice' } });
                    record('stale-inquiry-choice', { reason: rejected.reason, before: auditFrame(state), pageId: state.dialog.pageId });
                    return rejected;
                }
                if (scenario === 'A01' && inquiryCount <= 2) {
                    const acknowledged = inquiryCount === 1;
                    record(acknowledged ? 'inquiry-acknowledged-without-effect' : 'inquiry-rejected',
                        { before: auditFrame(state), pageId: state.dialog.pageId, journal: state.questJournal?.[7368] });
                    return { success: acknowledged, reason: acknowledged ? undefined : 'client_rejected',
                        message: 'Fixture intercepted Gawain’s inquiry option' };
                }
            }
            if (scenario === 'R01' && withholdCommit && option?.text === continueText && /led by Sir Mordred/i.test(narration(state))) {
                withholdCommit = false;
                const sent = await send.call(this, action);
                if (!sent.success) throw new Error(sent.message);
                const accepted = await this.waitForCondition(next => next.questJournal?.[7368] === 'in-progress' &&
                    next.dialog.isOpen && next.dialog.options.some(option => option.text === thanks), 6_000);
                record('follow-up-before-acknowledgment', { before: auditFrame(state), accepted: auditFrame(accepted),
                    offered: accepted.dialog.options.map(option => option.text), text: narration(accepted) });
                return { success: false, reason: 'timeout', message: 'Fixture withheld the Continue after Gawain’s follow-up menu opened' };
            }
        }
        return send.call(this, action);
    };
}
