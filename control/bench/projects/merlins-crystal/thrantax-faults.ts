import { BotSDK } from '../../../../sdk';
import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import type { ActionResult, BotAction, BotWorldState } from '../../../../sdk/types';

const scenario = process.env.RS_MERLINS_THRANTAX_FAULT;
const fixtureOrder = process.env.RS_MERLINS_THRANTAX_ORDER;
const correct = 'Snarthon Candtrick Termanto';
const wrong = 'Snarthtrick Candanto Termon';
const other = 'Snarthanto Candon Termtrick';
const orders: Record<string, string[]> = {
    first: [correct, wrong, other], second: [wrong, correct, other], third: [other, wrong, correct],
};
const proceed = /^click here to continue$/i;
const ritualComplete = /the deed is done/i;

function text(state: BotWorldState | null | undefined) {
    const page = state?.dialog;
    return [page?.text, ...(page?.allComponents ?? []).map(component => component.text)].join(' ');
}

function atTile(state: BotWorldState | null | undefined, x: number, z: number) {
    return state?.player?.level === 0 && state.player.worldX === x && state.player.worldZ === z;
}

function observe(effect: string, details: object) {
    auditEvent('check', 'merlins-crystal-thrantax-stimulus', { scenario, effect, ...details });
}

type SDKHooks = {
    sendAction(this: BotSDK, action: BotAction): Promise<ActionResult>;
    handleMessage(this: BotSDK, data: string): void;
};

if (scenario) {
    const hooks = BotSDK.prototype as unknown as SDKHooks;
    const send = hooks.sendAction;
    let drops = 0;
    let choices = 0;
    let heldBefore = false;
    let heldAfter = false;
    let withheldNpc = false;
    let sawWish = false;
    let withheldResult = false;
    let frozen: { phase: string; tick: number; until: number; count: number } | undefined;

    function hold(phase: string, tick: number) {
        frozen = { phase, tick, until: performance.now() + 1_400, count: 0 };
    }

    if (scenario === 'T01' || scenario === 'D01' || scenario === 'R02') {
        const receive = hooks.handleMessage;
        hooks.handleMessage = function (data) {
            const message = JSON.parse(data) as { type: string; state?: BotWorldState };
            const view = message.state;
            if (message.type !== 'sdk_state' || !view) return receive.call(this, data);
            if (scenario === 'T01' && view.nearbyNpcs.some(npc => npc.id === 238)) {
                if (!withheldNpc) {
                    withheldNpc = true;
                    observe('spirit-hidden', { before: auditFrame(view), npcId: 238 });
                }
                view.nearbyNpcs = view.nearbyNpcs.filter(npc => npc.id !== 238);
            }
            const menu = view.dialog.options.some(o => o.text === correct);
            if (scenario === 'D01' && menu && fixtureOrder) {
                const permutation = orders[fixtureOrder];
                if (!permutation) throw new Error('Missing ritual menu order');
                // Present a RuneScript-supported permutation while retaining each real guard/component identity.
                view.dialog.options.sort((a, b) => permutation.indexOf(a.text) - permutation.indexOf(b.text));
                if (!heldBefore) {
                    heldBefore = true;
                    hold('first-choice-frame', this.getState()?.tick ?? view.tick);
                }
            }
            if (scenario === 'R02' && !heldAfter && atTile(view, 2778, 3515)) {
                heldAfter = true;
                hold('first-forced-step-frame', this.getState()?.tick ?? view.tick);
            }
            if (frozen) {
                if (performance.now() < frozen.until) {
                    if (view.tick > frozen.tick) frozen.count++;
                    return;
                }
                observe('state-released', { phase: frozen.phase, fromTick: frozen.tick, toTick: view.tick,
                    heldFrames: frozen.count, state: auditFrame(view), offered: view.dialog.options.map(o => o.text) });
                frozen = undefined;
            }
            return receive.call(this, JSON.stringify(message));
        };
        if (scenario === 'R02') {
            const wait = BotSDK.prototype.waitForTicks;
            BotSDK.prototype.waitForTicks = function (ticks) {
                const state = this.getState();
                if (!heldBefore && state && atTile(state, 2780, 3515) && !state.dialog.isOpen && state.modalInterface === -1) {
                    heldBefore = true;
                    hold('before-bones-drop', state.tick);
                }
                return wait.call(this, ticks);
            };
        }
    }

    hooks.sendAction = async function (action) {
        if (frozen && (action.type === 'walkTo' || action.type === 'dropItem' || action.type === 'clickDialogOption')) {
            observe('action-while-frozen', { phase: frozen.phase, action: action.type });
            throw new Error('A ritual action was issued during a state hold.');
        }
        const state = this.getState();
        if (action.type === 'dropItem' && state?.inventory.some(item => item.id === 530 && item.slot === action.slot) &&
            ++drops === 1 && (scenario === 'N01' || scenario === 'N02')) {
            const acknowledged = scenario === 'N02';
            observe(acknowledged ? 'bones-acknowledged-without-effect' : 'bones-drop-rejected',
                { before: auditFrame(state), itemId: 530 });
            return { success: acknowledged, reason: acknowledged ? undefined : 'client_rejected',
                message: 'Fixture intercepted the first ritual drop' };
        }
        if (action.type === 'clickDialogOption' && action.guard) {
            const page = state?.dialog;
            const option = page?.options.find(o => o.componentId === action.guard?.componentId);
            if (option?.text === correct) {
                choices++;
                if (scenario === 'D01' && choices === 1) {
                    const stale = await send.call(this, { ...action, guard: { ...action.guard, pageId: 'expired-thrantax-menu' } });
                    observe('stale-words-choice', { before: auditFrame(state), reason: stale.reason, success: stale.success });
                    return stale;
                }
                if (scenario === 'A01' && choices <= 2) {
                    const acknowledged = choices === 1;
                    observe(acknowledged ? 'words-acknowledged-without-effect' : 'words-rejected', { before: auditFrame(state) });
                    return { success: acknowledged, reason: acknowledged ? undefined : 'client_rejected', message: 'Fixture intercepted the binding choice' };
                }
                if (scenario === 'C01' && choices === 1) {
                    const decoy = page?.options.find(o => o.text === wrong);
                    if (decoy?.componentId === undefined) throw new Error('Missing the real incorrect binding choice');
                    const chosen = await send.call(this, { ...action, optionIndex: decoy.index,
                        guard: { ...action.guard, componentId: decoy.componentId } });
                    observe('incorrect-words-forwarded', { before: auditFrame(state), requested: option.text, forwarded: decoy.text, success: chosen.success });
                    return chosen;
                }
            }
            if (/wish to free merlin/i.test(text(state))) sawWish = true;
            if (scenario === 'R01' && sawWish && !withheldResult && /graaa+/i.test(text(state)) && proceed.test(option?.text ?? '')) {
                const dispatched = await send.call(this, action);
                if (!dispatched.success) return dispatched;
                withheldResult = true;
                const completed = await this.waitForCondition(next => ritualComplete.test(text(next)), 5_000);
                observe('binding-before-acknowledgment', { before: auditFrame(state), completed: auditFrame(completed) });
                return { success: false, reason: 'timeout', message: 'Fixture withheld the result after Thrantax completed the binding' };
            }
        }
        return send.call(this, action);
    };
}
