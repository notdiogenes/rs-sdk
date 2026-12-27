// Observe the production controller's existing audit milestones on a private
// client. Stop synchronously before the following interaction can dispatch.
import { resolve } from 'node:path';
import { writeSync } from 'node:fs';

const stop = process.env.RS_DT_STOP;
if (!/^sp[0-9a-f]{9}$/.test(process.env.BOT_USERNAME ?? '') ||
    !/^ws:\/\/127\.0\.0\.1:\d+$/.test(process.env.GATEWAY_URL ?? '') ||
    !['supplies', 'path', 'equipment', 'report'].includes(stop) ||
    process.env.RS_ACTIVITY_AUDIT !== '1') throw Error('Expected private Death Plateau benchmark');

const { BotSDK } = await import(resolve('sdk/index.ts'));
const receive = BotSDK.prototype.handleMessage;
let client;
BotSDK.prototype.handleMessage = function (...args) {
    client = this;
    return receive.apply(this, args);
};
const observed = new Set();
const steps = new Map([
    ['death-plateau-secret-way', 'supplies'],
    ['death-plateau-scouted', 'path'],
    ['death-plateau-report', 'equipment'],
]);
const log = console.log;
const prefix = '[rs-activity-audit] ';
console.log = function (line, ...rest) {
    log.call(console, line, ...rest);
    if (typeof line !== 'string' || !line.startsWith(prefix)) return;
    const event = JSON.parse(line.slice(prefix.length));
    const step = steps.get(event.name);
    if (!step || observed.has(step)) return;
    observed.add(step);
    const state = client.getState();
    const { worldX, worldZ, level, hp, lifeId } = state.player;
    const marker = { kind: 'check', name: 'plateau-handoff', step, tick: state.tick,
        player: [worldX, worldZ, level], hp, lifeId, points: state.questPoints,
        journal: state.questJournal[8438], inventory: state.inventory.map(({ id, count }) => ({ id, count })),
        modal: state.modalInterface, dialog: state.dialog.isOpen };
    writeSync(1, prefix + JSON.stringify(marker) + '\n');
    if (step === stop) process.exit(86);
};
