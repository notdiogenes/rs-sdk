import { mapSquares as arenaSquares } from '../../../server/engine/tools/lockstep/arena-map.ts';
// Run after packing. Verify both cache population orders without starting gameplay.
import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocIndex, LAYER_COUNT } from '../../../server/webclient/src/lite/world/LocIndex.ts';

const cacheDir = mkdtempSync(join(tmpdir(), 'pvp-map-'));
const data = import.meta.dir + '/../../../server/engine/data/pack/';
const server = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    fetch(req) {
        return new Response(
            Bun.file(data + (new URL(req.url).pathname === '/ondemand.zip' ? 'ondemand.zip' : 'client/versionlist'))
        );
    }
});
try {
    const opts = { origin: server.url.origin, cacheDir, versionlistCrc: 1 };
    const mapSquares = arenaSquares(true);
    const restricted = await LocIndex.load({ ...opts, mapSquares });
    const world = await LocIndex.load(opts);
    assert(restricted.size > 0 && restricted.size < world.size);
    const cached = await LocIndex.load({ ...opts, mapSquares: mapSquares.reverse() });
    assert.equal(restricted.size, cached.size);
    let checked = 0;
    for (let level = 0; level < 4; level++)
        for (let x = 48 * 64; x < 49 * 64; x++)
            for (let z = 54 * 64; z < 59 * 64; z++) {
                for (const idx of [restricted, cached]) {
                    assert.equal(idx.mapFlags(level, x, z), world.mapFlags(level, x, z));
                    for (let layer = 0; layer < LAYER_COUNT; layer++)
                        assert.equal(idx.lookup(layer, level, x, z), world.lookup(layer, level, x, z));
                }
                checked++;
            }
    console.log({ checked });
} finally {
    server.stop(true);
    rmSync(cacheDir, { recursive: true });
}
