// Bun preload exclusive to the disposable controller process. Let the SDK
// deliver a whole observation and drain its promise callbacks before signalling
// Lite. This file is private to the fixture. Game actions still use the gateway.
import { appendFileSync, renameSync, writeFileSync, unlinkSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const path = process.env.RS_BENCH_ACK;
if (!path || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(process.env.GATEWAY_URL)) throw Error('Expected local bench gateway');
const { BotSDK } = await import(resolve('sdk/index.ts'));
const { useSimulationClock } = await import(resolve('sdk/execution-context.ts'));
const tickMs = Number(process.env.RS_BENCH_TICK_MS);
const { pendingToolkitRoutes } = await import(resolve('sdk/navgrid/planner-client.ts'));
const receive = BotSDK.prototype.handleMessage;
let queued = false;
let previous = '';
const owner = process.pid + ' ';
process.on('exit', () => {
    try {
        if (readFileSync(path, 'utf8').startsWith(owner)) unlinkSync(path);
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
    }
});
function signal(sdk) {
    queued = false;
    const tick = sdk.state?.tick;
    if (tick === undefined) return;
    const planning = pendingToolkitRoutes() > 0;
    if (planning) {
        queued = true;
        setTimeout(() => signal(sdk), 5);
    }
    const status = planning ? 'planning' : sdk.pendingActions.size ? 'dispatch' : 'ready';
    const message = owner + tick + ' ' + status;
    if (message === previous) return;
    if (!previous) appendFileSync(path + '.seen', tick + '\n');
    previous = message;
    // Atomic replacement prevents a partial tick being read as a different tick.
    const temp = path + '.' + process.pid;
    writeFileSync(temp, message);
    renameSync(temp, path);
}
BotSDK.prototype.handleMessage = function (...args) {
    const previousTick = this.state?.tick;
    if (previousTick === undefined) useSimulationClock(this, tickMs);
    const result = receive.apply(this, args);
    if (this.state?.tick < previousTick) useSimulationClock(this, tickMs);
    if (this.state && !queued) {
        queued = true;
        setImmediate(() => signal(this));
    }
    return result;
};
