# When should the fighter leave cover?

[Main results](release-results.json) · [Early retreat](release-stress.json) · [Weights](release-model.json) · [History](HISTORY.md) · [#235](https://github.com/notdiogenes/rs-sdk/issues/235)

**Keep the arena unchanged.** The learned policy abandoned walk-under in 284 of 524 eligible fights. It gained 36 wins and lost 36 against the previous model. At 1–35 visible opponent HP, the learner won four fewer fights and survived 11 fewer. Actual retreat orders were rare. The checkpoint remains available for experiments.

## Fresh seeds at safety 50

| Policy | Hits for / against | KOs / freezes | Conversion | Win | Survival | Score |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Press or return (latest) | 37,059 / 35,842 | 169 / 614 | 27.52% | 19.37% | 86.39% | 0.88483 |
| Post-freeze (previous) | 37,066 / 35,795 | 169 / 614 | 27.52% | 19.37% | 86.49% | 0.88561 |
| Adaptive walking (best score) | 36,778 / 35,724 | 127 / 446 | 28.48% | 19.21% | 86.82% | 0.88659 |
| Prayer recovery | 37,066 / 35,795 | 169 / 614 | 27.52% | 19.37% | 86.49% | 0.88561 |
| Retreat signals | 36,848 / 35,717 | 123 / 459 | 26.80% | 19.01% | 86.75% | 0.88411 |
| Reduced forecasts | 36,763 / 35,667 | 132 / 453 | 29.14% | 18.59% | 87.01% | 0.88197 |
| All five forecasts | 35,831 / 36,435 | 139 / 521 | 26.68% | 19.14% | 85.94% | 0.87891 |
| Early pursuit | 36,832 / 35,760 | 111 / 394 | 28.17% | 19.01% | 85.94% | 0.87760 |

[Paired results](release-results.json) select the highest observed safety score across these eight models. The latest policy scored 0.00078 below its predecessor and 0.00176 below adaptive walking. The respective paired 95% intervals for the differences were [−0.007422, +0.005861] and [−0.014844, +0.010872]. Neither establishes a clear score difference. The previous learner and prayer recovery had identical aggregate results on this panel.

## What changed at the first return?

In both group tables, each triple is **previous / learned / always press**. “Presses” counts the learner's decisions. All three arms start from the same eligible states. [Matched results](release-results.json)

| Group | Decisions | Presses | Wins | Survivals | KOs by +30 | Opponent exits | Net damage |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| All decisions | 524 | 284 | 135 / 135 / 129 | 466 / 463 / 471 | 30 / 27 / 28 | 18 / 15 / 20 | 2559 / 2349 / 2139 |
| 1–35 HP | 164 | 80 | 54 / 50 / 51 | 147 / 136 / 145 | 20 / 19 / 20 | 4 / 2 / 3 | 501 / 414 / 475 |
| 1–20 HP | 18 | 5 | 13 / 11 / 12 | 18 / 18 / 18 | 13 / 11 / 12 | 0 / 0 / 0 | -14 / -112 / -77 |
| Retreat cue | 61 | 30 | 25 / 24 / 26 | 57 / 57 / 58 | 14 / 11 / 14 | 0 / 0 / 1 | 251 / 39 / -71 |
| Low HP and cue | 36 | 9 | 15 / 13 / 16 | 34 / 32 / 33 | 10 / 9 / 12 | 0 / 0 / 1 | 52 / -2 / -25 |
| Order by decision | 10 | 6 | 4 / 5 / 5 | 10 / 10 / 10 | 4 / 5 / 5 | 0 / 0 / 0 | 154 / 202 / 213 |
| Order in next 8 ticks | 15 | 12 | 2 / 1 / 1 | 15 / 15 / 15 | 2 / 1 / 1 | 0 / 0 / 0 | 297 / 186 / 151 |
| Neither cue nor low HP | 335 | 183 | 71 / 74 / 68 | 296 / 302 / 301 | 6 / 6 / 6 | 14 / 13 / 17 | 1859 / 1894 / 1710 |
| Learner pressed | 284 | 284 | 83 / 83 / 83 | 261 / 258 / 258 | 18 / 15 / 15 | 9 / 6 / 6 | 1427 / 1217 / 1217 |

- **Damage.** Over the 24 ticks after each choice the learner dealt 8,848 damage and took 6,499. The previous model dealt 8,197 and took 5,638. The extra 651 dealt came with 861 more received. Net damage changed by −0.40 per opportunity (95% interval −1.86 to +1.00).
- **Attack opportunities.** Across 7,018 ticks when the opponent was still frozen in both branches, the learner gained 89 attack cycles and its rival gained 356. Always pressing added 149 and 602 respectively across 6,984 shared ticks.
- **Low HP.** The learner gained 7 wins and lost 11. Survival changed by −6.71 percentage points (95% interval −11.43 to −2.27). Its opponents gained 118 attack cycles against 34 for the learner. Only 18 decisions involved opponents at 1–20 HP.
- **Retreat.** No eligible fight showed a recent southward step. All 61 cues came from the forecast. Four of the ten retreat orders already issued were flagged, as were two of the 15 first orders in the next eight ticks. The win difference on forecast cues was −1.64 percentage points (95% interval −11.37 to +8.20).
- **Escapes.** The learner recorded 15 opponent exits against 18 for the previous model. The paired change was −0.57 percentage points (95% interval −1.98 to +0.77). Separation draws after orders numbered 179 and 181 respectively.

## When the opponent retreats earlier

The [separate test](release_stress.py) changed the food-depleted rival's retreat threshold to 38, 50 or 62 HP, each with 256 new seeds played in both seats. The previous model ran all 1,536 starts (87,000,000–87,000,767). The learner and the forced action each replayed the 229 first returns. [Stress results](release-stress.json)

| Group | Decisions | Presses | Wins | Survivals | KOs by +30 | Opponent exits | Net damage |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| All decisions | 229 | 123 | 6 / 4 / 7 | 216 / 215 / 215 | 4 / 2 / 4 | 10 / 14 / 12 | 1436 / 802 / 815 |
| 1–35 HP | 63 | 32 | 4 / 2 / 4 | 63 / 60 / 57 | 3 / 1 / 3 | 4 / 2 / 1 | 544 / 279 / 202 |
| Retreat cue | 11 | 4 | 0 / 1 / 4 | 11 / 11 / 11 | 0 / 1 / 3 | 2 / 2 / 1 | 105 / 81 / 129 |
| Order by decision | 12 | 5 | 1 / 2 / 4 | 12 / 12 / 12 | 1 / 1 / 2 | 0 / 1 / 1 | 164 / 160 / 196 |
| Order in next 8 ticks | 18 | 12 | 4 / 1 / 2 | 18 / 18 / 18 | 3 / 1 / 2 | 0 / 0 / 0 | 380 / 299 / 258 |

The learner lost 2.77 net damage per decision (95% interval −5.05 to −0.57) relative to returning. Only four of the 12 prior orders had a cue. No eligible decision had a recent southward step. The 12 prior orders and 18 upcoming orders are too few for the planned intervals.

**Next test.** Compare a single attack followed by a return with committing for the entire remaining freeze. Measure both attack clocks, incoming damage and opponent recovery before releasing. Collect more cases with a visible retreat before the freeze, and retain the natural opponent mix as a separate evaluation. Use the rival's command log only to evaluate the forecast.

## The decision

[Schedule and fit](release_rl.py) · [Actor](../../../server/engine/tools/lockstep/offensive-release.ts) · [Movement](../../../server/engine/tools/lockstep/walk-under.ts) · [Previous learner](POSTFREEZE.md)

The candidate retains retreat signals, [one recovery after a protection switch](QUEUE.md), and the prior model's choice on visible impact. Only an actual attempt to walk **back** under after separating opens a decision. The actor must first have shared a tile with its opponent and stepped out while cover is still available. A priority input can take the tick. The decision is made at the first remaining opportunity to return.

- **Return** sends the original walk and retains any later adaptive response.
- **Press** cancels walk-under for that freeze and gives control back to the [existing offensive policy](../../../server/engine/tools/lockstep/tactics.ts) immediately. Defense, food and escape keep priority. It may need to switch weapons or equipment before attacking.

The [30 input features](../../../server/engine/tools/lockstep/offensive-release.ts) include the visible HP estimate, prayer and weapon changes, observed damage, estimated time left and the existing [retreat forecast](../../../server/engine/tools/lockstep/opponent.ts). Low means 1–35 visible HP, critical means 1–20. A separate flag records whether the HP estimate is missing. A retreat cue is a southward step or a forecast of at least 0.15 from eight ticks before impact through the decision. The actor cannot read opponent commands, the reaction delay, referee timers, seeds or outcome labels.

## Training and checks

[Plan](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8137525034) · [Reward](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8137565171) · [Frozen checkpoint](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8137653476) · [Fit statistics](release-results.json)

The training seeds were 86,800,000–86,803,071. Across 6,144 parent starts, 1,051 reached a first return. Each received a matched pressure replay. Training had 340 low-HP choices, 95 with a forecast cue and 41 with both. None had a recent visible southward step.

The contextual bandit fits a ridge regression to the difference in return between pressing and returning. The reward is win + 0.8 × survival + 0.25 × KO within 30 ticks of the decision + 0.01 × (damage dealt − received) over ticks +1 through +24. Delivered positive hitmarks include earlier projectiles landing in the window. A low-HP case or retreat cue doubles the weight, and both together triple it. The actor presses only for a strictly positive predicted advantage.

Five folds grouped by training seed selected penalty 1 from 1, 4, 16, 64, 256 and 1,024. The selected rule's total weighted validation gain relative to returning was −0.47, compared with +12.53 for always pressing. These are summed training rewards. The [weights](release-model.json) were frozen before running the new panel.

## How to read the comparisons

[Panel analysis](release_report.py) · [Outcome definitions](walk_rl.py) · [Paired intervals](confirm_escape.py)

The main test used seeds 86,900,000–86,901,535 in both seats at level 30 with escape enabled, safety 50. Each of eight policies received the same 3,072 starts. Per policy there were 768 frozen self-play starts and 384 each against release, darts, robes, rush, exit and tactical, balanced over reaction delays zero through three. The safety score is win rate + 0.8 × survival rate. Win requires surviving an opponent death. Survival includes exits and separation draws. Model conversion is wins after a confirmed freeze divided by all confirmed freezes.

The eight policy rows are real runs. At each eligible choice a separate branch forces pressure. The all-start pressure diagnostic reuses the parent only where the decision never happens. Neither these additional branches nor the separate early-retreat test enter the model ranking. Before first divergence, previous commands and observations must match. The learner's chosen branch must reproduce its commands, rolls, damage and outcome. A decision-time retreat order is evaluated from the recorded rival inputs and never provided to the actor.

The group tables count KOs by decision +30, whole-fight wins and survival, and net damage over ticks +1 through +24 after the choice. Whole-fight hits count positive combat hitmarks in both slots, excluding poison. An exit is a recorded exit outcome with the opponent south of the Wilderness boundary. A retreat draw is a separation following a retreat order. The retrospective “next eight ticks” label uses the predecessor's first retreat order and is never an input.

[Attack cycles](postfreeze_report.py) count each tick with a roll once, including a dagger double. Differences use the intersection of live ticks from the choice onward when both branches have a positive freeze timer and a gap of at most ten tiles. The timer is for scoring only. Paired 95% intervals use 10,000 bootstrap draws of whole seeds, with both seats and all actions together. Subgroup intervals require 20 distinct contributing seeds. The intervals are pointwise and the subgroups overlap. Read small groups as counts.

## Verification

- The [smoke run](release_rl.py) reproduced 64 parent trajectories and verified nine choices in 192 fights. The full evaluation checked every branch and reconciled the counts from 25,100 main and 1,994 stress fights.
- Training seed 86,801,945 exposed a [delayed death](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8137623195). Lethal damage at tick 88 left 1 displayed HP, followed by a walk request at 89, no movement at 90 and death at 91. The [recorder](../../../server/engine/tools/lockstep/experiment.ts) requires confirmed death on the next observation for that case. All three replays reproduced the KO. The interrupted batch ran again without dropping or replacing seeds.
- A fresh fit on the saved training trajectories reproduced the checkpoint and training summary byte for byte. The checkpoint SHA-256 was `63dd20392930b2d2dc006f65ab525c085ff4f52ea1a559c3a62bcc5232368f71`.
- The [Lite check](release_replay.py) replayed both choices in both seats on seed 86,900,024. It covered pressing at low HP and returning with both low HP and a cue. All four replays passed.
- The [Python suite](test_release_rl.py) passed 100 tests, the [duel and lockstep suites](../../../server/engine/test/pvp-duel.test.ts) passed 49 and progression passed 55. Full engine type checking produced the same two diagnostics as [the parent](https://github.com/notdiogenes/rs-sdk/commit/e29337490a6e4dcd503ed84ab8e5919b207d9246) in `tools/bench/websocket-compression.ts` (TS2558 at line 20 and TS2353 at line 64).

## Reproduce

Use the [packed engine setup](README.md#reproduce) with Bun 1.3.14, Python 3.10+ and NumPy. Run from the repository root. Raw logs and disposable clients stay in the private run directory. The full run can also be split into `--mode train` and `--mode test` with the same directory.

```sh
set -e
p=control/bench/pvp
out=$(mktemp -d)
export OPENBLAS_NUM_THREADS=1 RS_BENCH_LITE_CACHE_DIR="$out/cache"
python3 "$p/release_rl.py" "$out/smoke" --mode smoke
python3 "$p/release_rl.py" "$out/study" --jobs 6
cmp "$out/study/release-model.json" "$p/release-model.json"
python3 "$p/release_report.py" "$out/study"
python3 "$p/release_stress.py" "$out/study" --jobs 6
python3 "$p/release_report.py" "$out/study" --stress
cmp "$out/study/release-results.json" "$p/release-results.json"
cmp "$out/study/release-stress.json" "$p/release-stress.json"
python3 "$p/release_replay.py" "$out/study" "$out/lite"
python3 -m unittest discover -s "$p"
(cd server/engine && bun test test/pvp-duel.test.ts test/lockstep.test.ts)
bun run test:progression
```
