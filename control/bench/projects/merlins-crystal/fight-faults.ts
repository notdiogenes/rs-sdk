import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import { BotSDK } from '../../../../sdk';
import type { ActionResult, BotAction, BotWorldState } from '../../../../sdk/types';
import { observedHandoff, pairHandoff } from './pair-observation';

const scenario = process.env.RS_MERLINS_FIGHT_FAULT;
const mordredId = 247;
const morganId = 248;
const askMorgan = /^tell me how to untrap Merlin and I might\.?$/i;
const decline = /^ok then\.?$/i;

function observe(effect: string, details: object) {
    auditEvent('check', 'merlins-crystal-fight-stimulus', { scenario, effect, ...details });
}

type SDKHooks = {
    sendAction(this: BotSDK, action: BotAction): Promise<ActionResult>;
    handleMessage(this: BotSDK, data: string): void;
};

if (scenario) {
    const hooks = BotSDK.prototype as unknown as SDKHooks;
    const send = hooks.sendAction;
    const receive = hooks.handleMessage;
    const wait = BotSDK.prototype.waitForTicks;
    let attackAttempts = 0;
    let beforeFight = true;
    let hideUntil = 0;
    let targetHidden = false;
    let heldMorgan = false;
    let deferred: { phase: string; until: number; tick: number; dropped: number } | undefined;
    let askedMorgan = false;
    let choiceReplaced = false;

    function hold(phase: string, tick: number) {
        deferred = { phase, tick, until: performance.now() + 1_600, dropped: 0 };
    }

    if (scenario === 'T01' || scenario === 'R02') {
        BotSDK.prototype.waitForTicks = function (ticks) {
            const state = this.getState();
            if (beforeFight && (pairHandoff !== 'reach-mordred' || observedHandoff) &&
                state?.player?.level === 2 && !state.dialog?.isOpen && !state.interface?.isOpen) {
                beforeFight = false;
                if (scenario === 'T01') hideUntil = performance.now() + 2_000;
                else hold('before-fight', state.tick);
            }
            return wait.call(this, ticks);
        };
    }

    if (['T01', 'D01', 'R02'].includes(scenario)) {
        hooks.handleMessage = function (data) {
            const message = JSON.parse(data) as { type: string; state?: BotWorldState };
            const state = message.state;
            if (message.type !== 'sdk_state' || !state) return receive.call(this, data);
            if ((scenario === 'D01' || scenario === 'R02') && !heldMorgan && state.dialog?.isOpen &&
                state.nearbyNpcs.some(npc => npc.id === morganId)) {
                heldMorgan = true;
                hold('morgan-offer', this.getState()?.tick ?? state.tick);
            }
            if (deferred) {
                if (performance.now() < deferred.until) {
                    if (state.tick > deferred.tick) deferred.dropped++;
                    return;
                }
                observe('state-released', {
                    phase: deferred.phase, fromTick: deferred.tick, toTick: state.tick, heldFrames: deferred.dropped,
                    state: auditFrame(state), morganVisible: state.nearbyNpcs.some(npc => npc.id === morganId),
                });
                deferred = undefined;
            }
            if (hideUntil && state.nearbyNpcs.some(npc => npc.id === mordredId)) {
                if (performance.now() < hideUntil) {
                    if (!targetHidden) observe('target-hidden', { id: mordredId, state: auditFrame(state) });
                    targetHidden = true;
                    state.nearbyNpcs = state.nearbyNpcs.filter(npc => npc.id !== mordredId);
                    return receive.call(this, JSON.stringify(message));
                }
                if (targetHidden) observe('target-visible', { id: mordredId, state: auditFrame(state) });
                hideUntil = 0;
            }
            return receive.call(this, data);
        };
    }

    hooks.sendAction = async function (action) {
        if ((deferred || hideUntil) && (action.type === 'interactNpc' || action.type === 'clickDialogOption')) {
            observe('action-with-held-state', { action: action.type, phase: deferred?.phase });
            throw new Error("A fight action was issued with held fixture state.");
        }
        const state = this.getState();
        if (action.type === 'interactNpc' && action.optionIndex === 2 &&
            state?.nearbyNpcs.some(npc => npc.index === action.npcIndex && npc.id === mordredId)) {
            attackAttempts++;
            if ((scenario === 'N01' && attackAttempts === 1) || (scenario === 'A01' && attackAttempts === 2)) {
                observe('attack-rejected', { before: auditFrame(state), id: mordredId });
                return { success: false, reason: 'client_rejected', message: 'Fixture rejected the Mordred attack' };
            }
            if ((scenario === 'N02' || scenario === 'A01') && attackAttempts === 1) {
                observe('attack-acknowledged-without-effect', { before: auditFrame(state), id: mordredId });
                return { success: true, message: 'Fixture acknowledged an attack without dispatching it' };
            }
        }
        if (action.type === 'clickDialogOption' && action.guard) {
            const dialog = state?.dialog;
            const choice = dialog?.options.find(option => option.componentId === action.guard?.componentId);
            if (askMorgan.test(choice?.text ?? '')) {
                if (scenario === 'decline' && !choiceReplaced) {
                    const alternative = dialog?.options.find(option => decline.test(option.text));
                    if (alternative?.componentId === undefined) throw new Error("The spare-only choice is missing.");
                    choiceReplaced = true;
                    const result = await send.call(this, {
                        ...action, optionIndex: alternative.index, guard: { ...action.guard, componentId: alternative.componentId },
                    });
                    observe('spared-without-instructions', { used: alternative.text, requested: choice?.text, success: result.success });
                    return result;
                }
                askedMorgan = true;
            }
        }
        if (scenario === 'R01' && askedMorgan && action.type === 'clickComponent' && action.componentId === 7368) {
            const result = await send.call(this, action);
            if (!result.success) return result;
            const observed = await this.waitForCondition(s =>
                /I need to summon the spirit Thrantax at a magic symbol/i.test(
                    (s.openQuestJournal?.text ?? '').replace(/@[a-z0-9]{3}@/gi, '').replace(/\s+/g, ' ')), 5_000);
            const released = await this.waitForTicks(3);
            observe('journal-before-acknowledgment', { stage: 4, fromTick: observed.tick, toTick: released.tick });
            return result;
        }
        return send.call(this, action);
    };
}
