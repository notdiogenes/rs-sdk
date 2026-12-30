// Disposable engine preload. Read server balances without disclosing them to the actor.
import { appendFileSync } from 'node:fs';
import { mock } from 'bun:test';
const { NODE_PROFILE, LOGIN_SERVER, RS_BENCH_LEDGER, RS_BENCH_SIM } = process.env;
if (!/^sp[0-9a-f]{16}$/.test(NODE_PROFILE ?? '') || LOGIN_SERVER !== 'false' || !RS_BENCH_LEDGER || !RS_BENCH_SIM)
    throw Error('Expected a disposable lockstep engine');
const { account } = JSON.parse(RS_BENCH_SIM);
import fs from 'node:fs';
const read = fs.readFileSync;
const district = process.env.RS_BENCH_DISTRICT!;
if (!district) throw Error('Expected a fixture map');
fs.readFileSync = ((...args: Parameters<typeof read>) => {
    if (args[0] === 'data/pack/.cache/maps-server.zip') {
        fs.readFileSync = read;
        return read(district);
    }
    return read(...args);
}) as typeof read;
// Preserve lockstep's seeded roll source before loading World.
const { simulationRoll } = await import(process.cwd() + '/tools/lockstep/rolls');
mock.module(process.cwd() + '/src/util/SecureRandom.ts', () => ({ secureRandom: simulationRoll }));
const { default: World } = await import(process.cwd() + '/src/engine/World');
const cycle = World.cycle;
let previous = '';
World.cycle = function () {
    for (const p of World.playerLoop.all()) {
        if (p.username !== account) continue;
        const row = [
            p.invTotal(93, 995),
            p.invTotal(95, 995),
            p.invTotal(93, 385),
            p.invTotal(95, 385),
            +(p.modalMain === 5292),
        ];
        const key = row.join(',');
        if (previous !== key) {
            appendFileSync(RS_BENCH_LEDGER, JSON.stringify([World.currentTick, ...row]) + '\n');
            previous = key;
        }
    }
    return cycle.call(this);
};
