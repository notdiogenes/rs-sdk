# Castle Wars experiment

[Lightsail installation](vps/README.md) · [Local play](#build-and-play)

[Benchmarks and play checks](RESULTS.md) · [Raw samples](results.json)

This branch builds a separate local world from the [original engine and game content](https://github.com/notdiogenes/rs-sdk/tree/5a8e496166691606d75e2cea5856082571fce598/server). The full source tree stays available for packing and comparison. Only the generated `castle/out` directory is needed at runtime, along with Bun. [Build](build.sh) · [Package](build.ts)

## Build and play

Use Bun 1.3.14 and Java 21. From the repository root run

```sh
cd server/engine
bash castle/build.sh
cd castle/out/engine
bun start.ts
```

Open [the game](http://127.0.0.1:8888/) in two windows and click **Play as guest** in each. The [server](../src/engine/World.ts) assigns fresh names, ignores supplied account names and skips save loading and writing. A fresh connection starts over, including after a disconnect. The local listener uses loopback. [Public HTTPS installation](vps/README.md)

Guests start by Lanthus at combat level 3 with 10 Hitpoints, a bronze scimitar, platebody, platelegs and kiteshield. The [launcher](build.ts) sets the XP multipliers to zero. Send one player through the blue portal and the other through the red portal. The judge waits for both teams before starting the countdown. [Loadout](arena.ts) · [Entry](../../content/scripts/minigames/game_castlewars/scripts/castlewars.rs2) · [Judge](../../content/scripts/minigames/game_castlewars/scripts/castlewars_controller.rs2)

The default interval is 400 ms. For a faster local game, use `NODE_TICKRATE=100 bun start.ts`. Keep the two directories under `out` together. The engine reads the region rules from the adjacent content directory. [Configuration](../src/util/Environment.ts) · [Maps](../src/engine/GameMap.ts)

## Scope

- The [packer](pack.ts) keeps the lobby, arena, underground and waiting rooms in three map squares. It preserves numeric IDs, follows direct script calls and jumps, and retains shared entry points for dynamic calls, equipment, combat, magic, prayer, banking, ladders, doors and interfaces.
- The [browser build](../../webclient/castle-client.ts) drops the automation API, overlay, market input, music player and broad background prefetches. The [bundle](../../webclient/bundle.ts) omits the viewer, world map, bot build and source maps. The standard builds keep their own output directories.
- The [launcher](app.ts) serves only the game and its assets. It skips the gateway, public APIs, management site and separate TCP listener. The [engine](../src/engine/World.ts) skips music loading, the account, friends and logging workers, movement telemetry and spectator updates in this build. The exchange is disabled.
- This is a conservative reduction. The pack retains shared models, animations, sound effects, interface and configuration tables, and extra scripts that can be dispatched dynamically. Shared engine modules can still include inactive code. The original sources and development dependencies are required to rebuild. [Pack selection](pack.ts) · [Runtime assembly](build.ts)

## Local server optimization

The [server comparison](LOCAL-PERF.md) covers the guest build. The [cache queue](../src/engine/OnDemandQueue.ts) serves Castle Wars requests on the main thread using the same cache as the game. The [packer](pack.ts) writes frame delays, and the [script loader](../src/engine/script/ScriptProvider.ts) decodes instructions on demand. Rebuild the local output before running the checks.

## Reproduce the checks

The [benchmark results](RESULTS.md) describe the earlier maxed build. Use [that revision](https://github.com/notdiogenes/rs-sdk/tree/51286826f6c3a9b0414d975a4579f4f033f7b99e) for its original fixtures. The commands below now exercise the level-3 guest build. [Guest test log](guest-checks.txt)

The [harness](run.sh) creates a temporary engine directory for each run. It uses Python 3, Playwright, psutil and a Chromium executable. Set `CHROME` to that executable. The test driver and observation code are excluded from the game package. [Driver](bench.py) · [Observation](observe.js)

Run from `server/engine` after building. Put an original checkout at a separate location, install its engine and webclient dependencies with `bun install --frozen-lockfile`, run `BUILD_VERIFY=false bun run build` in its engine and `BUILD_MODE=standard bun run build` in its webclient. Set `BASE` to that checkout's absolute `server/engine` path.

```sh
export CHROME=/path/to/chromium
export BASE=/path/to/original/server/engine
python castle/size.py "$BASE"
for engine in "$BASE" castle/out/engine; do
    LOBBY=1 TICK=400 bash castle/run.sh "$engine"
    for n in 1 2 3; do
        BENCH_ONLY=1 TICK=25 bash castle/run.sh "$engine"
    done
done
TICK=25 bash castle/run.sh castle/out/engine
ROUTE=1 TICK=25 bash castle/run.sh castle/out/engine
SIDE_DOOR=1 ROUTE=1 TICK=25 bash castle/run.sh castle/out/engine
```

The benchmark seeds the same new-player loadout on the original server. Both clients log in through the standard game protocol. The observer samples the world loop and reads the inventory directly. Checkpoint mode moves players near interactions to isolate combat, supplies and flag handling. Route mode uses the guest button, normal client walking and menu actions, with each player opening their own gate. [Trial setup](trial.ts) · [Benchmark](bench.py) · [Observed state](observe.js)
