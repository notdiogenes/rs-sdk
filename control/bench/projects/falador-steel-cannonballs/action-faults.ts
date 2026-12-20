// Disposable-world fault injector. Keep the audited SDK call and the controller's
// observation/retry logic intact. Never alter an inventory, skill or game tick.
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { BotAction, BotWorldState } from '../../../../sdk/types';

const { SERVER, GATEWAY_URL, BOT_USERNAME, RS_BENCH_STOP, RS_ACTION_FAULT } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !/^sp[a-f0-9]{9}$/.test(BOT_USERNAME ?? '') || !RS_BENCH_STOP || !RS_ACTION_FAULT) {
    throw Error('Use only from the isolated Falador bench');
}
const { mode, step, journal, occurrence } = JSON.parse(RS_ACTION_FAULT);
const sdk = (await import(resolve('sdk/index.ts'))).BotSDK.prototype;
const actions = (await import(resolve('sdk/actions.ts'))).BotActions.prototype;
const dispatch = sdk.dispatchAction;
const handle = sdk.handleMessage;

function counts(items: { id: number; count: number }[]) {
    const result: Record<number, number> = {};
    for (const { id, count } of items) result[id] = (result[id] ?? 0) + count;
    return result;
}
function frame(state: BotWorldState) {
    const player = state.player!;
    return { tick: state.tick, life: player.lifeId, tile: [player.worldX, player.worldZ, player.level],
        bag: counts(state.inventory), bank: state.bank.isOpen ? counts(state.bank.items) : null,
        xp: state.skills.find(s => s.name === 'Smithing')?.experience };
}
function record(event: string, state: BotWorldState, extra = {}) {
    appendFileSync(journal, JSON.stringify({ event, ...frame(state), ...extra }) + '\n');
}

function target(action: BotAction, state: BotWorldState) {
    if (step === 'load') return action.type === 'bankWithdraw';
    if (step === 'deposit') return action.type === 'bankDeposit';
    return action.type === 'useItemOnLoc' && action.locId === 2781 &&
        state.inventory.find(i => i.slot === action.itemSlot)?.id === (step === 'steel' ? 453 : 2353);
}

// Hold only real gateway state frames. Replay them in order, preserving the
// snapshot/patch chain. The script is never stopped on a wall-clock deadline.
let held: string[] | null = null;
let resume: (() => void) | undefined;
let exposed = false;
let injections = 0;
async function freeze(client: any, phase: string) {
    held = [];
    exposed = false;
    record('freeze', client.getState(), { phase });
    await new Promise<void>(resolve => { resume = resolve; });
}
if (mode === 'stale') {
    sdk.handleMessage = function (data: string) {
        if (held && ['sdk_state', 'sdk_state_patch'].includes(JSON.parse(data).type)) {
            held.push(data);
            const age = this.getStateAge();
            if (age <= 10_000) return;
            if (!exposed) {
                exposed = true;
                record('stale', this.getState(), { age, frames: held.length });
                resume!();
                return;
            }
            const buffered = held;
            held = null;
            for (const frame of buffered) handle.call(this, frame);
            record('fresh', this.getState(), { age: this.getStateAge(), frames: buffered.length });
            return;
        }
        return handle.call(this, data);
    };
    // The normal controller samples freshness after both these observations.
    const bank = step === 'load' || step === 'deposit';
    const proto = bank ? actions : sdk;
    const name = bank ? 'openBank' : 'scanNearbyLocs';
    const observe = proto[name];
    let observations = 0;
    proto[name] = async function (...args: unknown[]) {
        const result = await observe.apply(this, args);
        if (++observations === occurrence) await freeze(bank ? this.sdk : this, 'before');
        return result;
    };
}

let attempts = 0;
sdk.dispatchAction = async function (action: BotAction) {
    const state = this.getState();
    if (held && this.getStateAge() > 10_000) {
        record('stale-dispatch', state, { type: action.type });
        throw Error('Controller attempted dispatch from a stale frame');
    }
    if (!target(action, state) || ++attempts < occurrence) return dispatch.call(this, action);
    const attempt = attempts - occurrence + 1;
    if (mode === 'retry' && attempt <= 2) {
        const success = attempt === 1;
        record(success ? 'no-effect' : 'rejection', state, { type: action.type });
        return { success, phase: 'dispatch', message: success ? 'Accepted without effect' : 'Rejected by local fixture' };
    }
    record('forward', state, { type: action.type, age: this.getStateAge() });
    if (mode === 'stale' && !injections++) {
        // Do not delay the send. Hold state observations until the old snapshot
        // really is stale and withhold the dispatch result until then.
        const pending = freeze(this, 'during');
        const result = await dispatch.call(this, action);
        await pending;
        return result;
    }
    const result = await dispatch.call(this, action);
    if (mode === 'interrupt' && result.success) {
        // The controller is still awaiting the receipt. Wait for an inventory
        // effect in the actual game, then stop before delivering that receipt.
        const bag = JSON.stringify(frame(state).bag);
        const after = await this.waitForCondition((next: BotWorldState) =>
            next.tick > state.tick && JSON.stringify(frame(next).bag) !== bag, Infinity);
        record('committed', after, { type: action.type });
        process.exit(75);
    }
    return result;
};
