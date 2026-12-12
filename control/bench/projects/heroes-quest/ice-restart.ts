// Standalone R01 LocalGame probe. The Lite client stays connected to the bank.
import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import { BotSDK } from '../../../../sdk/index';
import type { BotWorldState } from '../../../../sdk/types';

if (process.env.RS_HEROES_ICE_FAULT !== 'restart' || process.env.RS_HEROES_STOP !== 'ice-kit' ||
    !/^ws:\/\/127\.0\.0\.1:\d+$/.test(process.env.GATEWAY_URL ?? '')) {
    throw new Error('The Heroes ice restart probe requires the isolated ice-kit bench.');
}

const gloves = 1580;
const count = (items: readonly { id: number; count: number }[]) =>
    items.reduce((n, i) => n + (i.id === gloves ? i.count : 0), 0);
const frame = (s: BotWorldState) => ({
    ...auditFrame(s), tick: s.tick, lifeId: s.player?.lifeId, journal: s.questJournal?.[7363],
    carried: count(s.inventory), worn: count(s.equipment), banked: count(s.bank.items), bankOpen: s.bank.isOpen,
});

const withdraw = BotSDK.prototype.sendBankWithdraw;
BotSDK.prototype.sendBankWithdraw = async function (slot, amount = 1) {
    const state = this.getState();
    if (!state?.bank.isOpen || state.bank.noteMode || amount !== 1 ||
        !state.bank.items.some(i => i.slot === slot && i.id === gloves && i.count === 1) ||
        count(state.inventory) || count(state.equipment)) throw new Error('Expected one banked pair of ice gloves.');
    const before = frame(state);
    // The inventory update can precede the dispatch acknowledgement. Remember
    // the first positive frame and hold the caller before it can close the bank.
    let first: BotWorldState | undefined;
    const stop = this.onStateUpdate(s => {
        if (!first && count(s.inventory) > 0) first = s;
    });
    try {
        const sent = await withdraw.call(this, slot, amount);
        if (!sent.success) throw new Error(sent.message);
        const arrival = first ?? await this.waitForCondition(s => count(s.inventory) > 0);
        auditEvent('setback', 'heroes-ice-restart', { signal: 'SIGTERM', interruptedAt: 'gloves-received',
            itemId: gloves, slot, amount, dispatched: true, before, after: frame(arrival) });
    } finally {
        stop();
    }
    process.kill(process.pid, 'SIGTERM');
    return new Promise<never>(() => {});
};
