import type { RouteRequest, RouteReply } from './planner-client';

// Owned by one planner instance. Only cache positive, already-in-range melee
// geometry. The task still checks the live NPC, player and life before sending.
export function npcReachCache() {
    const proven = new Map<string, number>();
    return async (request: Request) => {
        const query = await request.clone().json().catch(() => null) as
            (RouteRequest & { queuedAt: number; queueDeadline: number }) | null;
        if (!query?.from || !query.to || !query.opts || query.opts.npcRange !== undefined) return;
        const { id, from, to, opts: { npcSize }, queuedAt, queueDeadline } = query;
        if (npcSize !== 1 || from.level !== to.level || !Number.isSafeInteger(id)
            || ![from.level, from.x, from.z, to.x, to.z].every(Number.isSafeInteger)
            || Math.abs(from.x - to.x) + Math.abs(from.z - to.z) !== 1
            || !Number.isFinite(queuedAt) || !Number.isFinite(queueDeadline)
            || Date.now() >= queueDeadline || request.signal.aborted) return;
        const key = [from.level, from.x, from.z, to.x, to.z].join(',');
        const pid = proven.get(key);
        return {
            hit: pid === undefined ? undefined : Response.json({
                id, plan: null, npcStand: { x: from.x, z: from.z, level: from.level }, hotTransportCatalog: true,
                shared: { pid, queueMs: Math.max(0, Date.now() - queuedAt), searchMs: 0, cached: true },
            }),
            remember(reply: RouteReply) {
                const stand = reply?.npcStand;
                if (reply?.id !== id || reply.error || reply.reason || reply.plan !== null ||
                    stand?.level !== from.level || stand.x !== from.x || stand.z !== from.z ||
                    !reply.shared || !Number.isSafeInteger(reply.shared.pid)) return;
                if (proven.size >= 256) proven.delete(proven.keys().next().value!);
                proven.set(key, reply.shared.pid);
            },
        };
    };
}
