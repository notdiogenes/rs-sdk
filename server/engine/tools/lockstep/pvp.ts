// Local-only, stationary melee benchmark. No listening socket, login or policy access to a World.
import { readFileSync, writeFileSync, openSync, closeSync, writeSync } from 'node:fs';
import type Player from '#/engine/entity/Player.js';
import { PlayerInfoProt } from '#/network/rsbuf/index.js';
import { fighter, SHARK, HUMAN_DEATH, type View, type MealPolicy } from './duel.js';
import { controller, recorder, type Match } from './experiment.js';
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
function observe(self: Player, other: Player) {
    const inv = self.getInventory(93)!;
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
                if (other.masks & PlayerInfoProt.DAMAGE) hits.push({ type: 'damage_dealt', damage: other.hitmarkDamage });
                if (other.masks & PlayerInfoProt.DAMAGE2) hits.push({ type: 'damage_dealt', damage: other.hitmark2Damage });
            }
        }
        const food = [];
        for (let s = 0; s < inv.items.length; s++) if (inv.items[s]?.id === SHARK) food.push(s);
        return {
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
    const saves = names.map(name => readFileSync(`data/players/${profile}/${name}.sav`));
    let frame = -1;
    let stationary = false;
    let observers: ReturnType<typeof observe>[] = [];
    let views: View[] = [];
    let seed = spec.seed;
    World.benchClock = {
        arena: { x: 3100, z: 3540 },
        begin() {},
        stationaryFrame() {
            if (frame >= 0) views = observers.map(read => read(frame + 1));
            return stationary;
        },
        beforePlayers() {
            if (frame >= 0) seedPlayers(seed, frame);
        },
        holdInput: () => false,
        refuseLogin: () => false,
        schedule() {} // driven synchronously below
    };
    await World.start(false, false);
    World.invs.clear();
    if (World.getTotalNpcs() || Environment.GE_ENABLED) throw Error('Expected a trimmed arena');
    // Only the local instance discards results at KO. Always reload fresh player objects.
    World.flushPlayer = () => {};
    const fd = schedule ? null : openSync(out + '/frames.jsonl', 'wx', 0o600);
    let ticks = 0;
    const cpu = process.cpuUsage();
    const start = performance.now();
    const results = [];
    const keepAlive = Buffer.from([ClientGameProt.NO_TIMEOUT.id]);
    for (let round = 0; round < rounds; round++) {
        const match = schedule?.[round];
        seed = match?.seed ?? spec.seed + round;
        if (!Number.isSafeInteger(seed) || seed < 0 || (schedule && (!match || ![0, 1].includes(match.side))))
            throw Error('Invalid match');
        frame = -1;
        stationary = false;
        const clients = names.map(() => new MemoryClient());
        const players = names.map((name, i) => {
            const p = PlayerLoading.load(name, new Packet(saves[i].slice()), clients[i]);
            p.members = true;
            clients[i].state = 1;
            World.newPlayers.add(p);
            if (i === 0) World.cycle();
            return p;
        });
        // Second login, then the twelve warmup replies from the paired Lite clients.
        for (let t = 0; t < 13; t++) {
            World.cycle();
            if (t === 1) stationary = true;
        }
        for (const [i, p] of players.entries()) {
            if (
                p.slot !== i + 1 ||
                p.x !== 3100 + i ||
                p.z !== 3540 ||
                p.levels[3] !== 99 ||
                !p.baseLevels.slice(0, 4).every(n => n === 99) ||
                p.invGetSlot(94, 3)?.id !== 1333
            )
                throw Error('Bad reset');
        }
        observers = players.map((p, i) => observe(p, players[1 - i]));
        views = observers.map(read => read(0));
        if (views.some(v => v.food.length !== spec.food)) throw Error('Wrong food');
        const decide = match
            ? players.map((_, i) => (i === match.side ? controller(match) : fighter(match.opponent)))
            : spec.safety.map((safety, i) => fighter(safety, i === 0 ? spec.policy : undefined));
        const records = match ? players.map(() => recorder()) : undefined;
        const first = performance.now();
        let trace = '';
        for (frame = 0; ; frame++) {
            if (players.some((p, i) => p.slot !== i + 1 || clients[i].state !== 1 || p.x !== 3100 + i || p.z !== 3540))
                throw Error('Lost fighter');
            const hp = players.map(p => p.levels[3]);
            const done = views.some(v => v.dead);
            const decisions = views.map((v, i) => (done ? null : decide[i](frame, v)));
            const actions = decisions.map(a => (a && 'attack' in a ? a.attack : null));
            if (records) records.forEach((r, i) => r.check(frame, views[i], decisions[i], done));
            else trace += JSON.stringify({ seed, tick: frame, hp, actions, views, decisions }) + '\n';
            if (done) {
                if (fd !== null) writeSync(fd, trace);
                ticks += frame;
                results.push({
                    seed,
                    hp,
                    records,
                    dead: views.map(v => v.dead),
                    ticks: frame,
                    ms: performance.now() - first
                });
                break;
            }
            if (frame >= 600) {
                writeFileSync(out + '/failed.jsonl', trace, { flag: 'wx' });
                throw Error(`No knockout for seed ${seed}`);
            }
            for (const [i, c] of clients.entries()) {
                const a = decisions[i];
                if (a && 'eat' in a)
                    c.buffer(
                        Buffer.from([ClientGameProt.OPHELD1.id, SHARK >> 8, SHARK & 255, 0, a.eat, 3214 >> 8, 3214 & 255])
                    );
                const target = actions[i];
                if (target !== null) c.buffer(Buffer.from([ClientGameProt.OPPLAYER2.id, 0, target]));
                c.buffer(keepAlive);
            }
            World.cycle();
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
            safety: spec.safety,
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
