import type { NearbyLoc } from '../../../sdk/types';

// Plane 0 of m55_151. Each passage has a double door at BOTH ends.
// Coordinates are the left leaves in map-square units, in door bit order.
export const X = 3520;
export const Z = 9664;
const GRID = [['SW', 'S', 'SE'], ['W', 'C', 'E'], ['NW', 'N', 'NE']] as const;
export type Room = typeof GRID[number][number];
export type Door = readonly [room: Room, x: number, z: number];
type Passage = readonly [Door, Door];
export const PASSAGES: readonly Passage[] = [
    [['NW', 15, 54], ['NE', 49, 54]], [['SW', 8, 14], ['NW', 8, 48]],
    [['NW', 14, 41], ['W', 15, 37]], [['NW', 21, 47], ['N', 25, 48]],
    [['N', 31, 41], ['C', 32, 37]], [['N', 38, 47], ['NE', 42, 48]],
    [['NE', 48, 41], ['E', 49, 37]], [['SE', 55, 13], ['NE', 55, 47]],
    [['W', 21, 30], ['C', 25, 31]], [['C', 38, 30], ['E', 42, 31]],
    [['W', 14, 24], ['SW', 15, 20]], [['C', 31, 24], ['S', 32, 20]],
    [['E', 48, 24], ['SE', 49, 20]], [['SW', 21, 13], ['S', 25, 14]],
    [['S', 38, 13], ['SE', 42, 14]], [['SW', 14, 7], ['SE', 48, 7]],
];

export function room(x: number, z: number): Room | null {
    const dx = x - X - 9, dz = z - Z - 8;
    if (dx < 0 || dz < 0 || dx % 17 >= 12 || dz % 17 >= 12) return null;
    return GRID[Math.floor(dz / 17)]?.[Math.floor(dx / 17)] ?? null;
}

/** A double door retains its map IDs while changing the options visible
 * to this player. Inactive replacements (6713/6732) are different locs. */
export function leaf(loc: NearbyLoc, passage: number, [side, x, z]: Door) {
    if (loc.level !== 0) return false;
    const dx = loc.x - X - x, dz = loc.z - Z - z;
    if (loc.id === 6735 + passage) return !dx && !dz;
    // Rotating the offset of the right leaf points into the adjoining room.
    return loc.id === 6716 + passage && Math.abs(dx) + Math.abs(dz) === 1 &&
        room(X + x - dz, Z + z + dx) === side;
}

/** Both ends share one lock. Plan only through passages with positive
 * evidence in this scan. The selected end still needs a live Open action. */
export function visibleLocks(locs: NearbyLoc[]): number {
    let open = 0, blocked = 0;
    for (const loc of locs) {
        const i = loc.id >= 6735 ? loc.id - 6735 : loc.id - 6716;
        if (!PASSAGES[i]?.some(end => leaf(loc, i, end))) continue;
        if (loc.optionsWithIndex.some(o => /^open$/i.test(o.text) && o.opIndex === 1)) open |= 1 << i;
        else blocked |= 1 << i;
    }
    return (~open | blocked) & 0xffff;
}

// A passage index is a distinct location from either adjoining room. This
// also identifies which leaf to aim for after reconnecting between doors.
export type Section = Room | number;
export function section(x: number, z: number): Section | null {
    const here = room(x, z);
    if (here) return here;
    const dx = x - X, dz = z - Z;
    if (dx < 0 || dx > 63 || dz < 0 || dz > 63) return null;
    if (dz >= 54) return 0;
    if (dx <= 8) return 1;
    if (dx >= 55) return 7;
    if (dz <= 7) return 15;
    const passage = PASSAGES.findIndex(([[, ax, az], [, bx, bz]]) =>
        dx >= Math.min(ax, bx) && dx <= Math.max(ax, bx) &&
        dz >= Math.min(az, bz) && dz <= Math.max(az, bz));
    return passage < 0 ? null : passage;
}

export type Crossing = { passage: number; door: Door; to: Section };
export function exits(from: Section, locked: number): Crossing[] {
    const steps: Crossing[] = [];
    PASSAGES.forEach((ends, passage) => {
        if ((locked & (1 << passage)) !== 0) return;
        for (const door of ends) {
            if (from === passage) steps.push({ passage, door, to: door[0] });
            if (from === door[0]) steps.push({ passage, door, to: passage });
        }
    });
    return steps;
}

/** Shortest route in individual crossings, recomputed after every change of layout. */
export function route(from: Section, to: Room, locked: number): Crossing[] | null {
    const seen = new Map<Section, Crossing[]>([[from, []]]);
    for (const [at, path] of seen) {
        if (at === to) return path;
        for (const step of exits(at, locked)) {
            if (!seen.has(step.to)) seen.set(step.to, [...path, step]);
        }
    }
    return null;
}
