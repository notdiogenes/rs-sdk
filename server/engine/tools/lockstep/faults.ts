// The environment is scoped to one fixture. Only actual disturbances generate
// observations. A requested switch alone is never evidence of a recovery.
import type World from '#/engine/World.js';
import { isClientConnected, type NetworkPlayer } from '#/engine/entity/NetworkPlayer.js';
import { randomStream } from './clock.js';
import { simDoorsInit, simDoorsTick } from './doors.js';
import { competitors } from './resources.js';

export function disturbances(world: typeof World, seed: number, account: string, faults: string[],
    dropAt: number | null, record: (kind: string, data?: object) => void, traceMining = false) {
    const jitter = randomStream(seed ^ 0x1a7e);
    const drop = randomStream(seed ^ 0x51e6);
    const held = new WeakMap<NetworkPlayer, number>();
    let downUntil = 0;
    const schedule = new Map<number, string>();
    if (faults.includes('drop')) schedule.set(dropAt ?? 100 + Math.floor(drop() * 1400), 'drop');
    if (faults.includes('restart')) schedule.set(dropAt ?? 1500 + Math.floor(drop() * 1500), 'restart');
    let compete: ReturnType<typeof competitors> | undefined;
    return {
        begin(n: number) {
            const now = world.currentTick;
            if (now === 0) {
                if (faults.includes('doors')) record('doors', { changed: simDoorsInit(world, seed) });
                if (faults.includes('compete')) compete = competitors(world, seed, traceMining ? record : undefined);
            }
            if (faults.includes('doors')) {
                const changed = simDoorsTick(world);
                if (changed) record('flip', { changed });
            }
            if (compete && n > 0 && n % 20 === 0) {
                const counts = compete(account);
                if (counts.rocks + counts.trees) record('compete', counts);
            }
            const kind = schedule.get(n);
            if (kind === undefined) return;
            let closed = 0;
            for (const player of world.playerLoop.all()) {
                if (!isClientConnected(player) || player.client.state !== 1) continue;
                if (kind === 'drop' && player.username !== account) continue;
                player.client.terminate();
                closed++;
            }
            if (closed) {
                schedule.delete(n);
                if (kind === 'restart') downUntil = now + 30;
                record(kind, { closed });
            }
        },
        refuseLogin: () => world.currentTick < downUntil,
        holdInput(player: NetworkPlayer) {
            if (!faults.includes('jitter') || player.username !== account) return false;
            const release = held.get(player);
            if (release !== undefined) {
                if (world.currentTick < release) return true;
                held.delete(player);
                return false;
            }
            // A one-byte frame is just the Lite ack. Count only actual input delays.
            if (player.client.available <= 1 || jitter() >= 0.15) return false;
            const ticks = 1 + Math.floor(jitter() * 2);
            held.set(player, world.currentTick + ticks);
            record('jitter', { ticks });
            return true;
        }
    };
}
