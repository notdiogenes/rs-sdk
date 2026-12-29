import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { gzip, gunzipSync } from 'node:zlib';
import { promisify } from 'node:util';
import { cellClearance, decodeNavgrid, NAVGRID_PATH } from '../sdk/navgrid/format';
import type { TravelTile } from '../sdk/travel-route';
import { travelBankPresets } from './bank-locations';

const maps = new URL('../server/content/maps/', import.meta.url);
const area = 64 * 64;
const water = new Set([6, 7, 19]); // One-based overlay IDs in the game maps.
const blocked = 128;

// Terrain and collision remain authoritative even when a map icon covers the tile.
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
    });
    return {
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

// The map index is tiny. Decode only the visible WebP sheets in the browser.
// Content IDs double as cache keys and never become filesystem paths.
function unpackSheets(pack: Buffer, images: Map<string, Buffer>) {
    const end = pack.indexOf(10);
    const index: { level: number; x: number; z: number; size: number; length: number }[] =
        JSON.parse(pack.toString('utf8', 0, end));
    let offset = end + 1;
    const sheets = index.map(({ length, ...position }) => {
        const image = pack.subarray(offset, offset + length);
        offset += length;
        if (image.length !== length || image.toString('ascii', 8, 12) !== 'WEBP') throw Error('Invalid world map image');
        const id = createHash('sha256').update(image).digest('hex').slice(0, 24);
        images.set(id, image);
        return { ...position, id };
    });
    if (offset !== pack.length) throw Error('Invalid world map index');
    return sheets;
}

// The artwork positions text over water, buildings and other blocked squares. Keep
// those anchors for rendering. Travel uses checked arrival tiles, keyed by the
// original anchor because some labels (e.g. Chaos Temple) occur more than once.
const arrivalTiles: Record<string, [number, number] | null> = {
    '3239,3233': [3221, 3218], // Lumbridge, standard teleport landing
    '3211,3450': [3213, 3424], // Varrock
    '2989,3355': [2965, 3378], // Falador
    '3217,3321': [3217, 3322], // Kingdom Of Misthalin
    '3105,3099': [3104, 3098], // Tutorial Island
    '3047,3221': [3041, 3228], // Port Sarim
    '2860,3059': [2859, 3058], // Karamja
    '2839,3271': [2838, 3270], // Crandor
    '3090,3252': [3089, 3251], // Market
    '3170,3038': [3171, 3037], // Bedabin Camp
    '3137,3437': [3136, 3436], // Cooks' Guild
    '3016,3441': [3017, 3442], // Dwarven Mine
    '2963,3502': [2962, 3503], // Goblin Village
    '2961,3345': [2960, 3344], // White Knights' Castle
    '2931,3248': [2931, 3249], // Melzar's Maze
    '2990,3055': [2988, 3052], // Ship Yard
    '3246,3746': [3245, 3745], // Bone Yard
    '2934,3526': [2928, 3520], // Chaos Temple
    '2849,3492': [2848, 3491], // White Wolf Mountain
    '2821,3432': [2817, 3435], // Catherby
    '2770,3399': [2768, 3397], // Keep Le Faye
    '2655,3438': [2654, 3437], // Hemenster
    '2647,3480': [2646, 3481], // McGrubor's Wood
    '2600,3491': [2599, 3491], // Coal Trucks
    '2433,3454': [2432, 3453], // Tree Gnome Stronghold
    '2419,3513': [2418, 3512], // Swamp
    '2528,3174': [2527, 3173], // Tree Gnome Village
    '2594,3162': [2594, 3160], // Fight Arena
    '2659,3189': [2661, 3189], // Port Khazard
    '2589,3077': [2588, 3076], // Wizards' Guild
    '2440,3151': [2439, 3150], // Observatory
    '2669,3243': [2668, 3242], // Necromancer
    '2528,3046': [2527, 3045], // Gu'Tanoth
    '2614,3273': [2613, 3272], // Zoo
    '3469,3443': [3471, 3446], // Morytania
    '3439,3383': [3437, 3381], // Mort Myre Swamp
    '3167,3350': [3169, 3349], // River Lum
    '3421,3489': [3421, 3491], // Temple
    '2815,3193': [2816, 3192], // Agility Arena
    '2196,3256': [2195, 3255], // Elf Camp
    '2835,3681': [2839, 3677], // Troll Stronghold
    '3500,3384': [3499, 3383], // The Hollows
    '2241,3098': [2243, 3096], // Poison Waste
    '2765,3608': [2764, 3607], // Golden Apple Tree
    '3567,3488': [3566, 3489], // Haunted Woods
    '2755,2755': [2754, 2754], // Ape Atoll
    '3444,3243': [3445, 3245], // Abandoned Mine
    '3371,3068': [3377, 3064], // River Elid
    '3659,3520': [3657, 3519], // Ectofuntus
    '2784,3670': [2782, 3672], // Mountain Camp
    '3548,3553': null, // Fenkenstrain's Castle
};
const settlements = new Set([
    'Al Kharid', 'Barbarian Village', 'Brimhaven', 'Burthorpe', 'Canifis', 'Catherby', 'Draynor Village',
    'East Ardougne', 'Edgeville', 'Falador', 'Goblin Village', "Gu'Tanoth", 'Hemenster', 'Lumbridge', "Mort'ton",
    'Port Khazard', 'Port Sarim', 'Prifddinas', 'Rellekka', 'Rimmington', "Seers' Village", 'Shilo Village',
    'Tai Bwo Wannai', 'Taverley', 'Tree Gnome Stronghold', 'Tree Gnome Village', 'Varrock', 'West Ardougne', 'Yanille',
]);

function destination({ name, x, z, size }: { name: string; x: number; z: number; size: number }) {
    const arrival = arrivalTiles[x + ',' + z];
    const group = settlements.has(name) ? 'Cities & towns' : size === 2 ? 'Regions' :
        name.endsWith(' Guild') ? 'Guilds' : 'Landmarks';
    return { name, x: arrival?.[0] ?? x, z: arrival?.[1] ?? z, level: 0, group, mapOnly: arrival === null };
}

async function loadImages() {
    const directory = new URL('./world-map/', import.meta.url);
    const packs = (await readdir(directory)).filter(name => name.endsWith('.bin')).sort();
    if (!packs.length) throw Error('Missing world map images');
    const images = new Map<string, Buffer>();
    const sheets = [];
    for (const name of packs) {
        sheets.push(...unpackSheets(await readFile(new URL(name, directory)), images));
    }
    const names = await readFile(new URL('labels.txt', maps), 'utf8');
    const labels = [...names.matchAll(/^=(.+),(\d+),(\d+),(\d+)/gm)].map(([, name, x, z, size]) =>
        ({ name: name!.replaceAll('/', ' '), x: Number(x), z: Number(z), size: Number(size) }));
    const bytes = await promisify(gzip)(JSON.stringify({ sheets, labels, banks: travelBankPresets, destinations: labels.map(destination) }));
    return { bytes, images };
}

let packed: ReturnType<typeof loadImages> | undefined;
export function worldMapImages() {
    return packed ??= loadImages().catch(error => { packed = undefined; throw error; });
}
