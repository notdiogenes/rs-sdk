// Read actual supply and life state each time the quest re-enters Tenzing's stage.
await import('../boundary.mjs');
import { resolve } from 'node:path';
import { writeSync } from 'node:fs';
const { BotSDK } = await import(resolve('sdk/index.ts'));
let client;
const receive = BotSDK.prototype.handleMessage;
BotSDK.prototype.handleMessage = function (...args) {
    client = this;
    return receive.apply(this, args);
};
const prefix = '[rs-activity-audit] ';
const log = console.log;
console.log = function (line, ...rest) {
    log.call(console, line, ...rest);
    if (typeof line !== 'string' || !line.startsWith(prefix)) return;
    const event = JSON.parse(line.slice(prefix.length));
    if (event.name !== 'death-plateau-secret-way' || event.journalStage !== 1) return;
    const state = client.getState();
    const { lifeId, hp, isDead } = state.player;
    const marker = { kind: 'check', name: 'plateau-path-kit', tick: state.tick, lifeId, hp, isDead,
        points: state.questPoints, journal: state.questJournal[8438],
        inventory: state.inventory.map(({id, count}) => ({id, count})),
        equipment: state.equipment.map(({id, count}) => ({id, count})) };
    writeSync(1, prefix + JSON.stringify(marker) + '\n');
};
