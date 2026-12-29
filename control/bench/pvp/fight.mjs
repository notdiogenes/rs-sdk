import { runner } from '../../../server/engine/tools/lockstep/breakaway.ts';
import { spawn, daggerKit } from '../../../server/engine/tools/lockstep/gear.ts';
import { policyView, dispatch } from './lite-policy.mjs';
import { fighter } from '../../../server/engine/tools/lockstep/duel.ts';
import { arenaOpponent } from '../../../server/engine/tools/lockstep/adaptive-opponent.ts';
import { result } from '../../../server/engine/tools/lockstep/tactics.ts';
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
let solo = true;
const extras = [[],[]];
const decide =
    spec.mobile?.map((plan, side) => arenaOpponent(plan, side, spec.gear?.[side],a=>extras[side].push(a))) ?? spec.safety.map((safety, i) => fighter(safety, i === 0 ? spec.policy : undefined));
if (spec.replayRunner) decide[0] = runner(spec.replayRunner);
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
    return {
        ...(spec.mobile ? { prayers: state.prayers } : {}),
        ...(daggerKit(spec.gear?.[i]) ? { energy: state.specialEnergy, armed: state.specialActive } : {}),
        player,
        foe,
        inventory: state.inventory,
        combatEvents,
        equipment,
        skills: skills.slice(0, 4),
        gameMessages
    };
}
proto.pumpPackets = async function () {
    await pumpPackets.call(this);
    if (!pending.has(this)) return;
    // The engine admits the second fighter exactly one tick later. Its login
    // promise can resolve after either client receives the first shared tick.
    // Only the very first acknowledgement belongs to a solo barrier.
    if (solo) {
        solo = false;
        return reply(this);
    }
    if (fighters.length < 2) return;
    if (!fighters.every(p => pending.has(p))) return;
    // Complete this barrier synchronously. The other packet loop must
    // never revisit the same tick during an asynchronous result write.
    const obs = fighters.map(observation);
    if (!start && (!obs.every(o => o.foe && o.player) || warmup-- > 0)) return fighters.forEach(reply);
    if (!start) {
        for (const [i, o] of obs.entries()) {
            if (
                o.player.hp !== 99 ||
                o.player.worldX !== (spec.mobile ? spawn(spec.gear?.[i], i).x : 3100 + i) ||
                o.player.worldZ !== (spec.mobile ? spawn(spec.gear?.[i], i).z : 3540) ||
                !['Attack', 'Defence', 'Strength', 'Hitpoints'].every(name =>
                    o.skills.some(s => s.name === name && s.baseLevel === 99)
                ) ||
                !o.equipment.some(e => e.slot === 3 && e.id === (spec.gear?.[i].worn[3] ?? 1333)) ||
                (spec.gear &&
                    Object.entries(spec.gear[i].worn).some(
                        ([slot, id]) => !o.equipment.some(e => e.slot === Number(slot) && e.id === id)
                    )) ||
                o.foe.distance !== (spec.mobile ? 3 : 1)
            )
                throw Error('Bad fixture');
        }
        writeFileSync(out + '/simulation.jsonl.attack', '1');
        start = performance.now();
    }
    const hp = obs.map(o => o.player.hp);
    const views = obs.map((o, i) => policyView(o, current, spec.mobile, spec.gear?.[i]));
    if (!current && views.some(v => v.food.length !== spec.food)) throw Error('Wrong starting food');
    const outcome = result(views);
    const done = outcome !== null;
    extras[0].length=extras[1].length=0;
    const decisions = views.map((v, i) => (done ? null : decide[i](current, v)));
    const additional=extras.map((batch,i)=>batch.map(a=>dispatch(fighters[i],obs[i],a,spec.mobile[i])));
    if (additional.flat().some(a=>!a.result.success)) throw Error('Rejected auxiliary action');
    const actions = fighters.map((client, i) => dispatch(client, obs[i], decisions[i], spec.mobile?.[i]));
    frames.push({ tick: current, obs, actions, views, decisions, ...(spec.gear?.[1].goondelf ? {additional}:{}) });
    if (actions.some(a => a && !a.result.success)) throw Error('Action rejected');
    if (current % 50 === 0) console.log(current, hp, obs[0].gameMessages.slice(-2));
    if (done || current >= (spec.gear ? 3000 : 600)) {
        const ms = performance.now() - start;
        writeFileSync(out + '/frames.jsonl', frames.map(f => JSON.stringify(f) + '\n').join(''));
        if (!done) throw Error('No terminal outcome');
        writeFileSync(
            out + '/result.json',
            JSON.stringify({
                mode,
                mobile: spec.mobile,
                gear: spec.gear,
                outcome: spec.mobile ? outcome : undefined,
                seed,
                food: spec.food,
                safety: spec.mobile ? undefined : spec.safety,
                policy: spec.policy,
                hp,
                dead: views.map(v => v.dead),
                ticks: current,
                ms,
                tps: (current * 1000) / ms
            })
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
