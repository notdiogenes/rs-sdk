// Compare frozen policies on identical observations. Never feed the recorded
// hidden states, actions, identities, rewards or seeds to a candidate.
import { readFileSync } from 'node:fs';
import { forward, validate, HIDDEN, OUTPUT, type Checkpoint } from '../../../server/engine/tools/lockstep/zero-net.js';

type Observation = { x: number[]; allowed: boolean[] };
const { sequences, pool }: { sequences: Observation[][]; pool: Checkpoint[] } =
    JSON.parse(readFileSync(0, 'utf8'));

function profile(net: Checkpoint) {
    if (validate(net).version !== 'zero-1' || sequences.length !== 64) throw Error('Wrong probe dimensions');
    const result: number[] = [];
    for (const fight of sequences) {
        let memory = Array(HIDDEN).fill(0);
        if (!fight.length) throw Error('Empty fight');
        const sums = Array(OUTPUT).fill(0);
        for (const { x, allowed } of fight) {
            // The sampled choices are discarded. Only the distribution and
            // this policy's own recurrent state enter the fingerprint.
            const f = forward(net.weights, x, memory, allowed, () => 0.5);
            memory = f.hidden.slice(0, HIDDEN);
            for (let i = 0; i < OUTPUT; i++) sums[i] += f.p[i];
        }
        for (const total of sums) result.push(Math.round(10000 * total / fight.length));
    }
    return result;
}
console.log(JSON.stringify(pool.map(profile)));
