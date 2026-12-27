import { mapSquares as arenaSquares } from '../../../server/engine/tools/lockstep/arena-map.ts';
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, writeFileSync } from 'node:fs';
import { startSession } from '../../../server/webclient/src/lite/session.ts';
import { tactics, result } from '../../../server/engine/tools/lockstep/tactics.ts';
import { policyView, dispatch } from './lite-policy.mjs';

const { out, host, names, gear, policy } = await Bun.file(process.env.RS_PVP_SPEC).json();
if (!/^127\.0\.0\.1:\d+$/.test(host)) throw Error('Local arena only');
const decide = tactics(policy, 1);
const session = await startSession({
    host,
    username: names[1],
    password: randomBytes(9).toString('hex'),
    cacheDir: out + '/../cache',
    members: true,
    mapSquares: arenaSquares(!!gear[1].deep),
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
    if (!pending || existsSync(out + '/stop')) return;
    pending = false;
    const obs = client.collectBotState(tick);
    const foe = obs.nearbyPlayers.find(p => p.name.toLowerCase() === names[0]);
    if (!foe || !obs.player) return;
    const view = policyView({ ...obs, foe, energy: obs.specialEnergy, armed: obs.specialActive }, tick, true, gear[1]);
    if (!armed) {
        writeFileSync(out + '/armed', '');
        armed = true;
    }
    if (!existsSync(out + '/fight') || result([view])) return;
    const action = decide(tick, view);
    const sent = dispatch(client, obs, action);
    appendFileSync(out + '/actions.jsonl', JSON.stringify({ tick, time: Date.now(), view, action, sent }) + '\n');
    tick++;
});
const end = await session.stopped;
if (!existsSync(out + '/stop')) throw Error('Lite disconnected: ' + end.reason);
