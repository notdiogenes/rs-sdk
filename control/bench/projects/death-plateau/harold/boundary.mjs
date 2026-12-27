// Keep the production journal and choices intact. Observe the delivery stock
// at the first Harold conversation. The primary equipment cohort continues
// through the normal door boundary, standalone cases stop at delivery.
import { resolve } from 'node:path';
import { writeSync } from 'node:fs';
await import('../boundary.mjs');
const stage = process.env.RS_BENCH_HAROLD;
if (process.env.RS_DT_STOP !== 'equipment' || !['ale', 'special'].includes(stage)) {
    throw Error('Expected a private Harold drink boundary');
}
const { BotSDK } = await import(resolve('sdk/index.ts'));
let client;
let delivered = false;
const continueToDoor = process.env.RS_BENCH_HAROLD_CONTINUE === '1';
const receive = BotSDK.prototype.handleMessage;
BotSDK.prototype.handleMessage = function (...args) {
    client = this;
    return receive.apply(this, args);
};
const prefix = '[rs-activity-audit] ';
function record(name) {
    const s = client.getState();
    const { worldX, worldZ, level, lifeId, hp } = s.player;
    writeSync(1, prefix + JSON.stringify({ kind: 'check', name, stage, tick: s.tick,
        tile: [worldX, worldZ, level], lifeId, hp, points: s.questPoints, journal: s.questJournal[8438],
        inventory: s.inventory.map(({ id, count }) => ({ id, count })) }) + '\n');
}
const talk = BotSDK.prototype.sendTalkToNpc;
BotSDK.prototype.sendTalkToNpc = function (index, ...rest) {
    if (!delivered && this.getState()?.nearbyNpcs.some(n => n.index === index && n.name === 'Harold')) {
        record('plateau-before-harold');
    }
    return talk.call(this, index, ...rest);
};
const log = console.log;
console.log = function (line, ...rest) {
    log.call(console, line, ...rest);
    if (delivered || typeof line !== 'string' || !line.startsWith(prefix)) return;
    const event = JSON.parse(line.slice(prefix.length));
    if (stage === 'ale' ? event.name === 'death-plateau-equipment-room' && event.journalStage === 5
        : event.name === 'death-plateau-harold-dice') {
        record('plateau-after-harold');
        delivered = true;
        if (!continueToDoor) process.exit(86);
    }
};
