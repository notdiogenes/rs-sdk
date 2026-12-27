// Private observation only. Leave every packet, action argument and result unchanged.
import { resolve } from 'node:path';
import { writeSync } from 'node:fs';

if (!/^sp[0-9a-f]{9}$/.test(process.env.BOT_USERNAME ?? '') ||
    !/^ws:\/\/127\.0\.0\.1:\d+$/.test(process.env.GATEWAY_URL ?? '') ||
    process.env.RS_DT_STOP !== 'departure' || process.env.RS_ACTIVITY_AUDIT !== '1') {
    throw Error('Expected private Troll Stronghold departure benchmark');
}
const { BotSDK } = await import(resolve('sdk/index.ts'));
const prefix = '[rs-activity-audit] ';
const record = (name, fields) => writeSync(1, prefix + JSON.stringify({ kind: 'check', name, ...fields }) + '\n');
let client;
const receive = BotSDK.prototype.handleMessage;
BotSDK.prototype.handleMessage = function (...args) {
    client = this;
    return receive.apply(this, args);
};

// Bank slots shift after a withdrawal. Read the actual item before each dispatch.
const withdraw = BotSDK.prototype.sendBankWithdraw;
BotSDK.prototype.sendBankWithdraw = function (slot, amount = 1) {
    const { bank, tick } = this.getState();
    const item = bank.items.find(i => i.slot === slot);
    record('departure-bank-slot', { tick, slot, amount, id: item?.id, stock: item?.count,
        open: bank.isOpen, notes: bank.noteMode });
    return withdraw.apply(this, arguments);
};

const log = console.log;
console.log = function (line, ...rest) {
    log.call(console, line, ...rest);
    if (typeof line !== 'string' || !line.startsWith(prefix)) return;
    const event = JSON.parse(line.slice(prefix.length));
    if (event.kind !== 'phase') return;
    const stop = event.name === 'troll-stronghold-dad';
    if (!stop && !(event.name === 'troll-stronghold-route' && event.region === 'south')) return;
    const state = client.getState();
    const { worldX, worldZ, level, lifeId, hp } = state.player;
    const stock = items => items.map(({ id, count, slot }) => ({ id, count, slot }));
    record(stop ? 'departure-arena' : 'departure-stock', {
        tick: state.tick, tile: [worldX, worldZ, level], hp, lifeId, prayer: state.prayers.prayerPoints,
        journal: state.questJournal[191], prerequisite: state.questJournal[8438], points: state.questPoints,
        equipment: stock(state.equipment), inventory: stock(state.inventory), dialog: state.dialog.isOpen,
        modal: state.modalOpen, bank: state.bank.isOpen,
    });
    if (stop) process.exit(86);
};
