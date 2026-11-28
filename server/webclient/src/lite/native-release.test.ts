import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { selectNativeRelease } from './NativeWorker.js';

test('native selection prefers an installed release and runs only a source- and checksum-matched bundle', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'native-lite-release-'));
    const tree = 'a'.repeat(40);
    const config = join(dir, 'config');
    const installed = join(config, 'lite-releases', tree, 'lite-client-rust');
    const bundle = join(dir, 'server/vendor/native-lite');
    const binary = join(bundle, 'linux-x64/lite-client-rust');
    const local = join(dir, 'server/lite-rust/target/release/lite-client-rust');
    const ran = binary + '.ran';
    const choose = (platform = 'linux-x64') => selectNativeRelease(dir, config, tree, platform);
    async function executable(path: string, identity: string) {
        const bytes = `#!/bin/sh\n: > "$0.ran"\nprintf '%s\\n' '${identity}'\n`;
        await mkdir(dirname(path), { recursive:true });
        await writeFile(path, bytes);
        await chmod(path, 0o755);
        return createHash('sha256').update(bytes).digest('hex');
    }
    const manifest = (sourceTree: string, digest: string) => writeFile(join(bundle, 'manifest.json'),
        JSON.stringify({ sourceTree, sha256: { 'linux-x64': digest } }));
    try {
        const digest = await executable(binary, tree);
        await executable(local, tree);
        await manifest(tree, digest);
        await executable(installed, tree);
        expect(choose()).toBe(installed);
        expect(existsSync(ran)).toBe(false);
        await rm(installed);
        expect(choose('linux-arm64')).toBe(local);
        expect(existsSync(ran)).toBe(false);
        await manifest('different-tree', digest);
        expect(choose()).toBe(local);
        await manifest(tree, '0'.repeat(64));
        expect(choose()).toBe(local);
        expect(existsSync(ran)).toBe(false);

        await manifest(tree, digest);
        expect(choose()).toBe(binary);
        expect(existsSync(ran)).toBe(true);
        await manifest(tree, await executable(binary, 'different-tree'));
        expect(choose()).toBe(local);
        await rm(local);
        expect(choose).toThrow('No matching native Lite release');
    } finally { await rm(dir, {recursive:true,force:true}); }
});
