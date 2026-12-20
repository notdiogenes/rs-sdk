// Run from server/engine after packing the world with NODE_MEMBERS=true.
// /api/exportCollision gives the SDK walking flags. Preserve the separate
// projectile flags here, keyed by zone and tile so tile order is immaterial.
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import World from '#/engine/World.js';
import routefinder from '#/engine/routefinder/index.js';
import Environment from '#/util/Environment.js';

if (!Environment.node.members) throw new Error('Use NODE_MEMBERS=true to include members areas.');
World.reload();
World.gameMap.init();
const root = new URL('../../../../sdk/', import.meta.url);
const { zones } = JSON.parse(readFileSync(new URL('collision-data.json', root), 'utf8')) as {
    zones: [number, number, number][];
};
const blocks: Buffer[] = [];
for (const [level, x, z] of zones) {
    if (!routefinder.isZoneAllocated(x, z, level)) continue;
    const block = Buffer.alloc(4 + 64 * 2);
    block.writeUInt32LE((level << 28) | (x << 14) | z);
    let used = false;
    for (let i = 0; i < 64; i++) {
        const flags = routefinder.collisionFlags.get(x + (i & 7), z + (i >> 3), level);
        const sight = (flags >>> 9) & 0x1ff;
        if (sight) used = true;
        block.writeUInt16LE(sight, 4 + 2 * i);
    }
    if (used) blocks.push(block);
}
if (!blocks.length) throw new Error('No projectile collision found.');
writeFileSync(new URL('navgrid/npc-sight.bin.gz', root), gzipSync(Buffer.concat(blocks), { level: 9 }));
console.log('Exported projectile collision for', blocks.length, 'zones.');
process.exit(0);
