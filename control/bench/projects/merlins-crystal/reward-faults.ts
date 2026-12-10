import { BotSDK } from '../../../../sdk';
import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import type { ActionResult, BotAction, BotWorldState } from '../../../../sdk/types';
import { observedHandoff, pairHandoff } from './pair-observation';

const scenario = process.env.RS_MERLINS_REWARD_FAULT;
const firstPage = /have freed Merlin from his crystal/i;
const lastPage = /I dub thee a Knight Of The Round Table/i;

function pageText(state: BotWorldState) {
    return [state.dialog.text, ...(state.dialog.allComponents ?? []).map(component => component.text)].join(' ');
}

function record(effect: string, details: object) {
    auditEvent('check', 'merlins-crystal-reward-stimulus', { scenario, effect, ...details });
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
    let climbs = 0;
    let talks = 0;
    let hiddenIndex: number | undefined;
    let restoredArthur = false;
    let heldBefore = false;
    let heldPage = false;
    let alteredContinue = false;
    let hold: { phase: string; tick: number; until: number; frames: number } | undefined;

    function startHold(phase: string, tick: number) {
        hold = { phase, tick, until: performance.now() + 1_400, frames: 0 };
    }

    if (scenario === 'T01' || scenario === 'R02') {
        BotSDK.prototype.getNearbyNpcs = function () {
            if (pairHandoff === 'free-merlin' && !observedHandoff) return nearby.call(this);
            const npcs = nearby.call(this);
            const arthur = npcs.find(npc => npc.id === 251);
            const state = this.getState();
            if (!arthur || !state) return npcs;
            if (scenario === 'T01' && hiddenIndex === undefined) {
                hiddenIndex = arthur.index;
                record('arthur-hidden', { npcId: arthur.id, npcIndex: arthur.index, before: auditFrame(state) });
                return npcs.filter(npc => npc !== arthur);
            }
            if (scenario === 'T01' && !restoredArthur) {
                restoredArthur = true;
                record('arthur-restored', { npcId: arthur.id, npcIndex: arthur.index, before: auditFrame(state) });
            }
            if (scenario === 'R02' && !heldBefore) {
                heldBefore = true;
                startHold('before-arthur-talk', state.tick);
            }
            return npcs;
        };
    }
    if (scenario === 'D01' || scenario === 'R02') {
        hooks.handleMessage = function (data) {
            const message = JSON.parse(data) as { type: string; state?: BotWorldState };
            const state = message.state;
            if (message.type !== 'sdk_state' || !state) return receive.call(this, data);
            const delayedGreeting = scenario === 'D01' && state.dialog.isOpen && firstPage.test(pageText(state));
            const delayedScroll = scenario === 'R02' && state.modalInterface === 297 && state.questJournal?.[7368] === 'complete';
            if (!heldPage && (delayedGreeting || delayedScroll)) {
                heldPage = true;
                startHold(delayedScroll ? 'first-reward-scroll' : 'first-arthur-page', this.getState()?.tick ?? state.tick);
            }
            if (hold) {
                if (performance.now() < hold.until) {
                    if (state.tick > hold.tick) hold.frames++;
                    return;
                }
                record('state-released', { phase: hold.phase, fromTick: hold.tick, toTick: state.tick,
                    heldFrames: hold.frames, state: auditFrame(state), text: pageText(state) });
                hold = undefined;
            }
            return receive.call(this, data);
        };
    }

    hooks.sendAction = async function (action) {
        const state = this.getState();
        if (hold && (action.type === 'walkTo' || action.type === 'interactLoc' || action.type === 'talkToNpc' ||
            action.type === 'clickDialogOption' || action.type === 'closeModal')) {
            record('action-while-frozen', { phase: hold.phase, action: action.type, before: auditFrame(state) });
            throw new Error('A reward action started from a held state frame.');
        }
        if ((scenario === 'N01' || scenario === 'N02') && action.type === 'interactLoc' &&
            action.locId === 1746 && action.x === 2769 && action.z === 3493 &&
            state?.player?.level === 1 && ++climbs === 1) {
            const accepted = scenario === 'N02';
            record(accepted ? 'descent-acknowledged-without-effect' : 'descent-rejected',
                { locId: action.locId, before: auditFrame(state) });
            return { success: accepted, reason: accepted ? undefined : 'client_rejected', message: 'Fixture intercepted the descent' };
        }
        if (scenario === 'A01' && action.type === 'talkToNpc' &&
            state?.nearbyNpcs.some(npc => npc.id === 251 && npc.index === action.npcIndex) && ++talks <= 2) {
            const accepted = talks === 1;
            record(accepted ? 'talk-acknowledged-without-effect' : 'talk-rejected',
                { npcIndex: action.npcIndex, before: auditFrame(state) });
            return { success: accepted, reason: accepted ? undefined : 'client_rejected', message: 'Fixture intercepted Arthur’s Talk-to' };
        }
        if (!alteredContinue && action.type === 'clickDialogOption' && action.guard && state?.dialog.isOpen) {
            if (scenario === 'D01' && firstPage.test(pageText(state))) {
                alteredContinue = true;
                const rejected = await send.call(this, { ...action, guard: { ...action.guard, pageId: 'fixture-expired-arthur-page' } });
                record('stale-arthur-continue', { reason: rejected.reason, pageId: state.dialog.pageId, state: auditFrame(state) });
                return rejected;
            }
            if (scenario === 'R01' && lastPage.test(pageText(state))) {
                alteredContinue = true;
                const sent = await send.call(this, action);
                if (!sent.success) throw new Error(sent.message);
                const earned = await this.waitForCondition(next => next.questJournal?.[7368] === 'complete' &&
                    next.questPoints === (state.questPoints ?? 0) + 6 && next.modalInterface === 297, 7_000);
                record('reward-before-acknowledgment', { before: auditFrame(state), earned: auditFrame(earned),
                    grail: earned.questJournal?.[7364], text: pageText(state) });
                return { success: false, reason: 'timeout', message: 'Fixture withheld Arthur’s final Continue result' };
            }
        }
        return send.call(this, action);
    };
}
