# Reversal counterplay for Sustained

**Reversal improved wins against returning opponents.** Against Sustained directly, the win counts matched the Sustained mirror in both modes. The response activated in two of 512 direct Escape starts and none of the 512 direct Deathmatch starts. [Results](reversal/scores.csv) · [Matched changes](reversal/differences.csv)

The local Referee verified 30,912 starts across 1,760 fresh seeds, 2,799,967 ticks and 0 timeouts. The historical qualification **passed**. Development used another 4,032 starts. [Decision](reversal/qualification.json) · [Starts](reversal/starts.csv.gz) · [Selection](reversal/selection.csv)

On the additional turn timings, Escape improved from 388 to 447 wins out of 768 (+7.68 percentage points, 95% interval +5.08 to +10.55). Deathmatch improved from 314 to 361 (+6.12 points, +3.78 to +8.46) and remained below 50%. The earliest Deathmatch departure, tick 5, produced only two extra wins. [All starts](reversal/scores.csv) · [Paired estimates](reversal/paired.csv)

Across six runner profiles, Escape improved from 916 to 928 wins out of 1,152 (+1.04 points, +0.26 to +1.91). Deathmatch moved from 920 to 923 (+0.26 points, −0.35 to +0.87). The eight-opponent field produced three more wins in Escape and two fewer in Deathmatch. [Differences](reversal/differences.csv) · [Intervals](reversal/paired.csv)

## Reversal outcomes

Arrows show Sustained → Reversal on matched starts. The original and additional timing rows include every start, even if the opponent never completed a return. Brackets show pointwise 95% intervals for paired win-rate changes in percentage points. [Scores](reversal/scores.csv) · [Paired estimates](reversal/paired.csv)

| Setting | Original wins of 96 | Original change | Additional wins of 384 | Additional change |
|---|---|---|---|---|
| Escape 22 | 51 → 57 | 6.25 [1.04, 11.46] | 202 → 232 | 7.81 [4.17, 11.72] |
| Escape 30 | 46 → 52 | 6.25 [1.04, 12.50] | 186 → 215 | 7.55 [3.91, 11.72] |
| Deathmatch 22 | 47 → 51 | 4.17 [1.04, 8.33] | 169 → 194 | 6.51 [3.39, 9.90] |
| Deathmatch 30 | 45 → 46 | 1.04 [0.00, 3.12] | 145 → 167 | 5.73 [2.60, 9.38] |

### When the opponent visibly turned

The first visible return occurred on the same tick for both policies. The following comparisons use only those starts. The final three columns are Reversal minus Sustained averages over the first 20 ticks after the return. [Matched returns and intervals](reversal/observed.csv)

| Mode | Timing | Observed / scheduled | Wins | Change pp [95% interval] | Net damage | Incoming melee rolls | Frozen ticks at range |
|---|---|---|---|---|---|---|---|
| Escape | Original | 53/192 | 24 → 36 | 22.64 [9.09, 35.85] | 9.42 | -1.96 | 9.47 |
| Escape | Additional | 273/768 | 124 → 183 | 21.61 [14.68, 28.91] | 7.75 | -1.41 | 6.48 |
| Deathmatch | Original | 64/192 | 28 → 33 | 7.81 [1.82, 14.93] | 4.30 | -0.69 | 3.05 |
| Deathmatch | Additional | 337/768 | 102 → 149 | 13.95 [9.06, 19.14] | 3.99 | -0.74 | 3.43 |

### Timing and feint checks

Each single timing and repeated feint has 256 starts per mode. The original turn attempt and double retreat have 192. [All profiles](reversal/scores.csv)

| Profile | Escape wins | Escape change pp [95% interval] | Deathmatch wins | Deathmatch change pp [95% interval] |
|---|---|---|---|---|
| Tick 5 | 123 → 149 | 10.16 [5.86, 14.84] | 109 → 111 | 0.78 [-0.78, 2.73] |
| Tick 15 | 97 → 109 | 6.25 [2.08, 10.42] | 92 → 97 | 2.60 [0.52, 4.69] |
| Tick 26 | 135 → 153 | 7.03 [3.91, 10.55] | 105 → 126 | 8.20 [4.69, 12.11] |
| Tick 46 | 130 → 145 | 5.86 [2.73, 9.38] | 100 → 124 | 9.38 [5.47, 13.28] |
| Sustained feint | 138 → 148 | 3.91 [0.39, 7.42] | 140 → 145 | 1.95 [-0.78, 4.69] |
| Double retreat | 117 → 117 | 0.00 [-3.12, 3.12] | 119 → 117 | -1.04 [-4.17, 1.56] |

## Direct and shared-opponent comparisons

The direct control is Sustained against itself. Every other pair compares the two policies against the same opponents. Both seats use each seed. The field includes eight opponents with equal weight. The six primary runner profiles exclude the extra stair checks at ticks 16 and 24. [All metrics](reversal/scores.csv) · [Differences](reversal/differences.csv) · [Intervals](reversal/paired.csv)

| Panel | Setting | Starts per policy | Wins | Win change pp [95% interval] | Responses |
|---|---|---|---|---|---|
| Direct | Escape 22 | 256 | 124 → 124 | 0.00 [0.00, 0.00] | 1 |
| Direct | Escape 30 | 256 | 123 → 123 | 0.00 [0.00, 0.00] | 1 |
| Direct | Deathmatch 22 | 256 | 127 → 127 | 0.00 [0.00, 0.00] | 0 |
| Direct | Deathmatch 30 | 256 | 126 → 126 | 0.00 [0.00, 0.00] | 0 |
| Eight opponents | Escape 22 | 512 | 321 → 323 | 0.39 [0.00, 1.17] | 16 |
| Eight opponents | Escape 30 | 512 | 305 → 306 | 0.20 [0.00, 0.59] | 24 |
| Eight opponents | Deathmatch 22 | 512 | 309 → 307 | -0.39 [-0.98, 0.00] | 11 |
| Eight opponents | Deathmatch 30 | 512 | 284 → 284 | 0.00 [0.00, 0.00] | 5 |
| Active runners | Escape 22 | 576 | 462 → 464 | 0.35 [-0.87, 1.56] | 79 |
| Active runners | Escape 30 | 576 | 454 → 464 | 1.74 [0.52, 3.12] | 83 |
| Active runners | Deathmatch 22 | 576 | 434 → 437 | 0.52 [-0.35, 1.39] | 61 |
| Active runners | Deathmatch 30 | 576 | 486 → 486 | 0.00 [-0.87, 0.87] | 65 |

### Combat and resources

Each mode combines both levels. Late DPS starts after tick 30. Net reserve is remaining HP plus food less the opponent’s equivalent. [Scores](reversal/scores.csv)

| Panel | Mode | Survival % | DPS out | DPS in | Late DPS | Meals | Net reserve |
|---|---|---|---|---|---|---|---|
| Original | Escape | 51.56 → 57.81 | 2.89 → 2.88 | 2.94 → 2.73 | 2.89 → 2.88 | 1.81 → 1.76 | -2.04 → 6.20 |
| Original | Deathmatch | 47.92 → 50.52 | 2.89 → 2.88 | 2.94 → 2.86 | 2.77 → 2.76 | 1.81 → 1.78 | -2.30 → 0.88 |
| Additional | Escape | 51.30 → 58.98 | 2.79 → 2.83 | 2.85 → 2.68 | 2.79 → 2.85 | 1.84 → 1.77 | -2.73 → 6.28 |
| Additional | Deathmatch | 40.89 → 47.01 | 2.73 → 2.76 | 3.11 → 2.97 | 2.58 → 2.63 | 1.90 → 1.86 | -15.56 → -8.65 |
| Direct | Escape | 49.41 → 49.41 | 2.93 → 2.93 | 2.93 → 2.93 | 3.02 → 3.02 | 1.88 → 1.88 | 0.00 → 0.00 |
| Direct | Deathmatch | 49.41 → 49.41 | 2.86 → 2.86 | 2.86 → 2.86 | 2.82 → 2.82 | 1.81 → 1.81 | 0.00 → 0.00 |
| Eight opponents | Escape | 61.43 → 61.72 | 3.14 → 3.14 | 2.76 → 2.75 | 3.19 → 3.20 | 1.60 → 1.60 | 15.34 → 15.61 |
| Eight opponents | Deathmatch | 57.91 → 57.71 | 3.13 → 3.13 | 2.91 → 2.91 | 3.06 → 3.06 | 1.66 → 1.66 | 8.51 → 8.45 |
| Active runners | Escape | 85.33 → 86.37 | 3.14 → 3.14 | 1.80 → 1.77 | 3.06 → 3.06 | 0.78 → 0.77 | 49.71 → 51.02 |
| Active runners | Deathmatch | 84.98 → 85.24 | 3.27 → 3.26 | 1.88 → 1.86 | 3.12 → 3.10 | 0.81 → 0.80 | 49.23 → 49.70 |

### Southbound and stair profiles

Each pair covers 192 starts per mode. Logouts are accepted logout requests. [Retreat results](reversal/scores.csv)

| Profile | Escape wins | DM wins | Escape logouts | DM logouts | Escape activations | DM activations |
|---|---|---|---|---|---|---|
| Immediate south | 188 → 188 | 148 → 148 | 0 → 0 | 0 → 0 | 0 | 0 |
| Late south | 144 → 144 | 188 → 188 | 0 → 0 | 0 → 0 | 18 | 3 |
| Stairs 12 | 183 → 183 | 187 → 187 | 8 → 8 | 5 → 5 | 0 | 0 |
| Stairs 16 | 191 → 191 | 188 → 188 | 1 → 1 | 4 → 4 | 0 | 0 |
| Stairs 24 | 191 → 191 | 192 → 192 | 0 → 0 | 0 → 0 | 0 | 0 |
| Stairs 56 | 187 → 187 | 186 → 186 | 5 → 5 | 6 → 6 | 0 | 0 |

## Historical qualification

The [original rules](FIXED-PURSUIT.md#design-and-decision-rules) require field DPS above 3.5568, field score at least v9’s score less 0.02, a direct majority against v9, fewer southbound crossings in Escape and no candidate timeouts. [Decision](reversal/qualification.json) · [Overlap audit](reversal/overlap.csv)

| Setting | DPS Sustained → Reversal | Score floor | Reversal score | Direct wins vs v9 | Crossings v9 → Reversal |
|---|---|---|---|---|---|
| Escape 22 | 4.542 → 4.542 | 1.76229 | 1.77014 | 238/256 | 207 → 9 |
| Escape 30 | 4.817 → 4.810 | 1.74701 | 1.79375 | 238/256 | 123 → 0 |
| Deathmatch 22 | 4.785 → 4.785 | 0.96264 | 0.96528 | 231/256 | — |
| Deathmatch 30 | 4.870 → 4.870 | 0.94181 | 0.98438 | 241/256 | — |

## What the fighter can see

[Reversal](reversal/policies.json) adds one response to the [frozen Sustained policies](sustained/policies.json). It uses a northward step after at least two tiles of southward movement. A pause of up to 40 ticks from the last qualifying southward step is allowed. A fresh south step cancels the response, and a gap in sight discards the path. The 64-tick response window requires at least nine consecutive observations of melee protection before acting. The code does not read the scripted start, opponent label or hidden hold timer. [Detector](../../../server/engine/tools/lockstep/reversal.ts) · [Controller](../../../server/engine/tools/lockstep/saradomin.ts)

The fighter tries to step beyond melee range during a freeze if it is free to move, more than one tick remains on cooldown and the destination has a clear line of sight. It stays inside the wilderness, prefers the south side, and keeps its distance while the opponent remains frozen. The next ready tick can cast Ice Barrage. Eating, stair reacquisition and ordinary pursuit retain their existing rules. [Spacing](../../../server/engine/tools/lockstep/reversal.ts) · [Tests](../../../server/engine/test/reversal.test.ts)

## Development and Referee protocol

The local search used 1,344 starts with six alternatives plus unchanged Sustained. It screened immediate casting, walking under and stepping away. The best two alternatives in each mode and Sustained played 1,152 validation starts. Walking under won both modes. The first spacing implementation allowed the ordinary attack fallback to close the gap on cooldown. A separate 1,536-start development comparison of the corrected hold, with four- and nine-tick guard thresholds, kept the validation winner and Sustained as controls. Nine ticks won both modes. The policy was frozen before testing. [Plan](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8200735698) · [Additional comparison](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8200788759) · [Rankings](reversal/selection.csv)

The trainer minimizes timeouts, then maximizes safety score + 0.10 × DPS + 0.005 × net reserve. Reserve is ending HP plus 20 per unused shark. Net reserve subtracts the opponent's equivalent. Safety score uses win fraction in Deathmatch, plus 0.8 times survival fraction in Escape. [Trainer](reversal_study.py) · [Objective](sustained.py) · [Resource accounting](refinements.py)

The Referee used disjoint development and test seeds, both seats, matched Goondelf gear, safety 50 and levels 22 and 30. The original reversal script attempts departure at tick 15. Additional tests start at ticks 5, 26 and 46, separate from development at ticks 9 and 35. Repeated feints use a Sustained opponent that resumes its duel. A scheduled departure can end without a visible return. A recorded turn is the detector's movement condition, independent of the protection threshold. The original scorecard's `turned` column uses the older three-tile departure and two-tile return rule. [Schedules](reversal_study.py) · [Turn fighter](../../../server/engine/tools/lockstep/turn-fighter.ts) · [Feints](../../../server/engine/tools/lockstep/red-feint.ts) · [Earlier definition](refinements.py)

The Referee compares pre-response frames and rolls and checks that an inactive response leaves the entire measured result unchanged. The post-turn window starts on the first visible return, covering up to 20 ticks. Incoming melee counts attack rolls, including misses. Net damage is damage landed minus damage taken. Time held at range counts ticks when the opponent is frozen at a distance greater than one. [Referee](reversal_referee.py) · [Ledger and pairing](adaptive_referee.py)

Intervals use 5,000 paired bootstrap draws of whole seeds within each mode and level. Both seats and all profiles for a seed stay together. For the observed subset the draws recompute the number of turns. Intervals are pointwise without a multiple-comparison adjustment. [Overall estimates](reversal/paired.csv) · [Observed returns](reversal/observed.csv)

## Replay

From `control/bench/pvp`, rebuild the decision and scorecards using only the committed receipts. [Checks](test_reversal.py) · [Results](reversal/qualification.json)

```sh
export OPENBLAS_NUM_THREADS=1
python3 reversal_referee.py verify
python3 -m unittest test_reversal test_sustained test_fixed_pursuit test_mode_intercept test_rapid_stairs test_reserve_split
(cd ../../../server/engine && bun test test/reversal.test.ts)
```

To regenerate the same development and test fights from scratch, use a new raw directory. [Runner](reversal_study.py) · [Referee](reversal_referee.py)

```sh
(cd ../../../server/engine && bun run build)
raw=$(mktemp -d)
python3 reversal_referee.py train --raw "$raw" --jobs 5
python3 reversal_referee.py run --raw "$raw" --jobs 6
```
