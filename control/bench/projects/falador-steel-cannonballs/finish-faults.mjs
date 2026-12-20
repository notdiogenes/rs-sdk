// Disposable bank-only fault injection. Never mutate the character, bank or world.
import { resolve } from 'node:path';
import { writeSync } from 'node:fs';

const fault = process.env.RS_FINISH_FAULT;
if (!/^127\.0\.0\.1:\d+$/.test(process.env.SERVER ?? '') ||
    !/^ws:\/\/127\.0\.0\.1:\d+$/.test(process.env.GATEWAY_URL ?? '') ||
    process.env.RS_BENCH_STOP !== 'finish' ||
    !['accepted', 'rejected', 'stale', 'restart', 'interrupt'].includes(fault)) {
    throw Error('Use only with the local finish bench');
}
const { BotSDK } = await import(resolve('sdk/index.ts'));
const proto = BotSDK.prototype;
const close = proto.sendCloseModal, age = proto.getStateAge, read = proto.getState, send = proto.send;
let attempts = 0, held, phase = 'before';
function record(label, state, extra = {}) {
    writeSync(1, 'FALADOR_FINISH ' + JSON.stringify({
        fault, label, tick: state.tick, open: state.bank.isOpen, life: state.player.lifeId, ...extra,
    }) + '\n');
}
// Hold the frame visible through getState until two newer game ticks arrive.
// A stale SDK timestamp causes normal live() reconciliation; do not mask an unsafe send.
if (fault === 'stale') {
    proto.getState = function () { return held || read.call(this); };
    proto.getStateAge = function () {
        const current = read.call(this);
        if (phase && current?.player && (phase === 'before' ? current.bank.isOpen : !current.bank.isOpen)) {
            if (!held) {
                held = current;
                record('held-' + phase, held);
            }
            if (current.tick < held.tick + 2) return 10_001;
            record('released-' + phase, current, { priorTick: held.tick });
            held = undefined;
            phase = phase === 'before' ? 'after' : null;
        }
        return age.call(this);
    };
}
proto.send = function (message) {
    if (message.type === 'sdk_action') {
        record(held ? 'unsafe' : 'dispatch', read.call(this), { action: message.action.type });
    }
    return send.call(this, message);
};
proto.sendCloseModal = async function (...args) {
    const before = read.call(this);
    if (++attempts === 1 && before.bank.isOpen) {
        if (fault === 'accepted' || fault === 'rejected') {
            // Drop just the first request at the SDK transport boundary.
            record('injected', before, { accepted: fault === 'accepted' });
            return { success: fault === 'accepted', message: 'local finish stimulus' };
        }
        if (fault === 'restart' || fault === 'interrupt') {
            const result = await close.apply(this, args);
            if (!result.success) throw Error('Real bank close rejected');
            const after = await this.waitForCondition(s =>
                s.tick > before.tick && !s.bank.isOpen && !s.interface.isOpen, Infinity);
            // Stop after the effect, before the close result can reach the controller.
            record('committed', after, { priorTick: before.tick });
            process.exit(75);
        }
    }
    if (attempts === 2 && ['accepted', 'rejected'].includes(fault)) record('retry', before);
    return close.apply(this, args);
};
