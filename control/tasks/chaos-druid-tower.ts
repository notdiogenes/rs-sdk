export type TowerTile = { x: number; z: number };

export const towerFloor = (x: number, z: number) => x >= 2560 && x <= 2564 && z >= 3354 && z <= 3358;
export const tileDistance = (a: TowerTile, b: TowerTile) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);

// Walkable ground-floor tiles inside the locked Ardougne tower (m40_52.jm2).
// The two obstructions on the middle row and the furniture along the walls
// leave clear cardinal routes around them. The exterior door tile is x=2565.
const columnsByRow: Readonly<Record<number, readonly number[]>> = {
    3355: [2560, 2561, 2562, 2563, 2564],
    3356: [2561, 2563, 2564],
    3357: [2560, 2561, 2562, 2563, 2564],
    3358: [2563],
};
const tiles = Object.entries(columnsByRow).flatMap(([z, xs]) => xs.map(x => ({ x, z: Number(z) })));

export function towerRoute(start: TowerTile, target: TowerTile, range: 0 | 1 = 0): TowerTile[] | undefined {
    const matches = (tile: TowerTile) => tileDistance(tile, target) <= range;
    const startTile = tiles.find(tile => tileDistance(tile, start) === 0);
    if (!startTile || !tiles.some(tile => tileDistance(tile, target) === 0)) return;
    if (matches(start)) return [];

    const seen = new Set([startTile]);
    const queue = [{ tile: start, path: [] as TowerTile[] }];
    for (const { tile, path } of queue) {
        for (const step of tiles) {
            if (seen.has(step) || tileDistance(tile, step) !== 1) continue;
            const next = [...path, step];
            if (matches(step)) return next;
            seen.add(step);
            queue.push({ tile: step, path: next });
        }
    }
}
