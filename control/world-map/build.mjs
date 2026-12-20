// Offline only. See README.md for the pinned RS World checkout and cache.
// Use the viewer's own classes without pulling its React or WebGL app into Fleet Desk.
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';

const [, , source, cache] = process.argv;
if (!source || !cache) throw Error('Usage: bun control/world-map/build.mjs <rs-world> <cache-directory>');
const load = createRequire(resolve(source, 'package.json'));
const sharp = load('sharp');
const { CacheSystem } = load('./src/rs/cache/CacheSystem');
const { CacheFiles } = load('./src/rs/cache/CacheFiles');
const { getCacheLoaderFactory } = load('./src/rs/cache/loader/CacheLoaderFactory');
const { Bzip2 } = load('./src/rs/compression/Bzip2');
const { MapImageRenderer } = load('./src/rs/map/MapImageRenderer');
const { SceneBuilder, LocLoadType } = load('./src/rs/scene/SceneBuilder');

const files = new Map();
const hash = createHash('sha256');
for (const ext of ['dat', 'idx0', 'idx1', 'idx2', 'idx3', 'idx4']) {
    const name = 'main_file_cache.' + ext;
    const bytes = await Bun.file(resolve(cache, name)).arrayBuffer();
    files.set(name, bytes);
    hash.update(new Uint8Array(bytes));
}
if (hash.digest('hex') !== '23cc8d741f8d44b0d14bfb7825e50b947bdb9a59d6d0d42a80eaa5e6e787e3bc') {
    throw Error('Expected the rs-sdk-289-f6c1bcd38d game cache.');
}
await Bzip2.initWasm();
const info = { game: 'runescape', revision: 289, environment: 'live' };
const factory = getCacheLoaderFactory(info, CacheSystem.fromFiles('dat', new CacheFiles(files)));
const locations = factory.getLocTypeLoader();
const textureLoader = factory.getTextureLoader();
const maps = factory.getMapFileLoader();
// NO_MODELS needs only the texture loader for floor colours.
const builder = new SceneBuilder(info, maps, factory.getUnderlayTypeLoader(),
    factory.getOverlayTypeLoader(), locations, { textureLoader }, new Map());
const renderer = new MapImageRenderer(textureLoader, locations, factory.getMapScenes(), factory.getMapFunctions());

// Each 256-tile sheet groups 4x4 squares. The viewer builds a six-tile border
// for terrain lighting and icons crossing square boundaries, then crops it.
const groups = new Map();
for (const id of maps.mapFileIndex.mapSquares.keys()) {
    const mx = id >> 8, mz = id & 255;
    const key = [mx >> 2, mz >> 2].join(',');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push([mx, mz]);
}
const images = [];
const index = [];
const overviews = new Map();
async function encode(level, x, z, size, pixels) {
    const input = sharp(pixels, { raw: { width: 1024, height: 1024, channels: 3 } });
    const bytes = await input.webp({ lossless: true }).toBuffer();
    index.push({ level, x, z, size, length: bytes.length });
    images.push(bytes);
    if (size !== 256) return;
    const ox = x & ~1023, oz = z & ~1023;
    const key = [level, ox, oz].join(',');
    if (!overviews.has(key)) overviews.set(key, Buffer.alloc(1024 * 1024 * 3));
    const overview = overviews.get(key);
    const small = await input.resize(256, 256).raw().toBuffer();
    for (let row = 0; row < 256; row++) {
        const offset = ((768 - (z - oz) + row) * 1024 + x - ox) * 3;
        small.copy(overview, offset, row * 768, (row + 1) * 768);
    }
}

for (const [key, squares] of groups) {
    const [gx, gz] = key.split(',').map(Number);
    const sheets = Array.from({ length: 4 }, () => Buffer.alloc(1024 * 1024 * 3));
    for (const [mx, mz] of squares) {
        if (!maps.getTerrainData(mx, mz) || !maps.getLocData(mx, mz, new Map())) {
            throw Error('Missing game square ' + mx + ',' + mz);
        }
        const scene = builder.buildScene(mx * 64 - 6, mz * 64 - 6, 76, 76, false, LocLoadType.NO_MODELS);
        const left = (mx % 4) * 256, top = (3 - mz % 4) * 256;
        for (const [level, sheet] of sheets.entries()) {
            const pixels = renderer.renderMinimapHd(scene, level, true);
            for (let row = 0; row < 256; row++) {
                let out = ((row + top) * 1024 + left) * 3;
                let src = (row + 24) * 304 + 24;
                for (let col = 0; col < 256; col++) {
                    const rgb = pixels[src++];
                    sheet[out++] = rgb >> 16;
                    sheet[out++] = rgb >> 8;
                    sheet[out++] = rgb;
                }
            }
        }
    }
    for (const [level, sheet] of sheets.entries()) {
        if (sheet.some(Boolean)) await encode(level, gx * 256, gz * 256, 256, sheet);
    }
}
for (const [key, pixels] of overviews) await encode(...key.split(',').map(Number), 1024, pixels);

// A single JSON line indexes the concatenated lossless WebP images.
// Group sheets geographically so map updates replace only the affected packs.
const packs = new Map();
for (const [i, sheet] of index.entries()) {
    const { level, size, x, z } = sheet;
    const key = level > 0 ? 'upper' : size === 1024 ? 'overview' : z >= 6400 ? 'underground'
        : z >= 4096 ? 'other' : 'surface-' + Math.min(3328, Math.max(2304, x));
    if (!packs.has(key)) packs.set(key, { entries: [], bytes: [] });
    const pack = packs.get(key);
    pack.entries.push(sheet);
    pack.bytes.push(images[i]);
}
for (const [key, pack] of packs) {
    const output = Buffer.concat([Buffer.from(JSON.stringify(pack.entries) + '\n'), ...pack.bytes]);
    await Bun.write(new URL('./' + key + '.bin', import.meta.url), output);
    console.log(key, pack.entries.length, 'sheets,', output.length, 'bytes');
}
