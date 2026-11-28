import { expect, spyOn, test } from 'bun:test';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepareNativeCache } from './native-cache.js';

test('cancelling during the staged CRC write never starts an exporter and removes staging', async () => {
    const root = await mkdtemp(join(tmpdir(), 'native-cache-cancel-'));
    const crc = Buffer.alloc(40);
    crc.writeUInt32BE(1234 << 9, 36);
    const host = Bun.serve({ hostname:'127.0.0.1', port:0, fetch(req) {
        return new URL(req.url).pathname === '/api/version' ? Response.json({revision:289}) : new Response(crc);
    } });
    const abort = new AbortController();
    const reason = new Error('cancel during CRC write');
    const write = Bun.write;
    const writing = spyOn(Bun, 'write').mockImplementation(async (...args: unknown[]): Promise<number> => {
        const result = await Reflect.apply(write, Bun, args);
        if (typeof args[0] === 'string' && args[0].startsWith(join(root, 'native', '.prepare-'))) abort.abort(reason);
        return result;
    });
    const spawn = spyOn(Bun, 'spawn');
    try {
        await expect(prepareNativeCache(host.url.origin, root, true, abort.signal)).rejects.toBe(reason);
        expect(spawn).not.toHaveBeenCalled();
        expect(await readdir(join(root, 'native'))).toEqual([]);
    } finally {
        spawn.mockRestore();
        writing.mockRestore();
        host.stop(true);
        await rm(root, { recursive:true, force:true });
    }
});
