import { readFile } from 'node:fs/promises';
import { gzip, gunzipSync } from 'node:zlib';
import { promisify } from 'node:util';
import { cellClearance, decodeNavgrid, NAVGRID_PATH } from '../sdk/navgrid/format';
import type { TravelTile } from '../sdk/travel-route';
import { travelBankPresets } from './bank-locations';

const maps = new URL('../server/content/maps/', import.meta.url);
const area = 64 * 64;
const water = new Set([6, 7, 19]); // One-based overlay IDs in the game maps.
const blocked = 128;

// The game stores 64 × 64 squares in local X/Z order. Keep the floor ID
// for colour, with a separate high bit for collision shading at close zoom.
export function readMapSquare(source: string) {
    const floors = Array.from({ length: 4 }, () => new Uint8Array(area));
    const bridges = new Uint8Array(area);
    const land = source.split('==== LOC ====', 1)[0]!;
    for (const row of land.matchAll(/^([0-3]) (\d+) (\d+): (.+)$/gm)) {
        const level = Number(row[1]);
        const i = Number(row[3]) * 64 + Number(row[2]);
        const data = row[4]!;
        const flags = Number(/f(\d+)/.exec(data)?.[1] ?? 0);
        if (level === 1 && flags & 2) bridges[i] = 1;
        const overlay = Number(/o(\d+)/.exec(data)?.[1] ?? 0);
        const underlay = Number(/u(\d+)/.exec(data)?.[1] ?? 0);
        // A height or a roof flag alone does not provide a floor upstairs.
        const floor = overlay || underlay;
        if (floor) floors[level]![i] = floor | (flags & 1 ? blocked : 0);
    }
    for (let i = 0; i < area; i++) {
        if (!bridges[i]) continue;
        for (let level = 0; level < 4; level++) floors[level]![i] = floors[level + 1]?.[i] ?? 0;
    }
    return floors;
}

async function loadAtlas() {
    const grid = decodeNavgrid(gunzipSync(await readFile(NAVGRID_PATH)));
    const squares = new Map<string, Uint8Array[]>();
    const layers: [number, number, number, string][] = [];
    // Read each game file once, yielding between squares. The web process
    // never needs to load the planner's full collision world or build a graph.
    for (const { mx, mz } of grid.dir) {
        const key = mx + ',' + mz;
        if (squares.has(key)) continue;
        const file = new URL('m' + mx + '_' + mz + '.jm2', maps);
        const source = await readFile(file, 'utf8').catch(error => {
            if (error.code !== 'ENOENT') throw error;
        });
        if (source) squares.set(key, readMapSquare(source));
    }
    grid.dir.forEach(({ mx, mz, level }, slot) => {
        const cells = squares.get(mx + ',' + mz)?.[level];
        if (!cells || !cells.some(Boolean)) return;
        for (let i = 0; i < area; i++) {
            if (cells[i] && !cellClearance(grid.cells[slot * area + i]!)) cells[i] = cells[i]! | blocked;
        }
        layers.push([level, mx, mz, Buffer.from(cells).toString('base64')]);
    });
    const names = await readFile(new URL('labels.txt', maps), 'utf8');
    const labels = [...names.matchAll(/^=(.+),(\d+),(\d+),(\d+)/gm)].map(([, name, x, z, size]) =>
        ({ name: name!.replaceAll('/', ' '), x: Number(x), z: Number(z), size: Number(size) }));
    const bytes = await promisify(gzip)(JSON.stringify({ layers, labels, banks: travelBankPresets }));
    return {
        bytes,
        terrain({ level, x, z }: TravelTile) {
            const tile = squares.get((x >> 6) + ',' + (z >> 6))?.[level]?.[(z & 63) * 64 + (x & 63)] ?? 0;
            if (!tile) return 'No mapped floor here.';
            if (water.has(tile & 127) && tile & blocked) return 'Water or lava blocks this tile.';
            return null;
        },
    };
}

let loading: ReturnType<typeof loadAtlas> | undefined;
export function travelAtlas() {
    return loading ??= loadAtlas().catch(error => { loading = undefined; throw error; });
}
