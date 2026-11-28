// RS_SDK_PARITY_CACHE=/path/to/prepared/cache bun test integration/tls-lifecycle.test.ts
import { expect, test } from 'bun:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { NativeWorker, nativeExecutable } from '../../webclient/src/lite/NativeWorker.js';
import { DEFAULT_RSA_EXPONENT, DEFAULT_RSA_MODULUS } from '../../webclient/src/lite/net/login-config.js';

const cacheDir = process.env.RS_SDK_PARITY_CACHE;
const binary = process.env.RS_LITE_RUST_BIN || nativeExecutable;

function next<T>() {
    let resolve!: (v: T) => void;
    const promise = new Promise<T>(r => { resolve = r; });
    return { promise, resolve };
}

test.skipIf(!cacheDir)('authenticates over trusted TLS, cancels a pending login, and reopens after a disconnect', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'rs-lite-tls-'));
    const openssl = (...args: string[]) => {
        const result = Bun.spawnSync(['openssl', ...args], { cwd: dir, stdout: 'ignore', stderr: 'pipe' });
        if (result.exitCode !== 0) throw new Error(result.stderr.toString());
    };
    let stopFixture: (() => void) | undefined;
    // Give only the spawned worker this trust root. Other tests keep their own environment.
    const commands = ['env', 'SSL_CERT_FILE=' + join(dir, 'ca.pem'), binary, '--worker'];
    const worker = new NativeWorker(commands);
    try {
        openssl('req', '-x509', '-nodes', '-newkey', 'rsa:2048', '-keyout', 'ca.key', '-out', 'ca.pem',
            '-subj', '/CN=Test CA', '-addext', 'basicConstraints=critical,CA:true', '-days', '2');
        openssl('req', '-new', '-nodes', '-newkey', 'rsa:2048', '-keyout', 'server.key', '-out', 'server.csr', '-subj', '/CN=localhost');
        await writeFile(join(dir, 'extensions'), 'subjectAltName=DNS:localhost\nextendedKeyUsage=serverAuth\nbasicConstraints=CA:false\n');
        openssl('x509', '-req', '-in', 'server.csr', '-CA', 'ca.pem', '-CAkey', 'ca.key', '-CAcreateserial',
            '-out', 'server.pem', '-days', '1', '-extfile', 'extensions');

        const hello = next<void>();
        const cancelledClose = next<void>();
        const dropped = next<string>();
        let stallNext = false;
        let receivedLoginBlocks = 0;
        let dropHealthy: (() => void) | undefined;
        const server = Bun.serve<{ phase: number; stall: boolean }>({
            hostname: '127.0.0.1', port: 0,
            tls: { key: await readFile(join(dir, 'server.key')), cert: await readFile(join(dir, 'server.pem')) },
            fetch(req, server) {
                if (!server.upgrade(req, { data: { phase: 0, stall: stallNext }, headers: { 'Sec-WebSocket-Protocol': 'binary' } })) {
                    return new Response('expected a WebSocket', { status: 400 });
                }
            },
            websocket: {
                message(ws) {
                    if (ws.data.phase++ === 0) {
                        if (ws.data.stall) hello.resolve();
                        else ws.sendBinary(new Uint8Array(17));
                    } else if (ws.data.phase === 2) {
                        receivedLoginBlocks++;
                        ws.sendBinary(Uint8Array.of(2, 0, 0));
                        dropHealthy = () => ws.close();
                    }
                },
                close(ws) { if (ws.data.stall) cancelledClose.resolve(); },
            },
        });
        stopFixture = () => server.stop(true);
        const host = 'localhost:' + server.port;
        const args = { host, username: 'tlscheck', password: 'test-only', cacheDir, secured: true,
            modulus: DEFAULT_RSA_MODULUS, exponent: DEFAULT_RSA_EXPONENT };
        const bad = await worker.request('open', { ...args, account: 'bad', host: '127.0.0.1:' + server.port });
        expect(bad.ok).toBe(false);
        expect(bad.error?.toLowerCase()).toContain('cert');

        worker.listen('healthy', e => { if (e.event === 'end') dropped.resolve(e.reason); });
        expect((await worker.request('open', { ...args, account: 'healthy' })).ok).toBe(true);
        stallNext = true;
        const opening = worker.request('open', { ...args, account: 'stalled' });
        await hello.promise;
        expect((await worker.request('close', { account: 'stalled' })).ok).toBe(true);
        expect((await opening).ok).toBe(false);
        await cancelledClose.promise;
        expect(receivedLoginBlocks).toBe(1);
        expect((await worker.request('state', { account: 'healthy' })).ok).toBe(true);

        dropHealthy!();
        expect(await dropped.promise).toBe('disconnected');
        stallNext = false;
        expect((await worker.request('open', { ...args, account: 'healthy' })).ok).toBe(true);
        expect(receivedLoginBlocks).toBe(2);
    } finally {
        await worker.request('quit', {}).catch(() => {});
        stopFixture?.();
        await rm(dir, { recursive: true, force: true });
    }
}, 30_000);
