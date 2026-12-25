// Offline ranking only. Reuse the engine generators without starting a world.
// Draw offsets and ticks are observations from calibration, not guarantees.
import { readFileSync } from 'node:fs';
import { mix, randomStream } from '../../../server/engine/tools/lockstep/clock.ts';
import rng from '../../../server/engine/src/util/JavaRandom.ts';

const { candidates, rolls, targets } = JSON.parse(readFileSync(0, 'utf8'));
const rows = [];
for (const [seed, fixture] of candidates) {
    const world = mix(fixture, Math.floor(fixture / 2 ** 32));
    let gems = 0, misses = 0;
    for (const { tick, index, threshold } of rolls) {
        rng.setSeed(mix(world ^ 0x5bd1e995, tick) & 0x7fffffff);
        for (let i = 0; i < index; i++) rng.nextDouble();
        // get_ore_normal and get_ore_fast both check a gem before STAT_RANDOM.
        const bonus = Math.floor(rng.nextDouble() * 256);
        const value = rng.nextDouble();
        if (bonus === 1) {
            if (Math.floor(value * 128) < 58) gems++;
        } else if (Math.floor(value * 256) >= threshold) misses++;
    }
    const compete = randomStream(world ^ 0x51ab);
    let next = 0, losses = 0;
    for (const index of targets) {
        while (next < index) { compete(); next++; }
        if (compete() < 0.05) losses++;
        next++;
    }
    rows.push([seed, world, gems, misses, losses]);
}
process.stdout.write(JSON.stringify(rows));
