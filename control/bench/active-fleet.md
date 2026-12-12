# Nine-account local benchmark

Use a Linux checkout with Bun, workspace dependencies, the matching Rust
Lite release and built engine content. Leave ports 8888, 43594 and 17780 free.
Run from the repository root.

```sh
RS_BENCH_REQUIRE_PATCH=1 bun control/bench/active-fleet.ts 140
```

The runner creates a disposable player profile and starts the local engine
with 120 ms ticks and a local gateway. Optional `RS_LITE_CACHE_DIR` selects
a reusable Lite cache. Nine clients share the Rust pool and nine SDK workers
share one task host. Each run walks one account between adjacent tiles,
banks with one, cooks sharks with one, fishes with two and pickpockets Heroes
with four. Measurement begins once all workers have a state and the resource
monitor has established CPU baselines.

The last JSON line includes the mean, p95 and maximum for CPU, RSS and SDK
call duration, plus per-account progress and stream modes. Calls include
unsuccessful attempts. A run needs movement, bank access, inventory changes,
fishing XP and pickpocketing XP to pass. The patch check requires all 18
connections and all nine worker heap readings. CPU is a percentage of one
core. The three monitored PIDs exclude the engine, gateway and benchmark
driver. This workload issues direct walking commands and does not benchmark
shared route search.

For a comparison with a revision predating the harness, copy both benchmark
TypeScript files into that checkout, omit `RS_BENCH_REQUIRE_PATCH` and use
the same tick count and cache setup. Use a fresh process group per trial.
Compare trial means across repeated runs. Game outcomes can vary.
