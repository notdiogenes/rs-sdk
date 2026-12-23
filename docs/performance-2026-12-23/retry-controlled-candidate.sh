#!/usr/bin/env bash
set -euo pipefail
workdir="$(cd "$(dirname "$0")" && pwd)"; out="$workdir/controlled-20261223"
export PATH="$workdir/toolchain/node_modules/@oven/bun-linux-x64/bin:$PATH"
cd "$workdir/rs-sdk"
expected=673762ba6b71ae9dbfc80245d43c427b29077c5a
test "$(git rev-parse HEAD)" = "$expected"
tree="$(git rev-parse HEAD:server/lite-rust)"
binary=server/vendor/native-lite/linux-x64/lite-client-rust
test "$("$binary" --source-tree)" = "$tree"
{
  printf '\n%s retry after revision=%s tree=%s\n' "$(date -Is)" "$expected" "$tree"
  sha256sum "$binary" control/bench/active-fleet.ts control/bench/active-fleet-worker.ts
  printf 'Same measurement configuration; separate passive process diagnostic snapshot every 5 seconds.\n'
} >> "$out/handoff.txt"
export TMPDIR="$out/tmp-after-retry"; mkdir -p "$TMPDIR"
export RS_LITE_CACHE_DIR="$workdir/cache-after"
export RS_BENCH_FLEET_GATEWAY=1 RS_BENCH_REQUIRE_PATCH=1 RS_BENCH_TICKRATE=400 RS_BENCH_SECONDS=1800 RS_BENCH_WARMUP_SECONDS=60
export RS_BENCH_SAMPLES="$out/after-samples.jsonl"
bun control/bench/active-fleet.ts > "$out/after.log" 2>&1 &
harness=$!
(
  while kill -0 "$harness" 2>/dev/null; do
    printf '\n%s\n' "$(date -Is)"
    grep -E 'MemAvailable|MemFree|SwapFree' /proc/meminfo
    # Only metadata; avoid command-line arguments and process environment.
    ps -eo pid,ppid,stat,comm,rss --sort=-rss
    sleep 5
  done
) > "$out/after-retry-diagnostics.log" &
observer=$!
trap 'kill "$observer" 2>/dev/null || true' EXIT
set +e
wait "$harness"; status=$?
set -e
printf '%s retry after status=%s\n' "$(date -Is)" "$status" >> "$out/handoff.txt"
exit "$status"
