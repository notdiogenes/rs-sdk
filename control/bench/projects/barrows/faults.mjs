// Local gameplay fixtures. Intercept the SDK dispatch, never the controller's audit.
import { resolve } from 'node:path';

const { SERVER, GATEWAY_URL, BOT_USERNAME, RS_BENCH_STOP, RS_BARROWS_FAULT } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER) || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL) ||
    !/^sp[a-f0-9]{9}$/.test(BOT_USERNAME) || !RS_BENCH_STOP || !RS_BARROWS_FAULT)
    throw Error('Expected disposable Barrows fixture');

const sdk = (await import(resolve('sdk/index.ts'))).BotSDK.prototype;
const { targets = [], mode } = JSON.parse(RS_BARROWS_FAULT);
const attempts = new Map();
const totals = rows => {
    const stock = {};
    for (const { id, count } of rows) stock[id] = (stock[id] ?? 0) + count;
    return stock;
};

function record(tag, state, extra = {}) {
    const p = state.player;
    console.log('BARROWS_PROBE ' + JSON.stringify({ tag, tick: state.tick, life: p.lifeId,
        dead: p.isDead, hp: p.hp, tile: [p.worldX, p.worldZ, p.level], progress: state.barrows,
        bag: totals(state.inventory), worn: totals(state.equipment),
        bank: state.bank.isOpen ? totals(state.bank.items) : undefined, ...extra }));
}

function target(action) {
    if (action.type === 'interactLoc') {
        if (action.locId === 6775) return 'search';
        if (action.locId === 6970) return 'boat';
        if (action.locId >= 6716 && action.locId <= 6750) return 'door';
    }
    if (action.type === 'clickComponent' && action.componentId === 1164) return 'teleport';
    return action.type;
}

const send = sdk.send;
let connected = false;
if (mode === 'loss') {
    sdk.send = function(message) {
        if (message.type === 'sdk_action' && message.action) {
            if (!connected) {
                connected = true;
                this.onStateUpdate(state => {
                    if (state.player) record('frame', state);
                });
            }
            record('sent', this.getState(), { type: message.action.type });
        }
        return send.call(this, message);
    };
}

const dispatch = sdk.dispatchAction;
sdk.dispatchAction = async function(action) {
    const id = target(action);
    if (!targets.includes(id)) return dispatch.call(this, action);
    const count = (attempts.get(id) ?? 0) + 1;
    attempts.set(id, count);
    const before = this.getState();
    const info = { id, count, type: action.type, age: this.getStateAge() };
    if (id === 'bankWithdraw' || id === 'bankDeposit') {
        info.slot = action.slot;
        info.amount = action.amount;
    }
    if (mode === 'retry' && count <= 2) {
        record(count === 1 ? 'no-effect' : 'rejected', before, info);
        return { success: count === 1, phase: 'dispatch', message: 'Disposable Barrows action test' };
    }
    record('forward', before, info);
    const result = await dispatch.call(this, action);
    if (mode === 'stop' && result.success) {
        const bag = JSON.stringify(totals(before.inventory));
        const after = await this.waitForCondition(s => s.tick > before.tick &&
            JSON.stringify(totals(s.inventory)) !== bag, Infinity);
        record('committed', after, info);
        process.exit(75);
    }
    return result;
};

if (mode === 'journal') {
    const read = sdk.getState;
    let logged = false;
    sdk.getState = function () {
        const live = read.call(this);
        if (live?.questJournal?.[8115] !== 'complete') return live;
        const questJournal = { ...live.questJournal };
        delete questJournal[8115];
        if (live.player && !logged) {
            logged = true;
            record('omitted', live, { component: 8115 });
        }
        return { ...live, questJournal };
    };
}

// Withhold only a real observation at the first pile. All travel and subsequent pickup dispatches remain live.
if (mode === 'missing-manor') {
    const scan = sdk.scanGroundItems;
    sdk.scanGroundItems = async function(radius) {
        const rows = await scan.call(this, radius);
        const state = this.getState(), p = state?.player;
        if (radius !== 2 || !p || p.worldX !== 3120 || p.worldZ !== 3359 || p.level !== 0) return rows;
        const hidden = rows.filter(i => i.id === 952 && i.x === 3120 && i.z === 3359);
        if (!hidden.length) return rows;
        record('manor-spade-hidden', state, { itemId: 952, count: hidden.length });
        return rows.filter(i => !hidden.includes(i));
    };
}

// Observe the original wire stream separately. Omit fields before the SDK publishes
// either snapshots or patches, including to callbacks and waitForCondition.
if (mode === 'standalone') {
    const { StateReceiver } = await import(resolve('sdk/state-stream.ts'));
    const receiver = new StateReceiver();
    const receive = sdk.handleMessage;
    let raw = null, previous;
    sdk.handleMessage = function(data) {
        const frame = typeof data === 'string' ? JSON.parse(data) : data;
        const full = frame.type === 'sdk_state';
        if (!full && frame.type !== 'sdk_state_patch') return receive.call(this, frame);
        if (full) {
            receiver.snapshot(frame.sequence);
            raw = frame.state;
        } else {
            raw = receiver.patch(raw, frame, () => {});
        }
        const key = full ? 'state' : 'changes';
        const { barrows, questJournal, questPoints, ...filtered } = frame[key];
        if (filtered.interface?.interfaceId === 30820) {
            const { models, options, ...ui } = filtered.interface;
            filtered.interface = { ...ui, options: options.map(({ modelId, ...button }) => button) };
        }
        receive.call(this, { ...frame, [key]: filtered });
        const p = raw?.player;
        if (!raw?.inGame || !p) return;
        const view = this.getState();
        if (!view || view.tick !== raw.tick || view.barrows || view.questJournal ||
            (view.interface?.interfaceId === 30820 && (view.interface.models ||
                view.interface.options.some(o => o.modelId !== undefined))))
            throw Error('Standalone view diverged or exposed hidden data');
        const inTunnels = p.worldZ >= 9664 && p.worldZ < 9728;
        const center = p.worldX >= 3546 && p.worldX <= 3557 && p.worldZ >= 9689 && p.worldZ <= 9700;
        const signature = JSON.stringify([raw.barrows, totals(raw.inventory), inTunnels && p.level, center,
            raw.bank.isOpen && totals(raw.bank.items), raw.questJournal?.[8115]]);
        if (previous !== signature) {
            previous = signature;
            record('raw', raw, { masked: true, priest: raw.questJournal?.[8115] });
        }
    };
    sdk.send = function(message) {
        const a = message.type === 'sdk_action' && message.action;
        if (a && raw?.player) {
            const kind = a.type === 'interactLoc' && a.locId === 6774 ? 'open' : target(a);
            if (kind === 'open' || kind === 'search' || kind === 'teleport' || kind === 'bankDeposit') {
                record(kind, raw, { locId: a.locId, optionIndex: a.optionIndex, x: a.x, z: a.z });
            } else if (kind === 'door') {
                const loc = raw.nearbyLocs.find(l => l.id === a.locId && l.x === a.x && l.z === a.z);
                record('door', raw, { locId: a.locId, x: a.x, z: a.z,
                    open: loc?.optionsWithIndex.some(o => o.opIndex === a.optionIndex && /^open$/i.test(o.text)) });
            } else if (a.type === 'clickComponent' && a.componentId >= 30827 && a.componentId <= 30829) {
                const ui = raw.interface;
                record('choice', raw, { component: a.componentId, modal: ui.interfaceId,
                    buttons: ui.options.map(o => o.componentId), models: ui.models?.length ?? 0 });
            }
        }
        return send.call(this, message);
    };
}
