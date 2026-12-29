# Tribrid v10 · Interceptor

Interceptor won **942 of 1,024** direct starts against [Tribrid v9 · Adaptive](ADAPTIVE-SARA.md) at safety 50 with Goondelf’s equipment. In separate southbound trials, successful escapes fell from **342 to 136** across 576 starts per policy. The [previous combined policy](INTERCEPTION.md) also prevented 441 escapes on those same seeds, one more than Interceptor. [Scores](interceptor-v10/final/scores.csv) · [Escape outcomes](interceptor-v10/final/exits.csv)

## What changed

Adaptive and the previous combined candidate commit after two net tiles south. Interceptor waits for two separate southward moves and a net drop of at least three tiles from a recent high within four ticks. It stays committed through a stationary freeze. A reversal must recover at least two tiles and reach within one north/south tile of the departure latitude, or farther north, to restore duel pressure. The chase uses visible coordinates. It has no access to the runner profile, seed or referee timers. [Trigger](../../../server/engine/tools/lockstep/retreat.ts) · [Movement tests](../../../server/engine/test/retreat.test.ts)

The base policy uses melee protection at contact and can switch to Saradomin Strike after five consecutive observations of melee protection. The chase sends equipment with Entangle, closes distance during cooldown and uses the whip during holds. Deathmatch never activates pursuit. All four arms use the released Adaptive network. This experiment changes decision rules and leaves the network weights fixed. [Configurations](interceptor-v10/final/policies.json) · [Pressure](../../../server/engine/tools/lockstep/saradomin.ts) · [Interception](../../../server/engine/tools/lockstep/sara-chase.ts)

## Why the first rule failed

The development sweep used 3,240 local starts covering four triggers and the previous combined strategy. The selection rule averages safety score across six panel-depth combinations, penalizes the worst matched-kit shortfall below the observer target, and favors fewer crossings on a tie. The winning rule initially cancelled after any two tiles north. [Development scores](interceptor-v10/training.csv) · [Selection](interceptor_v10.py)

The first rule missed the [predeclared score margin](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8192716058) in Escape 30. Interceptor scored 1.69583 against Adaptive’s 1.72951. Eighteen of its 24 draws followed cancellation. The runner could reverse briefly at the westward turn and then open a 12-tile gap. We retained all 13,312 completed matched-kit and direct starts, then stopped the rejected trial before the remaining panels. [First results](interceptor-v10/scores.csv) · [Decision](interceptor-v10/qualification.json) · [Failure analysis](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8192814263)

Replaying those exact 576 Escape 30 starts for each cancellation rule isolated the effect of requiring a return toward the departure point. These seeds are excluded from the revised qualification. [Diagnostic results](interceptor-v10/diagnostic.csv) · [Per-start records](interceptor-v10/diagnostic.csv.gz)

| Cancellation rule | Surviving KOs | Deaths | Draws | Cancellations | Safety score |
|---|---:|---:|---:|---:|---:|
| Two tiles north | 532 | 20 | 24 | 98 | 1.69583 |
| Also near departure latitude | 550 | 20 | 6 | 0 | 1.72708 |

## Revised qualification

All four arms use Goondelf’s loadout on the evaluated side. Each setting has two fresh seed blocks and both seats. The four policies are Adaptive, pressure alone, the previous combined candidate and Interceptor. The first comparison below uses Adaptive as the opposing fighter. The Adaptive column therefore represents mirror fights. [Direct runs](interceptor-v10/final/scores.csv) · [Lineups](interception.py)

| Setting | Adaptive wins | Pressure | Combined | Interceptor / 256 | Win rate | DPS dealt | DPS received |
|---|---:|---:|---:|---:|---:|---:|---:|
| Escape 30 | 128 | 230 | 231 | 231 | 90.23% | 4.539 | 2.915 |
| Deathmatch 30 | 126 | 241 | 241 | 241 | 94.14% | 4.619 | 2.718 |
| Escape 22 | 128 | 237 | 238 | 236 | 92.19% | 4.706 | 2.830 |
| Deathmatch 22 | 128 | 234 | 234 | 234 | 91.41% | 4.657 | 2.959 |

### Matched equipment

The [fresh qualification](interceptor-v10/final/qualification.json) covered 21,376 starts, 752 unique seeds and 1,977,816 ticks across all panels. For the nine-rival panel below each arm played 576 starts per row. The [predeclared criteria](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8192716058) require field DPS above [3.5568](ADAPTIVE-SARA.md), field score within 0.02 of Adaptive or better, a direct majority in every setting, fewer southbound crossings at both depths and zero candidate timeouts. [Start records](interceptor-v10/final/starts.csv.gz) · [Scores](interceptor-v10/final/scores.csv)

Each pair shows Adaptive → Interceptor. [All differences](interceptor-v10/final/differences.csv)

| Setting | Surviving KOs | Deaths | Score | DPS dealt | DPS received |
|---|---:|---:|---:|---:|---:|
| Escape 30 | 555 → 568 | 19 → 7 | 1.73715 → 1.77639 | 4.252 → 4.120 | 1.803 → 1.780 |
| Deathmatch 30 | 568 → 575 | 8 → 1 | 0.98611 → 0.99826 | 5.132 → 5.126 | 2.347 → 2.257 |
| Escape 22 | 554 → 562 | 14 → 9 | 1.74236 → 1.76319 | 3.638 → 4.003 | 1.632 → 1.771 |
| Deathmatch 22 | 570 → 573 | 6 → 3 | 0.98958 → 0.99479 | 4.930 → 4.981 | 2.415 → 2.315 |

### Southbound runners

Each arm faced 288 escape attempts per level. The table counts only attempts ending in an exit. Adaptive recorded one extra crossing during a KO at level 30, as did Combined at 22. The benchmark retains both counts for compatibility. [Outcomes](interceptor-v10/final/exits.csv) · [Chase metrics](interceptor-v10/final/scores.csv)

| Level | Adaptive exits | Pressure exits | Combined exits | Interceptor exits | Adaptive → Interceptor KOs | Adaptive → Interceptor mean trigger tick |
|---|---:|---:|---:|---:|---:|---:|
| 30 | 125 | 122 | 50 | 49 | 163 → 238 | 14.40 → 15.40 |
| 22 | 217 | 210 | 85 | 87 | 71 → 201 | 14.41 → 15.40 |

The comparison against Combined is close. Both recorded 439 KOs against runners. Interceptor had four more matched-field wins in each Escape setting, all in the second seed block. Its paired score gain of 0.0125 had intervals of −0.00625 to 0.04062 at 30 and 0 to 0.03437 at 22. The revised return condition never fired in the confirmation sample. The evidence for cancellation on a full reversal comes from the movement test. [Paired results](interceptor-v10/final/paired.csv) · [Trigger counts](interceptor-v10/final/scores.csv) · [Tests](../../../server/engine/test/retreat.test.ts)

### Other equipment

Opponents used their original equipment or the dragon armor setup for 180 starts per arm per row. Interceptor missed the DPS reference in Escape 30 against original equipment, at 3.55283. These panels were outside the matched-kit decision. Each pair shows Adaptive → Interceptor. [Panel results](interceptor-v10/final/scores.csv) · [Equipment](interception.py)

| Rival kit | Setting | Surviving KOs | Deaths | Score | DPS dealt | DPS received |
|---|---|---:|---:|---:|---:|---:|
| Original | Escape 30 | 155 → 170 | 22 → 1 | 1.56333 → 1.74000 | 2.319 → 3.553 | 1.391 → 1.056 |
| Original | Deathmatch 30 | 134 → 174 | 46 → 6 | 0.74444 → 0.96667 | 2.321 → 4.206 | 1.642 → 1.715 |
| Original | Escape 22 | 144 → 170 | 36 → 5 | 1.44000 → 1.72222 | 2.202 → 3.767 | 1.513 → 1.562 |
| Original | Deathmatch 22 | 148 → 176 | 32 → 4 | 0.82222 → 0.97778 | 2.564 → 4.494 | 1.571 → 1.706 |
| Dragon | Escape 30 | 163 → 166 | 17 → 3 | 1.63000 → 1.70889 | 2.554 → 3.734 | 1.592 → 1.065 |
| Dragon | Deathmatch 30 | 151 → 170 | 29 → 10 | 0.83889 → 0.94444 | 2.636 → 4.225 | 1.708 → 1.862 |
| Dragon | Escape 22 | 147 → 167 | 30 → 6 | 1.48333 → 1.70111 | 2.513 → 3.798 | 1.491 → 1.543 |
| Dragon | Deathmatch 22 | 153 → 160 | 27 → 20 | 0.85000 → 0.88889 | 2.631 → 4.058 | 1.793 → 1.695 |

## Audit and reproduction

[Scores](interceptor-v10/final/scores.csv) and [differences from Adaptive](interceptor-v10/final/differences.csv) include survival, incoming and outgoing damage, attack timing, equipment, prayer, freezes, thaw position, recasts, conversion, stairs, lost contact, logouts, timeouts and retreat decisions. Use the [opponent](interceptor-v10/final/rivals.csv) and [block](interceptor-v10/final/blocks.csv) breakdowns to inspect individual matchups. The [paired estimates](interceptor-v10/final/paired.csv) cover the six policy pairs on selected outcomes with 5,000 resamples of whole seeds within blocks, preserving opponents and seats. [Scoring code](counterplay_report.py)

The [six direct/Lite comparisons](interceptor-v10/final/replay.json) include both depths and modes plus two runners. The packaged [Arena test](fleet_smoke.py) played seven local rounds across Interceptor, Adaptive and Pursuit. Four resource requests returned 410 or 503 as the local world stopped. The browser reported no uncaught page errors. The [Arena menu](ARENA.md) lists Interceptor as an unrated option with safety 50 and levels 22 and 30.

From this directory, verify the archived starts or rebuild in separate scratch directories with the [benchmark driver](interceptor_v10.py).

```sh
python3 interceptor_v10.py verify
work=$(mktemp -d)
mkdir -p "$work/results" "$work/raw"
for stage in train first diagnose confirm replay rebuild; do
    python3 interceptor_v10.py "$stage" --raw "$work/raw" --output "$work/results" --jobs 4 || exit 1
done
python3 fleet_smoke.py --interceptor-only --chromium "$(command -v chromium)"
```
