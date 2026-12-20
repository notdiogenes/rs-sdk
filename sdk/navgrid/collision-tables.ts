import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';

type CollisionData = { zones: number[][]; tiles: number[][]; doors: number[][] };
let zones: Int32Array | undefined;

function flatten(rows: number[][], width: number): Int32Array {
    const result = new Int32Array(rows.length * width);
    for (const [index, row] of rows.entries()) result.set(row, index * width);
    return result;
}

// Use the RS SDK world's collision data in the isolated toolkit planner.
export function loadCollisionTables() {
    const data = JSON.parse(readFileSync(new URL('../collision-data.json', import.meta.url), 'utf8')) as CollisionData;
    zones ??= flatten(data.zones, 3);
    return { zones, tiles: flatten(data.tiles, 4), doors: flatten(data.doors, 6) };
}

export function collisionZones(): Int32Array {
    return zones ?? loadCollisionTables().zones;
}

// The walking export omits projectile clipping. See server/engine/tools/map/ExportNpcSight.ts.
// Both initializers write to the same rsmod instance, so merge sight in either load order.
export function projectileFlags() {
    const data = gunzipSync(readFileSync(new URL('npc-sight.bin.gz', import.meta.url)));
    const offsets = new Map<number, number>();
    const block = 4 + 64 * 2;
    if (!data.length || data.length % block) throw new Error('Invalid projectile collision data.');
    for (let i = 0; i < data.length; i += block) offsets.set(data.readUInt32LE(i), i + 4);
    return (level: number, x: number, z: number) => {
        const offset = offsets.get((level << 28) | ((x & ~7) << 14) | (z & ~7));
        return offset === undefined ? 0 : data.readUInt16LE(offset + 2 * ((x & 7) + (z & 7) * 8)) << 9;
    };
}
