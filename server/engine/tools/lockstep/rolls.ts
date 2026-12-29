// Installed only by the disposable engine entry point, before importing World.
// Keep the live engine's random source separate from deterministic simulation.
import { mix, randomStream } from './clock.js';

let draw: (() => number) | undefined;
let index = 0;

export function seedRolls(worldSeed: number, frame: number) {
    draw = randomStream(mix(worldSeed ^ 0x5bd1e995, frame));
    index = 0;
}

export function rollIndex() { return index; }

export function simulationRoll() {
    if (!draw) return Math.random();
    index++;
    return draw();
}

export function endRolls() { draw = undefined; }
