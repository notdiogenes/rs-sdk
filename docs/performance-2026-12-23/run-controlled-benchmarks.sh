#!/usr/bin/env bash
set -euo pipefail
workdir="$(cd "$(dirname "$0")" && pwd)"
export PATH="$workdir/toolchain/node_modules/@oven/bun-linux-x64/bin:$PATH"
out="$workdir/controlled-20261223"
mkdir -p "$out"
printf 'Started at %s\n' "$(date -Is)" > "$out/handoff.txt"
printf 'Bun %s, %s\n' "$(bun --version)" "$(grep -m1 'model name' /proc/cpuinfo)" >> "$out/handoff.txt"
printf 'Same fixture, raw procfs sampler; 400 ms ticks, 60 s active warmup, 1800 s measured per revision. One trial at a time.\n' >> "$out/handoff.txt"
run_trial() {
    label="$1"; checkout="$2"; expected="$3"
    cd "$workdir/$checkout"
    actual="$(git rev-parse HEAD)"
    test "$actual" = "$expected"
    tree="$(git rev-parse HEAD:server/lite-rust)"
    binary=server/vendor/native-lite/linux-x64/lite-client-rust
    test "$("$binary" --source-tree)" = "$tree"
    {
      printf '\n%s %s revision=%s tree=%s\n' "$(date -Is)" "$label" "$actual" "$tree"
      sha256sum "$binary" control/bench/active-fleet.ts control/bench/active-fleet-worker.ts
    } >> "$out/handoff.txt"
    export TMPDIR="$out/tmp-$label"; mkdir -p "$TMPDIR"
    export RS_LITE_CACHE_DIR="$workdir/cache-$label"
    export RS_BENCH_FLEET_GATEWAY=1 RS_BENCH_REQUIRE_PATCH=1 RS_BENCH_TICKRATE=400
    export RS_BENCH_SECONDS=1800 RS_BENCH_WARMUP_SECONDS=60
    export RS_BENCH_SAMPLES="$out/$label-samples.jsonl"
    set +e
    bun control/bench/active-fleet.ts > "$out/$label.log" 2>&1
    status=$?
    set -e
    printf '%s %s status=%s\n' "$(date -Is)" "$label" "$status" >> "$out/handoff.txt"
    return "$status"
}
# Separate the two trials completely, including engine teardown and account cleanup.
before_status=0; after_status=0
run_trial before baseline bab2d0eaf13d793d11a63c0f860abb5da1c90417 || before_status=$?
run_trial after rs-sdk 673762ba6b71ae9dbfc80245d43c427b29077c5a || after_status=$?
printf '%s complete before=%s after=%s\n' "$(date -Is)" "$before_status" "$after_status" >> "$out/handoff.txt"
test "$before_status" = 0 && test "$after_status" = 0
