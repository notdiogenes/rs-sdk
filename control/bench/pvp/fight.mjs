import { startSession } from '../../../server/webclient/src/lite/session.ts';
import { LiteClient } from '../../../server/webclient/src/lite/LiteClient.ts';
import { ClientProt } from '../../../server/webclient/src/io/ClientProt.ts';
import { writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
const spec = await Bun.file(process.env.RS_PVP_SPEC).json();
const { host, names, out, mode, seed } = spec;
if (!/^127\.0\.0\.1:\d+$/.test(host)) throw Error('Local bench only');
const proto = LiteClient.prototype;
const { flush, pumpPackets, notifyGameTick, tickCycle } = proto;
const pending = new Set();
const fighters = [];
const frames = [];
let start,
    current = 0,
    warmup = 12;
proto.notifyGameTick = function () {
    pending.add(this);
    notifyGameTick.call(this);
};
// Advance client hitmarks and animations by game time independent of
// server throughput. The ordinary 20 ms wall timer cannot age a lockstep trace.
proto.tickCycle = () => {};
proto.flush = () => {};
function reply(client) {
    client.tickSpeedMultiplier = 420 / 400;
    for (let i = 0; i < 20; i++) tickCycle.call(client);
    client.writeOpcode(ClientProt.NO_TIMEOUT);
    flush.call(client);
    pending.delete(client);
}
function observation(client, i) {
    const state = client.collectBotState(current);
    const foe = state.nearbyPlayers.find(p => p.name.toLowerCase() === names[1 - i]);
    const { player, combatEvents, equipment, skills, gameMessages } = state;
    return { player, foe, combatEvents, equipment, skills: skills.slice(0, 4), gameMessages };
}
proto.pumpPackets = async function () {
    await pumpPackets.call(this);
    if (!pending.has(this)) return;
    if (fighters.length < 2) return reply(this);
    if (!fighters.every(p => pending.has(p))) return;
    // Complete this barrier synchronously. The other packet loop must
    // never revisit the same tick during an asynchronous result write.
    const obs = fighters.map(observation);
    if (!start && (!obs.every(o => o.foe && o.player) || warmup-- > 0)) return fighters.forEach(reply);
    if (!start) {
        for (const [i, o] of obs.entries()) {
            if (
                o.player.hp !== 99 ||
                o.player.worldX !== 3100 + i ||
                o.player.worldZ !== 3540 ||
                !['Attack', 'Defence', 'Strength', 'Hitpoints'].every(name =>
                    o.skills.some(s => s.name === name && s.baseLevel === 99)
                ) ||
                !o.equipment.some(e => e.slot === 3 && e.id === 1333) ||
                o.foe.distance !== 1
            )
                throw Error('Bad fixture');
        }
        writeFileSync(out + '/simulation.jsonl.attack', '1');
        start = performance.now();
    }
    const hp = obs.map(o => o.player.hp);
    const done = hp.includes(0);
    const actions = fighters.map((client, i) => {
        if (done || current !== 0) return null;
        const target = obs[i].foe.index;
        return { target, option: 2, result: client.interactPlayer(target, 2, false) };
    });
    frames.push({ tick: current, obs, actions });
    if (actions.some(a => a && !a.result.success)) throw Error('Attack rejected');
    if (current % 50 === 0) console.log(current, hp, obs[0].gameMessages.slice(-2));
    if (done || current >= 600) {
        const ms = performance.now() - start;
        writeFileSync(out + '/frames.jsonl', frames.map(f => JSON.stringify(f) + '\n').join(''));
        if (!done) throw Error('No knockout');
        writeFileSync(
            out + '/result.json',
            JSON.stringify({ mode, seed, hp, ticks: current, ms, tps: (current * 1000) / ms })
        );
        process.exit(0);
    }
    current++;
    fighters.forEach(reply);
};
for (const username of names) {
    const session = await startSession({
        host,
        username,
        password: randomBytes(9).toString('hex'),
        cacheDir: process.env.RS_BENCH_LITE_CACHE_DIR || out + '/cache',
        loginJitterMs: 0,
        socketWakeup: true,
        shareLocIndex: true,
        members: true
    });
    session.stopped.then(end => {
        console.error(end);
        process.exit(1);
    });
    fighters.push(session.client);
}
