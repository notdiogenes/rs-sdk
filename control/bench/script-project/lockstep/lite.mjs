// Only loaded with --preload on the disposable Bun Lite process. Hold every
// packet until the PLAYER_INFO drain finishes, including packets sent by fast
// action paths. Each WebSocket flush is exactly one reply to the engine.
import { readFileSync, appendFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const path = process.env.RS_BENCH_ACK;
if (!path || !/^127\.0\.0\.1:\d+$/.test(process.env.SERVER) || process.env.RS_LITE_BACKEND !== 'bun')
    throw Error('Expected disposable local Bun client');
const root = resolve('server/webclient/src');
await import(root + '/lite/dom-shim.ts');
const { LiteClient } = await import(root + '/lite/LiteClient.ts');
const { ClientProt } = await import(root + '/io/ClientProt.ts');

function controller() {
    try {
        const [pid, frame, phase] = readFileSync(path, 'utf8').split(' ');
        return { pid: Number(pid), frame: Number(frame), phase };
    } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
    }
}

const proto = LiteClient.prototype;
const notify = proto.notifyGameTick;
const pump = proto.pumpPackets;
const flush = proto.flush;
let tick = 0, sawTick = false;
proto.notifyGameTick = function () {
    if (this.onGameTickCallback) tick++;
    sawTick = true;
    notify.call(this);
};
proto.flush = () => {};
proto.pumpPackets = async function () {
    await pump.call(this);
    if (this.isLoggedOut() || !this.isInGame()) return;
    if (!sawTick) return;
    sawTick = false;
    // Hold a stable entry while the script loads its collision data. The
    // harness can release this hold for an adapter-driven observation instead.
    if (tick === 4) {
        while (existsSync(path + '.arm') && !controller()) await Bun.sleep(5);
    }
    const start = performance.now();
    let dispatchStart;
    let ack = controller();
    if (!ack) await Bun.sleep(20); // Lite attachment or a controller handoff
    while (ack && (ack.frame !== tick || ack.phase !== 'ready')) {
        // Some actions (e.g. an armed NPC appearance) need another world tick
        // to resolve. Record such releases separately from controller replies.
        if (ack.frame === tick && ack.phase === 'dispatch') dispatchStart ??= performance.now();
        else dispatchStart = undefined;
        if (dispatchStart !== undefined && performance.now() - dispatchStart >= 150) {
            appendFileSync(path + '.late', tick + '\n');
            break;
        }
        if (performance.now() - start > 100) {
            try { process.kill(ack.pid, 0); }
            catch (error) {
                if (error.code === 'ESRCH') break;
                throw error;
            }
        }
        await Bun.sleep(1);
        ack = controller();
    }
    this.writeOpcode(ClientProt.NO_TIMEOUT);
    flush.call(this);
};
