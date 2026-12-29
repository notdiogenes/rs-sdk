# Tribrid v8 · Pursuit

**Use level 30, Escape and safety 50 to play against Pursuit.** It starts as Frontier. A southward step at least two tiles below the opponent's opening position starts the chase. If that first qualifying step is visible by tick 10, Pursuit keeps attacking during the hold, then readies its staff at thaw for the first legal Entangle. Later departures trigger conventional repeated Entangle. The decision stays fixed for the round. Other settings use Frontier. Classic remains the Arena default. [Selector](arena.py) · [Decision code](../../../server/engine/tools/lockstep/breakaway.ts) · [Arena](ARENA.md)

## Release decision

Pursuit passed the [criteria recorded before evaluation](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8187524549). At level 30 it scored highest among the seven tested strategies on the fixed Escape field. It still died more often than Frontier. Always reserving won the most fights against scripted runners, and Reaper led the fixed Deathmatch field. [Benchmark checks](pursuit-v8/manifest.json) · [Results](pursuit-v8/scores.csv) · [Runner results](pursuit-v8/runners.csv)

| Check | Result |
|---|---|
| Higher runner score than conventional and fewer deaths than always reserving | 1.1387 vs 1.1160 and 12 vs 56 deaths on nine profiles |
| Same directions on the original three profiles | 1.1883 vs 1.1281 and 1 vs 32 deaths |
| Deep Escape score at least Frontier minus 0.02 | +0.2946 (paired 95% interval +0.2406 to +0.3446) |
| Pooled Escape score at least Frontier minus 0.02 | +0.1473 (+0.1206 to +0.1732) |
| Unchanged fallback | Identical Frontier policies and kits at all 11 other settings |
| Arena replay | All 813 frames matched across three departures |

The 0.02 threshold applies to the observed score. Individual paired intervals reflect seed variation. They do not establish equal performance under different opponent mixes. [Field differences](pursuit-v8/paired.csv) · [Replay receipts](pursuit-v8/replay.json) · [Tests](test_pursuit_v8.py)

## Fresh fixed field at safety 50

Each entry has 704 starts per level and mode. The [v1 scorecard](BENCHMARK.md#reading-the-scorecard) ranks Escape by win fraction + 0.8 × survival fraction and Deathmatch by surviving KO rate. A mutual KO counts as a death. Conversion is the percent of fights with a confirmed Entangle that ended in a surviving win. DPS measures direct damage. [Scores by level, block and mode](pursuit-v8/scores.csv)

### Level 30 Escape

| Strategy | KOs | Win rate | Deaths | Survival | Score | Conversion | DPS dealt / taken |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Pursuit** | 446 | 63.35% | 131 | 81.39% | **1.2847** | 73.69% | 2.099 / 1.566 |
| Always reserve (previous) | 448 | 63.64% | 155 | 77.98% | 1.2602 | 71.98% | 2.085 / 1.567 |
| Conventional | 450 | 63.92% | 154 | 78.13% | 1.2642 | 72.33% | 2.097 / 1.567 |
| Frontier | 173 | 24.57% | 49 | 93.04% | 0.9901 | 39.93% | 2.029 / 1.460 |
| Rush | 185 | 26.28% | 51 | 92.76% | 1.0048 | 46.74% | 2.071 / 1.423 |
| Depth | 184 | 26.14% | 49 | 93.04% | 1.0057 | 50.85% | 2.051 / 1.479 |
| Reaper | 182 | 25.85% | 118 | 83.24% | 0.9244 | 54.72% | 2.010 / 1.793 |

Pursuit's score gain over Frontier was +0.2909 in block one and +0.2983 in block two. Its 273 extra KOs came with 82 additional deaths. Compared with always reserving, Pursuit gave up two KOs and avoided 24 deaths. The score difference of +0.0244 (−0.0125 to +0.0565) still includes zero. Survival improved by 3.41 points (+0.99 to +5.54). [Paired comparisons](pursuit-v8/paired.csv)

### Both levels pooled

Each row has 1,408 starts per mode. For this comparison both experimental controls use the same Frontier fallback as Pursuit. Those settings were outside the scope of the [original study](CHASE-TIMING.md). [Scorecards](pursuit-v8/scores.csv)

| Strategy | Escape KOs | Escape win | Survival | Escape score | Net DPS | Deathmatch KOs | Deathmatch win | Net DPS |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Pursuit** | 518 | 36.79% | 90.41% | **1.0912** | +0.715 | 986 | 70.03% | +0.522 |
| Always reserve | 520 | 36.93% | 88.71% | 1.0790 | +0.706 | 986 | 70.03% | +0.522 |
| Conventional | 522 | 37.07% | 88.78% | 1.0810 | +0.713 | 986 | 70.03% | +0.522 |
| Frontier | 245 | 17.40% | 96.24% | 0.9439 | +0.736 | 986 | 70.03% | +0.522 |
| Rush | 257 | 18.25% | 96.09% | 0.9513 | +0.780 | 986 | 70.03% | +0.522 |
| Depth | 252 | 17.90% | 96.45% | 0.9506 | +0.736 | 955 | 67.83% | +0.466 |
| Reaper | 274 | 19.46% | 89.20% | 0.9082 | +0.116 | 1,105 | **78.48%** | +0.668 |

### Pursuit head to head

Surviving KOs / hunter deaths in 64 starts per cell. Deaths include mutual KOs. Depth and Reaper occupy separate test slots outside the 11-slot fixed score. [Opponent records](pursuit-v8/opponents.csv)

| Opponent | Escape 1 | Escape 30 | Deathmatch 1 | Deathmatch 30 |
|---|---:|---:|---:|---:|
| Frontier | 0 / 0 | 28 / 17 | 32 / 32 | 30 / 34 |
| Rush | 0 / 0 | 28 / 17 | 32 / 32 | 30 / 34 |
| Depth | 0 / 0 | 32 / 9 | 35 / 29 | 32 / 32 |
| Reaper | 3 / 0 | 51 / 3 | 20 / 44 | 23 / 41 |

## Committed southbound runners

The test independently varied first walk tick and protection. Each strategy faced the same nine combinations across 128 seeds and both seats. All 9,216 fights showed the scheduled walk followed by southward movement. At 12 tiles the simulation ends in a draw. Lost contact gives no information about a later boundary crossing. Stairs, logout, turns back into combat and alternate routes remain outside this test. [Runner scores](pursuit-v8/runners.csv) · [Definitions](breakaway_report.py)

| Strategy | KOs / 2,304 | Win rate | Deaths | Crossings | Lost contact | Score | Conversion | On-time casts / opportunities |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Pursuit | 790 | 34.29% | 12 | 1,374 | 128 | 1.1387 | 35.13% | 6,414 / 20,239 |
| Always reserve | 865 | 37.54% | 56 | 1,063 | 320 | 1.1560 | 38.46% | 17,189 / 20,290 |
| Conventional | 728 | 31.60% | 0 | 1,521 | 55 | 1.1160 | 32.37% | 0 / 19,987 |
| Frontier | 0 | 0% | 0 | 0 | 2,304 | 0.8000 | 0% | 0 / 1,794 |

The score gain over conventional pursuit was +0.0227 (+0.0105 to +0.0351). Pursuit had 75 fewer wins, 44 fewer deaths and 192 fewer lost contacts than always reserving. The score difference was −0.0173 (−0.0372 to +0.0024). On the original three profiles Pursuit led on score with 299 KOs and one death versus 307 and 32 for always reserving, and 252 and zero for conventional. [Runner pairs](pursuit-v8/runner-pairs.csv) · [First block](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8187611415) · [Both blocks](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8187645825)

## Verification and reproduction

[Seed registration](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8187572857) · [Schedule](pursuit_v8.py) · [Estimator](pursuit_v8_report.py) · [Field manifest](pursuit-v8/manifest.json) · [Checks](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8187776610)

The seed audit checked 9,594 historical seeds. Development reserved 64 seeds. Evaluation used 128 runner seeds and 128 separate field seeds. For each level and mode two 16-seed field blocks played both seats. Equal fighter and kit fingerprints shared outcomes within a setting. Restoring every named slot produced 23,296 field records from 12,352 simulations. The 11 permanent opponents retain equal weight. The runner panel has two 64-seed blocks. Both analyses resample whole seeds 5,000 times within blocks, retaining all seats and matchups.

The referee stopped on seed 1603010015. Against always reserving, Frontier and Rush each attempted to walk east from (3090, 3740) on ticks 213, 218 and 223. The [map](../../../server/engine/src/engine/GameMap.ts) confirmed the first step was obstructed. The [referee](../../../server/engine/tools/lockstep/experiment.ts) now records the attempted walk when the next cardinal tile is blocked and still rejects unexplained stalls. The full setting was rerun with unchanged policies and seeds. [Regression test](../../../server/engine/test/pvp-duel.test.ts)

The [packaged opponent](../../../server/engine/tools/lockstep/manual.ts) sends a single waypoint. The standalone Lite bot initially computed a multi-step path and moved to a different tile on tick 6. Pursuit now uses the [same waypoint format](lite-policy.mjs) in both. A second Lite client still computes its own path. The [replay](pursuit_v8_replay.py) compared each observation, decision and terminal outcome against direct lockstep. The qualifying steps came on ticks 3, 14 and 26. The [browser test](fleet_smoke.py) checks selection, combat, rematches, ratings, fallbacks and shutdown using the Fleet package.

After [setup](README.md#reproduce), run from this directory. Use a scratch directory for new simulations.

```sh
export OPENBLAS_NUM_THREADS=1
python3 pursuit_v8.py verify
python3 -m unittest test_pursuit_v8 test_chase_timing test_breakaway test_frontier_ii test_arena_ratings
out=$(mktemp -d)
python3 pursuit_v8.py run "$out/bench" --jobs 7
python3 pursuit_v8_replay.py "$out/play"
cmp "$out/play/replay.json" pursuit-v8/replay.json
for f in "$out"/bench/*.csv "$out"/bench/manifest.json; do
    cmp "$f" "pursuit-v8/$(basename "$f")"
done
python3 fleet_smoke.py --pursuit-only --chromium /usr/bin/chromium
```

See the [Arena ladder](RATINGS.md) for the separate Elo schedule and [adaptive model proposal](ADAPTIVE-PVP.md) for the next comparison.
