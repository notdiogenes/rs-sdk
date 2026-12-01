import { tileDistance, towerRoute, type TowerTile } from './chaos-druid-tower';

// Ground-floor Ardougne spawns in m40_52.jm2. Each waiting tile is one cardinal step away.
const spawns = [
    { x: 2561, z: 3355, stand: { x: 2561, z: 3356 } },
    { x: 2561, z: 3357, stand: { x: 2561, z: 3356 } },
    { x: 2563, z: 3355, stand: { x: 2563, z: 3356 } },
    { x: 2563, z: 3358, stand: { x: 2563, z: 3357 } },
];

const sampleSize = 5;
const armLeadTicks = 1;

type Spawn = (typeof spawns)[number];
type DruidTile = { index: number; x: number; z: number };
type Observation = {
    visible: boolean;
    removedAt?: number;
    returnedAt?: number;
    spawn?: Spawn;
    intervals?: number[];
};

export type DruidRespawn = {
    index: number;
    x: number;
    z: number;
    tick: number;
    respawnTicks: number;
};

export type DruidPrediction = {
    index: number;
    spawn: Spawn;
    expectedAt: number;
    earliestAt: number;
    latestAt: number;
    stable?: boolean;
};

export function towerTravelTicks(steps: number, running: boolean) {
    return running ? Math.ceil(steps / 2) : steps;
}

export function druidStandRoute(from: TowerTile, spawn: Spawn) {
    return tileDistance(from, spawn) === 0 ? towerRoute(from, spawn.stand) : towerRoute(from, spawn, 1);
}

export function planDruidSpawn(from: TowerTile, tick: number, predictions: readonly DruidPrediction[],
    committed?: DruidPrediction, running = true) {
    const reachable = predictions.flatMap(prediction => {
        const route = druidStandRoute(from, prediction.spawn);
        if (!route) return [];
        const travelTicks = towerTravelTicks(route.length, running);
        const arrivesAt = tick + travelTicks;
        if (arrivesAt > prediction.latestAt) return [];
        const armAt = (prediction.stable ? prediction.expectedAt : prediction.earliestAt) - armLeadTicks;
        return [{ ...prediction, route, armAt, arrivesAt, departAt: armAt - travelTicks }];
    });
    const retained = reachable.find(plan => plan.index === committed?.index && plan.expectedAt === committed.expectedAt);
    if (retained && retained.arrivesAt <= retained.armAt) return retained;
    return reachable.sort((a, b) =>
        Number(a.arrivesAt > a.armAt) - Number(b.arrivesAt > b.armAt) ||
        Number(a.arrivesAt > a.expectedAt) - Number(b.arrivesAt > b.expectedAt) ||
        a.armAt - b.armAt || a.expectedAt - b.expectedAt || a.route.length - b.route.length)[0];
}

export function trackChaosDruidRespawns(onRespawn: (observation: DruidRespawn) => void) {
    const druids = new Map<number, Observation>();
    let lastTick: number | undefined;
    let watching = false;

    function observe(tick: number, visible?: readonly DruidTile[]) {
        if (lastTick !== undefined && tick < lastTick) druids.clear();
        // A bank trip or a gap in the feed leaves the actual removal tick unknown.
        if (watching && (!visible || (lastTick !== undefined && tick > lastTick + 2))) {
            for (const druid of druids.values()) {
                druid.visible = false;
                druid.removedAt = undefined;
                druid.returnedAt = undefined;
            }
        }
        lastTick = tick;
        watching = visible !== undefined;
        if (!visible) return;

        const indexes = new Set(visible.map(druid => druid.index));
        for (const [index, druid] of druids) {
            if (!druid.visible || indexes.has(index)) continue;
            druid.visible = false;
            druid.removedAt = tick;
        }

        for (const npc of visible) {
            let druid = druids.get(npc.index);
            if (!druid) {
                druid = { visible: true };
                druids.set(npc.index, druid);
                continue;
            }
            druid.visible = true;
            if (druid.removedAt === undefined) continue;

            const elapsed = tick - druid.removedAt;
            druid.removedAt = undefined;
            // A 50-tick base interval scales to 25–50 ticks, with a tick of
            // observation uncertainty at either end.
            if (elapsed < 24 || elapsed > 51) continue;
            const spawn = druid.spawn ?? spawns.find(tile => tile.x === npc.x && tile.z === npc.z &&
                ![...druids.values()].some(other => other.spawn === tile));
            druid.returnedAt = tick;
            if (!spawn) continue;
            druid.spawn = spawn;
            druid.intervals = [...(druid.intervals ?? []).slice(1 - sampleSize), elapsed];
            onRespawn({ index: npc.index, x: spawn.x, z: spawn.z, tick, respawnTicks: elapsed });
        }
    }

    function upcoming(tick: number) {
        const upcoming: DruidPrediction[] = [];
        for (const [index, druid] of druids) {
            if (!druid.spawn || druid.removedAt === undefined || !druid.intervals?.length) continue;
            const sorted = druid.intervals.toSorted((a, b) => a - b);
            const median = sorted[Math.floor(sorted.length / 2)]!;
            const earliestAt = druid.removedAt + Math.min(median - 2, sorted[0]! - 1);
            const latestAt = druid.removedAt + Math.max(median + 2, sorted.at(-1)! + 1);
            const stable = sorted.length === sampleSize && sorted.at(-1)! - sorted[0]! <= 1;
            if (tick <= latestAt) upcoming.push({ index, spawn: druid.spawn, expectedAt: druid.removedAt + median, earliestAt, latestAt, stable });
        }
        return upcoming;
    }

    function justRespawned(index: number, tick: number) {
        const returnedAt = druids.get(index)?.returnedAt;
        return returnedAt !== undefined && tick - returnedAt <= 1;
    }

    return { observe, upcoming, justRespawned };
}
