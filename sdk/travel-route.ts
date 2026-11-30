import { portalRows } from './travel-portals';

export type TravelTile = { level: number; x: number; z: number };
type Portal = {
    location: TravelTile;
    locId: number;
    closedLocId?: number;
    op: number;
    landing: TravelTile;
    approaches: readonly TravelTile[];
};
export type TravelLeg = { portal: Portal; approach: TravelTile };

const portals: readonly Portal[] = portalRows.map(([level, x, z, locId, op, arrivalLevel, arrivalX, arrivalZ, approaches, closedLocId]) => ({
    location: { level, x, z }, locId, op, closedLocId,
    landing: { level: arrivalLevel, x: arrivalX, z: arrivalZ },
    approaches: approaches.map(([x, z]) => ({ level, x, z })),
}));

export const sameTravelTile = (a: TravelTile, b: TravelTile) => a.level === b.level && a.x === b.x && a.z === b.z;
const planeRegion = (z: number) => z >= 6400 ? 2 : z >= 4000 ? 1 : 0;

/** Surface, instanced interiors, and the z+6400 underground use separate map coordinates. */
export const sameWalkingRegion = (a: TravelTile, b: TravelTile) => a.level === b.level && planeRegion(a.z) === planeRegion(b.z);
const distance = (a: TravelTile, b: TravelTile) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
const surfaceZ = (tile: TravelTile) => tile.z >= 6400 ? tile.z - 6400 : tile.z;
const proximity = (a: TravelTile, b: TravelTile) => Math.max(Math.abs(a.x - b.x), Math.abs(surfaceZ(a) - surfaceZ(b)));
const tileKey = ({ level, x, z }: TravelTile) => `${level},${x},${z}`;
export const travelPortalKey = ({ location, locId, op }: Portal) => `${tileKey(location)},${locId},${op}`;

const maxWalkingProbeDistance = 1023;
const maxWalkingProbes = 72;
const maxTransitions = 3;
const canProbe = (from: TravelTile, to: TravelTile) => sameWalkingRegion(from, to) && distance(from, to) <= maxWalkingProbeDistance;

/** Find a bounded chain of fixed transitions, working back from exits that can reach the goal. */
export async function planTravelRoute(
    from: TravelTile, to: TravelTile, canWalk: (from: TravelTile, to: TravelTile) => Promise<boolean>,
    unavailable: ReadonlySet<string> = new Set(),
): Promise<TravelLeg[] | null> {
    const walking = new Map<string, boolean>();
    let probes = 0;
    const reaches = async (start: TravelTile, end: TravelTile): Promise<boolean> => {
        if (sameTravelTile(start, end)) return true;
        if (!canProbe(start, end)) return false;
        const key = `${tileKey(start)}>${tileKey(end)}`;
        const known = walking.get(key);
        if (known !== undefined) return known;
        if (probes >= maxWalkingProbes) return false;
        probes++;
        const reachable = await canWalk(start, end);
        walking.set(key, reachable);
        return reachable;
    };

    const used = new Set(unavailable);
    const search = async (goal: TravelTile, depth: number): Promise<TravelLeg[] | null> => {
        const candidates = portals.filter(portal => canProbe(portal.landing, goal) &&
            (depth > 1 || canProbe(from, portal.location)) && !used.has(travelPortalKey(portal)));
        candidates.sort((a, b) => (proximity(from, a.location) + distance(a.landing, goal)) -
            (proximity(from, b.location) + distance(b.landing, goal)));
        for (const portal of candidates) {
            if (probes >= maxWalkingProbes) break;
            if (!await reaches(portal.landing, goal)) continue;
            const approaches = [...portal.approaches].sort((a, b) => proximity(from, a) - proximity(from, b));
            for (const approach of approaches) {
                if (await reaches(from, approach)) return [{ portal, approach }];
            }
            if (depth === 1) continue;
            const key = travelPortalKey(portal);
            used.add(key);
            for (const approach of approaches) {
                const earlier = await search(approach, depth - 1);
                if (earlier) return [...earlier, { portal, approach }];
            }
            used.delete(key);
        }
        return null;
    };

    for (let depth = 1; depth <= maxTransitions && probes < maxWalkingProbes; depth++) {
        const legs = await search(to, depth);
        if (legs) return legs;
    }
    return null;
}
