import { fighter, SHARK, HUMAN_DEATH } from '../../../server/engine/tools/lockstep/duel.ts';
import { PRAYERS, SCIMITAR, TWO_HAND, tactics, result } from '../../../server/engine/tools/lockstep/tactics.ts';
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
const decide =
    spec.mobile?.map(tactics) ?? spec.safety.map((safety, i) => fighter(safety, i === 0 ? spec.policy : undefined));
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
        player,
        foe,
        inventory: state.inventory,
        combatEvents,
        equipment,
        skills: skills.slice(0, 4),
        gameMessages
    };
}
function spareWeapon(inventory, kit) {
    const item = inventory.find(it => it.id === (kit?.worn[3] ?? SCIMITAR) || it.id === (kit?.spare ?? TWO_HAND));
    return { slot: item?.slot ?? -1, spare: item?.id ?? -1 };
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
                o.player.worldX !== (spec.mobile ? 3090 + 3 * i : 3100 + i) ||
                o.player.worldZ !== (spec.mobile ? 3525 : 3540) ||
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
    const views = obs.map(({ player, foe, equipment, inventory, combatEvents, prayers }, i) => ({
        ...(spec.mobile
            ? {
                  x: player.worldX,
                  z: player.worldZ,
                  ...spareWeapon(inventory, spec.gear?.[i]),
                  ...(spec.gear
                      ? {
                            worn: Array.from({ length: 14 }, (_, slot) => equipment.find(it => it.slot === slot)?.id ?? -1),
                            shield: spec.gear[i].worn[5] ?? 0,
                            shieldSlot: inventory.find(it => it.id === spec.gear[i].worn[5])?.slot ?? -1
                        }
                      : {}),
                  points: prayers.prayerPoints,
                  active: PRAYERS.filter(n => prayers.activePrayers[n])
              }
            : {}),
        dead: player.isDead || player.animId === HUMAN_DEATH,
        hp: player.hp,
        maxHp: player.maxHp,
        weapon: equipment.find(e => e.slot === 3)?.id ?? null,
        food: inventory.filter(item => item.id === SHARK).map(item => item.slot),
        foe: { index: foe.index, distance: foe.distance, weapon: foe.weaponId, hp: foe.hp, maxHp: foe.maxHp },
        hits: combatEvents.filter(e => e.tick === current).map(({ type, damage }) => ({ type, damage }))
    }));
    if (!current && views.some(v => v.food.length !== spec.food)) throw Error('Wrong starting food');
    const outcome = result(views);
    const done = outcome !== null;
    const decisions = views.map((v, i) => (done ? null : decide[i](current, v)));
    const actions = fighters.map((client, i) => {
        const a = decisions[i];
        if (!a) return null;
        if ('walk' in a) return { walk: a.walk, result: { success: client.walkTo(...a.walk, true).moved } };
        if ('pray' in a) return { pray: a.pray, result: { success: client.clickComponent(5609 + a.pray) } };
        if ('equip' in a) {
            const item = obs[i].inventory.find(it => it.slot === a.slot);
            if (
                item?.id !== a.equip ||
                !item.optionsWithIndex.some(op => op.opIndex === 2 && ['Wield', 'Wear'].includes(op.text))
            )
                throw Error('Missing gear action');
            return { ...a, result: { success: client.useInventoryItem(a.slot, 2) } };
        }
        if ('attack' in a) return { target: a.attack, option: 2, result: client.interactPlayer(a.attack, 2, false) };
        const item = obs[i].inventory.find(item => item.slot === a.eat);
        if (!item?.optionsWithIndex.some(op => op.text === 'Eat' && op.opIndex === 1)) throw Error('Missing Eat');
        return { slot: a.eat, option: 1, result: { success: client.useInventoryItem(a.eat, 1) } };
    });
    frames.push({ tick: current, obs, actions, views, decisions });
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
