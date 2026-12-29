import { mock } from 'bun:test';
import { endRolls, seedRolls, simulationRoll } from './rolls.js';
import { arenaMap } from './arena-map.js';
// Separate entry point. Only the local bench invokes this process.
import type ClientSocket from '#/server/ClientSocket.js';
import { appendFileSync, existsSync } from 'node:fs';
import Environment from '#/util/Environment.js';
import { WorldStat } from '#/engine/WorldStat.js';
import { barrier, mix, randomStream } from './clock.js';

const raw = process.env.RS_BENCH_SIM;
if (!raw || Environment.node.production || Environment.easyStartup || !/^sp[0-9a-f]{16}$/.test(Environment.node.profile)
    || process.env.LOGIN_SERVER !== 'false' || process.env.WEB_TRANSPORT_WORKER !== 'false') {
    throw new Error('Lockstep requires a disposable offline bench profile');
}
const { seed, account, events, faults, dropAt, traceMining, miningProbe, pvp } = JSON.parse(raw);
if (!Number.isSafeInteger(seed) || !/^sp[0-9a-f]{9}$/.test(account)) throw new Error('Invalid bench seed or account');
const worldSeed = mix(seed, Math.floor(seed / 2 ** 32));
mock.module('#/util/SecureRandom.js', () => ({ secureRandom: simulationRoll }));
const World = (await import('#/engine/World.js')).default;
const { isClientConnected } = await import('#/engine/entity/NetworkPlayer.js');
const { disturbances } = await import('./faults.js');

let anchor: number | undefined;
let acks = 0;
let stopped = false;
function record(kind: string, data: object = {}) {
    appendFileSync(events, JSON.stringify({ kind, tick: World.currentTick, ...data }) + '\n');
}
const chaos = disturbances(World, worldSeed, account, faults, dropAt, record, traceMining);
const originalRandom = Math.random;
if (traceMining) (await import('./mining.js')).traceMining(account, record, miningProbe);
record('engine', { seed, faults });
const combat = pvp ? await import('./pvp.js') : undefined;
if (pvp?.mode === 'direct' && combat) {
    await combat.trainBench(pvp);
    process.exit(0);
}
let combatStart: number | undefined;
let startedAt = 0;
let lastEnd = 0;
let waiting = 0;
let processing = 0;
let npcMs = 0;
World.benchClock = {
    arena: pvp?.mode === 'arena' ? arenaMap(!!pvp.mobile, !!pvp.gear?.[0]?.deep) : undefined,
    // Synchronize the player phase separately during PvP replay. NPC
    // processing and variable login duration otherwise shift the combat rolls.
    beforePlayers: combat ? () => {
        if (combatStart === undefined && existsSync(events + '.attack')) {
            combatStart = World.currentTick;
            record('attack');
        }
        if (combatStart !== undefined) {
            combat.seedPlayers(seed, World.currentTick - combatStart);
        }
    } : undefined,
    begin() {
        const tick = World.currentTick;
        if (pvp) {
            startedAt = performance.now();
            if (lastEnd) waiting += startedAt - lastEnd;
        }
        // Only the synchronous world cycle draws from this stream. In particular,
        // network handshakes, workers and the account generator keep their own RNG.
        const n = tick - (anchor ?? 0);
        Math.random = randomStream(mix(worldSeed, n));
        seedRolls(worldSeed, n);
        if (!stopped && existsSync(events + '.stop')) {
            stopped = true;
            record('checkpoint', { acks });
        }
        if (!stopped) chaos.begin(n);
    },

    holdInput: player => !stopped && chaos.holdInput(player),
    refuseLogin: chaos.refuseLogin,

    schedule(next) {
        Math.random = originalRandom;
        endRolls();
        const clients: ClientSocket[] = [];
        for (const player of World.playerLoop.all()) {
            if (!isClientConnected(player) || player.client.state !== 1) continue;
            if (anchor === undefined && player.username === account) {
                anchor = World.currentTick;
                record('anchor');
            }
            clients.push(player.client);
        }
        if (pvp && clients.length === 2) {
            lastEnd = performance.now();
            processing += lastEnd - startedAt;
            npcMs += World.lastCycleStats[WorldStat.NPC];
            if (World.currentTick % 10 === 0) record('profile', {
                processing, waiting, npcMs, npcs: World.getTotalNpcs(), rss: process.memoryUsage.rss(),
                cpu: process.cpuUsage()
            });
        }
        const ready = barrier(clients);
        const poll = () => {
            if (World.shutdownTick !== -1) return next();
            // Don't spend simulated ticks on boot, login I/O or save I/O. A dead
            // participant never earns a timeout ack. The engine watchdog reports stalls.
            // The second login must be exactly one tick after the first.
            // Health regeneration timers begin at login, even before any attack.
            if (pvp && clients.length === 1 && !World.newPlayers.size && !existsSync(events + '.attack')) {
                setTimeout(poll, 1);
                return;
            }
            if (!ready() || World.loginRequests.size || World.logoutRequests.size) {
                setTimeout(poll, 1);
                return;
            }
            if (!clients.length && !World.newPlayers.size && !chaos.refuseLogin()) {
                setTimeout(poll, 4);
                return;
            }
            if (clients.length && clients.every(c => c.state === 1)) {
                acks++;
                if (acks === 1 || acks % 100 === 0) record('barrier', { acks, clients: clients.length });
            }
            next();
        };
        setImmediate(poll);
    }
};
await import('#/app.js');
