import { getPlayerLocations, playerLocationFromSnapshot } from '../sdk/player-locations';
import type { DashboardWorkerApiRuntime } from './dashboard-worker-api';

type Reader = Pick<DashboardWorkerApiRuntime, 'snapshot' | 'botDiagnostics' | 'commands'>;

// The cached dashboard snapshot supplies membership and control modes only.
// Use the game server's one-second sample, including players on external clients.
// A local fleet without a world feed must never consult the public game server.
export async function fleetPositions(runtime: Reader, readWorld = getPlayerLocations) {
    const { bots } = await runtime.snapshot();
    const world = bots.some(bot => bot.worldPresence !== undefined) ? await readWorld() : null;
    const rows = await Promise.all(bots.map(async bot => {
        const mode = bot.controlMode ?? (bot.manualControl ? 'manual' : 'managed');
        const base = { name: bot.name, mode };
        const reading = playerLocationFromSnapshot(world, bot.name);
        if (reading.status === 'online') {
            const { x, z, level } = reading.position;
            return { ...base, status: 'online', position: { x, z, level } };
        }
        if (reading.status === 'offline') return { ...base, status: 'offline' };

        // Keep managed bots visible during a feed outage. Never turn a stale
        // dashboard location into a live marker or infer an external logout.
        if (mode === 'managed' || mode === 'browser') {
            const report = await runtime.botDiagnostics(bot.name).catch(() => null) as {
                reading?: { game?: { availability: string; player?: { x: number; z: number; plane: number } } };
            } | null;
            const game = report?.reading?.game;
            const player = game?.player;
            if (game?.availability === 'live' && player && [player.x, player.z, player.plane].every(Number.isSafeInteger)
                && player.plane >= 0 && player.plane <= 3) {
                return { ...base, status: 'online', position: { x: player.x, z: player.z, level: player.plane } };
            }
            if (game?.availability === 'offline') return { ...base, status: 'offline' };
        }
        return { ...base, status: 'unknown' };
    }));
    return { bots: rows, sampledAt: world?.sampledAt ?? Date.now(), source: world ? 'world' : 'client',
        canTravel: runtime.commands?.supportsTravel === true };
}
