// Per-encounter navigation state. The caller chooses the route and horizon.
// Client pathfinding can leave an axis-aligned segment while rounding a corner.
import { detourStep, EDGE_Z, southStep, type EscapeRoute } from './arena-map.js';

type Tile = [number, number];
export function routeProgress() {
    let previous: EscapeRoute | undefined, goal: Tile | undefined, via: Tile | undefined;
    let extension: Tile | undefined;
    let trail: string[] = [];
    let repeating = false;
    const reset = () => {
        goal = via = extension = undefined;
        repeating = false;
        trail = [];
    };
    function advance(route: EscapeRoute | undefined, x: number, z: number, ahead: boolean, radius = 12): Tile {
        const pending = extension;
        via = extension = undefined;
        if (previous !== route) reset();
        previous = route;
        const at = (p: Tile) => x === p[0] && z === p[1];
        const near = (p: Tile) => Math.max(Math.abs(p[0] - x), Math.abs(p[1] - z)) <= 24;
        const key = x + ',' + z;
        if (trail.at(-1) !== key) {
            trail.push(key);
            if (trail.length > 6) trail.shift();
            if (trail.length === 6 && trail.slice(2).every((v, i) => v === trail[i])) {
                repeating = true;
                trail = [];
            }
        }
        const next = (a: number, b: number) => (route && detourStep(route, a, b)) || southStep(a, b);
        const bound = ([tx, tz]: Tile): Tile => [x + Math.max(-24, Math.min(24, tx - x)), z + Math.max(-24, Math.min(24, tz - z))];
        // Running can cross a turn between two snapshots. Only advance on
        // the second leg, so a lateral obstacle detour cannot erase a turn.
        if (pending && goal && !at(goal) && x >= Math.min(goal[0], pending[0]) && x <= Math.max(goal[0], pending[0]) && z >= Math.min(goal[1], pending[1]) && z <= Math.max(goal[1], pending[1])) goal = pending;
        if (!goal || at(goal) || !near(goal)) {
            if (goal && at(goal)) repeating = false;
            goal = bound(next(x, z));
        }
        // Preserve the actual turn in the same packet. Off-line tiles
        // visited by the pathfinder cannot switch the route implicitly.
        if (ahead && !repeating && goal[1] >= EDGE_Z && Math.max(Math.abs(goal[0] - x), Math.abs(goal[1] - z)) <= Math.min(24, radius)) {
            const further = bound(next(...goal));
            if (!at(further) && (further[0] !== goal[0] || further[1] !== goal[1])) {
                via = goal;
                extension = further;
                return further;
            }
        }
        return goal;
    }
    return {
        advance,
        reset,
        get via() {
            return via;
        },
        get oscillating() {
            return repeating;
        }
    };
}

// A manual round has exactly two fighters. A zero-damage hit also counts.
// This state only scopes Escape routing. It never authorizes combat.
export function arenaRouteContact() {
    let engaged = false;
    return (hits: readonly { type: string }[]) => {
        engaged ||= hits.some(hit => hit.type === 'damage_taken');
        return engaged;
    };
}
