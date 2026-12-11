// Bench preload only. Make the first advancing eligibility observation stale.
import { auditEvent } from '../../../../sdk/audit-trace';
import { BotSDK } from '../../../../sdk/index';

const age = BotSDK.prototype.getStateAge;
const ready = BotSDK.prototype.waitForReady;
let start: number | undefined;
let triggered = false;
BotSDK.prototype.waitForReady = async function (...args) {
    const frame = await ready.apply(this, args);
    start = frame.tick;
    return frame;
};
BotSDK.prototype.getStateAge = function () {
    const tick = this.getState()?.tick;
    if (start !== undefined && tick !== undefined && tick > start && !triggered) {
        triggered = true;
        auditEvent('setback', 'heroes-stale-probe', { tick, ageMs: 3000 });
        return 3000;
    }
    return age.call(this);
};
