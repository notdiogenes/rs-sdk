# Post-freeze damage at safety 50

[Aggregate results](postfreeze-results.json) · [Weights](postfreeze-model.json) · [Training history](HISTORY.md) · [Previous queue study](QUEUE.md) · [Issue #235](https://github.com/notdiogenes/rs-sdk/issues/235)

**Keep prayer recovery in the training policy. Leave the arena release unchanged.** The new learner added 16 net damage across 571 freezes. One fight accounted for the entire difference. The stronger result was in the comparison with ordinary pressure after Entangle. Across 10,065 comparable frozen ticks the learner gave up 96 attack cycles while the opponent lost 774. [Paired evidence](postfreeze-results.json)

## Fresh model comparison

All seven rows played 3,072 starts each. The [score](matched_report.py) is win rate + 0.8 × survival rate. A win requires surviving the opponent's death. Survival includes exits and separation draws. Hit totals cover the entire fight. Conversion divides wins following a confirmed freeze by confirmed freezes. Net damage uses the 24 ticks after impact. Only the latest and previous rows have identical freeze opportunities by construction. [Definitions](walk_rl.py) · [Counts](postfreeze-results.json)

| Policy | Hits for / against | KOs / freezes | Conversion | Win | Survival | Score | Net / freeze |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Post-freeze learner (latest) | 36,713 / 35,885 | 150 / 571 | 26.27% | 18.72% | 86.33% | 0.87780 | +4.368 |
| Prayer recovery (previous) | 36,714 / 35,885 | 150 / 571 | 26.27% | 18.72% | 86.33% | 0.87780 | +4.340 |
| Retreat signals (best score) | 36,657 / 35,852 | 102 / 426 | 23.94% | 18.55% | 86.59% | 0.87826 | +3.833 |
| All five forecasts | 36,070 / 36,135 | 121 / 478 | 25.31% | 18.33% | 86.82% | 0.87780 | +3.421 |
| Reduced forecasts | 36,632 / 35,786 | 111 / 446 | 24.89% | 18.72% | 86.00% | 0.87520 | +3.413 |
| Early pursuit | 36,635 / 35,947 | 83 / 386 | 21.50% | 18.36% | 85.90% | 0.87083 | +1.650 |
| Adaptive walking | 36,615 / 35,880 | 103 / 408 | 25.25% | 18.59% | 86.23% | 0.87572 | +3.586 |

The original retreat-signals policy without recovery led on score with 570 wins and 2,660 survivals. The learner and recovery predecessor each won 575 and survived 2,652. Against the leader, the learner gained 71 wins and lost 66. Its score difference was −0.00046 with paired 95% interval [−0.01094, +0.00983]. The ranking is descriptive. [Paired results](postfreeze-results.json)

### What the new weights changed

Of 571 impacts, 39 did not qualify. Of 532 decisions the learner chose adaptive timing 527 times and the tight step-out five times. Only seed 86,700,357 in seat 1 changed commands. No winner or survival changed. [Decision counts](postfreeze-results.json) · [Replay selection](postfreeze_replay.py)

| Same 571 impacts | Damage dealt | Taken | Net | KOs within 30 ticks | Wins | Survivals |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Latest | 8,296 | 5,802 | +2,494 | 39 | 150 | 522 |
| Previous | 8,280 | 5,802 | +2,478 | 39 | 150 | 522 |
| Ordinary pressure | 9,486 | 7,714 | +1,772 | 45 | 163 | 505 |

Latest minus previous was +0.028 net damage per impact [0.000, +0.090]. The sample contains just one changed fight. Against ordinary pressure the learner dealt 1,190 less damage and received 1,912 less, a gain of +1.264 per impact [−0.424, +3.007]. It won 13 fewer fights and survived 17 more. The win and survival differences both have intervals spanning zero. [Matched controls](postfreeze-results.json)

## What happened during the freeze

On ticks shared by both branches, the learner executed 1,795 attack cycles against 1,891 under pressure. Opponents executed 1,205 against 1,979. Summing paired deficits and gains within each fight gives 208 fewer and 112 extra own cycles, and 807 fewer and 33 extra opponent cycles. Per freeze the net reductions were 0.168 own [0.094, 0.244] and 1.356 opponent [1.231, 1.482]. [Common-tick comparison](postfreeze-results.json)

These are the independent totals for each branch before trimming to common ticks. [Tick accounting](postfreeze_report.py) · [Counts](postfreeze-results.json)

| Timer-active measurements | Latest | Ordinary pressure |
| --- | ---: | ---: |
| Active ticks | 10,184 | 10,104 |
| Sharing the target tile | 3,923 | 41 |
| Own ready ticks with roll / ready ticks | 1,736 / 2,670 | 1,772 / 2,796 |
| Opponent ready ticks with roll / ready ticks | 1,152 / 5,229 | 1,878 / 3,542 |
| Attack cycles | 1,814 | 1,896 |
| Movement without attack | 2,550 | 199 |
| Attack request without movement or roll | 457 | 1,554 |
| Prayer or food | 1,906 | 2,101 |
| Other input | 1,212 | 1,855 |
| Stationary without input or roll | 2,245 | 2,499 |

Of the learner's 934 ready ticks without a roll, 418 went to prayer or food, 239 to movement, 232 to other inputs, 15 to attack requests and 30 to stationary waiting. Of all 2,245 stationary waits, 1,148 were underneath the target. [Full breakdown](postfreeze-results.json)

## Did Entangle prevent retreat?

The matched comparison withholds the spell on the same 571 starts where the learner caught the opponent. [Paired outcomes](postfreeze-results.json)

| Opponent event | Only without Entangle | Only with Entangle | Both | Neither |
| --- | ---: | ---: | ---: | ---: |
| Retreat command | 32 | 29 | 249 | 261 |
| Retreat command and separation draw | 65 | 47 | 153 | 306 |
| Crossed the exit boundary | 16 | 24 | 3 | 528 |

Of 16 exits avoided in the bind branch, 13 became draws, two became the candidate's own exit and one became a death. None became wins. The opponent crossed the boundary 27 times with the bind and 19 without, a difference of +1.40 percentage points [−0.74, +3.58]. We cannot establish an overall reduction in exits. Opponents that issued a retreat order and separated ended in 200 draws with the bind and 218 without. The learner won 150 and survived 522, compared with 159 and 521 without a cast. [Controls](postfreeze-results.json)

## How recovery changed the next 24 ticks

This separate clock starts at the **retry input** on 701 matched starts. It includes unsuccessful retries. Winners and survivors use the full fight. The groups below use the observed retry result, which cannot be known at decision time. [Paired retry analysis](postfreeze_report.py) · [Counts](postfreeze-results.json)

| Result | Starts | Net with recovery | Net without | Wins with / without | Survival count with / without |
| --- | ---: | ---: | ---: | ---: | ---: |
| Confirmed freeze | 145 | +636 | +343 | 48 / 40 | 129 / 129 |
| Splash | 497 | −1,336 | −759 | 102 / 105 | 428 / 437 |
| Accurate without visible impact | 3 | −22 | −23 | 1 / 1 | 3 / 2 |
| No roll | 56 | +16 | +16 | 3 / 3 | 51 / 51 |
| All retries | 701 | −706 | −423 | 154 / 149 | 611 / 619 |

**Next experiment.** Keep recovery. Train a second decision at the first step-out using [visible responses](../../../server/engine/tools/lockstep/adaptive.ts). Compare returning to cover with maintaining pressure when the opponent is low or moving south. Evaluate damage, survival and finishing together. Keep protection and meal priority. The current learner changed one fight, and ordinary pressure produced more KOs with fewer survivals. [Evidence](postfreeze-results.json)

## What the learner sees

[Local experiment](postfreeze.py) · [Saved weights](postfreeze-model.json) · [Step selection](../../../server/engine/tools/lockstep/walk-under.ts) · [Training plan](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8137059681)

Both new rows use retreat signals and [one recovery after a protection switch](QUEUE.md). Previous uses the existing adaptive step-out. Latest adds a contextual bandit at the first visible impact. It acts only when adjacent on the clear spawn row and free to move. Otherwise combat continues as before. Only the bench schedule enables these variants. The arena release and underlying Q weights stay unchanged.

The model compares four actions using the [18 visible pursuit features](../../../server/engine/tools/lockstep/pursuit.ts). Ordinary pressure uses the existing post-freeze pursuit without walking under. Tight and early step out one or two ticks before estimated spell readiness. Adaptive begins tight and may release after the [first exchange](../../../server/engine/tools/lockstep/adaptive.ts). The model estimates each action's gain over pressure. A tie with pressure keeps attacking normally. Neither side's engine cooldown, the freeze timer, the assigned reaction delay, the rival ID nor the seed is a model input.

### Local training and held-out evaluation

Training used 1,536 seeds from 86,600,000 through 86,601,535 in both seats. The previous policy produced 629 impacts. We ran all three alternatives on those 629 starts, including cases where the learner could not act. The verifier requires identical earlier commands, impact frames, queue records and input features, and identical trajectories without an eligible decision. A checkpoint name collided with the two-tick option in an initial attempt. Those branches failed validation and were discarded. All 1,887 alternatives were rerun with distinct labels before fitting. [Run log](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8137159727)

For the 588 eligible states, the reward is the [sum of positive damage delivered minus received](walk_rl.py) from tick +1 through +24, ending earlier if the fight ends. Poison and the impact tick are excluded. The measurement is total damage over a fixed horizon. A ridge regression fits the three paired return differences. Five folds grouped by seed selected a penalty of 256 from 4, 16, 64, 256 and 1,024. Across validation folds the selector earned 2,425 net damage vs 2,424 for the previous policy. It selected adaptive 580 times and tight eight times. These are training results. [Fit and selection](postfreeze.py) · [Saved counts](postfreeze-results.json)

After refitting on all training examples, the [checkpoint hash](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8137159727) was fixed before testing. The held-out seeds are 86,700,000–86,701,535 with both seats, level 30 escape and safety 50. Each policy gets 768 starts per opponent reaction delay, zero through three ticks. There are 768 self-play starts plus 384 each against release, darts, robes, rush, exit and tactical. Shared seeds and seats use the same loadouts and opponents. [Panel generator](isolate.py) · [Model definitions](matched.py)

### Counting attacks and movement

[Referee](../../../server/engine/tools/lockstep/combat-audit.ts) · [Frame accounting](postfreeze_report.py) · [Freeze rules](../../../server/content/scripts/skill_combat/scripts/pvp/pvp_magic.rs2)

- For attack and movement accounting, observe actions from impact through +23, excluding the terminal frame. Count a tick when the target's freeze deadline is still ahead of the engine clock and distance is at most ten. This timer can begin after the visible impact. The damage window includes the period after a short freeze ends.
- An attack cycle is a tick with at least one real accuracy roll, including misses. Two dagger rolls on one tick count as a single attack. Ready means the recorded action delay had elapsed at the input boundary. A ready tick without a roll can involve eating, prayer, gearing or movement. This count alone cannot establish whether a legal attack was possible.
- Occupancy counts every active tick on the same tile. The separate activity breakdown assigns each tick once, in priority order, to an attack cycle, a change in position by the next frame, an attack request, food or prayer, another input, or no input. Stationary waits can be deliberate. Occupancy overlaps these categories.
- The pressure comparison trims each matched pair to the intersection of live, timer-active ticks. Compare attack counts within the fight before summing, so timing shifts cancel. A positive reduction counts fewer observed enemy cycles. Queued attacks can still resolve under the [reaction model](../../../server/engine/tools/lockstep/walk-under.ts).
- The [withhold control](../../../server/engine/tools/lockstep/freeze.ts) spends the original decision and immediately allows normal combat. Earlier observations and commands must match. A successful opponent exit requires an exit outcome and the opponent south of the Wilderness boundary. A separation draw following a retreat command is tracked separately. Comparisons on successful freezes are conditional on the bind branch. They do not estimate the value of attempting a cast on every start.
- All paired intervals use 10,000 seed resamples with both seats together. Conversion and net damage denominators are recomputed on every draw. The pressure and omit comparisons reuse test starts and stay out of the model ranking. Intervals are pointwise. [Paired estimator](confirm_escape.py) · [Study analysis](postfreeze_report.py)

## Verification and reproduction

The [old-seed smoke test](postfreeze.py) reproduced 48 recovery paths and checked the no-cast branch through the decision. An independent count using raw hit records, final positions and death flags agreed on all 22,646 held-out fights. [Lite replays](postfreeze_replay.py) reproduced commands and all 589 frames in the private arena. Selection prioritized a changed command, then a recovery, in each seat without using the outcome. The [full-world long-exit check](SAFETY50.md) remains separate.

| Test seed | Seat | Previous frames | Latest frames |
| --- | ---: | ---: | ---: |
| 86700012 | 0 | 128 | 128 |
| 86700357 | 1 | 176 | 157 |

All 94 [Python tests](test_postfreeze.py), 44 [engine tests](../../../server/engine/test/pvp-duel.test.ts) and 55 [progression tests](../../../package.json) passed. The engine-wide type check produced the same TS2558 and TS2353 in [websocket-compression.ts](../../../server/engine/tools/bench/websocket-compression.ts) as [the original checkout](https://github.com/notdiogenes/rs-sdk/commit/44c3ae23bc204eee1fcc694d66b1c1dc4b570dee).

Use the [packed engine setup](README.md#reproduce) with Bun 1.3.14, Python 3.10+ and NumPy. Run from the repository root. The smoke test uses 48 old starts. The full command runs the training collection, paired fit and fresh panel, then the controls. Use a private output directory for the raw trajectories. The repository stores the fitted model, training summary and aggregate counts.

```sh
set -e
p=control/bench/pvp
out=$(mktemp -d)
export OPENBLAS_NUM_THREADS=1 RS_BENCH_LITE_CACHE_DIR="$out/cache"
python3 "$p/postfreeze.py" "$out/smoke" --mode smoke
python3 "$p/postfreeze.py" "$out/study" --jobs 6
python3 "$p/postfreeze_report.py" "$out/study"
cmp "$out/study/postfreeze-model.json" "$p/postfreeze-model.json"
cmp "$out/study/postfreeze-results.json" "$p/postfreeze-results.json"
python3 "$p/postfreeze_replay.py" "$out/study" "$out/lite"
python3 -m unittest discover -s "$p"
(cd server/engine && bun test test/pvp-duel.test.ts test/lockstep.test.ts)
```
