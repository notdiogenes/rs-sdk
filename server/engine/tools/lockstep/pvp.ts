// Local-only, stationary melee benchmark. No listening socket, login or policy access to a World.
import { readFileSync, writeFileSync, openSync, closeSync, writeSync } from 'node:fs';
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

export async function trainBench(spec: { names: string[]; profile: string; out: string; seed: number; rounds: number }) {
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
    const saves = names.map(name => readFileSync(`data/players/${profile}/${name}.sav`));
    let frame = -1;
    let seed = spec.seed;
    World.benchClock = {
        arena: { x: 3100, z: 3540 },
        begin() {},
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
    // Suppress periodic saves too. This process never resumes a simulated character.
    World.checkpointPlayers = () => new Map();
    const fd = openSync(out + '/frames.jsonl', 'wx', 0o600);
    let ticks = 0;
    const cpu = process.cpuUsage();
    const start = performance.now();
    const results = [];
    const keepAlive = Buffer.from([ClientGameProt.NO_TIMEOUT.id]);
    for (let round = 0; round < rounds; round++) {
        seed = spec.seed + round;
        frame = -1;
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
        for (let t = 0; t < 13; t++) World.cycle();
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
        const first = performance.now();
        let trace = '';
        for (frame = 0; ; frame++) {
            if (players.some((p, i) => p.slot !== i + 1 || clients[i].state !== 1 || p.x !== 3100 + i || p.z !== 3540))
                throw Error('Lost fighter');
            const hp = players.map(p => p.levels[3]);
            const actions = frame === 0 ? [2, 1] : [null, null];
            trace += JSON.stringify({ seed, tick: frame, hp, actions }) + '\n';
            if (hp.includes(0)) {
                writeSync(fd, trace);
                ticks += frame;
                results.push({ seed, hp, ticks: frame, ms: performance.now() - first });
                break;
            }
            if (frame >= 600) throw Error('No knockout');
            for (const [i, c] of clients.entries()) {
                const target = actions[i];
                if (target !== null) c.buffer(Buffer.from([ClientGameProt.OPPLAYER2.id, 0, target]));
                c.buffer(keepAlive);
            }
            World.cycle();
        }
        for (const p of players) World.removePlayer(p);
        if (World.getTotalPlayers() || World.newPlayers.size) throw Error('Incomplete reset');
    }
    closeSync(fd);
    const ms = performance.now() - start;
    writeFileSync(
        out + '/result.json',
        JSON.stringify({
            mode: 'direct',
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
