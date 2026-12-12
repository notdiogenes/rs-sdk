// From server/engine after packing game content, run with Bun.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { strict as assert } from 'node:assert';

const root = process.cwd();
const { default: LocType } = await import(join(root, 'src/cache/config/LocType'));
const { default: rsmod, LocLayer, LocAngle, CollisionFlag } = await import(join(root, 'src/engine/routefinder/index'));
const { atGripWindow, inGripRange } = await import(join(root, '../../control/tasks/quests/heroes-quest/grip-window'));
LocType.load('data/pack');
const map = readFileSync('../content/maps/m43_49.jm2', 'utf8').replaceAll('\r','');
const locations = map.split('==== LOC ====\n')[1]!.split('==== NPC ====')[0]!;
for (let x = 2752; x < 2816; x += 8)
    for (let z = 3136; z < 3200; z += 8) rsmod.allocateIfAbsent(x, z, 0);
// Apply the same wall, object and decoration orientation as GameMap.changeLocCollision.
// The tested ground tiles on m43_49 are indoor, without the floor-block flag.
for (const row of locations.trim().split('\n')) {
    const [level, localX, localZ, id, shape, angle = 0] = row.replace(':','').split(' ').map(Number);
    if (level !== 0) continue;
    const { width, length, blockrange, blockwalk, active } = LocType.get(id);
    if (!blockwalk) continue;
    const x = 2752 + localX!, z = 3136 + localZ!, layer = rsmod.locShapeLayer(shape);
    if (layer === LocLayer.WALL) rsmod.changeWall(x, z, 0, angle, shape, blockrange, true);
    else if (layer === LocLayer.GROUND) {
        const swap = angle === LocAngle.NORTH || angle === LocAngle.SOUTH;
        rsmod.changeLoc(x, z, 0, swap ? length : width, swap ? width : length, blockrange, true);
    } else if (layer === LocLayer.GROUND_DECOR && active === 1) rsmod.changeFloor(x, z, 0, true);
}
const initial = [], follow = [];
for (let z = 3192; z < 3200; z++) for (let x = 2772; x < 2780; x++) {
    const visible = !rsmod.isFlagged(x,z,0,CollisionFlag.WALK_BLOCKED) &&
        rsmod.hasLineOfSight(0,2780,3198,x,z,1,1,1,1,CollisionFlag.BLOCK_NPC_AND_PLAYERS);
    assert.equal(inGripRange(x,z), visible, 'Unexpected line of sight at ' + x + ',' + z);
    if (visible) follow.push([x,z]);
    if (atGripWindow(x,z)) { assert(visible); initial.push([x,z]); }
}
assert.equal(initial.length, 4);
assert.equal(follow.length, 12);
console.log(JSON.stringify({ checked: 64, initial, follow }));
export {};
