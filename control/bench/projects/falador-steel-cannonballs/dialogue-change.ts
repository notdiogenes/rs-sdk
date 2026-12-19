// Advance one real Continue between the controller's page read and guarded dispatch.
// The Lite client must reject the obsolete guard. Never synthesize a page or response.
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { BotAction, BotWorldState } from '../../../../sdk/types';

const { SERVER, GATEWAY_URL, BOT_USERNAME, RS_BENCH_STOP, RS_BENCH_DIALOGUE, RS_BENCH_ADVANCE } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !/^sp[a-f0-9]{9}$/.test(BOT_USERNAME ?? '') || RS_BENCH_STOP !== 'load' || !RS_BENCH_DIALOGUE) {
    throw Error('Isolated Falador bench only');
}
const journal = RS_BENCH_DIALOGUE;
const sdk = (await import(resolve('sdk/index.ts'))).BotSDK.prototype;
const dispatch = sdk.dispatchAction;
let talking = false;
let advance = RS_BENCH_ADVANCE === '1';
function record(state: BotWorldState, event: string, fields = {}) {
    const count = (id: number) => state.inventory.filter(i => i.id === id).reduce((s, i) => s + i.count, 0);
    appendFileSync(journal, JSON.stringify({ event, tick: state.tick, notes: count(3), moulds: count(4), ...fields }) + '\n');
}
sdk.dispatchAction = async function (action: BotAction) {
    const state: BotWorldState = this.getState();
    if (action.type === 'talkToNpc' && state.nearbyNpcs.some(n => n.index === action.npcIndex && n.id === 209)) {
        talking = true;
        record(state, 'talk');
    }
    if (!talking || action.type !== 'clickDialogOption') return dispatch.call(this, action);
    const { guard, optionIndex } = action;
    const offered = state.dialog.options.find(o => o.index === optionIndex);
    const continuation = !!guard && guard.pageId === state.dialog.pageId && offered?.componentId === guard.componentId &&
        /^click here to continue$/i.test(offered.text);
    if (advance && continuation && guard) {
        advance = false;
        const fixture = await dispatch.call(this, action);
        if (!fixture.success) throw Error('Could not advance real dialogue');
        record(state, 'advance', { page: guard.pageId, component: guard.componentId });
        const next = await this.waitForCondition((s: BotWorldState) => s.dialog.isOpen && !s.dialog.isWaiting &&
            !!s.dialog.pageId && s.dialog.pageId !== guard.pageId && s.dialog.options.length > 0, Infinity);
        const reply = await dispatch.call(this, action);
        record(next, 'stale', { page: next.dialog.pageId, previous: guard.pageId,
            success: reply.success, reason: reply.reason });
        return reply;
    }
    const reply = await dispatch.call(this, action);
    record(state, 'controller', { page: state.dialog.pageId, continuation, success: reply.success });
    return reply;
};
