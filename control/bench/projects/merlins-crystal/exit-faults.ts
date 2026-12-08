import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import { BotSDK } from '../../../../sdk';
import type { ActionResult, BotAction, BotWorldState } from '../../../../sdk/types';

const scenario = process.env.RS_MERLINS_EXIT_FAULT;

function observe(effect: string, details: object) {
    auditEvent('check', 'merlins-crystal-keep-exit-stimulus', { scenario, effect, ...details });
}

if (scenario === 'T01') {
    const scan = BotSDK.prototype.scanNearbyLocs;
    let hidden = false;
    BotSDK.prototype.scanNearbyLocs = async function (radius) {
        const locations = await scan.call(this, radius);
        if (hidden || !locations.some(loc => loc.id === 71 && loc.x === 2763 && loc.z === 3402)) return locations;
        hidden = true;
        observe('door-hidden', { before: auditFrame(this.getState()), id: 71, tile: [2763, 3402] });
        return locations.filter(loc => loc.id !== 71);
    };
}

type SDKHooks = {
    sendAction(this: BotSDK, action: BotAction): Promise<ActionResult>;
    handleMessage(this: BotSDK, data: string): void;
};

if (scenario && ['N01', 'N02', 'A01', 'R01', 'R02'].includes(scenario)) {
    const hooks = BotSDK.prototype as unknown as SDKHooks;
    const send = hooks.sendAction;
    let attempts = 0;
    let heldAtApproach = false;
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
            const p = state?.player;
            if (!heldAtApproach && state && p?.level === 0 && p.worldX === 2764 && p.worldZ === 3402) {
                heldAtApproach = true;
                freeze('before-door', state.tick);
            }
            return wait.call(this, ticks);
        };
    }

    hooks.sendAction = async function (action) {
        if (frozen && (action.type === 'walkTo' || action.type === 'interactLoc')) {
            observe('action-while-frozen', { phase: frozen.phase, action: action.type });
            throw new Error('A Keep action was dispatched while world state was frozen.');
        }
        if (action.type !== 'interactLoc' || ![71, 72].includes(action.locId)) return send.call(this, action);
        const state = this.getState();
        const before = auditFrame(state);
        const target = { id: action.locId, tile: [action.x, action.z], option: action.optionIndex };
        attempts++;
        if ((scenario === 'N01' && attempts === 1) || (scenario === 'A01' && attempts === 2)) {
            observe('door-rejected', { before, target });
            return { success: false, reason: 'client_rejected', message: 'Fixture rejected the door action' };
        }
        if ((scenario === 'N02' || scenario === 'A01') && attempts === 1) {
            observe('door-acknowledged-without-effect', { before, target });
            return { success: true, message: 'Fixture acknowledged the door action without crossing' };
        }
        if (scenario === 'R01' && attempts === 1) {
            const dispatched = await send.call(this, action);
            if (!dispatched.success) return dispatched;
            const landed = await this.waitForCondition(state => state.player?.level === 0 &&
                state.player.worldX === 2763 && state.player.worldZ === action.z, 5_000);
            observe('landing-before-acknowledgment', { before, target, landed: auditFrame(landed) });
            return { success: false, reason: 'timeout', message: 'Fixture withheld the confirmed door crossing' };
        }
        if (scenario === 'R02' && state) freeze('after-door', state.tick);
        return send.call(this, action);
    };
}
