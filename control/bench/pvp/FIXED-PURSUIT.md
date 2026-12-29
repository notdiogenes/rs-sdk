# Fixed Reserve + Split pursuit qualification

**Hold the candidate.** Reserve + Split with interception and immediate stair attacks won a majority against released Adaptive v9 in all four settings and reduced southbound crossings in both Escape tests. It missed every field score floor and cleared the 3.5568 DPS target only in Escape at level 22. [Qualification decision](fixed-pursuit/qualification.json) · [Field and direct results](fixed-pursuit/gate/scores.csv)

The local Referee recorded 26,240 starts on 864 fresh seeds, with 2,370,846 ticks and zero timeouts. All starts used safety 50 and matched Goondelf kits. [Schedule](fixed_pursuit.py) · [Historical starts](fixed-pursuit/gate/starts.csv.gz) · [Contemporary starts](fixed-pursuit/starts.csv.gz)

## Qualification against released Adaptive v9

| Setting | Field DPS fixed | Field DPS v9 | Score fixed | Score floor | Score v9 | Direct wins vs v9 | Crossings v9 → fixed |
|---|---|---|---|---|---|---|---|
| Escape 22 | 3.6531 | 3.8598 | 1.7125 | 1.76229 | 1.78229 | 157/256 | 217 → 9 |
| Escape 30 | 3.5334 | 3.9845 | 1.66701 | 1.73174 | 1.75174 | 167/256 | 132 → 0 |
| Deathmatch 22 | 3.5259 | 4.9599 | 0.84722 | 0.96438 | 0.98438 | 142/256 | — |
| Deathmatch 30 | 3.4406 | 5.4235 | 0.89236 | 0.96785 | 0.98785 | 153/256 | — |

The level 22 v9 count includes one crossing during a KO and 216 clean exits. At level 30 the candidate recorded 284 wins, four losses of contact and no crossings in 288 starts. [Southbound results](fixed-pursuit/gate/scores.csv)

### Where the field deficit appears

Unmodified Reserve + Split already fell short of all four score floors. Adding the two pursuit changes lost four field wins at Escape 22 and five at Escape 30, with no additional wins in either setting. Deathmatch wins were unchanged. The previous mode-specific policy matched the fixed candidate’s field scores in all four settings. [Scores](fixed-pursuit/gate/scores.csv) · [All changes](fixed-pursuit/gate/differences.csv) · [Paired changes](fixed-pursuit/gate/paired.csv)

| Field, 576 starts | Wins v9 | Wins base | Wins fixed | Score base | Fixed net reserve | v9 net reserve |
|---|---|---|---|---|---|---|
| Escape 22 | 569 | 552 | 548 | 1.725 | 64.65 | 83.49 |
| Escape 30 | 557 | 538 | 533 | 1.68125 | 59.73 | 75.45 |
| Deathmatch 22 | 567 | 488 | 488 | 0.84722 | 52.34 | 71.30 |
| Deathmatch 30 | 569 | 514 | 514 | 0.89236 | 52.03 | 80.18 |

The nine field labels include repeated results. Across both levels and the two qualification policies, Frontier and Rush matched on all 256 Escape starts. In Deathmatch, Frontier, Pursuit, Red Open and Rush matched on every recorded start, excluding opponent name. Wide matched Frontier on 255 of 256. The original weighting is retained. [Pairwise counts](fixed-pursuit/gate/overlap.csv) · [Comparison method](field_overlap.py)

## Contemporary opponents

Each line combines both levels. Direct tests use Adaptive Counterplay as the opponent, including a mirror control. Runner tests pool the six primary profiles. Each direct level has 96 starts per policy and each runner level has 576. [All scores](fixed-pursuit/scores.csv) · [Differences from each control](fixed-pursuit/differences.csv)

### Against Adaptive Counterplay

| Mode | Policy | Wins 22 | Wins 30 | Win % | Survival % | DPS out | DPS in | Net damage | Meals used | Net reserve |
|---|---|---|---|---|---|---|---|---|---|---|
| Escape | Adaptive Counterplay | 48 | 48 | 50.00 | 50.00 | 2.94 | 2.94 | 0.00 | 1.70 | 0.00 |
| Escape | Reserve + Split | 55 | 52 | 55.73 | 56.25 | 2.95 | 2.83 | 4.98 | 1.71 | 4.98 |
| Escape | Previous | 52 | 58 | 57.29 | 57.29 | 3.05 | 2.81 | 9.57 | 1.69 | 9.58 |
| Escape | Fixed | 55 | 52 | 55.73 | 56.25 | 2.95 | 2.83 | 4.98 | 1.71 | 4.98 |
| Deathmatch | Adaptive Counterplay | 48 | 47 | 49.48 | 49.48 | 2.96 | 2.96 | 0.00 | 1.77 | 0.00 |
| Deathmatch | Reserve + Split | 48 | 59 | 55.73 | 55.73 | 2.97 | 2.88 | 3.68 | 1.77 | 3.69 |
| Deathmatch | Previous | 48 | 59 | 55.73 | 55.73 | 2.97 | 2.88 | 3.68 | 1.77 | 3.69 |
| Deathmatch | Fixed | 48 | 59 | 55.73 | 55.73 | 2.97 | 2.88 | 3.68 | 1.77 | 3.69 |

### Against active runners

| Mode | Policy | Wins 22 | Wins 30 | Win % | Survival % | DPS out | DPS in | Net damage | Meals used | Net reserve |
|---|---|---|---|---|---|---|---|---|---|---|
| Escape | Adaptive Counterplay | 403 | 410 | 70.57 | 85.16 | 3.04 | 1.79 | 45.08 | 0.80 | 45.03 |
| Escape | Reserve + Split | 415 | 407 | 71.35 | 84.38 | 3.05 | 1.78 | 46.43 | 0.79 | 46.37 |
| Escape | Previous | 466 | 441 | 78.73 | 84.72 | 3.09 | 1.75 | 50.81 | 0.81 | 50.74 |
| Escape | Fixed | 465 | 433 | 77.95 | 83.59 | 3.07 | 1.74 | 50.49 | 0.81 | 50.42 |
| Deathmatch | Adaptive Counterplay | 279 | 363 | 55.73 | 84.90 | 2.96 | 1.88 | 36.46 | 0.80 | 36.44 |
| Deathmatch | Reserve + Split | 281 | 372 | 56.68 | 85.50 | 2.96 | 1.86 | 37.49 | 0.79 | 37.46 |
| Deathmatch | Previous | 442 | 474 | 79.51 | 85.24 | 3.20 | 1.84 | 48.69 | 0.81 | 48.63 |
| Deathmatch | Fixed | 442 | 474 | 79.51 | 85.24 | 3.20 | 1.84 | 48.69 | 0.81 | 48.63 |

The fixed policy won 107 of 192 direct starts in each mode, matching unmodified Reserve + Split. Against runners it won 898 of 1,152 in Escape and 916 of 1,152 in Deathmatch. The previous candidate won 907 and 916 respectively. [Results](fixed-pursuit/scores.csv)

### Paired runner changes

Differences are fixed minus reference. Win changes and intervals are in percentage points. Net reserve differences are in HP. [Paired estimates](fixed-pursuit/paired.csv)

| Mode | Reference | Win change | 95% interval | Gained wins | Lost wins | Net reserve change |
|---|---|---|---|---|---|---|
| Escape | Adaptive Counterplay | 7.38 | 5.56 to 9.20 | 158 | 73 | 5.39 |
| Escape | Reserve + Split | 6.60 | 5.03 to 8.16 | 118 | 42 | 4.05 |
| Escape | Previous | -0.78 | -2.08 to 0.52 | 30 | 39 | -0.32 |
| Deathmatch | Adaptive Counterplay | 23.78 | 21.44 to 26.13 | 311 | 37 | 12.19 |
| Deathmatch | Reserve + Split | 22.83 | 20.92 to 24.83 | 289 | 26 | 11.17 |
| Deathmatch | Previous | 0.00 | 0.00 to 0.00 | 0 | 0 | 0.00 |

### Which escapes changed

Each pair shows unmodified Reserve + Split → fixed, out of 192 starts. Separation is recorded separately from a boundary crossing or logout. The last two stair tests are excluded from the pooled runner results. [Profile scores](fixed-pursuit/scores.csv) · [Per-profile changes](fixed-pursuit/differences.csv)

| Profile | Escape wins | DM wins | Escape logouts | DM logouts | Escape separations | DM separations | Escape crossings | DM crossings |
|---|---|---|---|---|---|---|---|---|
| Immediate south | 185 → 185 | 59 → 141 | 0 → 0 | 0 → 0 | 1 → 0 | 133 → 48 | 6 → 7 | 0 → 3 |
| Late south | 162 → 159 | 99 → 190 | 0 → 0 | 0 → 0 | 30 → 32 | 0 → 0 | 0 → 0 | 93 → 2 |
| Double retreat | 108 → 102 | 113 → 113 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |
| Reversal | 94 → 92 | 104 → 101 | 0 → 0 | 0 → 0 | 2 → 2 | 0 → 0 | 0 → 0 | 0 → 0 |
| Stairs 12 | 96 → 184 | 96 → 189 | 96 → 8 | 96 → 3 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |
| Stairs 56 | 177 → 176 | 182 → 182 | 15 → 16 | 10 → 10 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |
| Stairs 16 | 191 → 187 | 191 → 190 | 0 → 4 | 0 → 2 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |
| Stairs 24 | 191 → 192 | 191 → 192 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |

At tick 12 the fixed policy issued a reentry order in all 96 starts per setting. Logouts fell from 48 per setting to 2 and 6 in Escape at levels 22 and 30, and to 1 and 2 in Deathmatch. The result varied with timing. At tick 16 the fixed policy allowed four Escape and two Deathmatch logouts against zero for the base. At tick 56 the count rose by one in Escape and was unchanged in Deathmatch. [Stair scores and order counts](fixed-pursuit/scores.csv) · [Order validation](mode_intercept_referee.py)

Deathmatch immediate and late southbound wins increased by 82 and 91 respectively. In Escape, immediate wins were unchanged and late wins fell by three. The fixed policy also won six fewer double retreats and two fewer reversals in Escape. [Win changes](fixed-pursuit/differences.csv)

## Design and decision rules

The candidate keeps [Reserve + Split](reserve-split/policies.json) in both modes. Its only changes are interception after observed combat and an immediate attack when the opponent reappears on the same stair tile. The [previous candidate](MODE-INTERCEPT.md) instead used Reserve alone as its Escape base. Both candidates have identical Deathmatch settings. No timing search or training used the qualification seeds. [Policy construction](fixed_pursuit.py) · [Frozen policies](fixed-pursuit/policies.json) · [Tests](test_fixed_pursuit.py)

The [predeclared qualification](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8199938358) uses the [historical checks](interceptor_v10.py#L135-L149) with released Saradomin Adaptive v9 as the control. The [Referee](fixed_referee.py) checks matched Goondelf gear, safety 50, identical base weights and paired openings. Every seed plays from both sides. All four mode and level combinations must pass. [Decision](fixed-pursuit/qualification.json)

- **Matched field.** Each policy plays nine opponents on 32 seeds per setting, 576 starts. Outgoing DPS must exceed the [Goondelf estimate](goondelf.py) of 1,841 damage over 517.6 seconds. The score must be at least v9’s score less 0.02. Deathmatch score is the win fraction. Escape adds 0.8 times the survival fraction. [Score definitions](encounter_report.py)
- **Direct and southbound.** More than half of 256 direct starts against v9 must be wins in each setting. Escape also requires fewer opponent wilderness crossings than v9 in each 288-start southbound panel. The original crossing count includes exits coinciding with a KO. Confirmed exits and separation are also reported. Any candidate timeout fails the setting. [Gates](fixed_referee.py) · [Historical panels](interception.py)
- **Additional controls.** After observing the initial field scores, we ran unmodified Reserve + Split and the previous mode-specific model on the same 4,608 field starts across those two policies. These are diagnostic comparisons. The decision uses the predeclared v9 reference. [Interim record](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8199994789) · [Schedule](fixed_pursuit.py)

The separate contemporary benchmark compares the fixed candidate against Adaptive Counterplay, Reserve + Split and the previous mode-specific policy. Every profile has 48 seeds and both seats per setting. The six-profile runner average includes immediate and late runs south, double retreats, retreat then reversal, and stair departures at ticks 12 and 56. Departures at ticks 16 and 24 are reported separately. Deathmatch runner profiles deliberately force movement. [Profile definitions](MODE-INTERCEPT.md) · [Fixture builder](reserve_split.py)

Paired win-rate changes use pointwise 95% intervals from 5,000 bootstrap resamples of whole seeds within each setting. Each resampled seed retains the corresponding seats and opponents. Damage rates divide landed damage by elapsed fight seconds. Net reserve is ending HP plus 20 per unused shark less the opponent’s equivalent. [Referee](fixed_referee.py) · [Intervals](ice_duel_referee.py) · [Resource accounting](refinements.py)

## Reproduction

Run from `control/bench/pvp`. The verification step rebuilds both scorecards, the overlap check and the decision from the saved starts. The test suite also checks the previous studies. [Referee](fixed_referee.py) · [Checks](test_fixed_pursuit.py)

```sh
export OPENBLAS_NUM_THREADS=1
python3 fixed_referee.py verify
python3 -m unittest test_fixed_pursuit test_mode_intercept test_rapid_stairs test_reserve_split
```

To replay the same seeds locally and regenerate the saved outputs, build the engine and use a new trace directory. [Runner](fixed_pursuit.py)

```sh
(cd ../../../server/engine && bun run build)
python3 fixed_referee.py run --raw "$(mktemp -d)" --jobs 5
```
