// The bot runtime, dashboard and deferred deposits can run in different processes.
// Only an ephemeral loopback port and a nonce go on disk. The game password never
// goes to that port, even after PID reuse or an unexpected pool exit.
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

function routePath(directory: string, bot: string) {
    return join(directory, 'fleet-gateways', createHash('sha256').update(bot).digest('hex') + '.json');
}

function sessionKey(bot: string, password: string, nonce: string) {
    return createHmac('sha256', password).update(JSON.stringify(['fleet-gateway', bot, nonce])).digest('hex');
}

export function readFleetGateway(directory: string | undefined, bot: string, password: string) {
    if (!directory) return;
    let contents: string;
    try { contents = readFileSync(routePath(directory, bot), 'utf8'); }
    catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
        throw error;
    }
    const { pid, port, nonce } = JSON.parse(contents);
    if (!Number.isSafeInteger(pid) || pid <= 0 || !Number.isSafeInteger(port) || port <= 0 || port > 65535 ||
        typeof nonce !== 'string' || !/^[a-f0-9-]{36}$/.test(nonce)) throw new Error('Invalid fleet gateway route');
    try { process.kill(pid, 0); }
    catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ESRCH') return;
        throw error;
    }
    return { gatewayUrl: `ws://127.0.0.1:${port}/gateway`, password: sessionKey(bot, password, nonce) };
}

export function openFleetGateway(directory: string, bot: string, password: string,
    register: (bot: string, key: string) => { port: number; stage?(clientId: string, frame: object): number | undefined; release(): void }) {
    const path = routePath(directory, bot);
    const nonce = randomUUID();
    const key = sessionKey(bot, password, nonce);
    const session = register(bot, key);
    const contents = JSON.stringify({ pid: process.pid, port: session.port, nonce });
    const temp = path + '.' + nonce;
    try {
        mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
        writeFileSync(temp, contents, { flag: 'wx', mode: 0o600 });
        renameSync(temp, path);
    } catch (error) {
        session.release();
        try { unlinkSync(temp); } catch {}
        throw error;
    }
    return {
        gatewayUrl: `ws://127.0.0.1:${session.port}/gateway`, gatewayPassword: key, stage: session.stage,
        release() {
            session.release();
            try { if (readFileSync(path, 'utf8') === contents) unlinkSync(path); }
            catch { /* A stopped pool's route is also ignored by PID. */ }
        },
    };
}
