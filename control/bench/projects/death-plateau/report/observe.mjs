// Read the same versioned snapshots as the SDK, but in a separate receiver.
// A planned cut exits before delivery to any production state listener.
import { resolve } from 'node:path';
import { writeSync } from 'node:fs';

const cut = process.env.RS_REPORT_CUT;
if (!/^sp[0-9a-f]{9}$/.test(process.env.BOT_USERNAME ?? '') ||
    !/^ws:\/\/127\.0\.0\.1:\d+$/.test(process.env.GATEWAY_URL ?? '') ||
    process.env.RS_ACTIVITY_AUDIT !== '1' || process.env.RS_DT_STOP !== 'report' ||
    !['none', 'map', 'combination', 'award'].includes(cut)) throw Error('Private Death Plateau report only');

const { BotSDK } = await import(resolve('sdk/index.ts'));
const { StateReceiver } = await import(resolve('sdk/state-stream.ts'));
const record = (name, values) => writeSync(1, '[rs-activity-audit] ' +
    JSON.stringify({ kind: 'check', name, ...values }) + '\n');
const withdraw = BotSDK.prototype.sendBankWithdraw;
BotSDK.prototype.sendBankWithdraw = function (slot, amount = 1) {
    const { bank, tick } = this.getState();
    const item = bank.items.find(i => i.slot === slot);
    record('report-bank-slot', { slot, amount, tick, id: item?.id, count: item?.count,
        open: bank.isOpen, notes: bank.noteMode });
    return withdraw.apply(this, arguments);
};

const count = (s, id) => s.inventory.reduce((n, item) => n + (item.id === id ? item.count : 0), 0);
const attack = s => s.skills.find(skill => skill.name === 'Attack')?.experience;
const receive = BotSDK.prototype.handleMessage;
const receiver = new StateReceiver();
BotSDK.prototype.handleMessage = function (data) {
    const frame = typeof data === 'string' ? JSON.parse(data) : data;
    const before = this.getState();
    let state;
    if (frame.type === 'sdk_state') {
        receiver.snapshot(frame.sequence);
        state = frame.state;
    } else if (frame.type === 'sdk_state_patch') {
        state = receiver.patch(before, frame, () => { throw Error('Missing report observation'); });
    }
    if (state?.inGame && before?.inGame) {
        for (const id of [3104, 3102]) {
            if (count(before, id) === 1 && count(state, id) === 0) {
                const withheld = cut === (id === 3104 ? 'map' : 'combination');
                record('report-debit', { id, tick: state.tick, previous: before.tick, withheld,
                    points: state.questPoints, journal: state.questJournal[8438],
                    map: count(state, 3104), combination: count(state, 3102) });
                if (withheld) process.exit(86);
            }
        }
        if (cut === 'award' && (state.questPoints > 0 || state.questJournal[8438] === 'complete' ||
                count(state, 3097) > 0 || state.modalInterface === 297 || attack(state) > attack(before))) {
            record('report-award-held', { tick: state.tick, previous: before.tick, withheld: true,
                previousPoints: before.questPoints, previousJournal: before.questJournal[8438],
                previousClaws: count(before, 3097), previousAttack: attack(before), points: state.questPoints, journal: state.questJournal[8438],
                modal: state.modalInterface, claws: count(state, 3097) });
            process.exit(86);
        }
    }
    return receive.apply(this, arguments);
};
