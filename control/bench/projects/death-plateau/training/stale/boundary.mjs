// On one private Catherby Net request, lose the planner request and the
// corresponding run of state frames. Let the real SDK deadline expire.
import { Worker } from 'node:worker_threads';
import { writeSync } from 'node:fs';
import { resolve } from 'node:path';
await import('../../boundary.mjs');
if (process.env.RS_DT_STOP !== 'supplies' || process.env.RS_BENCH_SIM || process.env.RS_BENCH_ACK ||
    process.env.RS_TOOLKIT_PLANNER_SOCKET) throw Error('Expected native private planner');
const { BotSDK } = await import(resolve('sdk/index.ts'));
const prefix = '[rs-activity-audit] ';
const marker = (name, data) => writeSync(1, prefix + JSON.stringify({ kind: 'check', name, ...data }) + '\n');
const receive = BotSDK.prototype.handleMessage;
const post = Worker.prototype.postMessage;
const interact = BotSDK.prototype.sendInteractNpc;
let client, spot, lost, held = 0, finished = false;
Worker.prototype.postMessage = function (request, ...rest) {
    if (spot && !lost && request?.to?.x === spot.x && request.to.z === spot.z &&
        Number.isInteger(request.opts?.npcSize) && Number.isInteger(request.id)) {
        lost = { id: request.id, from: request.from, to: request.to, tick: client.getState().tick };
        marker('plateau-net-omitted', lost);
        return;
    }
    return post.call(this, request, ...rest);
};
BotSDK.prototype.handleMessage = function (frame) {
    if (this === client && lost && !finished) {
        const message = typeof frame === 'string' ? JSON.parse(frame) : frame;
        if (message.type === 'sdk_state' || message.type === 'sdk_state_patch') {
            held++;
            return;
        }
    }
    return receive.call(this, frame);
};
BotSDK.prototype.sendInteractNpc = async function (index, option, ...rest) {
    const state = this.getState();
    const npc = state?.nearbyNpcs.find(entry => entry.index === index);
    if (client || npc?.id !== 322 || !npc.optionsWithIndex.some(o => o.opIndex === option && o.text === 'Net'))
        return interact.call(this, index, option, ...rest);
    client = this;
    spot = { x: npc.tileX ?? npc.x, z: npc.tileZ ?? npc.z };
    const started = performance.now();
    const result = await interact.call(this, index, option, ...rest);
    finished = true;
    Worker.prototype.postMessage = post;
    BotSDK.prototype.handleMessage = receive;
    BotSDK.prototype.sendInteractNpc = interact;
    marker('plateau-net-timeout', {
        elapsedMs: Math.round(performance.now() - started), ageMs: this.getStateAge(),
        tick: this.getState().tick, held, reason: result.reason, success: result.success,
    });
    if (!lost) throw Error('Native Net did not require a planner request');
    let first;
    const off = this.onStateUpdate(fresh => {
        if (!fresh.inGame || !fresh.player || fresh.player.isDead || fresh.player.hp < 1 || this.getStateAge() > 10000)
            return;
        if (first === fresh.tick) return;
        marker('plateau-net-fresh', { tick: fresh.tick, ageMs: this.getStateAge(), life: fresh.player.lifeId, hp: fresh.player.hp });
        if (first !== undefined) off();
        first = fresh.tick;
    });
    return result;
};
const log = console.log;
console.log = function (line, ...rest) {
    log.call(console, line, ...rest);
    if (!finished || typeof line !== 'string' || !line.startsWith(prefix)) return;
    const event = JSON.parse(line.slice(prefix.length));
    if (!event.name?.startsWith('fishing-') || event.spot?.id !== 322 || !(event.xpGained > 0) || !(event.catches > 0)) return;
    const state = client.getState();
    marker('plateau-net-catch', { tick: state.tick, xp: state.skills.find(s => s.name === 'Fishing').experience,
        inventory: state.inventory.map(({ id, count }) => ({ id, count })) });
    process.exit(86);
};
