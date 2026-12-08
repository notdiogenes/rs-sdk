import { resolve } from 'node:path';

await import(resolve('src/engine/World.ts'));
const { default: Player } = await import(resolve('src/engine/entity/Player.ts'));

const setTimer = Player.prototype.setTimer;
const fixtureTimers = new Map([[2,400], [3,160], [4,190], [5,200], [6,130], [8,170], [9,210], [10,220]]);
Player.prototype.setTimer = function (type, script, args, interval) {
    if (this.username.startsWith('rg0') && script.info.scriptName.includes('spawn_kings_messenger')) {
        const slot = Number(this.username.slice(-2));
        const scheduled = slot === 7 ? 1200 :
            (process.env.REGICIDE_STAGE0_SCHEDULE === 'fixtures' ? fixtureTimers.get(slot) ?? interval : interval);
        console.log(JSON.stringify({ phase: 'courier-scheduled', account: this.username, original: interval, scheduled }));
        return setTimer.call(this, type, script, args, scheduled);
    }
    return setTimer.call(this, type, script, args, interval);
};
