# Sustained pressure with Reserve + Split pursuit

**Passed the historical qualification.** On the new field, Sustained beat fixed pursuit on wins, late DPS and net reserve in every setting. On the three opponents held out from training, Deathmatch wins fell from 220 to 205 of 384. [Decision](sustained/qualification.json) · [Scorecards](sustained/scores.csv)

The Referee ran 24,768 starts on 992 fresh seeds, 2,225,403 ticks and 0 timeouts, separate from 2,000 training and 1,920 validation starts. [Recorded starts](sustained/starts.csv.gz) · [Selection](sustained/selection.csv)

## Original qualification

Each setting requires field DPS above 1,841 / 517.6, a field score at least v9’s score less 0.02, more than half of direct starts won against v9 and no timeouts. Escape also requires fewer boundary crossings than v9. The nine-opponent field has 576 starts per policy and setting. [Rules](FIXED-PURSUIT.md#design-and-decision-rules) · [Field results](sustained/scores.csv)

| Setting | DPS v9 | DPS fixed | DPS sustained | Score floor | Score sustained | Direct wins vs v9 | Crossings v9 → fixed → sustained |
|---|---|---|---|---|---|---|---|
| Escape 22 | 3.863 | 3.661 | 4.642 | 1.73174 | 1.76215 | 232/256 | 225 → 29 → 20 |
| Escape 30 | 3.900 | 3.519 | 4.498 | 1.75188 | 1.7691 | 239/256 | 128 → 3 → 1 |
| Deathmatch 22 | 5.155 | 3.585 | 5.170 | 0.96264 | 0.99653 | 236/256 | — |
| Deathmatch 30 | 4.786 | 3.539 | 4.824 | 0.97132 | 0.97743 | 240/256 | — |

In historical Deathmatch, opponents protected against 63.98% of fixed pursuit’s melee attacks and 3.14% of Sustained’s. In the level 30 historical southbound test, Sustained allowed one crossing but lost contact 13 times. Fixed pursuit allowed three crossings and lost contact nine times. [Scores](sustained/scores.csv) · [Differences](sustained/differences.csv)

## Revised field

Each line covers 512 starts. Net reserve is the average ending HP advantage including food. Late DPS covers time after tick 30. [All metrics](sustained/scores.csv) · [Changes from both controls](sustained/differences.csv)

| Setting | Policy | Win % | Survival % | DPS out | DPS in | Late DPS | Net damage | Meals | Net reserve |
|---|---|---|---|---|---|---|---|---|---|
| Escape 22 | v9 | 44.73 | 45.12 | 3.29 | 3.48 | 3.08 | -6.87 | 1.79 | -6.87 |
| Escape 22 | Fixed pursuit | 49.41 | 49.80 | 2.98 | 2.97 | 2.88 | 0.24 | 1.74 | 0.25 |
| Escape 22 | Sustained | 61.52 | 62.11 | 3.22 | 2.81 | 3.20 | 16.01 | 1.56 | 16.01 |
| Escape 30 | v9 | 44.53 | 44.73 | 3.34 | 3.51 | 3.24 | -5.71 | 1.72 | -5.70 |
| Escape 30 | Fixed pursuit | 52.93 | 53.32 | 3.01 | 2.91 | 2.97 | 3.88 | 1.66 | 3.89 |
| Escape 30 | Sustained | 62.11 | 62.70 | 3.21 | 2.79 | 3.18 | 16.13 | 1.54 | 16.13 |
| Deathmatch 22 | v9 | 47.07 | 47.07 | 3.39 | 3.48 | 3.29 | -3.36 | 1.77 | -3.36 |
| Deathmatch 22 | Fixed pursuit | 55.47 | 55.47 | 3.17 | 2.99 | 3.13 | 6.97 | 1.68 | 6.99 |
| Deathmatch 22 | Sustained | 62.50 | 62.50 | 3.28 | 2.93 | 3.24 | 13.31 | 1.63 | 13.31 |
| Deathmatch 30 | v9 | 45.51 | 45.51 | 3.33 | 3.49 | 3.29 | -5.59 | 1.78 | -5.59 |
| Deathmatch 30 | Fixed pursuit | 57.23 | 57.23 | 2.98 | 2.85 | 2.99 | 5.43 | 1.68 | 5.42 |
| Deathmatch 30 | Sustained | 61.33 | 61.33 | 3.06 | 2.77 | 3.07 | 11.68 | 1.62 | 11.69 |

### Paired results against fixed pursuit

Each mode pools the two levels. Brackets show 95% intervals for changes in win percentage points, DPS after tick 30, and HP advantage including food. [Estimates](sustained/paired.csv) · [Changes](sustained/differences.csv)

| Mode | Opponents | Fixed wins | Sustained wins | Win change | Late DPS change | Reserve change |
|---|---|---|---|---|---|---|
| Escape | All eight | 524/1024 | 633/1024 | +10.64 [5.96, 15.33] | +0.26 [0.16, 0.35] | +14.00 [9.06, 18.92] |
| Escape | Held out | 174/384 | 220/384 | +11.98 [4.95, 19.27] | +0.33 [0.19, 0.47] | +11.77 [4.65, 19.16] |
| Escape | Active runners | 898/1152 | 898/1152 | +0.00 [-2.78, 2.78] | +0.25 [0.16, 0.33] | -0.13 [-2.80, 2.45] |
| Deathmatch | All eight | 577/1024 | 634/1024 | +5.57 [2.25, 8.79] | +0.09 [0.02, 0.17] | +6.29 [3.27, 9.37] |
| Deathmatch | Held out | 220/384 | 205/384 | -3.91 [-9.38, 1.56] | -0.09 [-0.19, 0.01] | -2.99 [-7.40, 1.58] |
| Deathmatch | Active runners | 918/1152 | 893/1152 | -2.17 [-4.69, 0.43] | +0.12 [0.03, 0.21] | -2.26 [-4.46, 0.01] |

### Wins by opponent

Each entry shows fixed pursuit → Sustained across 128 starts. Whip pressure, Blue 4 and Adaptive Counterplay were held out. No two revised opponents matched on every recorded start. The historical field had three labels with identical recorded results in Escape (Depth, Frontier and Rush) and four in Deathmatch (Frontier, Pursuit, Red Open and Rush). The closest revised pair, Adaptive Counterplay and fixed pursuit, matched on 71/384 in Escape and 78/384 in Deathmatch. [Opponent results](sustained/scores.csv) · [Pair comparisons](sustained/overlap.csv)

| Opponent | Escape wins | Deathmatch wins |
|---|---|---|
| Adaptive v9 | 77 → 114 | 69 → 120 |
| Combined | 72 → 60 | 67 → 72 |
| Whip pressure | 51 → 48 | 59 → 53 |
| Barrage | 64 → 71 | 56 → 70 |
| Red 4 | 74 → 101 | 103 → 101 |
| Blue 4 | 64 → 99 | 86 → 86 |
| Adaptive Counterplay | 59 → 73 | 75 → 66 |
| Fixed pursuit | 63 → 67 | 62 → 66 |

## Active retreat and stair timing

Each comparison shows fixed pursuit → Sustained across 192 starts per mode. The independent Adaptive Counterplay test is a straight duel. Stairs 16 and 24 are additional timing checks. [Results](sustained/scores.csv) · [Differences](sustained/differences.csv)

| Profile | Escape wins | DM wins | Escape logouts | DM logouts | Escape contact lost | DM contact lost |
|---|---|---|---|---|---|---|
| Adaptive duel | 98 → 121 | 97 → 91 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |
| Immediate south | 185 → 186 | 146 → 142 | 0 → 0 | 0 → 0 | 0 → 0 | 45 → 50 |
| Late south | 152 → 138 | 184 → 186 | 0 → 0 | 0 → 0 | 35 → 53 | 0 → 0 |
| Double retreat | 109 → 118 | 111 → 113 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |
| Reversal | 96 → 85 | 105 → 82 | 0 → 0 | 0 → 0 | 1 → 1 | 0 → 0 |
| Stairs 12 | 186 → 187 | 187 → 184 | 5 → 5 | 5 → 8 | 0 → 0 | 0 → 0 |
| Stairs 56 | 170 → 184 | 185 → 186 | 21 → 8 | 7 → 6 | 0 → 0 | 0 → 0 |
| Stairs 16 | 189 → 189 | 189 → 189 | 2 → 3 | 3 → 3 | 0 → 0 | 0 → 0 |
| Stairs 24 | 187 → 192 | 192 → 192 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |

Across the six main runner profiles, Escape wins were unchanged and Deathmatch wins fell by 25. The Deathmatch reversal profile alone dropped by 23 wins, or 11.98 percentage points (95% interval −21.88 to −2.08). The intervals for the pooled Deathmatch runner change and the held-out Deathmatch change both include zero. [Paired estimates](sustained/paired.csv) · [Profile differences](sustained/differences.csv)

## What changed

The [frozen policies](sustained/policies.json) retain Reserve + Split, late interception, the chase refreeze rule and immediate attacks on stair reacquisition. Both modes selected a three-tick staff display at adjacent range during cooldown, with walking under disabled. Escape changed its default guard threshold from three ticks to nine and disabled automatic opening binds outside pursuit. It can still cast at range. Deathmatch kept the five-tick threshold. [Choices](sustained.py) · [Attack ordering](../../../server/engine/tools/lockstep/ice.ts) · [Regression checks](../../../server/engine/test/ancient-blue.test.ts)

This was a search over combat policy settings with the network weights held constant. The trainer evaluated ten choices per mode against released Adaptive v9, Combined, Barrage, Red 4 and fixed pursuit. It kept the three highest-ranked alternatives and fixed pursuit for validation. The Referee reserved three additional opponents for testing, a whip-focused fighter, Blue 4 and Adaptive Counterplay. [Training starts](sustained/fit.csv.gz) · [Validation starts](sustained/validation.csv.gz) · [Rankings](sustained/selection.csv)

The [selection plan](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8200310769) minimizes timeouts first, then maximizes the safety-50 score plus 0.10 times outgoing DPS plus 0.005 times net reserve. Safety score is win fraction in Deathmatch, with 0.8 times survival fraction added in Escape. Net reserve subtracts the opponent’s remaining HP and food from the fighter’s own, counting each unused shark as 20 HP. A preliminary 0.6-second tick conversion was corrected to 0.4 seconds on the same training data before testing. Neither the finalists nor the winners changed. [Correction](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8200438319) · [Definitions](encounter_report.py) · [Food accounting](refinements.py)

The Referee uses both seats on every opening, safety 50, matched Goondelf gear and disjoint seed groups for training, validation and testing. Profiles within a group share seeds. The original historical field keeps its weights. The new field gives each opponent equal weight. The overlap check compares all recorded per-start columns except the rival label, with all three policies, two seats, two levels and 32 seeds per level. [Schedule](sustained.py) · [Overlap](sustained/overlap.csv) · [Method](field_overlap.py)

Late DPS uses the damage that landed after tick 30 divided by time spent after tick 30. The opening covers the first 30 ticks or the whole fight if shorter. Damage per meal divides total damage dealt by total meals consumed. The runner average covers immediate and late southbound departures, double retreats, reversals and stair departures at ticks 12 and 56. Separate timing checks at ticks 16 and 24 are excluded. [Scoring](sustained_referee.py) · [Profiles](reserve_split.py)

The paired estimates use 5,000 pointwise bootstrap draws by seed within each setting. Both seats and all profiles for a seed stay together. Rate estimates resample denominators with their numerators. A late rate interval is blank if a resample has no late time. [Paired comparisons](sustained/paired.csv) · [Resampling](sustained_referee.py)

## Reproduce locally

From `control/bench/pvp`, check the archived training decisions and Referee outputs. [Tests](test_sustained.py)

```sh
export OPENBLAS_NUM_THREADS=1
python3 sustained_referee.py verify
python3 -m unittest test_sustained test_fixed_pursuit test_mode_intercept test_rapid_stairs test_reserve_split
```

Replay the same seeds and regenerate the outputs with the local engine. [Trainer](sustained.py) · [Referee](sustained_referee.py)

```sh
(cd ../../../server/engine && bun run build)
raw=$(mktemp -d)
python3 sustained_referee.py train --raw "$raw" --jobs 5
python3 sustained_referee.py run --raw "$raw" --jobs 5
```
