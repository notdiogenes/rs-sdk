import * as rsmod from '../../server/vendor/rsmod-pathfinder';
import { getDoorAt, init, planRoute, toVias, type DoorInfo } from './index';

export { getDoorAt, init as initPathfinding, type DoorInfo };

function unpack(raw: Uint32Array) {
    return Array.from(raw, packed => ({ x: (packed >>> 14) & 0x3fff, z: packed & 0x3fff, level: packed >>> 28 }));
}

export function findLongPath(level: number, fromX: number, fromZ: number, x: number, z: number, maxWaypoints = 500) {
    init();
    return unpack(rsmod.findLongPath(level, fromX, fromZ, x, z, 1, 1, 1, 0, -1, true, 0, maxWaypoints, rsmod.CollisionType.NORMAL));
}

export function findGridPath(level: number, fromX: number, fromZ: number, x: number, z: number, arrive: number) {
    const route = planRoute(fromX, fromZ, x, z, { level, arrive, maxExpansions: 100_000 });
    return route && toVias(route);
}

export function findPathToLoc(level: number, fromX: number, fromZ: number, x: number, z: number,
    width: number, height: number, angle: number, shape: number, maxWaypoints = 500, force = 0) {
    init();
    return unpack(rsmod.findLongPath(level, fromX, fromZ, x, z, 1, width, height, angle, shape, true, force, maxWaypoints, rsmod.CollisionType.NORMAL));
}

export function reachedLoc(level: number, fromX: number, fromZ: number, x: number, z: number,
    width: number, height: number, angle: number, shape: number, force = 0): boolean {
    init();
    return rsmod.reached(level, fromX, fromZ, x, z, width, height, 1, angle, shape, force);
}

/** Player approach triggers use sight to the target footprint. Standing under it never qualifies. */
export function inNpcSight(level: number, x: number, z: number, tx: number, tz: number, size: number, range: number) {
    const distance = Math.max(tx - x, tz - z, x - tx - size + 1, z - tz - size + 1);
    if (distance <= 0 || distance > range) return false;
    init();
    return rsmod.hasLineOfSight(level, x, z, tx, tz, 1, 1, size, size, rsmod.CollisionFlag.PLAYER);
}

export function isTileWalkable(level: number, x: number, z: number): boolean {
    return !isFlagged(x, z, level, rsmod.CollisionFlag.WALK_BLOCKED);
}

export function isFlagged(x: number, z: number, level: number, flags: number): boolean {
    init();
    return rsmod.isFlagged(x, z, level, flags);
}

/** A short unobstructed local approach can use the client's live collision map. */
export function clearWalk(level: number, x: number, z: number, tx: number, tz: number) {
    init();
    return isTileWalkable(level, tx, tz) && rsmod.hasLineOfWalk(level, x, z, tx, tz, 1, 1, 1, 1, 0);
}
