// Run from castle/out/engine with CASTLE_ONLY=true GE_ENABLED=false bun ../../verify-server.ts
import assert from 'node:assert/strict';
import AnimFrame from '#/cache/graphics/AnimFrame.js';
import SeqType from '#/cache/config/SeqType.js';
import { NpcList } from '#/engine/entity/EntityList.js';
import type Npc from '#/engine/entity/Npc.js';
import { createOnDemandQueue, type OnDemandResponse } from '#/engine/OnDemandQueue.js';
import ScriptFile from '#/engine/script/ScriptFile.js';
import ScriptProvider from '#/engine/script/ScriptProvider.js';
import Jagfile from '#/io/Jagfile.js';
import Packet from '#/io/Packet.js';

assert.equal(process.env.CASTLE_ONLY, 'true');
for (const term of [0, 10]) {
    const bytes = Array.from({ length: 256 }, (_, i) => i).filter(i => i !== term);
    for (const suffix of [[term, 20], [term], []]) {
        const packet = new Packet(Uint8Array.from([77, 88, ...bytes, ...suffix]).subarray(1));
        packet.pos = 1;
        assert.equal(packet.gjstr(term), String.fromCharCode(...(suffix.length ? bytes : bytes.slice(0, -1))));
        assert.equal(packet.pos, bytes.length + (suffix.length ? 2 : 1));
    }
}

const dir = 'data/pack';
SeqType.load(dir);
assert.equal(AnimFrame.instances.length, 0);
const sequences = Array.from({ length: SeqType.count }, (_, i) => SeqType.get(i));
AnimFrame.load();
SeqType.parse(Packet.load(dir + '/server/seq.dat'), Jagfile.load(dir + '/client/config'));
assert.ok(sequences.length > 0 && AnimFrame.instances.length > 0);
sequences.forEach((seq, i) => assert.deepEqual(seq, SeqType.get(i)));
console.log('Equivalent sequences', sequences.length);

const loaded = ScriptProvider.load(dir);
const dat = Packet.load(dir + '/server/script.dat');
const idx = Packet.load(dir + '/server/script.idx');
const entries = dat.g4s();
dat.pos += 4;
idx.pos += 4;
const names = new Map<string, number>();
const triggers = new Map<number, number>();
// Switch tables are sparse arrays indexed by arbitrary integer keys.
// Comparing by length can iterate billions of empty slots.
function decoded(script: ScriptFile) {
    return { ...script, switchTables: script.switchTables.map(table => Object.entries(table)) };
}
let count = 0;
for (let id = 0; id < entries; id++) {
    const size = idx.g4s();
    if (!size) {
        assert.equal(ScriptProvider.get(id), undefined);
        continue;
    }
    const original = ScriptFile.decode(id, new Packet(dat.data.slice(dat.pos, dat.pos + size)));
    dat.pos += size;
    names.set(original.name, id);
    if (original.info.lookupKey !== -1) triggers.set(original.info.lookupKey, id);
    assert.deepEqual(decoded(ScriptProvider.get(id)!), decoded(original), original.name);
    count++;
}
assert.ok(loaded > 0);
assert.equal(count, loaded);
for (const [name, id] of names) assert.equal(ScriptProvider.getByName(name), ScriptProvider.get(id));
for (const [key, id] of triggers) {
    const mode = (key >> 8) & 3;
    const target = key >> 10;
    assert.equal(ScriptProvider.getByTriggerSpecific(key & 255, mode === 2 ? target : -1, mode === 1 ? target : -1), ScriptProvider.get(id));
}
console.log('Equivalent scripts, names and triggers', loaded, names.size, triggers.size);

const npcs = new NpcList(2048);
const first = {} as Npc;
const last = {} as Npc;
npcs.set(2047, last);
npcs.set(1, first);
const iterator = npcs[Symbol.iterator]();
assert.equal(iterator.next().value, first);
npcs.remove(2047);
assert.ok(iterator.next().done);
const second = npcs[Symbol.iterator]();
assert.equal(second.next().value, first);
npcs.set(2047, last);
assert.equal(second.next().value, last);
assert.equal(npcs.next(), 0);
npcs.reset();
assert.equal([...npcs].length, 0);
npcs.set(0, last);
assert.equal([...npcs][0], last);

const { Npc: RenderNpc } = await import('#/network/rsbuf/npc.js');
const { NpcRenderer } = await import('#/network/rsbuf/renderer.js');
const { NpcInfoProt } = await import('#/network/rsbuf/prot.js');
const renderer = new NpcRenderer();
for (const id of [2047, 0, 1, 2047]) {
    const actor = new RenderNpc(id, 1);
    actor.masks = NpcInfoProt.ANIM;
    renderer.computeInfo(actor);
    assert.ok(renderer.has(id, NpcInfoProt.ANIM));
    renderer.removeTemporary(id + 1);
    assert.ok(!renderer.has(id, NpcInfoProt.ANIM));
}
console.log('NPC iteration, reuse and transient cache cleanup passed');

const responses: OnDemandResponse[] = [];
const blob = Uint8Array.from({ length: 1002 }, (_, i) => i & 255);
let reloads = 0;
const queue = createOnDemandQueue(
    (archive, file) => archive === 1 && file === 123 ? blob : null,
    msg => responses.push(msg),
    () => { reloads++; },
    2
);
function request(clientId: string, file: number, priority: 0 | 1 | 2) {
    queue.postMessage({ type: 'request', clientId, archive: 0, file, priority });
}
request('leave', 123, 2);
queue.postMessage({ type: 'client_closed', clientId: 'leave' });
queue.postMessage({ type: 'reload_cache' });
request('stay', 45, 1);
request('stay', 123, 0);
request('stay', 123, 2);
request('stay', 123, 2);
for (let i = 0; i < 50 && responses.length < 4; i++) await Bun.sleep(2);
assert.equal(reloads, 1);
assert.equal(responses.length, 4);
const chunks = responses.map(msg => {
    assert.ok(msg.type === 'chunk' && msg.clientId === 'stay');
    return msg.data;
});
assert.deepEqual(chunks.map(chunk => [...chunk.subarray(0, 6)]), [
    [0, 0, 123, 3, 234, 0],
    [0, 0, 123, 3, 234, 1],
    [0, 0, 123, 3, 234, 2],
    [0, 0, 45, 0, 0, 0]
]);
assert.deepEqual(Buffer.concat(chunks.map(chunk => chunk.subarray(6))), Buffer.from(blob));
console.log('Cache priorities, duplicate requests, disconnects, reloads and chunk contents passed');
