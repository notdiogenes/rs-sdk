import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { planRoute } from '../../../sdk/navgrid/index';
import { findLongPath, isTileWalkable } from '../../../sdk/navgrid/routing-collision';
import { bankLocations } from '../../bank-locations';
import { merlinSouthExit } from './merlins-crystal-wilderness';

type Point = readonly [number, number];
const bank: Point = [bankLocations.west.x, bankLocations.west.z];
const altar: Point = [3239, 3607];
const outside = merlinSouthExit[merlinSouthExit.length - 1]!;

// Check both the weighted route and the collision walk. A move-near result can
// otherwise make an unreachable target look like a successful path.
function paths(from: Point, to: Point) {
    const route = planRoute(...from, ...to, { arrive: 0 });
    assert.ok(route, `No route from ${from} to ${to}`);
    const paths = [route.waypoints, findLongPath(0, ...from, ...to)];
    for (const path of paths) {
        const end = path.at(-1);
        assert.ok(end && end.x === to[0] && end.z === to[1], `Missed ${to} from ${from}`);
    }
    return paths;
}

test('Merlin can round the altar lava and walk south without crossing the western combat site', () => {
    const legs = [altar, ...merlinSouthExit];
    for (let i = 1; i < legs.length; i++) {
        const north = legs[i - 1]!;
        const south = legs[i]!;
        assert.ok(south[1] < north[1]);
        for (const path of [...paths(north, south), ...paths(south, north)]) {
            // The altar has a northern opening. Keep the detour local and
            // turn south well before the recorded combat tile (3182, 3633).
            assert.ok(path.every(p => p.x >= 3200 && p.x <= 3250));
        }
    }
    assert.ok(outside[1] + 2 < 3520, 'The entire arrival tolerance must clear the Wilderness');
}, 30_000);

test('Merlin stays south of the boundary while carrying quest items and returning to the bank', () => {
    const safe = (a: Point, b: Point) => {
        for (const path of paths(a, b)) assert.ok(path.every(p => p.z < 3520), `Unsafe leg ${a} to ${b}`);
    };
    safe([3013, 3246], bank); // Port Sarim jeweller
    safe(bank, [2780, 3515]); // Camelot ritual
    safe(bank, outside);
    // A walking leg may stop within two tiles of the requested waypoint.
    for (let x = outside[0] - 2; x <= outside[0] + 2; x++) {
        for (let z = outside[1] - 2; z <= outside[1] + 2; z++) {
            if (isTileWalkable(0, x, z)) safe([x, z], bank);
        }
    }
}, 30_000);
