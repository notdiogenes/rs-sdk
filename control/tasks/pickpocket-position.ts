import { auditEvent } from '../../sdk/audit-trace';
import type { ScriptContext } from '../../sdk/runner';
import type { pocketMotion } from './pickpocket-motion';
import type { NearbyNpc } from '../../sdk/types';

// human_pickpocket in server/content/pack/seq.pack. Observations work across
// shared adapters and dedicated clients without an account registry.
const picking = 881;
const sides = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
const key = (name: string) => name.toLowerCase().replaceAll('_', ' ');

export function pocketFormation({ sdk }: ScriptContext, motion?: ReturnType<typeof pocketMotion>) {
    let target = '';
    let attempts = 0;
    let previousTick = -1;
    const seen = new Map<string, number>();
    const routes = new Map<string, boolean>();

    return async function position(npc: NearbyNpc) {
        const state = sdk.getState();
        const player = state?.player;
        if (!state || !player?.name || npc.distance > 5 || !state.nearbyPlayers?.length) return false;
        const id = [player.lifeId, player.level, npc.id, npc.index].join('/');
        if (id !== target || state.tick - previousTick > 24) {
            target = id;
            seen.clear();
            attempts = 0;
        }
        previousTick = state.tick;
        const x = npc.tileX ?? npc.x;
        const z = npc.tileZ ?? npc.z;
        const name = key(player.name);
        const here = state.nearbyPlayers.filter(p => p.name && p.reachable !== false &&
            Math.max(Math.abs(p.x - x), Math.abs(p.z - z)) <= 4);
        for (const p of here) {
            if (p.animId === picking && Math.max(Math.abs(p.x - x), Math.abs(p.z - z)) <= 2)
                seen.set(key(p.name), state.tick);
        }
        for (const [peer, tick] of seen) if (state.tick - tick > 24) seen.delete(peer);
        const members = here.filter(p => seen.has(key(p.name)) && key(p.name) !== name);
        if (!members.length) return false;
        const rank = members.filter(p => key(p.name) < name).length;
        // Additional players can keep picking without displacing the ring.
        if (rank >= sides.length || attempts >= 3) {
            attempts = 0;
            return false;
        }

        // Keep a free side already occupied by this player. On a stacked
        // tile the first name stays and the others spread out.
        const standing = (tx: number, tz: number) => tx === player.worldX && tz === player.worldZ;
        const occupied = (tx: number, tz: number) => here.some(p =>
            p.x === tx && p.z === tz && (!standing(tx, tz) || !seen.has(key(p.name)) || key(p.name) < name));
        const order = sides.map((_, i) => sides[(rank + i) % sides.length]!);
        const current = order.findIndex(([dx, dz]) => standing(x + dx, z + dz));
        if (current > 0) order.unshift(...order.splice(current, 1));
        for (const [dx, dz] of order) {
            const tx = x + dx, tz = z + dz;
            if (occupied(tx, tz)) continue;
            const edge = [player.level, x, z, dx, dz].join('/');
            let open = routes.get(edge);
            if (open === undefined) {
                // A one-waypoint route from the NPC rejects detours around walls.
                open = await sdk.canRouteToTile(player.level, x, z, tx, tz, 1);
                if (routes.size >= 128) routes.clear();
                routes.set(edge, open);
            }
            if (!open) continue;
            if (standing(tx, tz)) break;
            const live = sdk.getState();
            if (live?.tick !== state.tick || live.player?.lifeId !== player.lifeId || live.player?.isDead ||
                !live.nearbyNpcs.some(n => n.index === npc.index && n.id === npc.id &&
                    (n.tileX ?? n.x) === x && (n.tileZ ?? n.z) === z)) break;
            attempts++;
            const observation = motion?.observe(npc, true);
            let sent;
            try {
                sent = await sdk.sendWalk(tx, tz, true);
                if (sent.success && sdk.getState()?.tick === state.tick) await sdk.waitForTicks(1);
            } finally {
                observation?.unsubscribe();
            }
            auditEvent('decision', 'pickpocket-position', {
                target: npc.index, rank, groupSize: members.length + 1, x, z, tx, tz, attempts, sent: sent.success,
                pocketTiming: sent.success ? observation?.timing : undefined,
            });
            if (!sent.success) break;
            return true;
        }
        attempts = 0;
        return false;
    };
}
