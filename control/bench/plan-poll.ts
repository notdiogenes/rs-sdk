// bun control/bench/plan-poll.ts — local only, no game server or real accounts.
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { registerFleetSession } from '../../server/gateway/gateway';
import { openFleetGateway } from '../fleet-gateway';
import { localGatewayActive } from '../dashboard-live-state';
import { hostedBotState } from '../hosted-bot';

const accounts = Array.from({ length: 14 }, (_, i) => 'Bench' + i);
const cpu = () => { const { user, system } = process.cpuUsage(); return (user + system) / 1000; };
const median = (values: number[]) => values.sort((a,b) => a-b)[Math.floor(values.length / 2)]!;
const childDirectory = process.connected && process.argv[2] === '--gateway' ? process.argv[3] : undefined;
if (childDirectory) {
    // Reuse the production embedded gateway in a separate process. Keep the
    // same synthetic scene fresh for both HTTP paths without reading the VPS.
    const nearbyNpcs = Array.from({ length: 170 }, (_, index) => ({
        index, id: 26, name: 'Knight of Ardougne', x: 2660, z: 3300, distance: 2,
        animId: -1, reachable: true, options: ['Talk-to', 'Attack', 'Pickpocket'],
    }));
    await Promise.all(accounts.map(async username => {
        const local = openFleetGateway(childDirectory, username, 'fixture', registerFleetSession);
        const ws = new WebSocket(local.gatewayUrl);
        const ready = Promise.withResolvers<void>();
        ws.onopen = () => ws.send(JSON.stringify({ type: 'connected', username, password: local.gatewayPassword }));
        ws.onmessage = event => { if (JSON.parse(event.data).statePatches) ready.resolve(); };
        await ready.promise;
        let tick = 0;
        ws.send(JSON.stringify({ type: 'state', sequence: 1, state: { inGame: true, tick, nearbyNpcs,
            player: { name: username, worldX: 2660, worldZ: 3300 }, skills: [] } }));
        setInterval(() => ws.send(JSON.stringify({ type: 'state_patch', base: ++tick, changes: { tick }, removed: [] })), 400);
    }));
    process.on('message', () => process.send!(cpu()));
    process.send!(cpu());
} else {
    const directory = mkdtempSync(join(tmpdir(), 'plan-poll-'));
    let reply = Promise.withResolvers<number>();
    const child = Bun.spawn([process.execPath, import.meta.path, '--gateway', directory], {
        ipc: value => reply.resolve(value), stderr: 'inherit', stdout: 'ignore',
    });
    const gatewayCpu = () => {
        reply = Promise.withResolvers<number>();
        child.send('sample');
        return reply.promise;
    };
    try {
        await Promise.race([
            reply.promise,
            child.exited.then(() => { throw Error('Gateway exited'); }),
            Bun.sleep(10000).then(() => { throw Error('Gateway timeout'); }),
        ]);
        for (const bot of accounts) {
            const dir = join(directory, bot);
            mkdirSync(dir);
            writeFileSync(join(dir, 'bot.env'), `BOT_USERNAME=${bot}\nPASSWORD=fixture\nSERVER=rs-sdk.maxbittker.com\n`);
        }
        const results = [[], []] as [number[][], number[][]];
        const sweeps = 40;
        for (let round = 0; round < 8; round++) {
            for (const compact of round % 2 ? [true, false] : [false, true]) {
                const before = await gatewayCpu(), start = cpu();
                for (let n = 0; n < sweeps; n++) {
                    const ok = await Promise.all(accounts.map(bot => compact && n % 4 !== 3
                        ? localGatewayActive(bot, join(directory, bot), directory)
                        : hostedBotState(bot, join(directory, bot), false, directory).then(s => s?.state?.inGame)));
                    if (!ok.every(Boolean)) throw Error('Missing sample');
                }
                const controller = cpu() - start, adapter = await gatewayCpu() - before;
                if (round) results[Number(compact)]!.push([controller / sweeps, adapter / sweeps]);
            }
        }
        for (const rows of results) console.log(rows === results[0] ? 'full' : '3 status + 1 full',
            { controllerMs: median(rows.map(r => r[0]!)), adapterMs: median(rows.map(r => r[1]!)) });
    } finally {
        child.kill();
        await child.exited;
        rmSync(directory, { recursive: true, force: true });
    }
}
