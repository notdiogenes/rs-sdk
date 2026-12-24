import type { NearbyNpc } from '../../sdk/types';

export function closestNpc(npcs: readonly NearbyNpc[], name: RegExp, option: RegExp,
    combat = false, eligible?: (npc: NearbyNpc) => boolean): NearbyNpc | undefined {
    let best: NearbyNpc | undefined;
    for (const npc of npcs) {
        if (!name.test(npc.name) || npc.reachable === false ||
            !npc.optionsWithIndex.some(entry => option.test(entry.text)) ||
            (combat && npc.inCombat) || (eligible && !eligible(npc))) continue;
        // Strict comparison keeps the first matching NPC on distance ties.
        if (!best || npc.distance < best.distance) best = npc;
    }
    return best;
}
