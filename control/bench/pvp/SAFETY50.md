# Safety 50 at Wilderness levels 1 and 30

**Keep the arena default.** Selective Entangle won more often than the current arena bot on the escape-enabled panel, but did not establish an advantage over uninterrupted pressure in either format. No weights or decision thresholds changed. [Results](safety50-results.json) · [Previous experiment](FREEZE.md)

## Paired comparison

Each cell shows wins / survivors in 768 fights, split evenly between the two starts. A win requires a living fighter and a dead opponent. Survival includes exits and draws. All deathmatches ended in a KO. [Scoring](mobile.py) · [Counts](safety50-results.json)

| Rules | Selective Entangle | Pressure only | Current arena |
| --- | ---: | ---: | ---: |
| Escape enabled | 20.2% / 93.8% | 21.0% / 93.4% | 15.1% / 91.9% |
| Deathmatch | 59.4% / 59.4% | 59.6% / 59.6% | 54.4% / 54.4% |

Differences below are selective minus control in percentage points. Parentheses give paired 95% bootstrap intervals. The [evaluator](safety50.py) samples 192 seed clusters with replacement 10,000 times, retaining both seats and both starts together across all three policies. Intervals are per comparison. [Results](safety50-results.json)

| Rules | Control | Win difference | Survival difference |
| --- | --- | ---: | ---: |
| Escape enabled | Pressure | −0.78 (−4.30 to +2.47) | +0.39 (−1.43 to +2.21) |
| Escape enabled | Arena | +5.08 (+0.78 to +9.24) | +1.82 (−0.65 to +4.43) |
| Deathmatch | Pressure | −0.26 (−3.78 to +3.26) | −0.26 (−3.78 to +3.26) |
| Deathmatch | Arena | +4.95 (−1.17 to +10.94) | +4.95 (−1.17 to +10.94) |

## What happened at level 30

Counts below are wins / survivors out of 384 per cell. [Breakdown by depth](safety50-results.json)

| Start | Rules | Selective Entangle | Pressure only | Current arena |
| --- | --- | ---: | ---: | ---: |
| Level 1 | Escape enabled | 67 / 380 | 69 / 382 | 50 / 376 |
| Level 30 | Escape enabled | 88 / 340 | 92 / 335 | 66 / 330 |
| Level 1 | Deathmatch | 228 / 228 | 225 / 225 | 206 / 206 |
| Level 30 | Deathmatch | 228 / 228 | 233 / 233 | 212 / 212 |

The [deep escape rule](ARENA.md) ends a round when fighters separate by 12 tiles. For selective Entangle at level 30, 232 fights ended that way, 20 crossed the southern boundary and 132 ended in a KO. At level 1 there were 313 boundary exits and 71 KOs. The combined survival rate therefore measures being alive at round end, including when the opponent fled. [Terminal outcomes](safety50-results.json)

## Design

The [schedule](freeze_rl.py) uses a shared opponent panel. Each block of eight seeds includes the arena release, two self-play opponents, darts, robes, rush, exit and the earlier tactical policy. Peer safety rotates. Every candidate plays the same opponents from both seats in matching tribrid kits. The comparison measures performance against the panel. [Panel tests](test_safety50.py)

The [fixed selective policy](freeze-selective-model.json) and pressure control share the [Q network](tri-rl-model.json). Only the former can interrupt pressure for Entangle. The third candidate is the [arena release](tri-model.json). The [replication](safety50.py) uses 192 new seeds from 78100000 through 78100191, eight times the earlier 24, with four combinations of start and rules, two seats and three candidates for 4,608 local fights. [Original study](FREEZE.md)

## Reproduction and checks

From the repository root after the [benchmark setup](README.md), use a fresh output directory for each evaluation. The script writes matches.jsonl and safety50-results.json. [Runner](safety50.py)

```sh
python3 control/bench/pvp/safety50.py /tmp/pvp-s50 --jobs 4
python3 control/bench/pvp/safety50.py /tmp/pvp-replay --replay escape
python3 control/bench/pvp/safety50.py /tmp/pvp-replay --replay deathmatch
bun control/bench/pvp/check-map.mjs
```

- The [replay checks](mobile_compare.py) matched both Lite fighters against direct simulation for 317 frames through a level 30 exit (78100025) and 239 frames through a KO (78100008). The deathmatch also matched full-world Lite. The full-world exit probe reported combat interference and reached 3,000 ticks without a terminal result. The [world map](../../../server/content/maps/m48_58.jm2) includes nearby NPC spawns excluded from the [private arena](../../../server/engine/src/engine/GameMap.ts). Full-world exit equivalence remains unverified.
- [Map checks](check-map.mjs) covered 81,920 tile and plane combinations across five squares on fresh and cached loads. A local [Fleet Desk](arena.html) browser session showed level 30 in the game and round controls during a safety 50 cover deathmatch, then reset to level 1 with escapes enabled and stopped. No VPS deployment was performed.
- Local checks passed 54 Python, 50 engine and Lite, and 7 dashboard tests. Engine type checking still reports the two baseline diagnostics in [websocket-compression.ts](../../../server/engine/tools/bench/websocket-compression.ts) at lines 20 and 64 (TS2558 and TS2353).
