# Castle Wars performance and play tests

These results cover the earlier maxed loadout. See [guest checks](guest-checks.txt) for the public level-3 build.

The dedicated package used about 60% less server memory and 75% less server CPU during the two-player accelerated test. The largest measured improvement was server tick processing. [Raw results](results.json)

## Two players in an active match

Each cell is the median of three independent launches of the [original](https://github.com/notdiogenes/rs-sdk/commit/5a8e496166691606d75e2cea5856082571fce598) or [dedicated package](https://github.com/notdiogenes/rs-sdk/commit/534d94289f24a5ceb63cd82acd8e397b3d62323f). Both used a 25 ms tick target. Each pair joined opposing teams through the lobby portals and stayed in the spawn rooms for the sample. [Driver](bench.py) · [Measurements](results.json)

| Metric | Original | Castle Wars | Reduction |
|---|---:|---:|---:|
| Server ready | 2.775 s | 0.557 s | 79.9% |
| Two browser sessions ready in lobby | 16.58 s | 6.10 s | 63.2% |
| Server mean RSS | 688.6 MiB | 272.6 MiB | 60.4% |
| Server CPU, one logical core = 100% | 133.5% | 33.3% | 75.0% |
| Mean server work per tick | 33.32 ms | 2.79 ms | 91.6% |
| 95th percentile work per tick | 61.25 ms | 6.57 ms | 89.3% |
| Combined renderer RSS | 682.9 MiB | 599.9 MiB | 12.2% |
| Combined renderer CPU | 158.1% | 120.8% | 23.6% |

The original averaged more work per tick than its 25 ms target in all three trials. The dedicated build's 95th percentile stayed below that target in all three. Tick work measures the synchronous world cycle, excluding scheduled sleep. CPU and memory are sampled for 10 seconds. Tick sampling starts and ends on five-tick boundaries and can include a few extra ticks. [World timing](observe.js) · [Samples](results.json)

## Two players in the lobby at the default rate

A separate 400 ms test used one launch per build, five seconds to settle and a 20-second sample. The CPU figures below are percentages of a single logical core. These single samples are sensitive to other activity on the shared host. [Sampler](bench.py) · [Raw lobby samples](results.json)

| Metric | Original | Castle Wars |
|---|---:|---:|
| Server mean RSS | 594.8 MiB | 233.9 MiB |
| Server CPU | 70.3% | 29.0% |
| Mean work per tick | 47.33 ms | 23.37 ms |
| 95th percentile work per tick | 113.19 ms | 116.57 ms |
| Combined renderer RSS | 812.2 MiB | 596.1 MiB |
| Combined renderer CPU | 165.6% | 165.2% |

The default-rate sample showed essentially unchanged renderer CPU and a slightly higher 95th percentile for server tick work. [Raw lobby samples](results.json)

## Package contents

The [size script](size.py) counts the cache data file and indexes, server map archive, server tables and the three client archives read separately by the engine. The map and script rows are subsets of the runtime pack. No build caches, viewer bundles, source maps or source trees are counted in that comparison. [File counts](results.json)

| Bytes | Original | Castle Wars |
|---|---:|---:|
| Runtime pack | 36,231,116 | 7,829,286 |
| Server map archive | 17,383,377 | 20,641 |
| Compiled scripts with index | 7,291,745 | 1,348,014 |
| Main cache with indexes | 10,089,191 | 4,993,828 |
| Browser client JavaScript | 532,378 | 494,692 |
| On-demand worker JavaScript | 12,806 | 12,806 |

The full generated Castle Wars directory was 12,650,212 bytes, including the Bun application and workers, game data, client, local configuration, region rules and license. The Bun executable is external. [Packaging](build.ts) · [Measured size](results.json)

## Measurement limits

These are local tests on a shared Linux host with Bun 1.3.14 and headless Chromium 158. Each run used new player data, two fresh browser contexts and the same equipment. The original used its standard browser client. Both servers used in-process HTTP and WebSocket handling with live rebuilding disabled. The baseline and experiment ran separately. These measurements do not establish capacity for a large match or measure sustained combat throughput. [Test driver](bench.py) · [Baseline fixture](trial.ts)

Server CPU is Bun process CPU time divided by elapsed time. Browser CPU and memory cover Chromium renderer processes and exclude browser and GPU processes. Renderer RSS is summed, which can count shared pages more than once. Startup timing ends at the world-ready log message. Lobby timing runs from the first navigation until both browser clients have received their stats. [Sampler](bench.py)

## What was played

- Two Chromium sessions used the login form and joined opposite teams. Both left their spawn rooms and opened their own gates. One player collected a bandage, crossed the arena, climbed the enemy tower, took the flag and brought it to the home stand. The return trips used the main gate in one game and the side door in another. The driver called client walking and interaction methods after login. Neither walking route used server positioning checkpoints. [Driver](bench.py) · [Observed states](verification.txt)
- A separate game used server positioning checkpoints for PvP, supplies and flag stands. The test recorded damage, a full-health respawn with a sword, bandage collection and a capture. The judge ended the match and awarded two tickets to the winner and zero to the other player. [Observer](observe.js) · [Observed states](verification.txt)
- The [round-end fixture](../test/fixtures/castlewars-end-death.ts) passed four cases covering the order of hits, deaths and match end. [Output](verification.txt)

These checks cover a playable two-person capture loop at accelerated speed. They leave catapults, barricades, tunnels, disconnects, larger teams, repeated rounds in a single session and a normal-speed full match unverified. The [packer](pack.ts) kept 3,487 of 12,777 scripts and three map squares. Dynamic script selection can retain unrelated scripts. [Build output](verification.txt)
