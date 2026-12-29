# PvP RL · spacing during Ice Barrage

**The new positioning policy won 528 of 576 Deathmatches against opponents scripted to run south and turn back, up from Reversal’s 276.** In the same Escape tests it won 512 of 576, up from 279. Against Reversal itself the paired intervals for both modes included zero. Keep this candidate in the local model bench. The [policy](frozen-range/policies.json) is opt-in and the [existing Reversal model](reversal/policies.json) stays available. [Scores](frozen-range/scores.csv) · [Paired comparisons](frozen-range/paired.csv)

## What the fighter learned

[Reversal](REVERSAL.md) needed to see a southbound opponent turn back and show nine consecutive ticks of melee protection before stepping out. A fresh southward step could end that response. The new model can move during a freeze before any return. It walks one tile to reach a distance of two, keeps the gap during attack cooldown, and lets the usual attack logic resume when ready. A step requires a clear path, line of sight and a destination inside the Wilderness. Active pursuit and eating keep priority. [Detector and geometry](../../../server/engine/tools/lockstep/reversal.ts) · [Decisions](../../../server/engine/tools/lockstep/frozen-range.ts) · [Combat order](../../../server/engine/tools/lockstep/saradomin.ts)

At the first eligible decision the fighter selects a rule for the rest of the fight. It uses observed staff or incoming ice cues and its estimated HP plus food advantage. A deficit means more than 10 points behind. “Early” requires four consecutive observations of melee protection. “Patient” requires ten. The option only acts during an estimated freeze, while the attack is cooling down. [Selected options](frozen-range/selection.csv) · [Reserve estimate](../../../server/engine/tools/lockstep/blue-tactics.ts)

| At the first decision | Escape | Deathmatch |
| --- | --- | --- |
| No staff or ice cue, no deficit | Early | Early |
| No staff or ice cue, deficit | Patient | Early |
| Staff or ice cue, no deficit | Patient | Patient |
| Staff or ice cue, deficit | Patient | Reversal |

This is a contextual bandit with one option choice per eligible fight. The trainer evaluated all four actions from the same starting conditions. It kept the original controller, waited at an existing gap, stepped out early or stepped out patiently. The table falls back to Reversal for fewer than 16 distinct training seeds or a score gain of 0.02 or less in a context. The objective is the safety score plus 0.10 times DPS and 0.005 times net reserve. Net reserve is remaining HP and 20 per shark less the opponent’s equivalent. [Trainer](range_study.py) · [Objective](sustained.py) · [Resource accounting](refinements.py)

On 1,440 separate validation starts, Reversal, the best fixed option and the learned table won 163, 202 and 203 of 240 Escape starts respectively, and 165, 182 and 181 of 240 Deathmatches. In Deathmatch the learned table scored 1.262 against 1.254 for the fixed option, with 39.07 versus 36.73 net reserve. We selected the table before the holdout. The fixed and learned options differed by only one win in each mode. [Selection](frozen-range/selection.csv) · [Validation starts](frozen-range/validation.csv.gz)

## Held-out results

The local Referee paired the policies on fresh seeds at safety 50 with Goondelf gear, both seats and levels 22 and 30 in both modes. All scheduled starts count, even if the opponent never completed a turn. The three turn attempts start at ticks 5, 26 and 46. The repeated feint uses Sustained. The direct control is a Reversal mirror. The six runner profiles include the tick-15 turn attempt, double retreat, immediate and late southward runs and two stair timings. [Schedule](range_study.py) · [Earlier fixtures](reversal_study.py) · [Opponents](sustained.py) · [Runners](reserve_split.py)

Values show Reversal → candidate. Parentheses give pointwise 95% intervals on the paired change in win rate, using 5,000 resamples of whole seeds within each mode and level. Both seats and all profiles for a seed stay together. [Scores](frozen-range/scores.csv) · [Intervals](frozen-range/paired.csv) · [Resampling](ice_duel_referee.py)

| Opponents | Mode | Starts per policy | Wins | Change in percentage points |
| --- | --- | ---: | ---: | ---: |
| Three turns | Escape | 576 | 279 → 512 | +40.45 (+34.03 to +46.53) |
| Three turns | Deathmatch | 576 | 276 → 528 | +43.75 (+37.33 to +50.17) |
| Feint | Escape | 192 | 98 → 105 | +3.65 (-1.56 to +9.38) |
| Feint | Deathmatch | 192 | 104 → 109 | +2.60 (-1.04 to +6.77) |
| Direct | Escape | 256 | 125 → 133 | +3.12 (-1.17 to +7.81) |
| Direct | Deathmatch | 256 | 128 → 125 | -1.17 (-5.08 to +2.73) |
| Field | Escape | 512 | 330 → 346 | +3.12 (-0.39 to +6.84) |
| Field | Deathmatch | 512 | 318 → 316 | -0.39 (-3.71 to +2.73) |
| Runners | Escape | 384 | 306 → 332 | +6.77 (+4.17 to +9.38) |
| Runners | Deathmatch | 384 | 307 → 332 | +6.51 (+3.91 to +9.11) |

The earliest Deathmatch turn (tick 5) improved from **85 to 174 wins in 192 starts**. The six-runner panel gained 26 Escape wins and 25 Deathmatch wins. The tick-15 turn alone contributed 23 additional wins in each mode. Immediate southbound opponents crossed the boundary twice in Escape versus once previously. Stair results matched at both timings, including one accepted logout per timing across both modes. [By profile](frozen-range/scores.csv) · [Matched changes](frozen-range/differences.csv)

## Combat and resources

DPS uses total damage over elapsed time. Other columns are per-start means. [Definitions](range_referee.py) · [Full scores by opponent, level and mode](frozen-range/scores.csv)

| Opponents | Mode | DPS out | DPS in | Net reserve | Meals | Prayer left |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Three turns | Escape | 2.76 → 2.96 | 2.80 → 1.56 | -1.52 → 64.61 | 1.81 → 0.89 | 19.32 → 16.18 |
| Three turns | Deathmatch | 2.70 → 2.91 | 2.87 → 1.53 | -7.43 → 64.93 | 1.80 → 0.84 | 19.89 → 15.21 |
| Feint | Escape | 2.79 → 2.84 | 2.72 → 2.67 | 2.84 → 7.60 | 1.86 → 1.79 | 16.65 → 17.28 |
| Feint | Deathmatch | 2.76 → 2.79 | 2.61 → 2.58 | 6.83 → 9.77 | 1.79 → 1.74 | 17.20 → 17.52 |
| Direct | Escape | 2.96 → 2.92 | 2.96 → 2.89 | 0.00 → 1.07 | 1.86 → 1.86 | 20.53 → 20.09 |
| Direct | Deathmatch | 2.73 → 2.71 | 2.73 → 2.74 | 0.00 → -1.24 | 1.73 → 1.79 | 18.89 → 18.70 |
| Field | Escape | 3.28 → 3.28 | 2.72 → 2.65 | 21.50 → 24.89 | 1.51 → 1.49 | 23.69 → 23.02 |
| Field | Deathmatch | 3.20 → 3.18 | 2.84 → 2.83 | 14.10 → 13.26 | 1.59 → 1.60 | 23.92 → 23.44 |
| Runners | Escape | 3.10 → 3.14 | 1.80 → 1.57 | 49.11 → 59.70 | 0.81 → 0.61 | 26.76 → 26.50 |
| Runners | Deathmatch | 3.24 → 3.24 | 1.94 → 1.59 | 45.55 → 59.32 | 0.80 → 0.60 | 29.76 → 28.53 |

During the three Deathmatch turn timings, mean time with the opponent frozen outside melee range increased from 6.12 to 66.16 ticks. Damage dealt during those ticks rose from 9.12 to 78.76 per start. Neither arm took damage during those windows against this [melee opponent](../../../server/engine/tools/lockstep/turn-fighter.ts). Against Reversal in Deathmatch, outgoing damage during these windows rose from 10.77 to 14.00 and incoming damage rose from 10.22 to 12.43. These figures count hits by delivery tick. [Measurements](range_referee.py) · [Scores](frozen-range/scores.csv)

## Verification

The Referee checked the opening kit, seat, safety, seed, frames and rolls before the first override, rune use, freeze lengths and resource balances. When no spacing override fired it required the same measured outcome as Reversal. There were 7,680 starts, 576 seeds, 795,627 ticks and zero timeouts, separate from 3,200 training and 1,440 validation starts. This comparison did not run the historical Arena release gates or a live player. [Totals](frozen-range/study.json) · [Receipts](frozen-range/starts.csv.gz) · [Tests](test_frozen_range.py)

From `control/bench/pvp` in a prepared checkout, the first two commands verify the saved data. The remaining commands replay training and both policies in the local engine. [Runner](range_referee.py)

```sh
export OPENBLAS_NUM_THREADS=1
python3 range_referee.py verify
python3 -m unittest test_frozen_range test_reversal
raw=$(mktemp -d)
python3 range_referee.py train --raw "$raw" --jobs 5
python3 range_referee.py run --raw "$raw" --jobs 5
```
