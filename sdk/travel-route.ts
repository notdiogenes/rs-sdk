import { insideEssenceMine } from './essence-mine';

export type TravelTile = { level: number; x: number; z: number };
type PortalEntrance = {
    location: TravelTile;
    locId: number;
    closedLocId?: number;
    op: number;
    approaches: readonly TravelTile[];
};
type FixedPortal = PortalEntrance & { kind: 'fixed'; landing: TravelTile };
type ObservedPortal = PortalEntrance & {
    kind: 'observed';
    label: string;
    landingAreas: readonly TravelTile[];
    radius: number;
};
type Portal = FixedPortal | ObservedPortal;
export type TravelLeg = { approach: TravelTile } & (
    { portal: Portal; liveApproach?: false } | { portal: ObservedPortal; liveApproach: true }
);

// Region checks are common even when a script never plans a transition.
let fixedPortals: readonly FixedPortal[] | undefined;
function portals(): readonly FixedPortal[] {
    if (fixedPortals) return fixedPortals;
    const { portalRows }: typeof import('./travel-portals') = require('./travel-portals');
    return fixedPortals = portalRows.map(([level, x, z, locId, op, arrivalLevel, arrivalX, arrivalZ, approaches, closedLocId]) => ({
        kind: 'fixed', location: { level, x, z }, locId, op, closedLocId,
        landing: { level: arrivalLevel, x: arrivalX, z: arrivalZ },
        approaches: approaches.map(([x, z]) => ({ level, x, z })),
    }));
}

// The map places loc 2492 at these four tiles in m45_75.jm2. Its four
// cardinal approach tiles satisfy the loc reach rule.
const essenceMineLocations = [[2885, 4850], [2889, 4813], [2932, 4854], [2933, 4815]] as const;
const cardinalOffsets = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;
// runecraft.constant and essence_mine.rs2 define the five return
// coordinates and the map_findsquare search radius around each one.
const essenceMineLandings: readonly TravelTile[] = [
    { level: 0, x: 3253, z: 3401 }, // Aubury
    { level: 0, x: 3106, z: 9572 }, // Sedridor
    { level: 0, x: 2591, z: 3086 }, // Distentor
    { level: 0, x: 2390, z: 9810 }, // Brimstail
    { level: 0, x: 2684, z: 3322 }, // Cromperty
];
const essenceMineExits: readonly ObservedPortal[] = essenceMineLocations.map(([x, z]) => ({
    kind: 'observed',
    label: 'the essence mine portal',
    location: { level: 0, x, z },
    locId: 2492,
    op: 1,
    approaches: cardinalOffsets.map(([dx, dz]) => ({
        level: 0, x: x + dx, z: z + dz,
    })),
    landingAreas: essenceMineLandings,
    radius: 2,
}));

export const sameTravelTile = (a: TravelTile, b: TravelTile) => a.level === b.level && a.x === b.x && a.z === b.z;
const planeRegion = (z: number) => z >= 6400 ? 2 : z >= 4000 ? 1 : 0;

/** Surface, instanced interiors, and the z+6400 underground use separate map coordinates. */
export const sameWalkingRegion = (a: TravelTile, b: TravelTile) => a.level === b.level &&
    planeRegion(a.z) === planeRegion(b.z) && insideEssenceMine(a) === insideEssenceMine(b);

/** The Zanaris zone is defined by zanaris_nw and zanaris_se in runecraft.constant. */
export const isZanarisToSurface = (from: TravelTile, to: TravelTile) =>
    from.level === 0 && from.x >= 3136 && from.x < 3264 && from.z >= 9472 && from.z < 9600 &&
    to.level === 0 && planeRegion(to.z) === 0;
const distance = (a: TravelTile, b: TravelTile) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
export function confirmsTravelLanding({ portal, approach }: TravelLeg, arrival: TravelTile): boolean {
    if (portal.kind === 'fixed') return sameTravelTile(portal.landing, arrival);
    return !sameTravelTile(approach, arrival) && portal.landingAreas.some(center =>
        center.level === arrival.level && distance(center, arrival) <= portal.radius);
}

const surfaceZ = (tile: TravelTile) => tile.z >= 6400 ? tile.z - 6400 : tile.z;
const proximity = (a: TravelTile, b: TravelTile) => Math.max(Math.abs(a.x - b.x), Math.abs(surfaceZ(a) - surfaceZ(b)));
const tileKey = ({ level, x, z }: TravelTile) => `${level},${x},${z}`;
export const travelPortalKey = ({ location, locId, op }: Portal) => `${tileKey(location)},${locId},${op}`;

const maxWalkingProbeDistance = 1023;
const maxWalkingProbes = 72;
const maxTransitions = 3;
const canProbe = (from: TravelTile, to: TravelTile) => sameWalkingRegion(from, to) && distance(from, to) <= maxWalkingProbeDistance;

/** Plan fixed transitions or stop at a transition whose landing must be observed before routing onward. */
export async function planTravelRoute(
    from: TravelTile, to: TravelTile, canWalk: (from: TravelTile, to: TravelTile) => Promise<boolean>,
    unavailable: ReadonlySet<string> = new Set(), onBudgetExhausted?: () => void,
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

    if (insideEssenceMine(from) && !insideEssenceMine(to)) {
        const approaches = essenceMineExits.filter(portal => !unavailable.has(travelPortalKey(portal)))
            .flatMap(portal => portal.approaches.map(approach => ({ portal, approach })));
        approaches.sort((a, b) => distance(from, a.approach) - distance(from, b.approach));
        for (const leg of approaches) {
            if (await reaches(from, leg.approach)) return [leg];
        }
        // The client has live collision and can approach a scanned loc itself.
        // Keep that option if the bundled walking map cannot verify a stand tile.
        const fallback = approaches[0];
        return fallback ? [{ portal: fallback.portal, approach: from, liveApproach: true }] : null;
    }

    const used = new Set(unavailable);
    const search = async (start: TravelTile, goal: TravelTile, depth: number): Promise<TravelLeg[] | null> => {
        const candidates = portals().filter(portal => canProbe(portal.landing, goal) &&
            (depth > 1 || canProbe(start, portal.location)) && !used.has(travelPortalKey(portal)));
        candidates.sort((a, b) => (proximity(start, a.location) + distance(a.landing, goal)) -
            (proximity(start, b.location) + distance(b.landing, goal)));
        for (const portal of candidates) {
            if (probes >= maxWalkingProbes) break;
            if (!await reaches(portal.landing, goal)) continue;
            const approaches = [...portal.approaches].sort((a, b) => proximity(start, a) - proximity(start, b));
            for (const approach of approaches) {
                if (await reaches(start, approach)) return [{ portal, approach }];
            }
            if (depth === 1) continue;
            const key = travelPortalKey(portal);
            used.add(key);
            for (const approach of approaches) {
                const earlier = await search(start, approach, depth - 1);
                if (earlier) return [...earlier, { portal, approach }];
            }
            used.delete(key);
        }
        return null;
    };

    // Try the nearest reachable exit into the destination's walking region
    // before spending the probe budget on unrelated cave exits. Its landing
    // may be inside an enclosure that needs one more transition, such as the
    // Stronghold gate after leaving Brimstail's cave.
    if (planeRegion(from.z) === 2 && planeRegion(to.z) === 0) {
        const exits = portals().filter(portal => canProbe(from, portal.location) &&
            canProbe(portal.landing, to) && !used.has(travelPortalKey(portal)));
        exits.sort((a, b) => distance(from, a.location) - distance(from, b.location));
        for (const portal of exits) {
            const approaches = [...portal.approaches].sort((a, b) => distance(from, a) - distance(from, b));
            let approach: TravelTile | undefined;
            for (const candidate of approaches) {
                if (await reaches(from, candidate)) {
                    approach = candidate;
                    break;
                }
            }
            if (!approach) continue;
            if (await reaches(portal.landing, to)) return [{ portal, approach }];
            const key = travelPortalKey(portal);
            used.add(key);
            const onward = await search(portal.landing, to, 1);
            used.delete(key);
            if (onward) return [{ portal, approach }, ...onward];
            break;
        }
    }

    for (let depth = 1; depth <= maxTransitions && probes < maxWalkingProbes; depth++) {
        const legs = await search(from, to, depth);
        if (legs) return legs;
    }
    if (probes >= maxWalkingProbes) onBudgetExhausted?.();
    return null;
}
