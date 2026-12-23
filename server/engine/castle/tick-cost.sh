#!/usr/bin/env bash
# Fixed-work microbenchmark for two built Castle Wars guest packages.
set -euo pipefail
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
for label in base candidate; do
    src=$(cd "$1" && pwd)
    shift
    dest="$scratch/$label"
    mkdir -p "$dest/engine"
    cp -R "$src"/{data,view,client,*.js,start.ts,bzip2.wasm} "$dest/engine/"
    cp -R "$src/../content" "$dest/"
    cat >"$dest/engine/cost.ts" <<'TS'
import assert from 'node:assert/strict';
await import('./start.ts');
const { world } = await import('./app.js');
await Bun.sleep(1000);
assert.equal(world.getTotalPlayers(), 0);
const count = 1000;
const warmup = 200;
const initial = world.currentTick;
// Drive the next ticks synchronously in this disposable process. Suppress
// scheduling a timer per tick. No timer callbacks run during measurement.
globalThis.setTimeout = () => 0;
for (let i = 0; i < warmup; i++) world.cycle();
const start = process.cpuUsage();
for (let i = 0; i < count; i++) world.cycle();
const { user, system } = process.cpuUsage(start);
assert.equal(world.currentTick - initial, count + warmup);
console.log('COST', JSON.stringify({ build: process.env.LABEL, ticks: count, cpu_us_per_tick: (user + system) / count }));
process.exit(0);
TS
done
for label in base candidate candidate base base candidate; do
    (cd "$scratch/$label/engine" && LABEL="$label" NODE_TICKRATE=400 bun cost.ts)
done
