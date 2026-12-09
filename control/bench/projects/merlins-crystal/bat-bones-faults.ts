import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import { BotSDK } from '../../../../sdk';
import { BotActions } from '../../../../sdk/actions';
import type { ActionResult, BotAction, BotWorldState } from '../../../../sdk/types';
import { observedHandoff, pairHandoff } from './pair-observation';

const scenario = process.env.RS_MERLINS_BAT_BONES_FAULT;
const bat = 78;
const bones = 530;
const carried = (state: BotWorldState | null | undefined) =>
    state?.inventory.reduce((sum, item) => sum + (item.id === bones ? item.count : 0), 0) ?? 0;
const observe = (effect: string, details: object) =>
    auditEvent('check', 'merlins-crystal-bat-stimulus', { scenario, effect, ...details });
const stageActions = new Set(['walkTo', 'interactNpc', 'castSpellOnNpc', 'useInventoryItem', 'pickupItem', 'bankDeposit']);
type Hooks = {
    handleMessage(this: BotSDK, data: string): void;
    sendAction(this: BotSDK, action: BotAction): Promise<ActionResult>;
};

if (scenario) {
    const hooks = BotSDK.prototype as unknown as Hooks;
    const send = hooks.sendAction;
    let firstWalk = true;
    let pickupAttempts = 0;
    let collecting = false;
    let armed = false;
    let restoreAt: number | undefined;
    let restored = false;
    let pendingPickup: number | undefined;
    let frozen: { phase: string; tick: number; until: number; frames: number } | undefined;

    if (pairHandoff === 'land-catherby' && (scenario === 'N01' || scenario === 'N02')) {
        const travel = BotActions.prototype.travelTo;
        BotActions.prototype.travelTo = async function (destination, options) {
            if (firstWalk && observedHandoff && destination.x === 2752 && destination.z === 3410 && destination.level === 0) {
                firstWalk = false;
                const accepted = scenario === 'N02';
                observe(accepted ? 'walk-acknowledged-without-effect' : 'walk-rejected', {
                    before: auditFrame(this['sdk'].getState()), destination: [destination.x, destination.z, destination.level],
                    action: 'travelTo',
                });
                return { success: accepted, reason: accepted ? undefined : 'client_rejected', message: 'Fixture intercepted travel to the primary bat approach' };
            }
            return travel.call(this, destination, options);
        };
    }

    function hold(phase: string, tick: number) {
        frozen = { phase, tick, until: performance.now() + 1_400, frames: 0 };
    }

    if (scenario === 'R02' || scenario === 'T01') {
        const log = console.log.bind(console);
        console.log = (...args: unknown[]) => {
            const [line] = args;
            if (typeof line === 'string' &&
                line.startsWith('[rs-activity-audit] {"kind":"phase","name":"merlins-crystal-collect-bat-bones"')) {
                collecting = true;
            }
            log(...args);
        };
        const wait = BotSDK.prototype.waitForTicks;
        BotSDK.prototype.waitForTicks = function (ticks) {
            const state = this.getState();
            const player = state?.player;
            if (!armed && collecting && state && (scenario === 'R02' ||
                player?.level === 0 && player.worldX === 2752 && player.worldZ === 3410)) {
                armed = true;
                if (scenario === 'R02') hold('before-combat', state.tick);
            }
            return wait.call(this, ticks);
        };
        const receive = hooks.handleMessage;
        hooks.handleMessage = function (data) {
            const message = JSON.parse(data) as { type: string; state?: BotWorldState };
            const state = message.state;
            if (message.type === 'sdk_state' && state) {
                if (armed && scenario === 'T01' && !restored) {
                    const targets = state.nearbyNpcs.filter(npc => npc.id === bat && npc.hp !== 0 && npc.reachable !== false);
                    if (restoreAt === undefined && targets.length) {
                        restoreAt = state.tick + 8;
                        observe('bats-hidden', { state: auditFrame(state), targets: targets.map(npc => npc.index) });
                    }
                    if (restoreAt !== undefined) {
                        if (state.tick < restoreAt || !targets.length) {
                            state.nearbyNpcs = state.nearbyNpcs.filter(npc => npc.id !== bat);
                            return receive.call(this, JSON.stringify(message));
                        }
                        restored = true;
                        observe('bats-restored', { state: auditFrame(state), targets: targets.map(npc => npc.index) });
                    }
                }
                if (pendingPickup !== undefined && carried(state) > pendingPickup) {
                    pendingPickup = undefined;
                    hold('after-pickup', this.getState()?.tick ?? state.tick);
                }
                if (frozen) {
                    if (performance.now() < frozen.until) {
                        if (state.tick > frozen.tick) frozen.frames++;
                        return;
                    }
                    observe('state-released', {
                        phase: frozen.phase, fromTick: frozen.tick, toTick: state.tick, heldFrames: frozen.frames,
                        state: auditFrame(state), carried: carried(state),
                    });
                    frozen = undefined;
                }
            }
            return receive.call(this, data);
        };
    }

    hooks.sendAction = async function (action) {
        const state = this.getState();
        if (frozen && stageActions.has(action.type)) {
            observe('action-while-frozen', { phase: frozen.phase, action: action.type });
            throw new Error('The controller dispatched a bat-bones action while state was held.');
        }
        if (firstWalk && action.type === 'walkTo' && action.x === 2752 && action.z === 3410 &&
            (scenario === 'N01' || scenario === 'N02')) {
            firstWalk = false;
            const accepted = scenario === 'N02';
            observe(accepted ? 'walk-acknowledged-without-effect' : 'walk-rejected',
                { before: auditFrame(state), destination: [action.x, action.z, 0] });
            return { success: accepted, reason: accepted ? undefined : 'client_rejected', message: 'Fixture intercepted the primary walk' };
        }
        if (action.type === 'pickupItem' && action.itemId === bones) {
            pickupAttempts++;
            const before = auditFrame(state);
            const count = carried(state);
            const drop = { id: bones, x: action.x, z: action.z };
            if (scenario === 'A01' && pickupAttempts <= 2) {
                const accepted = pickupAttempts === 1;
                observe(accepted ? 'pickup-acknowledged-without-effect' : 'pickup-rejected', { before, carried: count, drop });
                return { success: accepted, reason: accepted ? undefined : 'client_rejected', message: 'Fixture intercepted the bones pickup' };
            }
            if (scenario === 'R02' && pickupAttempts === 1) pendingPickup = count;
            if (scenario === 'R01' && pickupAttempts === 1) {
                const result = await send.call(this, action);
                if (!result.success) return result;
                const received = await this.waitForCondition(next => carried(next) > count, 5_000);
                observe('bones-received-before-acknowledgment', { before, received: auditFrame(received), carried: carried(received), drop });
                return { success: false, reason: 'timeout', message: 'Fixture withheld the receipt after the bones reached the backpack' };
            }
        }
        return send.call(this, action);
    };
}
