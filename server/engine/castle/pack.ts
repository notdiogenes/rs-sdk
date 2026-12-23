import fs from 'node:fs';
import { unzipSync, zipSync } from 'fflate';
import FileStream from '#/io/FileStream.js';
import Jagfile from '#/io/Jagfile.js';
import Packet from '#/io/Packet.js';
import ScriptFile from '#/engine/script/ScriptFile.js';
import { ScriptOpcode as Op } from '#/engine/script/ScriptOpcode.js';

const src = 'data/pack';
const dst = 'castle/out/engine/data/pack';
fs.mkdirSync(dst + '/.cache', { recursive: true });
fs.mkdirSync(dst + '/client', { recursive: true });
for (const name of ['title', 'config', 'interface']) fs.copyFileSync(src + '/client/' + name, dst + '/client/' + name);
fs.cpSync(src + '/server', dst + '/server', { recursive: true, filter: path => !path.endsWith('/maps') });

// Preserve IDs. The region coordinates are defined in castlewars.constant.
const regions = new Set(['37_48', '38_48', '37_148']);
const maps = unzipSync(fs.readFileSync(src + '/.cache/maps-server.zip'), {
    filter: f => regions.has(f.name.slice(1))
});
for (const region of regions) {
    for (const prefix of ['l', 'm']) if (!maps[prefix + region]) throw Error('Missing map ' + region);
}
if (!maps.n38_48?.length) throw Error('Missing judge');
fs.writeFileSync(dst + '/.cache/maps-server.zip', zipSync(maps));

const source = new FileStream(src, false, true);
const output = new FileStream(dst, true);
const versions = Jagfile.load(src + '/client/versionlist');
const index = versions.read('map_index')!;
const filtered = new Packet(new Uint8Array(index.data.length));
const files = new Set<number>();
while (index.pos < index.data.length) {
    const region = index.g2(), land = index.g2(), loc = index.g2();
    index.g1();
    if (!regions.has((region >> 8) + '_' + (region & 255))) continue;
    filtered.p2(region);
    filtered.p2(land);
    filtered.p2(loc);
    filtered.p1(1);
    files.add(land);
    files.add(loc);
}
if (files.size !== 6) throw Error('Missing client maps');
versions.write('map_index', filtered);
// Music is disabled. The browser still plays sound effects.
const music = new Set<number>();
for (const [kind, keep] of [['map', files], ['midi', music]] as const) {
    for (const [suffix, width] of [['version', 2], ['crc', 4], ['index', 1]] as const) {
        if (kind === 'map' && suffix === 'index') continue;
        const name = kind + '_' + suffix;
        const packet = versions.read(name)!;
        for (let i = 0; i < packet.data.length; i += width) {
            if (!keep.has(i / width)) packet.data.fill(0, i, i + width);
        }
        packet.pos = packet.data.length;
        versions.write(name, packet);
    }
}
versions.save(dst + '/client/versionlist');
for (let a = 0; a <= 4; a++) {
    for (let i = 0; i < source.count(a); i++) {
        if ((a === 4 && !files.has(i)) || (a === 3 && !music.has(i))) continue;
        const data = a === 0 && i === 5 ? fs.readFileSync(dst + '/client/versionlist') : source.read(a, i);
        if (data && !output.write(a, i, data)) throw Error('Cache write failed');
    }
}
for (const id of files) if (!output.read(4, id)) throw Error('Missing retained map file ' + id);
fs.unlinkSync(dst + '/client/versionlist'); // embedded in archive 0
source.close();
output.close();

// Sparse script table. Keep runtime-dispatched timers and queues, then walk
// compiled calls transitively, without renumbering any operands.
const dat = fs.readFileSync(src + '/server/script.dat');
const idx = fs.readFileSync(src + '/server/script.idx');
const scripts = new Map<number, ScriptFile>();
const chunks = new Map<number, Buffer>();
const keep = new Set<number>();
const roots = /^(minigames\/game_castlewars|doors|general|general_use|interface_(bank|chat|controls|options)|ladders\+stairs|levelrequire|levelup|login_logout|music|player|skill_(combat|magic|prayer))\//;
let offset = 8;
for (let id = 0; id < dat.readUInt32BE(); id++) {
    const length = idx.readUInt32BE(4 + id * 4);
    if (!length) continue;
    const raw = dat.subarray(offset, offset + length);
    offset += length;
    const script = ScriptFile.decode(id, new Packet(raw));
    scripts.set(id, script);
    chunks.set(id, raw);
    const path = script.info.sourceFilePath.replaceAll('\\', '/').split('/content/scripts/').pop()!;
    if (roots.test(path) || /^\[(queue|timer|softtimer|ai_timer|ai_queue|engine|login|logout),/.test(script.name) ||
        script.name.includes('castlewars') || script.name.endsWith(',_]')) keep.add(id);
}
for (const id of keep) {
    const script = scripts.get(id)!;
    script.opcodes.forEach((op, i) => {
        if (op === Op.GOSUB_WITH_PARAMS || op === Op.JUMP_WITH_PARAMS) {
            const target = script.intOperands[i];
            if (!scripts.has(target)) throw Error('Missing callee of ' + script.name);
            keep.add(target);
        }
    });
}
const retained = new Set([...keep].map(id => scripts.get(id)!.name));
for (const name of ['[ai_timer,castlewars_judge]', '[queue,castlewars_end]', '[oploc1,castlewars_saradomin_tele]',
    '[oploc1,castlewars_zamorak_tele]', '[oploc1,castlewars_topstair]', '[proc,castlewars_flag_reset]',
    '[queue,pvp_damage]', '[queue,player_death]', '[login,_]', '[logout,_]']) {
    if (!retained.has(name)) throw Error('Missing script ' + name);
}
const parts = [dat.subarray(0, 8)];
for (const [id, data] of chunks) {
    if (keep.has(id)) parts.push(data);
    else idx.writeUInt32BE(0, 4 + 4 * id);
}
fs.writeFileSync(dst + '/server/script.dat', Buffer.concat(parts));
fs.writeFileSync(dst + '/server/script.idx', idx);
console.log({ regions: regions.size, scripts: keep.size, original: scripts.size });

// The server only consults frame delays. Keep the original archives for the browser.
const { default: AnimFrame } = await import('#/cache/graphics/AnimFrame.js');
AnimFrame.load();
const delays = new Uint8Array(AnimFrame.instances.length);
AnimFrame.instances.forEach((frame, id) => { delays[id] = frame.delay; });
fs.writeFileSync(dst + '/server/frame-delays.dat', delays);
