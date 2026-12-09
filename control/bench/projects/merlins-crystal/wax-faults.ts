import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import { BotSDK } from '../../../../sdk';
import { BotActions } from '../../../../sdk/actions';
import type { ActionResult, BotAction, BotWorldState } from '../../../../sdk/types';

const scenario = process.env.RS_MERLINS_WAX_FAULT;
const hive = { id: 68, x: 2759, z: 3444 };
const amount = (state: BotWorldState | null | undefined, id: number) =>
    state?.inventory.reduce((total, item) => total + (item.id === id ? item.count : 0), 0) ?? 0;
const isHive = (loc: { id: number; x: number; z: number }) =>
    loc.id === hive.id && loc.x === hive.x && loc.z === hive.z;
const observe = (effect: string, details: object) =>
    auditEvent('check', 'merlins-crystal-wax-stimulus', { scenario, effect, ...details });
const stageActions = new Set(['walkTo', 'useItemOnLoc', 'interactLoc', 'clickDialogOption', 'useInventoryItem', 'pickupItem']);
type Hooks = {
    handleMessage(this: BotSDK, data: string): void;
    sendAction(this: BotSDK, action: BotAction): Promise<ActionResult>;
};

if (scenario) {
    const hooks = BotSDK.prototype as unknown as Hooks;
    const send = hooks.sendAction;
    let walked = false;
    let gatherAttempts = 0;
    let continued = false;
    let stung = false;
    let collecting = false;
    let armed = false;
    let awaitingWax: number | undefined;
    let hold: { phase: string; tick: number; until: number; heldFrames: number } | undefined;

    if (process.env.RS_MERLINS_PAIR_HANDOFF === 'request-candle' && (scenario === 'N01' || scenario === 'N02')) {
        const travel = BotActions.prototype.travelTo;
        BotActions.prototype.travelTo = async function (destination, options) {
            const { x, z, level } = destination;
            if (!walked && x === 2757 && z === 3444 && level === 0) {
                walked = true;
                const accepted = scenario === 'N02';
                observe(accepted ? 'walk-acknowledged-without-effect' : 'walk-rejected',
                    { before: auditFrame(this['sdk'].getState()), destination: [x, z, level] });
                return { success: accepted, reason: accepted ? undefined : 'client_rejected',
                    message: 'Fixture intercepted travel to the primary hive approach' };
            }
            return travel.call(this, destination, options);
        };
    }

    if (scenario === 'T01') {
        const scan = BotSDK.prototype.scanNearbyLocs;
        let sightings = 0;
        BotSDK.prototype.scanNearbyLocs = async function (...args) {
            const locations = await scan.apply(this, args);
            const exact = locations.find(isHive);
            if (exact && ++sightings <= 2) {
                observe(sightings === 1 ? 'hive-hidden' : 'hive-restored',
                    { hive: { id: exact.id, x: exact.x, z: exact.z, reachable: exact.reachable }, state: auditFrame(this.getState()) });
                if (sightings === 1) return locations.filter(loc => !isHive(loc));
            }
            return locations;
        };
    }

    if (scenario === 'R02') {
        const log = console.log.bind(console);
        console.log = (...args: unknown[]) => {
            const [line] = args;
            if (typeof line === 'string' &&
                line.startsWith('[rs-activity-audit] {"kind":"phase","name":"merlins-crystal-collect-wax"')) collecting = true;
            log(...args);
        };
        const wait = BotSDK.prototype.waitForTicks;
        BotSDK.prototype.waitForTicks = function (ticks) {
            const state = this.getState();
            if (!armed && collecting && state) {
                armed = true;
                hold = { phase: 'before-repellent', tick: state.tick, until: performance.now() + 1_400, heldFrames: 0 };
            }
            return wait.call(this, ticks);
        };
        const receive = hooks.handleMessage;
        hooks.handleMessage = function (data) {
            const message = JSON.parse(data) as { type: string; state?: BotWorldState };
            const state = message.state;
            if (message.type === 'sdk_state' && state) {
                if (awaitingWax !== undefined && amount(state, 30) > awaitingWax) {
                    awaitingWax = undefined;
                    hold = { phase: 'after-swap', tick: this.getState()?.tick ?? state.tick,
                        until: performance.now() + 1_400, heldFrames: 0 };
                }
                if (hold) {
                    if (performance.now() < hold.until) {
                        if (state.tick > hold.tick) hold.heldFrames++;
                        return;
                    }
                    observe('state-released', { phase: hold.phase, fromTick: hold.tick, toTick: state.tick,
                        heldFrames: hold.heldFrames, state: auditFrame(state), wax: amount(state, 30), empty: amount(state, 1925) });
                    hold = undefined;
                }
            }
            return receive.call(this, data);
        };
    }

    hooks.sendAction = async function (action) {
        const state = this.getState();
        if (hold && stageActions.has(action.type)) {
            observe('action-while-frozen', { phase: hold.phase, action: action.type });
            throw new Error('The controller dispatched a wax action while state was held.');
        }
        if (!walked && action.type === 'walkTo' && action.x === 2757 && action.z === 3444 &&
            (scenario === 'N01' || scenario === 'N02')) {
            walked = true;
            const accepted = scenario === 'N02';
            observe(accepted ? 'walk-acknowledged-without-effect' : 'walk-rejected',
                { before: auditFrame(state), destination: [action.x, action.z, 0] });
            return { success: accepted, reason: accepted ? undefined : 'client_rejected', message: 'Fixture intercepted the primary hive approach' };
        }
        if (scenario === 'C01' && !stung && action.type === 'useItemOnLoc' &&
            isHive({ ...action, id: action.locId }) && state?.player) {
            stung = true;
            const hp = state.player.hp;
            const empty = amount(state, 1925);
            const actual = await send.call(this, { type: 'interactLoc', x: hive.x, z: hive.z, locId: hive.id,
                optionIndex: 1, reason: 'Fixture attempted to take wax from an untreated hive' });
            if (!actual.success) throw new Error(actual.message);
            const hurt = await this.waitForCondition(next => !!next.player && next.player.hp < hp &&
                next.gameMessages.some(message => message.tick >= state.tick && /bees fly out of the hive and sting you/i.test(message.text)),
            5_000);
            observe('untreated-hive-stung', { before: auditFrame(state), hurt: auditFrame(hurt), emptyBefore: empty,
                emptyAfter: amount(hurt, 1925), wax: amount(hurt, 30), hive });
            return { success: false, reason: 'client_rejected', message: 'Fixture replaced the first repellent action with a verified untreated sting' };
        }
        if (scenario === 'A01' && action.type === 'interactLoc' &&
            isHive({ ...action, id: action.locId }) && action.optionIndex === 1 && ++gatherAttempts <= 2) {
            const accepted = gatherAttempts === 1;
            observe(accepted ? 'take-acknowledged-without-effect' : 'take-rejected',
                { before: auditFrame(state), empty: amount(state, 1925), wax: amount(state, 30), hive });
            return { success: accepted, reason: accepted ? undefined : 'client_rejected', message: 'Fixture intercepted Take-from before any gathering page' };
        }
        const dialog = state?.dialog;
        const text = [dialog?.text, ...(dialog?.allComponents?.map(component => component.text) ?? [])].join(' ');
        if (!continued && action.type === 'clickDialogOption' && action.guard &&
            /you try to get some wax from the beehive/i.test(text)) {
            continued = true;
            if (scenario === 'D01') {
                const result = await send.call(this, { ...action, guard: { ...action.guard, pageId: 'expired-beehive-gathering-page' } });
                observe('stale-gathering-page', { before: auditFrame(state), reason: result.reason });
                return result;
            }
            if (scenario === 'R02') awaitingWax = amount(state, 30);
            if (scenario === 'R01') {
                const before = amount(state, 30);
                const empty = amount(state, 1925);
                const actual = await send.call(this, action);
                if (!actual.success) return actual;
                const committed = await this.waitForCondition(next => amount(next, 30) === before + 1 &&
                    amount(next, 1925) === empty - 1, 5_000);
                observe('wax-committed-before-acknowledgment', { before: auditFrame(state), committed: auditFrame(committed),
                    empty: amount(committed, 1925), wax: amount(committed, 30), reason: 'timeout' });
                return { success: false, reason: 'timeout', message: 'Fixture withheld the result after the wax swap committed' };
            }
        }
        return send.call(this, action);
    };
}
