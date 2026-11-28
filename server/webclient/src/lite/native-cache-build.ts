import './dom-shim.js';
import { join } from 'node:path';
import IfType from '../config/IfType.js';
import LocType from '../config/LocType.js';
import { loadCache } from './cache.js';
import { exportNativeCatalog } from './native-catalog.js';
import { LocIndex } from './world/LocIndex.js';

const [origin, cacheDir, membership] = process.argv.slice(2);
const { checksums } = await loadCache({ origin, cacheDir, members: membership === 'members', quiet: true });
const crc = Buffer.from(await Bun.file(join(cacheDir, 'crc')).arrayBuffer());
if (checksums.some((value, index) => (value >>> 0) !== crc.readUInt32BE(index * 4))) {
    throw new Error('Game cache revision changed during native cache preparation');
}
await LocIndex.load({ origin, cacheDir, versionlistCrc: checksums[5], quiet: true });
const locations = Buffer.alloc(5 * LocType.numDefinitions);
for (let id = 0; id < LocType.numDefinitions; id++) {
    const type = LocType.list(id);
    locations.set([type.width, type.length, +type.blockwalk, +type.blockrange, +type.active], 5 * id);
}
const components = Buffer.alloc(4 * IfType.list.length);
for (let id = 0; id < IfType.list.length; id++) {
    const component = IfType.list[id];
    components.writeUInt32BE(component ? component.linkObjType?.length ?? 0 : 0xffffffff, 4 * id);
}
await Promise.all([
    Bun.write(join(cacheDir, 'locdefs.bin'), locations),
    Bun.write(join(cacheDir, 'ifdefs.bin'), components),
    exportNativeCatalog(cacheDir, checksums)
]);
