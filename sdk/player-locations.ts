/** Read-only player presence from the game world, independent of a managed client. */
export type WorldPlayerLocation = { name: string; x: number; z: number; level: number };
export type PlayerLocations = { sampledAt: number; players: ReadonlyMap<string, WorldPlayerLocation> };
export type PlayerLocationLookup =
    | { status: 'online'; sampledAt: number; position: WorldPlayerLocation }
    | { status: 'offline'; sampledAt: number }
    | { status: 'unknown' };

export function playerLocationFromSnapshot(snapshot: PlayerLocations | null, name: string): PlayerLocationLookup {
    if (!snapshot) return { status: 'unknown' };
    const position = snapshot.players.get(name.trim().toLowerCase());
    return position ? { status: 'online', sampledAt: snapshot.sampledAt, position }
        : { status: 'offline', sampledAt: snapshot.sampledAt };
}

type LocationRequest = (url: string, init: RequestInit) => Promise<Response>;

export function createPlayerLocationReader(request: LocationRequest = fetch, endpoint = 'https://rs-sdk.maxbittker.com/playerpositions',
    now = Date.now) {
    let cached: PlayerLocations | null = null;
    let pending: Promise<PlayerLocations | null> | undefined;
    async function sample(): Promise<PlayerLocations | null> {
        try {
            const response = await request(endpoint, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000) });
            if (!response.ok) return null;
            const data: unknown = await response.json();
            if (!Array.isArray(data)) return null;
            const players = new Map<string, WorldPlayerLocation>();
            for (const player of data) {
                if (!player || typeof player.name !== 'string' || !player.name.trim() ||
                    ![player.x, player.z, player.level].every(Number.isInteger) ||
                    player.x < 0 || player.x > 0x3fff || player.z < 0 || player.z > 0x3fff ||
                    player.level < 0 || player.level > 3) return null;
                const key = player.name.trim().toLowerCase();
                if (players.has(key)) return null;
                players.set(key, { name: player.name, x: player.x, z: player.z, level: player.level });
            }
            return { sampledAt: now(), players };
        } catch { return null; }
    }
    function locations(): Promise<PlayerLocations | null> {
        if (cached && now() >= cached.sampledAt && now() - cached.sampledAt < 1000) return Promise.resolve(cached);
        return pending ??= sample().then(result => cached = result).finally(() => { pending = undefined; });
    }
    return { locations, async getPlayerLocation(name: string) { return playerLocationFromSnapshot(await locations(), name); } };
}

const world = createPlayerLocationReader();
export const getPlayerLocations = world.locations;
export const getPlayerLocation = world.getPlayerLocation;
