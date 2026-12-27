// Observe the private client only. Stop before the return journey or at the
// original debit dialogue. Never inject a click, alter a save or advance time.
import { resolve } from 'node:path';
import { writeSync } from 'node:fs';

const cut = process.env.RS_GODRIC_CUT;
if (!/^sp[0-9a-f]{9}$/.test(process.env.BOT_USERNAME ?? '') ||
    !/^ws:\/\/127\.0\.0\.1:\d+$/.test(process.env.GATEWAY_URL ?? '') ||
    process.env.RS_DT_STOP !== 'godric' || process.env.RS_ACTIVITY_AUDIT !== '1' ||
    !['rescue', 'debit'].includes(cut)) throw Error('Expected private Godric benchmark');

const { BotSDK } = await import(resolve('sdk/index.ts'));
const receive = BotSDK.prototype.handleMessage;
const prefix = '[rs-activity-audit] ';
const log = console.log;
let sdk, armed = false, recorded = false;

function mark(name, state) {
    const { worldX, worldZ, level, lifeId, hp } = state.player;
    const stock = items => items.map(({ id, count }) => ({ id, count }));
    const event = { kind: 'check', name, tick: state.tick, tile: [worldX, worldZ, level], lifeId, hp,
        points: state.questPoints, journal: state.questJournal[191], dialog: state.dialog.isOpen,
        modal: state.modalOpen, inventory: stock(state.inventory), equipment: stock(state.equipment) };
    writeSync(1, prefix + JSON.stringify(event) + '\n');
}

BotSDK.prototype.handleMessage = function (...args) {
    sdk = this;
    const result = receive.apply(this, args);
    const state = this.getState();
    if (armed && !recorded && state?.dialog?.isOpen && !state.inventory.some(item => item.id === 3136)) {
        recorded = true;
        mark('godric-debit', state);
        if (cut === 'debit') process.exit(86);
    }
    return result;
};

console.log = function (line, ...rest) {
    log.call(console, line, ...rest);
    if (typeof line !== 'string' || !line.startsWith(prefix)) return;
    const event = JSON.parse(line.slice(prefix.length));
    if (event.name === 'troll-stronghold-cell-key' && event.itemId === 3136 && event.carried === 1) {
        armed = true;
    }
    if (event.kind === 'phase' && event.name === 'troll-stronghold-return') {
        mark('godric-rescued', sdk.getState());
        process.exit(86);
    }
};
