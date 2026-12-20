/** Pure tile descriptions for SDK consumers and the browser. Rectangles are inclusive. */
export type LocationTile = { x: number; z: number; level: number };
export type NamedLocation = LocationTile & { name: string };
type Bounds = readonly [west: number, south: number, east: number, north: number];
type Area = { name: string; level: number; bounds: readonly Bounds[] };
export type LocationOptions = {
    bookmarks?: readonly NamedLocation[];
    landmarks?: readonly NamedLocation[];
    areas?: readonly Area[];
};
const area = (name: string, ...bounds: Bounds[]): Area => ({ name, level: 0, bounds });

// Ground-floor footprints from server/content/maps/*.jm2 (roof flags and walls).
// A bank's travel target alone doesn't describe the building.
const areas: Area[] = [
    area('Varrock West Bank', [3180,3433,3190,3447]),
    area('Varrock East Bank', [3250,3416,3257,3424]),
    area('Draynor Bank', [3086,3238,3099,3248]),
    area('Al Kharid Bank', [3265,3161,3272,3171], [3266,3172,3272,3172], [3265,3173,3272,3173]),
    area('Falador East Bank', [3009,3353,3021,3356], [3011,3357,3014,3358]),
    area('Falador West Bank', [2945,3366,2949,3369], [2946,3362,2948,3365], [2945,3359,2948,3361], [2945,3370,2947,3373]),
    area('Seers’ Village Bank', [2721,3490,2730,3497], [2724,3487,2727,3489]),
    area('Yanille Bank', [2609,3088,2616,3097]),
    area('Ardougne North Bank', [2612,3330,2621,3334], [2612,3335,2614,3335], [2619,3335,2621,3335]),
    area('Ardougne South Bank', [2649,3280,2658,3282], [2652,3283,2658,3284], [2649,3285,2658,3287]),
    area('Shilo Village Bank', [2850,2951,2854,2957]),
    area('Catherby Bank', [2806,3438,2812,3445]),
    area('Fishing Guild Bank', [2583,3418,2589,3422]),
    area('Aubury’s Rune Shop', [3251,3399,3254,3399], [3250,3400,3255,3403]),
    area('Falador Furnace', [2970,3368,2984,3370]),
    ...[0,1,2].map(level => ({ ...area('Lumbridge Castle', [3205,3207,3216,3226]), level })),
    area('Fishing Guild', [2584,3394,2619,3426]),
    area('Mining Guild', [3010,9722,3060,9755]),
    area('Rune Essence Mine', [2880,4800,2943,4863]),
    area('Brimhaven Dungeon', [2624,9472,2751,9599]),
];

// Approximate districts are a last resort, never evidence of being inside a building.
// Keep the smaller districts first where they overlap an island or larger town.
const regions: [string, Bounds][] = [
    ['Varrock', [3160,3375,3275,3510]], ['Falador', [2935,3306,3064,3397]],
    ['Lumbridge', [3180,3190,3260,3260]], ['Draynor Village', [3070,3220,3125,3272]],
    ['Al Kharid', [3264,3150,3320,3240]], ['Barbarian Village', [3065,3400,3105,3450]],
    ['East Ardougne', [2585,3265,2695,3348]], ['West Ardougne', [2430,3280,2584,3348]],
    ['Seers’ Village', [2688,3460,2744,3510]], ['Camelot', [2745,3480,2782,3518]],
    ['Catherby', [2780,3428,2845,3455]], ['Yanille', [2520,3072,2620,3110]],
    ['Brimhaven', [2750,3140,2812,3210]], ['Shilo Village', [2820,2940,2882,3004]],
    ['Karamja', [2740,3072,2860,3180]], ['Karamja', [2780,2890,2910,3071]],
    ['Zanaris', [3136,9536,3263,9599]], ['Edgeville', [3070,3470,3126,3526]],
    ['Port Sarim', [3016,3190,3059,3268]], ['Port Khazard', [2636,3160,2686,3204]],
    ['Tree Gnome Stronghold', [2390,3390,2495,3515]], ['Draynor Manor', [3090,3322,3126,3372]],
    ['Canifis', [3472,3470,3518,3515]], ['Burthorpe', [2871,3522,2922,3579]],
    ['Rellekka', [2635,3640,2702,3700]], ['Duel Arena', [3330,3204,3395,3283]],
];

// Broad regions only fill gaps between localities. A map's kingdom label
// is a text anchor, not a landmark from which to measure tile distances.
const provinces: [string, Bounds][] = [
    ['Misthalin', [3100,3260,3263,3375]], ['Kandarin', [2510,3360,2700,3500]],
    ['Asgarnia', [2930,3398,3064,3490]], ['Wilderness', [2944,3525,3391,3950]],
];

const landmarks: NamedLocation[] = [
    { name: 'Coal Trucks', x: 2581, z: 3474, level: 0 },
    { name: 'Zanaris Bank', x: 3152, z: 9578, level: 0 },
    { name: 'Brimhaven Dungeon entrance', x: 2743, z: 3153, level: 0 },
    { name: 'Brimhaven pier', x: 2775, z: 3234, level: 1 },
    { name: 'Ardougne pier', x: 2683, z: 3268, level: 1 },
];
const directions = ['east', 'northeast', 'north', 'northwest', 'west', 'southwest', 'south', 'southeast'];
function direction(dx: number, dz: number) {
    return directions[(Math.round(Math.atan2(dz, dx) * 4 / Math.PI) + 8) % 8]!;
}
function contains({ x, z }: LocationTile, [w, s, e, n]: Bounds) {
    return x >= w && x <= e && z >= s && z <= n;
}
function district({ x, z }: LocationTile, [name, [w, s, e, n]]: [string, Bounds]) {
    const dx = (2 * x - w - e) / (e - w), dz = (2 * z - s - n) / (n - s);
    const side = direction(Math.abs(dx) < .4 ? 0 : dx, Math.abs(dz) < .4 ? 0 : dz);
    if (Math.max(Math.abs(dx), Math.abs(dz)) < .4) return name;
    if (name.endsWith(' Ardougne')) return name + ' (' + side + ')';
    return side[0]!.toUpperCase() + side.slice(1) + ' ' + name;
}

export type LocationDescription = {
    kind: 'bookmark' | 'area' | 'nearby' | 'region' | 'coordinates';
    label: string;
    coordinates: string;
    group: string;
    search: string;
};
export function createLocationResolver(options: LocationOptions = {}) {
    const places = [...options.areas ?? [], ...areas];
    const points = [...landmarks, ...options.landmarks ?? []];
    function resolve(tile: LocationTile): LocationDescription {
        const { x, z, level } = tile;
        const bookmark = options.bookmarks?.find(b => b.level === level && b.x === x && b.z === z);
        const inside = places.find(p => p.level === level && p.bounds.some(bounds => contains(tile, bounds)));
        const local = regions.find(([, bounds]) => contains(tile, bounds));
        const region = local ?? provinces.find(([, bounds]) => contains(tile, bounds));
        let distance = 13, nearby = '', landmark = '';
        function consider(name: string, dx: number, dz: number) {
            const d = Math.max(Math.abs(dx), Math.abs(dz));
            if (d >= distance) return;
            distance = d;
            landmark = name;
            nearby = d ? d + (d === 1 ? ' tile ' : ' tiles ') + direction(dx, dz) + ' of ' + name : name;
        }
        if (!inside) {
            // Tile distance to the nearest edge, not walking distance to the travel target.
            for (const place of places) {
                if (place.level !== level) continue;
                for (const [w, s, e, n] of place.bounds) {
                    consider(place.name, x - Math.min(e, Math.max(w, x)), z - Math.min(n, Math.max(s, z)));
                }
            }
            for (const point of points) if (point.level === level) consider(point.name, x - point.x, z - point.z);
        }
        const coordinates = x + ', ' + z + ' · ' + (z >= 9000 ? 'Underground · ' : '') + 'Floor ' + level;
        const kind = bookmark ? 'bookmark' : inside ? 'area' : nearby ? 'nearby' : region ? 'region' : 'coordinates';
        const label = bookmark?.name ?? inside?.name ?? (nearby || (region ? district(tile, region) : coordinates));
        const group = (local?.[0] ?? inside?.name ?? (landmark || region?.[0] || bookmark?.name || 'Unmapped')) +
            (z >= 9000 ? ' · Underground' : '') + (level ? ' · Floor ' + level : '');
        const search = [label, inside?.name, landmark, group, coordinates].filter(Boolean).join(' ');
        return { kind, label, coordinates, group, search };
    }

    function journey(from?: LocationTile | null, to?: LocationTile | string | null) {
        const endpoint = (tile?: LocationTile | null) => tile ? resolve(tile).label : 'Unknown';
        return 'From ' + endpoint(from) + ' → To ' + (typeof to === 'string' ? to : endpoint(to));
    }
    /** Preserve the current tile even when both endpoints are known. */
    function status(current: LocationTile | null, from?: LocationTile | null, to?: LocationTile | string | null) {
        const location = current && resolve(current);
        const route = from || to || location?.kind === 'coordinates' ? journey(from, to) : '';
        return { location, route };
    }
    return { resolve, journey, status };
}

export const resolveLocation = createLocationResolver().resolve;
