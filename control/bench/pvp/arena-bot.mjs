import { mapSquares as arenaSquares } from '../../../server/engine/tools/lockstep/arena-map.ts';
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { startSession } from '../../../server/webclient/src/lite/session.ts';
import { tactics, result } from '../../../server/engine/tools/lockstep/tactics.ts';
import { policyView, dispatch } from './lite-policy.mjs';

let { out, host, names, gear, policy } = await Bun.file(process.env.RS_PVP_SPEC).json();
if (!/^127\.0\.0\.1:\d+$/.test(host)) throw Error('Local arena only');
let decide = tactics(policy, 1);
const session = await startSession({
    host,
    username: names[1],
    password: randomBytes(9).toString('hex'),
    cacheDir: out + '/../cache',
    members: true,
    mapSquares: arenaSquares(true),
    loginJitterMs: 0,
    socketWakeup: true
});
const { client } = session;
let tick = 0,
    pending = false,
    armed = false;
client.setOnGameTickCallback(() => {
    pending = true;
});
client.setAfterPacketDrainCallback(() => {
    if (!pending) return;
    if (existsSync(out + '/advance')) {
        ({ out, gear, policy } = JSON.parse(readFileSync(out + '/next', 'utf8')));
        decide = tactics(policy, 1);
        tick = 0;
        armed = false;
    }
    if (existsSync(out + '/stop')) return;
    pending = false;
    const obs = client.collectBotState(tick);
    const foe = obs.nearbyPlayers.find(p => p.name.toLowerCase() === names[0]);
    if (!foe || !obs.player) return;
    const view = policyView({ ...obs, foe, energy: obs.specialEnergy, armed: obs.specialActive }, tick, true, gear[1]);
    if (!armed) {
        if (view.hp !== 99 || view.food.length !== 2 || view.weapon !== gear[1].worn[3]) return;
        writeFileSync(out + '/armed', '');
        armed = true;
    }
    if (!existsSync(out + '/fight') || result([view])) return;
    const action = decide(tick, view);
    const sent = dispatch(client, obs, action, policy);
    appendFileSync(out + '/actions.jsonl', JSON.stringify({ tick, time: Date.now(), view, action, sent }) + '\n');
    tick++;
});
const end = await session.stopped;
if (!existsSync(out + '/stop')) throw Error('Lite disconnected: ' + end.reason);
