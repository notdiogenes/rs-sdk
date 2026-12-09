import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import { BotSDK } from '../../../../sdk';
import type { ActionResult, BotAction, BotWorldState } from '../../../../sdk/types';
import { observedHandoff, pairHandoff } from './pair-observation';

const scenario = process.env.RS_MERLINS_MORDRED_FAULT;
const journalCombat = process.env.RS_MERLINS_MORDRED_JOURNAL_COMBAT === '1';
const stairId = 1722;

function observe(effect: string, details: object) {
    auditEvent('check', 'merlins-crystal-mordred-stimulus', { scenario, effect, ...details });
}

if (scenario === 'T01') {
    const scan = BotSDK.prototype.scanNearbyLocs;
    let hidden = false;
    BotSDK.prototype.scanNearbyLocs = async function (radius) {
        const locations = await scan.call(this, radius);
        if (!hidden && locations.some(loc => loc.id === stairId && loc.x === 2769 && loc.z === 3404)) {
            hidden = true;
            observe('stairs-hidden', { before: auditFrame(this.getState()), stairId, tile: [2769, 3404] });
            return locations.filter(loc => loc.id !== stairId);
        }
        return locations;
    };
}

type SDKHooks = {
    sendAction(this: BotSDK, action: BotAction): Promise<ActionResult>;
    handleMessage(this: BotSDK, data: string): void;
};

if (journalCombat) {
    const click = BotSDK.prototype.sendClickComponent;
    let withheld = false;
    const knightHit = (state: BotWorldState) => state.combatEvents.findLast(event =>
        event.type === 'damage_taken' && event.sourceType === 'npc' && state.tick - event.tick <= 8 &&
        state.nearbyNpcs.some(npc => npc.index === event.sourceIndex && npc.id === 237));
    BotSDK.prototype.sendClickComponent = async function (component) {
        if (withheld || component !== 7368) return click.call(this, component);
        const attacked = await this.waitForCondition(state => state.player?.combat.inCombat === true && !!knightHit(state), 12_000);
        withheld = true;
        observe('journal-withheld-during-knight-combat', { before: auditFrame(attacked), hit: knightHit(attacked) });
        return { success: true, message: 'Fixture acknowledged the quest journal button without opening it' };
    };
}

if (!journalCombat && scenario && ['N01', 'N02', 'A01', 'R01', 'R02'].includes(scenario)) {
    const hooks = BotSDK.prototype as unknown as SDKHooks;
    const send = hooks.sendAction;
    let stairAttempts = 0;
    let frozeBeforeApproach = false;
    let frozen: { phase: string; until: number; tick: number; dropped: number } | undefined;

    function freeze(phase: string, tick: number) {
        frozen = { phase, tick, until: performance.now() + 1_400, dropped: 0 };
    }

    if (scenario === 'R02') {
        const receive = hooks.handleMessage;
        hooks.handleMessage = function (data) {
            if (frozen) {
                const message = JSON.parse(data) as { type: string; state?: BotWorldState };
                if (message.type === 'sdk_state' && message.state) {
                    if (performance.now() < frozen.until) {
                        if (message.state.tick > frozen.tick) frozen.dropped++;
                        return;
                    }
                    observe('state-released', {
                        phase: frozen.phase, fromTick: frozen.tick, toTick: message.state.tick,
                        heldFrames: frozen.dropped, state: auditFrame(message.state),
                    });
                    frozen = undefined;
                }
            }
            return receive.call(this, data);
        };

        const wait = BotSDK.prototype.waitForTicks;
        BotSDK.prototype.waitForTicks = function (ticks) {
            const state = this.getState();
            if (!frozeBeforeApproach && (pairHandoff !== 'land-keep' || observedHandoff) &&
                state?.player?.level === 0 && state.player.worldX === 2778 &&
                state.player.worldZ === 3401 && !state.interface?.isOpen) {
                frozeBeforeApproach = true;
                freeze('before-approach', state.tick);
            }
            return wait.call(this, ticks);
        };
    }

    hooks.sendAction = async function (action) {
        if (frozen && (action.type === 'walkTo' || action.type === 'interactLoc')) {
            observe('action-while-frozen', { phase: frozen.phase, action: action.type });
            throw new Error("A Keep movement was dispatched while the fixture was holding world state.");
        }
        if (action.type !== 'interactLoc' || action.locId !== stairId) return send.call(this, action);
        const state = this.getState();
        const before = auditFrame(state);
        const target = { tile: [action.x, action.z], option: action.optionIndex };
        stairAttempts++;
        if ((scenario === 'N01' && stairAttempts === 1) || (scenario === 'A01' && stairAttempts === 2)) {
            observe('climb-rejected', { before, target });
            return { success: false, reason: 'client_rejected', message: 'Fixture rejected Climb-up' };
        }
        if ((scenario === 'N02' || scenario === 'A01') && stairAttempts === 1) {
            observe('climb-acknowledged-without-effect', { before, target });
            return { success: true, message: 'Fixture acknowledged Climb-up without moving' };
        }
        if (scenario === 'R01' && stairAttempts === 1) {
            const dispatched = await send.call(this, action);
            if (!dispatched.success) return dispatched;
            const landed = await this.waitForCondition(s =>
                s.player?.level === 1 && s.player.worldX === 2769 && s.player.worldZ === 3407, 5_000);
            observe('landing-before-acknowledgment', { before, target, landed: auditFrame(landed) });
            return { success: false, reason: 'timeout', message: 'Fixture withheld the confirmed first climb' };
        }
        if (scenario === 'R02' && state?.player?.level === 1) freeze('after-second-climb', state.tick);
        return send.call(this, action);
    };
}
