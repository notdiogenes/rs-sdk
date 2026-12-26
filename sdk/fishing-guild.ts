import type { BotSDK } from './index';
import type { ActionResult, BotWorldState } from './types';

type Tile = { x: number; z: number };
type Approach = (tile: Tile) => Promise<ActionResult>;
const gate = { x: 2611, z: 3394 };
const outside = { x: gate.x, z: gate.z - 1 };

// Retain the fishing script's work area for resuming trips. For actual
// crossings require a landing at the gate, not just a tile in this rectangle.
export function insideFishingGuild(state: BotWorldState) {
    const p = state.player;
    return !!p && p.level === 0 && p.worldX >= 2584 && p.worldX <= 2619 && p.worldZ >= gate.z && p.worldZ <= 3426;
}

/** A compacted waypoint leg can pass through the entrance without naming the door. */
export function fishingGuildCrossing(from: Tile, to: Tile) {
    if ((from.z >= gate.z) === (to.z >= gate.z)) return;
    const x = from.x + (to.x - from.x) * (gate.z - 0.5 - from.z) / (to.z - from.z);
    if (Math.abs(x - gate.x) <= 0.5) return to.z >= gate.z ? 'enter' : 'leave';
}

export async function crossFishingGuild(
    sdk: Pick<BotSDK, 'getState' | 'scanNearbyLocs' | 'sendWalk' | 'sendInteractLoc' | 'waitForCondition' | 'waitForTicks'>,
    direction: 'enter' | 'leave', approach: Approach,
): Promise<ActionResult> {
    const initial = sdk.getState()?.player;
    const entering = direction === 'enter';
    const stand = entering ? outside : gate;
    const active = (s?: BotWorldState | null) => !!s?.player && s.inGame !== false && !s.player.isDead &&
        s.player.level === 0 && s.player.lifeId === initial?.lifeId;
    const interrupted = { success: false, reason: 'interrupted', message: 'Player state changed at the Fishing Guild entrance.' };
    const landed = (s: BotWorldState) => active(s) && s.player!.worldX === gate.x &&
        Math.abs(s.player!.worldZ - (entering ? gate.z : outside.z)) <= 1 && (s.player!.worldZ >= gate.z) === entering;
    const atDoor = (s: BotWorldState) => s.player?.worldX === stand.x && s.player.worldZ === stand.z;
    const observe = async (predicate: (s: BotWorldState) => boolean) => {
        await sdk.waitForCondition(s => !active(s) || predicate(s), 4000, { expectedTimeout: true }).catch(error => {
            if (!(error instanceof Error) || error.message !== 'waitForCondition timed out') throw error;
        });
    };
    // Keep a distant approach out of the generic walker's door scan. Send
    // the final approach directly so it cannot recursively trigger recovery.
    const staging = entering ? { x: 2613, z: 3376 } : { x: gate.x, z: 3398 };
    if (!initial || initial.isDead) return interrupted;
    if (initial.level !== 0 || Math.abs(initial.worldX - gate.x) > 4 ||
        initial.worldZ < Math.min(staging.z, stand.z) || initial.worldZ > Math.max(staging.z, stand.z)) {
        const result = await approach(staging);
        if (!result.success) return result;
    }
    for (let attempt = 0; attempt < 6; attempt++) {
        const state = sdk.getState();
        if (!state || !active(state)) return interrupted;
        if (landed(state)) break;
        const locs = await sdk.scanNearbyLocs(8);
        const current = sdk.getState();
        if (!current || !active(current)) return interrupted;
        if (landed(current)) break;
        const closed = locs.find(loc => loc.level === 0 && loc.x === gate.x && loc.z === gate.z && loc.id === 2025);
        const open = locs.some(loc => loc.level === 0 && loc.x === outside.x && loc.z === outside.z && loc.id === 1535);
        if (open) {
            const sent = await sdk.sendWalk(gate.x, entering ? gate.z + 1 : outside.z - 1, false);
            if (sent.success) await observe(landed);
        } else if (!atDoor(current)) {
            const sent = await sdk.sendWalk(stand.x, stand.z, true);
            if (sent.success) await observe(s => atDoor(s) || landed(s));
        } else if (closed) {
            const sent = await sdk.sendInteractLoc(closed.x, closed.z, closed.id, 1);
            if (sent.success) await observe(landed);
        }
        const next = sdk.getState();
        if (!next || !active(next)) return interrupted;
        if (landed(next)) break;
        await sdk.waitForTicks(1);
    }
    const end = sdk.getState();
    if (!end || !active(end)) return interrupted;
    return landed(end) ? { success: true, message: 'Crossed the Fishing Guild entrance.' }
        : { success: false, reason: 'unconfirmed_transition', message: 'Crossing the Fishing Guild entrance was not confirmed.' };
}
