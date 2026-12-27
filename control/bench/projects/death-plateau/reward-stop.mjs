// Stop the original local process just after observing committed credit and
// before the controller can settle or close the reward. No gameplay writes.
import { resolve } from 'node:path';
import { writeSync } from 'node:fs';

if (!/^sp[0-9a-f]{9}$/.test(process.env.BOT_USERNAME ?? '') ||
    !/^ws:\/\/127\.0\.0\.1:\d+$/.test(process.env.GATEWAY_URL ?? '') ||
    process.env.RS_DT_STOP !== 'report' || process.env.RS_ACTIVITY_AUDIT !== '1') throw Error('Private report only');
const { BotSDK } = await import(resolve('sdk/index.ts'));
const receive = BotSDK.prototype.handleMessage;
let sdk;
BotSDK.prototype.handleMessage = function (...args) {
    sdk = this;
    return receive.apply(this, args);
};
const log = console.log;
const prefix = '[rs-activity-audit] ';
console.log = function (line, ...rest) {
    log.call(console, line, ...rest);
    if (typeof line !== 'string' || !line.startsWith(prefix)) return;
    const event = JSON.parse(line.slice(prefix.length));
    if (event.name !== 'quest-journal-complete' || event.component !== 8438 || event.status !== 'complete') return;
    const state = sdk.getState();
    writeSync(1, prefix + JSON.stringify({ kind: 'check', name: 'plateau-handoff', step: 'report',
        tick: state.tick, points: state.questPoints, journal: state.questJournal[8438], modal: state.modalInterface,
        inventory: state.inventory.map(({ id, count }) => ({ id, count })) }) + '\n');
    process.exit(86);
};
