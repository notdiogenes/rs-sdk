// Ground-floor Ardougne spawns in m40_52.jm2. Each waiting tile is one cardinal step away.
const spawns = [
    { x: 2561, z: 3355, stand: { x: 2561, z: 3356 } },
    { x: 2561, z: 3357, stand: { x: 2561, z: 3356 } },
    { x: 2563, z: 3355, stand: { x: 2563, z: 3356 } },
    { x: 2563, z: 3358, stand: { x: 2563, z: 3357 } },
];

const preparationTicks = 5;
const lateTicks = 3;

type Spawn = (typeof spawns)[number];
type DruidTile = { index: number; x: number; z: number };
type Observation = {
    visible: boolean;
    removedAt?: number;
    returnedAt?: number;
    spawn?: Spawn;
    respawnTicks?: number;
};

export type DruidRespawn = {
    index: number;
    x: number;
    z: number;
    tick: number;
    respawnTicks: number;
};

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
            druid.respawnTicks = elapsed;
            onRespawn({ index: npc.index, x: spawn.x, z: spawn.z, tick, respawnTicks: elapsed });
        }
    }

    function next(tick: number) {
        const upcoming = [];
        for (const [index, druid] of druids) {
            if (!druid.spawn || druid.removedAt === undefined || druid.respawnTicks === undefined) continue;
            const expectedAt = druid.removedAt + druid.respawnTicks;
            if (expectedAt - tick > preparationTicks || tick - expectedAt > lateTicks) continue;
            upcoming.push({ index, spawn: druid.spawn, expectedAt });
        }
        return upcoming.sort((a, b) => a.expectedAt - b.expectedAt)[0];
    }

    function justRespawned(index: number, tick: number) {
        const returnedAt = druids.get(index)?.returnedAt;
        return returnedAt !== undefined && tick - returnedAt <= 1;
    }

    return { observe, next, justRespawned };
}
