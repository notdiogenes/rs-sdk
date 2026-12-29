# Combined and Adaptive Blue against Interceptor

**Combined is the stronger candidate for further testing.** On the updated engine, its Escape win rate rose by 8.48 percentage points over Interceptor (95% paired interval +6.93 to +10.00). It matched Interceptor across every recorded Deathmatch measure. Blue gained 7.72 points in Escape (+5.69 to +9.70) but lost 3.60 points in Deathmatch (−5.93 to −1.39). Blue minus Combined in Escape was −0.77 points (−2.36 to +0.78). The updated Escape comparison alone does not separate the two challengers. [Mode means](teams/current/summary.csv) · [Paired estimates](teams/current/summary-paired.csv) · [Validation](refinements.py)

## Updated server results

These are equally weighted means across opponent panels and depths. Each fighter played 2,160 Escape starts and 1,584 Deathmatch starts. Net reserve is the mean terminal difference in HP plus remaining healing. [Summary](teams/current/summary.csv) · [Scorecards](teams/current/scores.csv)

| Mode | Policy | Win | Survival | Score | DPS out | DPS in | Net DPS | Net reserve |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Escape | Interceptor | 67.64% | 71.43% | 1.2478 | 3.080 | 2.139 | +0.941 | +37.27 |
| Escape | Combined | **76.12%** | **80.13%** | **1.4022** | 3.247 | 2.026 | +1.220 | +49.19 |
| Escape | Adaptive Blue | 75.35% | 79.28% | 1.3877 | 3.235 | 2.064 | +1.170 | +47.58 |
| Deathmatch | Interceptor | 72.89% | 72.89% | 0.7289 | 3.965 | 2.693 | +1.273 | +34.58 |
| Deathmatch | Combined | 72.89% | 72.89% | 0.7289 | 3.965 | 2.693 | +1.273 | +34.58 |
| Deathmatch | Adaptive Blue | 69.29% | 69.29% | 0.6929 | 3.311 | 2.637 | +0.674 | +23.80 |

Surviving KOs at each level, with starts per policy. Each direct cell uses the released v10 as the opponent. [All metrics](teams/current/scores.csv) · [Per opponent](teams/current/rivals.csv)

| Opponents | Mode | Level | Starts | Interceptor | Combined | Adaptive Blue |
|---|---|---:|---:|---:|---:|---:|
| Interceptor | Escape | 22 | 128 | 64 | 64 | 61 |
| Interceptor | Escape | 30 | 128 | 64 | 64 | 62 |
| Interceptor | Deathmatch | 22 | 128 | 64 | 64 | 54 |
| Interceptor | Deathmatch | 30 | 128 | 64 | 64 | 57 |
| Retreat and reengage | Escape | 22 | 192 | 47 | 101 | 97 |
| Retreat and reengage | Escape | 30 | 192 | 37 | 90 | 94 |
| Retreat and reengage | Deathmatch | 22 | 192 | 91 | 91 | 91 |
| Retreat and reengage | Deathmatch | 30 | 192 | 87 | 87 | 87 |
| Committed runners | Escape | 22 | 288 | 203 | 209 | 203 |
| Committed runners | Escape | 30 | 288 | 241 | 238 | 241 |
| Unseen Red | Escape | 22 | 160 | 98 | 142 | 133 |
| Unseen Red | Escape | 30 | 160 | 106 | 137 | 139 |
| Unseen Red | Deathmatch | 22 | 160 | 124 | 124 | 125 |
| Unseen Red | Deathmatch | 30 | 160 | 118 | 118 | 121 |
| Nine-rival field | Escape | 22 | 216 | 214 | 210 | 207 |
| Nine-rival field | Escape | 30 | 216 | 213 | 213 | 214 |
| Nine-rival field | Deathmatch | 22 | 216 | 216 | 216 | 197 |
| Nine-rival field | Deathmatch | 30 | 216 | 215 | 215 | 193 |
| Pursuit and Adaptive | Escape | 22 | 96 | 89 | 89 | 90 |
| Pursuit and Adaptive | Escape | 30 | 96 | 92 | 92 | 92 |
| Pursuit and Adaptive | Deathmatch | 22 | 96 | 88 | 88 | 84 |
| Pursuit and Adaptive | Deathmatch | 30 | 96 | 90 | 90 | 88 |

### Where the gains came from

- **Returning fighters.** In Escape the challengers each won 191/384 versus 84/384. In the level 30 cell, Combined returned to dueling 202 times, cut pursuit ticks from 18,366 to 2,098 and used 318 Entangles versus 1,342. Strike rolls increased from 640 to 3,147. [Scores](teams/current/scores.csv)
- **Unseen opponents.** Combined won 279/320 in Escape, Blue 272/320 and v10 204/320. Six of these starts timed out. Removing all matched starts affected by a timeout left both challengers above v10 at each depth. [Scores](teams/current/scores.csv) · [Sensitivity](teams/current/sensitivity.csv)
- **Committed runners.** Combined won 447/576 against 444/576 for both other policies. Combined and v10 recorded 128 clean enemy exits each across both levels. Blue recorded 129. Both challengers survived every runner fight. Interceptor died four times. Neither challenger established a runner KO gain at either level. [Terminal exits](teams/current/exits.csv) · [Scores](teams/current/scores.csv) · [Paired differences](teams/current/paired.csv)
- **Deathmatch field.** Blue won 390/432 versus 431/432 for both fixed policies. At level 30 Blue made 2,004 Strike rolls versus 223, and 87.83% of Blue's spell rolls faced protection versus 0% for v10. Outgoing DPS fell from 5.788 to 3.701. The experiment changed several timings together and cannot assign the loss to an individual timing rule. [Field metrics](teams/current/scores.csv) · [Blue minus Combined](teams/current/blue-minus-combined.csv)

### Reserve estimates and stalls

Blue estimates the opponent's remaining HP plus food as 139 minus visible outgoing damage. The [client](../../../server/engine/tools/lockstep/duel-client.ts) only emits damage-dealt hitmarks while facing the opponent. The [live estimate](../../../server/engine/tools/lockstep/blue-tactics.ts) cannot see the other inventory. In block two at tick 40, it understated the reserve lead in 866/1,077 active Escape starts and 591/786 Deathmatches. It never overstated the lead at that tick. Mean absolute errors were **26.77 HP** and **25.38 HP**. [Error counts](teams/current/estimates.csv)

Logistic forecasts fit on the first block of Blue fights predicted surviving KOs in the second. At tick 40, accuracy using the visible estimate versus the private ledger was 76.42% versus 79.02% in Escape and 73.03% versus 78.63% in Deathmatch. This tests the information in the measurement. The outcome predictor itself never chooses an action. [Calibration](teams/current/calibration.csv) · [Fitting](team_referee.py)

Seven updated fights timed out at 3,000 ticks, four for Combined, two for Blue and one for Interceptor. The final coordinates in all seven were two tiles apart. The main scores retain all seven. One turn-back opponent reversed but never made a subsequent melee roll. Dropping that paired matchup from all three arms changes Combined's Escape 30 turn-back DPS from 2.396 to 2.746. [Timeout traces](teams/current/timeouts.csv) · [Sensitivity](teams/current/sensitivity.csv) · [Checks](test_team_referee.py)

The original run also favored Combined. Its equal-weight Escape win rate was 75.62% versus 67.14% for v10 and 74.00% for Blue. In Deathmatch, Combined matched v10 at 74.89%, while Blue reached 71.06%. [Original means](teams/summary.csv) · [Original paired estimates](teams/summary-paired.csv)

## What the policies learned

[Combined](teams/policies.json) takes the three individually tested changes from [the earlier trials](REFINEMENTS.md). It resets the retreat history on stationary contact with a recent counterattack, delays Entangle against a stationary adjacent fighter and checks local collision before stepping under a frozen target. It retains v10's duel actions. The collision callback is supplied by the local [lockstep harness](../../../server/engine/tools/lockstep/pvp.ts). Fleet Desk has no new entry.

[Red](team_study.py) scored eight opponents against Interceptor and Combined, using both seats in 1,536 training starts. It minimized defender returns separately for direct and false-retreat styles in each mode. Both modes selected the whip specialist and the delayed eight-tile retreat at tick 17. The [recorded Red fights](teams/red.csv.gz) include two timeouts against the whip specialist. A separate [discarded pilot](teams/pilot.csv.gz) had 31 timeouts in 384 starts. Each ended on one shared tile. The [revised feint](../../../server/engine/tools/lockstep/red-feint.ts) steps clear after three consecutive overlap observations. All pilot seeds were excluded. [Diagnostic note](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8195827463)

[Adaptive Blue](../../../server/engine/tools/lockstep/blue-tactics.ts) uses the same actions. A separate timing policy per mode takes the estimated HP lead, recent damage exchange and movement history. The [duel](../../../server/engine/tools/lockstep/saradomin.ts) and [pursuit](../../../server/engine/tools/lockstep/sara-chase.ts) controllers apply those choices using distance, current protection, attack cooldown and visible freeze effects. This is a search over timing rules. The base combat network stays fixed. [Training implementation](team_study.py)

Each mode trained against both selected Reds, v10 and a turn at tick 15. Escape added two committed runners. Six configurations played [1,200 starts](teams/blue0.csv.gz). The top two in each mode advanced alongside recombinations and timing mutations for [1,400 more starts](teams/blue1.csv.gz). The objective gives four parts weight to pooled score and one part to the weakest opponent. Terminal reserve margin breaks ties. Referee observations only enter scoring. [Parameter history](teams/training.json) · [Selection scores](teams/selection.csv)

## Referee protocol

The first evaluation used [f9e540de](https://github.com/notdiogenes/rs-sdk/commit/f9e540de9e7bfda474121c3a43c8fe1680fdc8e7) as the engine base. The [upstream merge](https://github.com/notdiogenes/rs-sdk/commit/494e8d627bdef726c4c7025a021d1960982bee12) changed [prayer drain](PRAYER-FLICKING.md) and [simulation rolls](../../../server/engine/tools/lockstep/rolls.ts). The second evaluation used the rebuilt server at that merge, the same frozen policies and a separate seed set. Because the seeds changed, differences between runs cannot isolate an engine effect. [Original reservation](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8195679838) · [Confirmation reservation](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8196026242)

Each run has 11,232 starts on 640 unique evaluation seeds. All policies used safety 50, the Goondelf kit, both seats and two blocks per setting. The Referee compares a v10 mirror with Combined and Blue against that same v10. The remaining panels are three retreat timings with a return to melee, nine committed runner profiles in Escape, the nine-rival field, four unseen Red configurations, and Adaptive and Pursuit separately on matched gear. The field also includes Pursuit. The turn-back tests use a scripted fighter. No human match records entered training or evaluation. [Referee](team_referee.py) · [Schedule checks](test_team_referee.py) · [Turn-back behavior](../../../server/engine/tools/lockstep/turn-fighter.ts)

The mode summaries give every panel and depth equal weight. Win means a surviving KO. Escape score equals win fraction plus 0.8 times survival fraction. Deathmatch score is win fraction. Mutual KOs count as deaths. Outcomes retain timeouts, draws and exits separately. DPS uses direct delivered damage and 0.4 seconds per tick. Underfoot time counts shared tiles during confirmed holds. [Outcome definitions](encounter_report.py) · [Full metric definitions](refinements.py)

Each 95% interval uses 5,000 whole-seed resamples within blocks and settings, pairing both seats, rivals and policies. Intervals are pointwise. They cover seed variation on the selected opponents, without a multiple-comparison adjustment. The nine-rival field has 12 independent seeds per setting and runners have 16. [Pairing](counterplay_report.py) · [Referee](team_referee.py)

## Data and reproducibility

| Evidence | Updated engine | Original engine |
|---|---|---|
| Equal-weight means and paired intervals | [Summary](teams/current/summary.csv) · [Intervals](teams/current/summary-paired.csv) | [Summary](teams/summary.csv) · [Intervals](teams/summary-paired.csv) |
| All 148 measures by setting | [Scores](teams/current/scores.csv) | [Scores](teams/scores.csv) |
| Changes vs Interceptor and between candidates | [vs v10](teams/current/differences.csv) · [Blue vs Combined](teams/current/blue-minus-combined.csv) | [vs v10](teams/differences.csv) · [Blue vs Combined](teams/blue-minus-combined.csv) |
| All three paired comparisons | [Intervals](teams/current/paired.csv) | [Intervals](teams/paired.csv) |
| Individual opponents and seed blocks | [Rivals](teams/current/rivals.csv) · [Blocks](teams/current/blocks.csv) | [Rivals](teams/rivals.csv) · [Blocks](teams/blocks.csv) |
| Exits and confirmed holds | [Exits](teams/current/exits.csv) · [Holds](teams/current/holds.csv) | [Exits](teams/exits.csv) · [Holds](teams/holds.csv) |
| Blue estimates and predictions | [Errors](teams/current/estimates.csv) · [Forecasts](teams/current/calibration.csv) | [Errors](teams/estimates.csv) · [Forecasts](teams/calibration.csv) |
| Interceptor resource analysis | [Leads](teams/current/leads.csv) · [Forecasts](teams/current/forecasts.csv) | [Leads](teams/leads.csv) · [Forecasts](teams/forecasts.csv) |
| Stalls and matched sensitivity | [Timeouts](teams/current/timeouts.csv) · [Sensitivity](teams/current/sensitivity.csv) | [Timeouts](teams/timeouts.csv) · [Sensitivity](teams/sensitivity.csv) |
| One record per start | [Archive](teams/current/starts.csv.gz) | [Archive](teams/starts.csv.gz) |

From this directory, rebuild the training selections and compare the two scorecards with the archived starts. Then use a scratch copy of the checkout to repeat the updated evaluation with the frozen models and a newly built engine. The raw runs remain local. [Driver](team_referee.py) · [Tests](test_team_referee.py)

```sh
export OPENBLAS_NUM_THREADS=1
python3 team_referee.py verify
python3 -m unittest test_team_referee
(cd ../../../server/engine && bun run build)
python3 team_referee.py test --raw "$(mktemp -d)" --jobs 4
```

The optional training command below writes new selection files. Use a separate checkout to train a new policy on the current engine. The archived policies came from the earlier engine. [Training code](team_study.py)

```sh
python3 team_referee.py train --raw "$(mktemp -d)" --jobs 4
```
