// LocalGame-only interruptions. Keep the live withdrawal, arrival and saved state checks independent.
import { BotActions } from '../../../../sdk/actions';
import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';

const fault = process.env.RS_HEROES_ICE_FAULT;
if (!/^ws:\/\/127\.0\.0\.1:\d+$/.test(process.env.GATEWAY_URL ?? '') ||
    !/^sp[0-9a-f]{9}$/.test(process.env.BOT_USERNAME ?? '')) throw new Error('Requires a private ice-kit fixture');

if (fault === 'movement') {
    const travel = BotActions.prototype.travelTo;
    BotActions.prototype.travelTo = async function (destination, options) {
        if (destination.x !== 2837 || destination.z !== 3517) return travel.call(this, destination, options);
        BotActions.prototype.travelTo = travel;
        const before = auditFrame(this['sdk'].getState());
        auditEvent('setback', 'heroes-ice-fault', { fault, before, destination, dispatched: false });
        return { success: true, message: 'Suppressed approach to the rockslide' };
    };
}
if (fault === 'withdraw-zero' || fault === 'withdraw-rejected') {
    const withdraw = BotActions.prototype.withdrawItem;
    BotActions.prototype.withdrawItem = async function (target, count, options) {
        if (typeof target !== 'object' || !('id' in target) || target.id !== 1580)
            return withdraw.call(this, target, count, options);
        BotActions.prototype.withdrawItem = withdraw;
        const before = auditFrame(this['sdk'].getState());
        const success = fault === 'withdraw-zero';
        auditEvent('setback', 'heroes-ice-fault', { fault, before, success, id: target.id, count, dispatched: false });
        return { success, message: 'Suppressed withdrawal', amountWithdrawn: 0 };
    };
}
