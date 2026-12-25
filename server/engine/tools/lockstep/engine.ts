// Separate entry point. Only the local bench invokes this process.
import type ClientSocket from '#/server/ClientSocket.js';
import { appendFileSync, existsSync } from 'node:fs';
import Environment from '#/util/Environment.js';
import { barrier, mix, randomStream } from './clock.js';

const raw = process.env.RS_BENCH_SIM;
if (!raw || Environment.node.production || Environment.easyStartup || !/^sp[0-9a-f]{16}$/.test(Environment.node.profile)
    || process.env.LOGIN_SERVER !== 'false' || process.env.WEB_TRANSPORT_WORKER !== 'false') {
    throw new Error('Lockstep requires a disposable offline bench profile');
}
const { seed, account, events, faults, dropAt, traceMining, miningProbe } = JSON.parse(raw);
if (!Number.isSafeInteger(seed) || !/^sp[0-9a-f]{9}$/.test(account)) throw new Error('Invalid bench seed or account');
const worldSeed = mix(seed, Math.floor(seed / 2 ** 32));
const World = (await import('#/engine/World.js')).default;
const { isClientConnected } = await import('#/engine/entity/NetworkPlayer.js');
const JavaRandom = (await import('#/util/JavaRandom.js')).default;
const { disturbances } = await import('./faults.js');

let anchor: number | undefined;
let acks = 0;
let stopped = false;
function record(kind: string, data: object = {}) {
    appendFileSync(events, JSON.stringify({ kind, tick: World.currentTick, ...data }) + '\n');
}
const chaos = disturbances(World, worldSeed, account, faults, dropAt, record, traceMining);
const originalRandom = Math.random;
const resetDraws = traceMining ? (await import('./mining.js')).traceMining(account, record, miningProbe) : undefined;
record('engine', { seed, faults });
World.benchClock = {
    begin() {
        const tick = World.currentTick;
        // Only the synchronous world cycle draws from this stream. In particular,
        // network handshakes, workers and the account generator keep their own RNG.
        const n = tick - (anchor ?? 0);
        Math.random = randomStream(mix(worldSeed, n));
        JavaRandom.setSeed(mix(worldSeed ^ 0x5bd1e995, n) & 0x7fffffff);
        resetDraws?.();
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
        const clients: ClientSocket[] = [];
        for (const player of World.playerLoop.all()) {
            if (!isClientConnected(player) || player.client.state !== 1) continue;
            if (anchor === undefined && player.username === account) {
                anchor = World.currentTick;
                record('anchor');
            }
            clients.push(player.client);
        }
        const ready = barrier(clients);
        const poll = () => {
            if (World.shutdownTick !== -1) return next();
            // Don't spend simulated ticks on boot, login I/O or save I/O. A dead
            // participant never earns a timeout ack. The engine watchdog reports stalls.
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
