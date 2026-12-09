import { BotSDK } from '../../../../sdk';
import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import type { ActionResult, BotAction, BotWorldState } from '../../../../sdk/types';

const scenario = process.env.RS_MERLINS_ALTAR_FAULT;
const altar = [61, 3239, 3608, 0] as const;
const approach = [3239, 3607] as const;
const text = (state: BotWorldState | null | undefined) =>
    [state?.dialog.text, ...(state?.dialog.allComponents?.map(component => component.text) ?? [])]
        .join(' ').replace(/\s+/g, ' ');
const inscription = (state: BotWorldState | null | undefined) =>
    !!state?.dialog.isOpen && !state.dialog.isWaiting && /snarthon candtrick termanto/i.test(text(state));
const observe = (effect: string, proof: object) =>
    auditEvent('check', 'merlins-crystal-altar-stimulus', { scenario, effect, ...proof });

type Hooks = {
    handleMessage(this: BotSDK, data: string): void;
    sendAction(this: BotSDK, action: BotAction): Promise<ActionResult>;
};

if (scenario === 'T01') {
    const scan = BotSDK.prototype.scanNearbyLocs;
    let scans = 0;
    BotSDK.prototype.scanNearbyLocs = async function (radius) {
        const locs = await scan.call(this, radius);
        const isAltar = (loc: typeof locs[number]) =>
            loc.id === altar[0] && loc.x === altar[1] && loc.z === altar[2] && loc.level === altar[3];
        if (!locs.some(isAltar)) return locs;
        if (++scans === 1) {
            observe('altar-hidden', { target: altar, state: auditFrame(this.getState()) });
            return locs.filter(loc => !isAltar(loc));
        }
        if (scans === 2) observe('altar-restored', { target: altar, state: auditFrame(this.getState()) });
        return locs;
    };
}

if (scenario) {
    const hooks = BotSDK.prototype as unknown as Hooks;
    const send = hooks.sendAction;
    let walked = false;
    let checks = 0;
    let stale = false;
    let heldInscription = false;
    let heldJournal = false;
    let hold: { phase: string; fromTick: number; until: number; frames: number } | undefined;

    if (scenario === 'R02') {
        const receive = hooks.handleMessage;
        hooks.handleMessage = function (data) {
            const message = JSON.parse(data) as { type: string; state?: BotWorldState };
            const state = message.state;
            if (message.type === 'sdk_state' && state) {
                let phase: string | undefined;
                if (!heldInscription && inscription(state)) {
                    heldInscription = true;
                    phase = 'inscription';
                } else if (!heldJournal && /magic words from the Chaos Altar memorised/i.test(state.openQuestJournal?.text ?? '')) {
                    heldJournal = true;
                    phase = 'learned-journal';
                }
                if (phase) hold = { phase, fromTick: this.getState()?.tick ?? state.tick,
                    until: performance.now() + 1_400, frames: 0 };
                if (hold) {
                    if (performance.now() < hold.until) {
                        if (state.tick > hold.fromTick) hold.frames++;
                        return;
                    }
                    observe('state-released', { phase: hold.phase, fromTick: hold.fromTick, toTick: state.tick,
                        heldFrames: hold.frames, state: auditFrame(state),
                        inscription: inscription(state), journalMemorised: /magic words from the Chaos Altar memorised/i.test(
                            state.openQuestJournal?.text ?? '') });
                    hold = undefined;
                }
            }
            receive.call(this, data);
        };
    }

    hooks.sendAction = async function (action) {
        if (hold && (action.type === 'interactLoc' || action.type === 'clickDialogOption' ||
            action.type === 'walkTo' || action.type === 'closeModal' || action.type === 'clickComponent')) {
            observe('action-while-held', { phase: hold.phase, action: action.type });
            throw new Error('The controller dispatched an altar action while observations were held.');
        }
        const state = this.getState();
        if ((scenario === 'N01' || scenario === 'N02') && !walked && action.type === 'walkTo' &&
            action.x === approach[0] && action.z === approach[1]) {
            walked = true;
            const accepted = scenario === 'N02';
            observe(accepted ? 'walk-acknowledged-without-effect' : 'walk-rejected',
                { destination: approach, before: auditFrame(state) });
            return { success: accepted, reason: accepted ? undefined : 'client_rejected',
                message: 'Fixture intercepted the primary altar approach' };
        }
        if (action.type === 'interactLoc' && action.locId === altar[0] && action.x === altar[1] &&
            action.z === altar[2] && action.optionIndex === 2) {
            checks++;
            if (scenario === 'A01' && checks <= 2) {
                const accepted = checks === 1;
                observe(accepted ? 'check-acknowledged-without-effect' : 'check-rejected',
                    { target: altar, before: auditFrame(state) });
                return { success: accepted, reason: accepted ? undefined : 'client_rejected',
                    message: 'Fixture intercepted altar Check' };
            }
            if (scenario === 'R01' && checks === 1) {
                const actual = await send.call(this, action);
                if (!actual.success) return actual;
                const shown = await this.waitForCondition(inscription, 5_000);
                observe('inscription-before-acknowledgment', { target: altar, before: auditFrame(state),
                    observed: auditFrame(shown), text: text(shown), reason: 'timeout' });
                return { success: false, reason: 'timeout', message: 'Fixture withheld the result after the inscription opened' };
            }
        }
        if (scenario === 'D01' && !stale && action.type === 'clickDialogOption' && action.guard && inscription(state)) {
            stale = true;
            const result = await send.call(this, { ...action, guard: { ...action.guard, pageId: 'expired-altar-inscription' } });
            observe('stale-inscription-continue', { before: auditFrame(state), success: result.success, reason: result.reason });
            return result;
        }
        return send.call(this, action);
    };
}
