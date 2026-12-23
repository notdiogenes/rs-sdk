# Castle Wars guest server performance

Local tests on 2026-12-23 compared the [previous guest package](https://github.com/notdiogenes/rs-sdk/tree/919a5542b06d07b4918bb3cf19bfa0bbea653a06/server/engine/castle) with a fresh build on the same machine using Bun 1.3.14 and Chromium 158.0.8127.0. The two client scripts and page template matched byte for byte. The checked-in deployment archive is unchanged. [Measurements](local-server-results.json)

## Results

| Two guests | CPU, one core | Mean RSS | Mean tick | 95th percentile tick |
|---|---:|---:|---:|---:|
| Lobby, 400 ms | 10.49% → 9.63% | 221.77 MiB → 139.43 MiB | 4.73 ms → 3.15 ms | 13.49 ms → 12.33 ms |
| At spawn, 25 ms | 27.20% → 24.39% | 266.84 MiB → 147.69 MiB | 1.60 ms → 1.04 ms | 4.18 ms → 2.01 ms |

Values show the previous guest package → local build. Earlier exploratory timings overlapped diagnostic work and are excluded. An earlier lobby comparison showed higher CPU on the new build. The short samples leave lobby CPU savings uncertain. [Recorded samples](local-server-results.json)

The [browser test](bench.py) uses two level-3 guests in separate browser sessions. Each row uses one fresh launch per build. CPU is process user plus system time divided by elapsed time, with one core at 100%. Memory is mean server RSS sampled every 100 ms. Browser memory and CPU are excluded. [Tick timing](observe.js) measures elapsed time in the synchronous world cycle, excluding scheduled sleep. The lobby sample covers 20 seconds after five seconds of settling. The accelerated sample covers 10 seconds with both guests at their team spawns. It does not measure sustained combat or a full server.

The [empty-world test](tick-cost.sh) drives 1,000 ticks synchronously after 200 warmup ticks at each launch. Median CPU time per tick fell from 964.5 to 79.8 µs across three launches per build. The ranges were 408.7–1,283.0 µs and 65.1–82.5 µs. This measures the cost of advancing the world with no connected clients. It cannot predict total CPU savings with players connected. [Raw runs](local-server-results.json)

## Changes

- The [arena server](../src/engine/OnDemand.ts) shares the live cache and uses a [queue](../src/engine/OnDemandQueue.ts) with a two-millisecond target per pass. Cache reads now compete with tick processing on the same thread. Simultaneous joins beyond two players remain untested.
- The [packer](pack.ts) writes 12,597 bytes of animation timing data. The [sequence loader](../src/cache/config/SeqType.ts) uses these delays without retaining complete animation frames.
- The [script loader](../src/engine/script/ScriptProvider.ts) indexes names and triggers at startup and decodes instructions on first use. The [world](../src/engine/World.ts) also creates shared inventories on demand. The [packet reader](../src/io/Packet.ts) decodes byte strings in one operation.
- [NPC iteration](../src/engine/entity/EntityList.ts) and [renderer cleanup](../src/network/rsbuf/index.ts) skip unused trailing IDs. The [build](build.ts) now produces one server bundle. Moving the [friend opcodes](../src/server/friend/FriendsServerOpcodes.ts) into their own module removes the need for a runtime import of the friend service. Combined server JavaScript decreased from 4,007,748 to 1,718,150 bytes.

## Validation

The [walking route and combat scenarios](bench.py) both finished with the winning guest receiving two tickets, the other guest receiving zero, and both guests back in the lobby at level 3. The combat scenario uses [position checkpoints](observe.js) and covers a hit, respawn, bandage, flag pickup and capture. The walking route exercises movement and object interactions without those position changes. The [death fixture](../test/fixtures/castlewars-end-death.ts) passed both orderings of death and match end and the in-flight hit case. [Selected output](local-server-checks.txt)

[Server equivalence checks](verify-server.ts) passed for 1,670 animation sequences, 3,487 scripts and names, 1,680 triggers, packet strings, NPC iteration, renderer cleanup and cache chunking, cancellation, priority and reloads. [Selected output](local-server-checks.txt)

The engine type check reports the same two errors in the [WebSocket benchmark](../tools/bench/websocket-compression.ts) on both revisions. [TypeScript diagnostics](local-server-checks.txt)

## Reproduce locally

Run from the engine directory after the [build](build.sh). Set CHROME to a local Chromium executable and install the [driver dependencies](README.md#reproduce-the-checks). The previous guest archive needs the same game configuration files as the new build. The following commands use a temporary directory and loopback connections.

```bash
set -eu
base=$(mktemp -d)
trap 'rm -rf "$base"' EXIT
git show 919a5542b06d07b4918bb3cf19bfa0bbea653a06:server/engine/castle/vps/runtime.tar.gz | tar -xz -C "$base"
mkdir -p "$base/engine/data/config"
cp castle/out/engine/data/config/*.pem "$base/engine/data/config/"
(cd castle/out/engine && CASTLE_ONLY=true GE_ENABLED=false bun ../../verify-server.ts)
TICK=25 ROUTE=1 bash castle/run.sh castle/out/engine
TICK=25 bash castle/run.sh castle/out/engine
for engine in castle/out/engine "$base/engine"; do
    TICK=400 LOBBY=1 bash castle/run.sh "$engine"
done
bash castle/tick-cost.sh "$base/engine" castle/out/engine
for engine in "$base/engine" castle/out/engine; do
    TICK=25 BENCH_ONLY=1 bash castle/run.sh "$engine"
done
```
