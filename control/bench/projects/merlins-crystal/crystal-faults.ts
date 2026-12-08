import { BotSDK } from '../../../../sdk';
import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import type { ActionResult, BotAction, BotWorldState } from '../../../../sdk/types';

const scenario = process.env.RS_MERLINS_CRYSTAL_FAULT;
const firstPage = /thank you! thank you! thank you!/i;

function pageText(state: BotWorldState) {
    return [state.dialog.text, ...(state.dialog.allComponents ?? []).map(component => component.text)].join(' ');
}

function record(effect: string, details: object) {
    auditEvent('check', 'merlins-crystal-release-stimulus', { scenario, effect, ...details });
}

type Hooks = {
    sendAction(this: BotSDK, action: BotAction): Promise<ActionResult>;
    handleMessage(this: BotSDK, data: string): void;
};

if (scenario) {
    const hooks = BotSDK.prototype as unknown as Hooks;
    const send = hooks.sendAction;
    const receive = hooks.handleMessage;
    const scan = BotSDK.prototype.scanNearbyLocs;
    let climbs = 0;
    let strikes = 0;
    let hidCrystal = false;
    let heldBefore = false;
    let heldScene = false;
    let staleContinue = false;
    let hold: { phase: string; tick: number; until: number; frames: number } | undefined;

    function startHold(phase: string, tick: number) {
        hold = { phase, tick, until: performance.now() + 1_400, frames: 0 };
    }

    if (scenario === 'T01' || scenario === 'R02') {
        BotSDK.prototype.scanNearbyLocs = async function (radius) {
            const locs = await scan.call(this, radius);
            const target = locs.find(loc => loc.id === 62 && loc.x === 2767 && loc.z === 3493 && loc.level === 2);
            const state = this.getState();
            if (!target || state?.player?.level !== 2) return locs;
            if (scenario === 'T01' && !hidCrystal) {
                hidCrystal = true;
                record('crystal-hidden', { locId: target.id, before: auditFrame(state) });
                return locs.filter(loc => loc !== target);
            }
            if (scenario === 'R02' && !heldBefore) {
                heldBefore = true;
                startHold('before-sword-use', state.tick);
            }
            return locs;
        };
    }
    if (scenario === 'D01' || scenario === 'R02') {
        hooks.handleMessage = function (data) {
            const message = JSON.parse(data) as { type: string; state?: BotWorldState };
            const state = message.state;
            if (message.type !== 'sdk_state' || !state) return receive.call(this, data);
            if (!heldScene && state.dialog.isOpen && firstPage.test(pageText(state))) {
                heldScene = true;
                startHold('first-merlin-page', this.getState()?.tick ?? state.tick);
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
        if (hold && (action.type === 'interactLoc' || action.type === 'walkTo' ||
            action.type === 'useItemOnLoc' || action.type === 'clickDialogOption')) {
            record('action-while-frozen', { phase: hold.phase, action: action.type, before: auditFrame(state) });
            throw new Error('A crystal-stage action started from a held state frame.');
        }
        if ((scenario === 'N01' || scenario === 'N02') && action.type === 'interactLoc' &&
            action.locId === 1747 && action.x === 2767 && action.z === 3491 && ++climbs === 1) {
            const accepted = scenario === 'N02';
            record(accepted ? 'climb-acknowledged-without-effect' : 'climb-rejected',
                { locId: action.locId, before: auditFrame(state) });
            return { success: accepted, reason: accepted ? undefined : 'client_rejected', message: 'Fixture intercepted the climb' };
        }
        if (action.type === 'useItemOnLoc' && action.locId === 62) {
            strikes++;
            if (scenario === 'A01' && strikes <= 2) {
                const accepted = strikes === 1;
                record(accepted ? 'sword-acknowledged-without-effect' : 'sword-rejected',
                    { locId: action.locId, itemSlot: action.itemSlot, before: auditFrame(state) });
                return { success: accepted, reason: accepted ? undefined : 'client_rejected',
                    message: 'Fixture intercepted Excalibur on the crystal' };
            }
            if (scenario === 'R01' && strikes === 1) {
                const sent = await send.call(this, action);
                if (!sent.success) throw new Error(sent.message);
                const committed = await this.waitForCondition(next => next.dialog.isOpen && firstPage.test(pageText(next)), 5_000);
                record('release-before-acknowledgment', { before: auditFrame(state), committed: auditFrame(committed),
                    text: pageText(committed), message: committed.gameMessages.find(m => /shatters under the force/i.test(m.text))?.text });
                return { success: false, reason: 'timeout', message: 'Fixture withheld the result after the shatter' };
            }
        }
        if (scenario === 'D01' && !staleContinue && action.type === 'clickDialogOption' && action.guard &&
            state?.dialog.isOpen && firstPage.test(pageText(state))) {
            staleContinue = true;
            const rejected = await send.call(this, { ...action, guard: { ...action.guard, pageId: 'fixture-expired-merlin-page' } });
            record('stale-merlin-continue', { reason: rejected.reason, pageId: state.dialog.pageId, state: auditFrame(state) });
            return rejected;
        }
        return send.call(this, action);
    };
}
