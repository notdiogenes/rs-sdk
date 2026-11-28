import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rename, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { CLIENT_VERSION, OutdatedClientError } from './net/login-config.js';

// Increment when a Rust or exporter change makes existing generated data incompatible.
const FORMAT = 1;
let exporterHash: Promise<string> | undefined;
function schemaHash() {
    return exporterHash ??= Promise.all(['native-cache-build.ts', 'native-catalog.ts'].map(file =>
        Bun.file(join(import.meta.dir, file)).arrayBuffer())).then(sources => {
        const hash = createHash('sha256');
        for (const source of sources) hash.update(new Uint8Array(source));
        return hash.digest('hex').slice(0, 16);
    });
}

export async function prepareNativeCache(origin: string, cacheRoot?: string, members = true, signal?: AbortSignal) {
    const timeout = AbortSignal.timeout(15_000);
    const request = { signal: signal ? AbortSignal.any([timeout, signal]) : timeout };
    const [version, crc] = await Promise.all([fetch(origin + '/api/version', request), fetch(origin + '/crc', request)]);
    // Older worlds do not expose /api/version. The subsequent revision-checked login still applies.
    const versionBody = version.ok ? await version.json().catch(() => null) as { revision?: unknown } | null : null;
    const revision = typeof versionBody?.revision === 'number' ? versionBody.revision : undefined;
    if (revision !== undefined && revision !== CLIENT_VERSION) throw new OutdatedClientError(origin, revision);
    if (!crc.ok) throw new Error(`Lite game cache request failed (HTTP ${crc.status})`);
    const bytes = Buffer.from(await crc.arrayBuffer());
    if (bytes.length !== 40) throw new Error('Invalid Lite game cache checksum table');
    let calculated = 1234;
    for (let i = 0; i < 9; i++) calculated = (2 * calculated + bytes.readUInt32BE(4 * i)) >>> 0;
    if (calculated !== bytes.readUInt32BE(36)) throw new Error('Lite game cache checksum mismatch');

    const parent = join(cacheRoot ?? join(homedir(), '.cache/rs-sdk-lite'), 'native');
    const digest = createHash('sha256').update(bytes).digest('hex');
    const cacheDir = join(parent, `v${FORMAT}-${await schemaHash()}-${members ? 'members' : 'free'}-${digest}`);
    const ready = () => Bun.file(join(cacheDir, 'ready')).exists();
    if (!await ready()) {
        await mkdir(parent, { recursive: true });
        const stage = await mkdtemp(join(parent, '.prepare-'));
        try {
            signal?.throwIfAborted();
            await Bun.write(join(stage, 'crc'), bytes);
            signal?.throwIfAborted();
            // The stock archive decoders retain a JS object graph. Let the short-lived exporter own it.
            const child = Bun.spawn([process.execPath, '--no-env-file', join(import.meta.dir, 'native-cache-build.ts'),
                origin, stage, members ? 'members' : 'free'], { stdout: 'ignore', stderr: 'inherit' });
            const stop = () => child.kill();
            signal?.addEventListener('abort', stop, { once: true });
            const timer = setTimeout(stop, 120_000);
            try {
                if (await child.exited !== 0) throw new Error('Could not build the native Lite game cache');
                signal?.throwIfAborted();
            } finally {
                clearTimeout(timer);
                signal?.removeEventListener('abort', stop);
            }
            await Bun.write(join(stage, 'ready'), digest);
            try { await rename(stage, cacheDir); }
            catch (error) { if (!await ready()) throw error; } // Another pool finished first.
        } finally {
            await rm(stage, { recursive: true, force: true });
        }
    }
    return { cacheDir, revision: CLIENT_VERSION };
}
