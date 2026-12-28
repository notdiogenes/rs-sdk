import type { FreezeLog } from './freeze.js';
import { combatAudit } from './combat-audit.js';
import { profile as opponentProfile } from './opponent.js';
import { stepLog } from './walk-under.js';
import { arenaMap, DEEP, SOUTH_ROUTE } from './arena-map.js';
import type { MobileView } from './tactics.js';
import { isLineOfSight, isLineOfWalk } from '#/engine/GameMap.js';
import type { Network, Trial } from './forecast.js';
import { spawn, daggerKit, saveName, type Kit, type Pair } from './gear.js';
// Local-only, melee benchmark. No listening socket, login or policy access to a World.
import { readFileSync, writeFileSync, openSync, closeSync, writeSync } from 'node:fs';
import type Player from '#/engine/entity/Player.js';
import { PlayerInfoProt } from '#/network/rsbuf/index.js';
import { fighter, SHARK, HUMAN_DEATH, type View, type MealPolicy } from './duel.js';
import { controller, recorder, type Match } from './experiment.js';
import {
    TRI_PRAYERS,
    PRAYERS,
    SCIMITAR,
    TWO_HAND,
    tactics,
    result,
    type Mobile,
    type MobileAction
} from './tactics.js';
import World from '#/engine/World.js';
import { PlayerLoading } from '#/engine/entity/PlayerLoading.js';
import ClientSocket from '#/server/ClientSocket.js';
import Packet from '#/io/Packet.js';
import ClientGameProt from '#/network/game/client/ClientGameProt.js';
import Environment from '#/util/Environment.js';
import JavaRandom from '#/util/JavaRandom.js';
import { mix, randomStream } from './clock.js';

class MemoryClient extends ClientSocket {
    remoteAddress = '127.0.0.1';
    send() {} // no network publication in this mode
    close() {
        this.state = -1;
    }
    terminate() {
        this.close();
    }
}

export function seedPlayers(seed: number, frame: number) {
    const worldSeed = mix(seed, Math.floor(seed / 2 ** 32));
    Math.random = randomStream(mix(worldSeed, frame));
    JavaRandom.setSeed(mix(worldSeed ^ 0x5bd1e995, frame) & 0x7fffffff);
}

// Snapshot the same damage masks used by PLAYER_INFO, before entity cleanup.
// Never refresh an opponent's health from its private stat update after a meal.
function observe(self: Player, other: Player, mobile: boolean, kit?: Kit) {
    const inv = self.getInventory(93)!;
    const weapons = kit ? [kit.worn[3], kit.spare] : [SCIMITAR, TWO_HAND];
    let visibleUntil = -1;
    let hp: number | null = null;
    let maxHp: number | null = null;
    let facing = -1;
    return (tick: number): View => {
        if (self.masks & PlayerInfoProt.FACE_ENTITY) facing = self.faceEntity;
        const hits: View['hits'] = [];
        if (self.masks & PlayerInfoProt.DAMAGE) hits.push({ type: 'damage_taken', damage: self.hitmarkDamage });
        if (self.masks & PlayerInfoProt.DAMAGE2) hits.push({ type: 'damage_taken', damage: self.hitmark2Damage });
        if (other.masks & (PlayerInfoProt.DAMAGE | PlayerInfoProt.DAMAGE2)) {
            hp = other.levels[3];
            maxHp = other.baseLevels[3];
            visibleUntil = tick + 20; // Lite's 400 client cycles at 20 cycles per game tick
            if (facing === 32768 + other.slot) {
                if (other.masks & PlayerInfoProt.DAMAGE)
                    hits.push({ type: 'damage_dealt', damage: other.hitmarkDamage });
                if (other.masks & PlayerInfoProt.DAMAGE2)
                    hits.push({ type: 'damage_dealt', damage: other.hitmark2Damage });
            }
        }
        const slot = mobile ? inv.items.findIndex(item => item && weapons.includes(item.id)) : -1;
        const food = [];
        for (let s = 0; s < inv.items.length; s++) if (inv.items[s]?.id === SHARK) food.push(s);
        return {
            ...(mobile
                ? {
                      ...(kit
                          ? {
                                ...(daggerKit(kit)
                                    ? {
                                          energy: Math.floor(Number(self.getVar(300)) / 10),
                                          armed: self.getVar(301) === 1
                                      }
                                    : {}),
                                worn: Array.from({ length: 14 }, (_, i) => self.invGetSlot(94, i)?.id ?? -1),
                                shield: kit.worn[5] ?? 0,
                                shieldSlot: inv.items.findIndex(item => item?.id === kit.worn[5] && !!item)
                            }
                          : {}),
                      x: self.x,
                      z: self.z,
                      slot,
                      spare: inv.items[slot]?.id ?? -1,
                      points: self.levels[5],
                      ...(kit?.deep && !kit.deathmatch ? { breakContact: true } : {}),
                      ...(kit?.field
                          ? {
                                foeX: other.x,
                                foeZ: other.z,
                                ...(other.masks & PlayerInfoProt.ANIM && [711, 727, 1162, 1167].includes(other.animId)
                                    ? { elementalCast: true } : {}),
                                incoming: !!(other.masks & PlayerInfoProt.ANIM) && [710, 1161].includes(other.animId),
                                impact: !!(other.masks & PlayerInfoProt.SPOT_ANIM) && other.spotanimId === 179,
                                ...(self.masks & PlayerInfoProt.ANIM && (self.animId === 1658 || self.animId === 929)
                                    ? { swing: self.animId === 1658 ? 4151 as const : 811 as const } : {}),
                                ...(self.masks & PlayerInfoProt.ANIM && self.animId === 401 ? { staffSwing: true } : {}),
                                caught: !!(self.masks & PlayerInfoProt.SPOT_ANIM) && self.spotanimId === 179
                            }
                          : {}),
                      ...(kit?.tribrid
                          ? {
                                pack: inv.items.flatMap((it, s) => (it ? [[s, it.id, it.count]] : [])),
                                overhead: other.headicons & 56
                            }
                          : {}),
                      active: (kit?.tribrid ? TRI_PRAYERS : PRAYERS).filter(n => self.getVar(83 + n) === 1)
                  }
                : {}),
            dead: self.levels[3] === 0 || (!!(self.masks & PlayerInfoProt.ANIM) && self.animId === HUMAN_DEATH),
            hp: self.levels[3],
            maxHp: self.baseLevels[3],
            weapon: self.invGetSlot(94, 3)?.id ?? null,
            food,
            foe: {
                index: other.slot,
                distance: Math.max(Math.abs(other.x - self.x), Math.abs(other.z - self.z)),
                weapon: other.invGetSlot(94, 3)?.id ?? null,
                hp: tick < visibleUntil ? hp : null,
                maxHp: tick < visibleUntil ? maxHp : null
            },
            hits
        };
    };
}

export async function trainBench(spec: {
    names: string[];
    profile: string;
    out: string;
    seed: number;
    rounds: number;
    schedule?: string;
    networks?: string;
    gear?: Pair;
    mobile?: Mobile;
    policy?: MealPolicy;
    food: number;
    safety: [number, number];
}) {
    const { names, profile, out, rounds } = spec;
    if (
        profile !== Environment.node.profile ||
        !/^sp[0-9a-f]{16}$/.test(profile) ||
        names.length !== 2 ||
        new Set(names).size !== 2 ||
        names.some(name => !/^sp[0-9a-f]{9}$/.test(name)) ||
        !Number.isSafeInteger(rounds) ||
        rounds < 1 ||
        !Number.isSafeInteger(spec.seed + rounds)
    )
        throw Error('Bad local fixture');
    const schedule: Match[] | undefined = spec.schedule ? JSON.parse(readFileSync(spec.schedule, 'utf8')) : undefined;
    if (schedule && (schedule.length !== rounds || spec.food !== 2)) throw Error('Bad experiment schedule');
    const networks: Record<string, Network> = spec.networks ? JSON.parse(readFileSync(spec.networks, 'utf8')) : {};
    const saves = new Map<string, Buffer>();
    function loadSave(side: number, kit?: Kit) {
        const path = schedule && kit ? out + '/' + saveName(side, kit) : `data/players/${profile}/${names[side]}.sav`;
        if (!saves.has(path)) saves.set(path, readFileSync(path));
        return new Packet(saves.get(path)!.slice());
    }
    // Referee-only positive combat hitmarks. Read both slots before masks
    // clear. Poison (type 2) and splashes/blocks do not count as hits.
    let subjects: Player[] = [];
    const combatMark = [false, false];
    let landed: number[][][] | undefined;
    // Count poison separately from direct DPS for each attacking seat.
    let poison: number[] | undefined;
    let frame = -1;
    let skipPublication = false;
    let observers: ReturnType<typeof observe>[] = [];
    let views: View[] = [];
    let seed = spec.seed;
    const deep = !!spec.gear?.[0]?.deep || !!schedule?.some(m => m.gear?.[0].deep);
    World.benchClock = {
        arena: arenaMap(!!spec.mobile, deep),
        begin() {},
        directFrame() {
            if (frame >= 0) {
                views = observers.map(read => read(frame + 1));
                landed?.forEach((events, i) => {
                    const victim = subjects[1 - i];
                    if (poison) {
                        if (victim.masks & PlayerInfoProt.DAMAGE && victim.hitmarkType === 2) poison[i] += victim.hitmarkDamage;
                        if (victim.masks & PlayerInfoProt.DAMAGE2 && victim.hitmark2Type === 2) poison[i] += victim.hitmark2Damage;
                    }
                    combatMark[1 - i] = !!(
                        (victim.masks & PlayerInfoProt.DAMAGE && victim.hitmarkType <= 1) ||
                        (victim.masks & PlayerInfoProt.DAMAGE2 && victim.hitmark2Type <= 1)
                    );
                    if (victim.masks & PlayerInfoProt.DAMAGE && victim.hitmarkType === 1 && victim.hitmarkDamage > 0)
                        events.push([frame + 1, victim.hitmarkDamage]);
                    if (victim.masks & PlayerInfoProt.DAMAGE2 && victim.hitmark2Type === 1 && victim.hitmark2Damage > 0)
                        events.push([frame + 1, victim.hitmark2Damage]);
                });
            }
            return skipPublication;
        },
        beforePlayers() {
            if (frame >= 0) seedPlayers(seed, frame);
        },
        holdInput: () => false,
        refuseLogin: () => false,
        schedule() {} // driven synchronously below
    };
    await World.start(false, false);
    if (deep) {
        const { x: left, z } = DEEP;
        for (const x of [left, left + 3]) {
            const other = 2 * left + 3 - x;
            if (
                !isLineOfWalk(0, x, z, x, z + 2) ||
                !isLineOfWalk(0, x, z, other, z) ||
                !isLineOfSight(0, x, z, other, z) ||
                isLineOfSight(0, x, z + 2, other, z) ||
                isLineOfSight(0, other, z, x, z + 2)
            )
                throw Error('Deep cover geometry changed');
        }
        let fromX = left,
            fromZ = z;
        for (const [x, turn] of SOUTH_ROUTE) {
            if (!isLineOfWalk(0, fromX, fromZ, x, fromZ) || !isLineOfWalk(0, x, fromZ, x, turn))
                throw Error(`Blocked retreat at ${x},${fromZ} to ${turn}`);
            fromX = x;
            fromZ = turn;
        }
    }
    // Like Lite, complete an empty cycle before the first login. GETTIMER
    // returns the start tick. A poison timer started at zero is treated as
    // missing by set_poison_timer and gets reset on an early dagger hit.
    if (World.currentTick === 0) World.cycle();
    World.invs.clear();
    if (World.getTotalNpcs() || Environment.GE_ENABLED) throw Error('Expected a trimmed arena');
    // Only the local instance discards results at the end of a fight. Always reload fresh player objects.
    World.flushPlayer = () => {};
    const fd = schedule ? null : openSync(out + '/frames.jsonl', 'wx', 0o600);
    let ticks = 0;
    const cpu = process.cpuUsage();
    const start = performance.now();
    const results = [];
    const keepAlive = Buffer.from([ClientGameProt.NO_TIMEOUT.id]);
    for (let round = 0; round < rounds; round++) {
        const match = schedule?.[round];
        const gear = match?.gear ?? spec.gear;
        seed = match?.seed ?? spec.seed + round;
        if (!Number.isSafeInteger(seed) || seed < 0 || (schedule && (!match || ![0, 1].includes(match.side))))
            throw Error('Invalid match');
        frame = -1;
        skipPublication = false;
        const clients = names.map(() => new MemoryClient());
        const players = names.map((name, i) => {
            const p = PlayerLoading.load(name, loadSave(i, gear?.[i]), clients[i]);
            p.members = true;
            clients[i].state = 1;
            World.newPlayers.add(p);
            if (i === 0) World.cycle();
            return p;
        });
        // Second login, then the twelve warmup replies from the paired Lite clients.
        for (let t = 0; t < 13; t++) {
            World.cycle();
            if (t === 1) skipPublication = true;
        }
        for (const [i, p] of players.entries()) {
            if (
                p.slot !== i + 1 ||
                p.x !== (spec.mobile ? spawn(gear?.[i], i).x : 3100 + i) ||
                p.z !== (spec.mobile ? spawn(gear?.[i], i).z : 3540) ||
                (spec.mobile && (p.levels[5] !== 70 || p.invGetSlot(93, 2)?.id !== (gear?.[i].spare ?? 1319))) ||
                p.levels[3] !== 99 ||
                !p.baseLevels.slice(0, 4).every(n => n === 99) ||
                p.invGetSlot(94, 3)?.id !== (gear?.[i].worn[3] ?? 1333) ||
                (gear &&
                    Array.from({ length: 14 }, (_, slot) => slot).some(
                        slot => p.invGetSlot(94, slot)?.id !== gear[i].worn[slot]
                    ))
            )
                throw Error('Bad reset');
        }
        observers = players.map((p, i) => observe(p, players[1 - i], !!spec.mobile, gear?.[i]));
        views = observers.map(read => read(0));
        if (views.some(v => v.food.length !== spec.food)) throw Error('Wrong food');
        const mobile = match?.mobile ?? spec.mobile;
        subjects = players;
        combatMark.fill(false);
        // A tournament can pair an Entangle kit with a melee kit in either seat.
        const field = gear?.some(kit => kit.field);
        landed = field ? [[], []] : undefined;
        poison = field ? [0, 0] : undefined;
        const trial: Trial | undefined =
            match?.epsilon === undefined
                ? undefined
                : { choices: [], history: [], seed: mix(seed, 871), epsilon: match.epsilon };
        const health: number[][] = [];
        const freezeLog: FreezeLog | undefined = match && mobile?.[match.side].freeze ? { offered: 0 } : undefined;
        const snapshot = match?.recordOpponent ? opponentProfile() : undefined;
        const observations: number[][] = [];
        const referee: number[][] = [];
        const step =
            snapshot || mobile?.some(p => p.walkUnder || p.reacquire !== undefined)
                ? [stepLog(), stepLog()]
                : undefined;
        const decide = mobile
            ? mobile.map((plan, i) => {
                  const name = match?.agents?.[i];
                  const log = i === match?.side ? freezeLog : undefined;
                  if (!name) return tactics(plan, i, log, step?.[i]);
                  if (!networks[name] || !plan.tri) throw Error('Unknown tribrid agent');
                  return tactics(
                      { ...plan, network: networks[name], trial: i === match?.side ? trial : undefined },
                      i,
                      log,
                      step?.[i]
                  );
              })
            : match
              ? players.map((_, i) => (i === match.side ? controller(match) : fighter(match.opponent)))
              : spec.safety.map((safety, i) => fighter(safety, i === 0 ? spec.policy : undefined));
        // A counterfactual controller has its own history. Once its first
        // input differs it must be replayed from the seed in its own round.
        const alternatives = match?.alternatives?.map(interventions => {
            const side = match.side;
            const name = match.agents?.[side];
            const network = name && networks[name];
            if (!network || !network.opponent || !mobile?.[side].tri || trial)
                throw Error('Invalid forecast comparison');
            return tactics({ ...mobile[side], network, interventions }, side);
        });
        const differentAt = alternatives?.map(() => -1);
        const records = match ? players.map(() => recorder()) : undefined;
        const stats = field
            ? players.map(() => ({
                  casts: 0,
                  impacts: 0,
                  under: 0,
                  covered: 0,
                  peeks: 0,
                  kite: 0
              }))
            : undefined;
        const lastImpact = [-100, -100],
            hidden = [false, false];
        const audit = match?.measureCombat ? combatAudit(players, match.side) : undefined;
        const first = performance.now();
        let trace = '';
        for (frame = 0; ; frame++) {
            if (
                players.some(
                    (p, i) =>
                        p.slot !== i + 1 || clients[i].state !== 1 || (!mobile && (p.x !== 3100 + i || p.z !== 3540))
                )
            )
                throw Error('Lost fighter');
            // Both actors stay within the same initialized visibility set.
            if (
                mobile &&
                players.some(
                    p =>
                        p.level !== 0 ||
                        p.z < 3518 ||
                        (gear?.[0]?.deep
                            ? p.x < 3073 || p.x > 3134 || p.z > DEEP.z + 6
                            : p.x < 3084 || p.x > 3099 || p.z > 3531)
                )
            )
                throw Error('Left verified mobile arena');
            const hp = players.map(p => p.levels[3]);
            if (trial) health.push(hp);
            stats?.forEach((s, i) => {
                if (!gear?.[i].field) return;
                const v = views[i] as MobileView;
                s.casts = (200 - (v.pack!.find(item => item[1] === 561)?.[2] ?? 0)) / 4;
                if (v.impact) {
                    s.impacts++;
                    lastImpact[i] = frame;
                }
                if (frame - lastImpact[i] >= 12) return;
                const under = v.foe.distance === 0;
                const covered = !under && !isLineOfSight(0, v.foeX!, v.foeZ!, v.x, v.z);
                if (under) s.under++;
                if (covered) s.covered++;
                if (hidden[i] && !under && !covered) s.peeks++;
                hidden[i] = under || covered;
                if (v.foe.distance >= 2 && !covered) s.kite++;
            });
            const outcome = result(views);
            const done = outcome !== null;
            const decisions: MobileAction[] = views.map((v, i) => (done ? null : decide[i](frame, v)));
            if (audit && match) {
                const intent = mobile?.[match.side].freeze?.queue
                    ? freezeLog?.tick
                    : step?.[match.side].intercept?.tick;
                audit.record(frame, views as MobileView[], decisions, intent);
            }
            if (!done && match && alternatives && differentAt) {
                const side = match.side;
                const actual = JSON.stringify(decisions[side]);
                alternatives.forEach((decideOther, j) => {
                    if (differentAt[j] < 0 && JSON.stringify(decideOther(frame, views[side])) !== actual)
                        differentAt[j] = frame;
                });
            }
            if (snapshot && match) {
                const i = match.side;
                const enemy = views[1 - i] as MobileView;
                const hit = combatMark[i];
                observations.push(snapshot(frame, views[i] as MobileView));
                // Referee-only state. Never pass these columns into profile or inference.
                referee.push([enemy.food.length, enemy.energy!, +hit, +(step![1 - i].retreatTick === frame)]);
            }
            const actions = decisions.map(a => (a && 'attack' in a ? a.attack : null));
            // Referee evidence only. Keep freeze timers out of policy observations.
            const frozen = (i: number) => !!field && Number(players[i].getVar(42)) >= World.currentTick - 1;
            if (records) records.forEach((r, i) => r.check(frame, views[i], decisions[i], done, frozen(i)));
            else {
                const rooted = field ? players.map((_, i) => frozen(i)) : undefined;
                trace += JSON.stringify({ seed, tick: frame, hp, actions, views, decisions, rooted }) + '\n';
            }
            if (done) {
                if (fd !== null) writeSync(fd, trace);
                ticks += frame;
                results.push({
                    seed,
                    hp,
                    records,
                    stats,
                    freezeLog,
                    landed,
                    poison,
                    step,
                    differentAt,
                    audit: audit?.finish(),
                    ...(snapshot ? { observations, referee } : {}),
                    ...(trial ? { trial, health } : {}),
                    gear,
                    outcome: mobile ? outcome : undefined,
                    dead: views.map(v => v.dead),
                    ticks: frame,
                    ms: performance.now() - first
                });
                break;
            }
            if (frame >= (gear ? 3000 : 600)) {
                writeFileSync(out + '/failed.jsonl', trace || JSON.stringify({ match, frame, views, records }) + '\n', {
                    flag: 'wx'
                });
                throw Error(`No terminal outcome for seed ${seed}`);
            }
            for (const [i, c] of clients.entries()) {
                const a = decisions[i];
                if (a && 'walk' in a) {
                    const [x, z] = a.walk;
                    c.buffer(Buffer.from([ClientGameProt.MOVE_GAMECLICK.id, 5, 1, x >> 8, x & 255, z >> 8, z & 255]));
                }
                if (a && ('pray' in a || 'special' in a)) {
                    const button = 'special' in a ? 7562 : 5609 + a.pray;
                    c.buffer(Buffer.from([ClientGameProt.IF_BUTTON.id, button >> 8, button & 255]));
                }
                if (a && 'equip' in a)
                    c.buffer(
                        Buffer.from([
                            ClientGameProt.OPHELD2.id,
                            a.equip >> 8,
                            a.equip & 255,
                            0,
                            a.slot,
                            3214 >> 8,
                            3214 & 255
                        ])
                    );
                if (a && 'eat' in a)
                    c.buffer(
                        Buffer.from([
                            ClientGameProt.OPHELD1.id,
                            SHARK >> 8,
                            SHARK & 255,
                            0,
                            a.eat,
                            3214 >> 8,
                            3214 & 255
                        ])
                    );
                if (a && 'charge' in a) c.buffer(Buffer.from([ClientGameProt.IF_BUTTON.id, 1193 >> 8, 1193 & 255]));
                if (a && 'cast' in a)
                    c.buffer(
                        Buffer.from([ClientGameProt.OPPLAYERT.id, 0, a.cast, a.component >> 8, a.component & 255])
                    );
                const target = actions[i];
                if (target !== null) c.buffer(Buffer.from([ClientGameProt.OPPLAYER2.id, 0, target]));
                c.buffer(keepAlive);
            }
            if (audit) audit.cycle();
            else World.cycle();
        }
        for (const p of players) World.removePlayer(p);
        if (World.getTotalPlayers() || World.newPlayers.size) throw Error('Incomplete reset');
    }
    if (fd !== null) closeSync(fd);
    const ms = performance.now() - start;
    writeFileSync(
        out + '/result.json',
        JSON.stringify({
            mode: 'direct',
            food: spec.food,
            safety: spec.mobile ? undefined : spec.safety,
            gear: schedule ? undefined : spec.gear,
            mobile: spec.mobile,
            policy: spec.policy,
            rounds,
            ticks,
            ms,
            tps: (ticks * 1000) / ms,
            cpu: process.cpuUsage(cpu),
            rss: process.memoryUsage.rss(),
            results
        }),
        { flag: 'wx' }
    );
}
