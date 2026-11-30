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
