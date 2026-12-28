# Queued Entangle after a prayer switch at safety 50

[Aggregate results](queue-results.json) · [Training history](HISTORY.md) · [Prior interception study](MATCHED.md) · [Experiment plan](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8136614334)

**Keep current timing as the default.** Recovery restored 626 of 710 missed Entangle rolls and lost none of the 1,760 existing rolls. It produced 167 extra visible freezes, but three fewer wins and seven fewer survivals. Delaying every eligible first cast also failed to improve the full-panel score. [Paired counts](queue-results.json)

## Model comparison

Each frozen policy played the same 3,072 starts. Score is [win rate + 0.8 × survival rate](matched_report.py). Only these five policies enter the ranking. The two experimental timings below use the latest policy. [Model definitions](matched.py) · [Results](queue-results.json)

| Frozen model | Wins | Win rate | Survivals | Survival rate | KOs / freezes | Conversion | Score |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Retreat signals (latest) | 652 | 21.22% | 2,653 | 86.36% | 137 / 444 | 30.86% | 0.9031 |
| Early pursuit (previous) | 623 | 20.28% | 2,655 | 86.43% | 102 / 412 | 24.76% | 0.8942 |
| Style and protection off (best score) | 649 | 21.13% | 2,673 | 87.01% | 143 / 457 | 31.29% | 0.9074 |
| Adaptive walking | 642 | 20.90% | 2,649 | 86.23% | 130 / 422 | 30.81% | 0.8988 |
| All five forecasts (prior leader) | 596 | 19.40% | 2,638 | 85.87% | 118 / 510 | 23.14% | 0.8810 |

The latest model won 29 more fights than the previous model and survived two fewer. Compared with the reduced forecast model, it won three more and survived 20 fewer. The paired 95% intervals for the latest model’s score difference were [−0.0077, +0.0254] against previous and [−0.0176, +0.0093] against the highest observed score. All five forecasts led the [prior panel](MATCHED.md). Treat the new ranking as descriptive. [Paired results](queue-results.json)

## Changing only the timing

The [main run](queue-results.json) included 21,504 fights across seven policies. The three timing rules shared 2,470 decisions to cast and 602 starts without a decision. Roll rates divide by all 2,470 decisions, including expired requests. Each row uses 3,072 fights for its score.

| Timing | Rolls | Roll rate | Freezes | KO conversion | Quick KOs | Wins | Survivals | Score |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Current | 1,760 | 71.26% | 444 | 30.86% | 40 | 652 | 2,653 | 0.9031 |
| Recover after prayer | 2,386 | 96.60% | 611 | 30.61% | 52 | 649 | 2,646 | 0.9003 |
| Delay first cast | 2,221 | 89.92% | 562 | 30.25% | 51 | 644 | 2,654 | 0.9008 |

| Change vs current | Roll rate change, 95% interval (pp) | Wins gained / lost | Survivals gained / lost | Score change | Paired 95% interval |
| --- | ---: | ---: | ---: | ---: | ---: |
| Recover after prayer | +25.34 [+23.63, +27.05] | 70 / 73 | 54 / 61 | −0.0028 | [−0.0131, +0.0072] |
| Delay first cast | +18.66 [+17.08, +20.23] | 57 / 65 | 46 / 45 | −0.0023 | [−0.0118, +0.0072] |

[Execution and outcomes](queue-results.json) · [Calculation](queue_report.py)

- **Recovery** sent 676 extra requests. Of 626 additional rolls, 453 splashed, six were accurate without a visible freeze and 167 yielded a visible freeze. Nature rune use went from 7,040 to 9,544. Wins after a confirmed freeze rose from 137 to 187 while total wins fell from 652 to 649. Those extra post-freeze KOs cannot be counted as extra victories.
- **Delay** deferred 1,211 decisions. Of those, 24 expired before any request. Delay restored 474 rolls and lost 13 existing rolls. It spent 8,884 nature runes. Recovery exceeded delay by 165 rolls, with a paired score difference of −0.0005 [−0.0062, +0.0051].
- **Readiness** was estimated exactly on 1,592 decisions, early on 849 and late on 29. On 417 decisions the controller estimated no cooldown when one was active. There were 23 errors in the opposite direction. [Estimator](../../../server/engine/tools/lockstep/entangle-queue.ts)

### What happened after prayer

On 674 starts the first input during the original cooldown was a prayer command, including the tick the attack became ready. All three rows use that same [reference group](queue_report.py). It accounts for 674 of 710 missed rolls under current behavior. [Group counts and paired intervals](queue-results.json)

| Timing | Rolls / 674 | Freezes | Wins | Survivals | Score change vs current, 95% interval |
| --- | ---: | ---: | ---: | ---: | ---: |
| Current | 0 | 0 | 165 | 588 | — |
| Recover after prayer | 614 | 165 | 162 | 582 | −0.0116 [−0.0582, +0.0338] |
| Delay first cast | 461 | 124 | 162 | 588 | −0.0045 [−0.0445, +0.0363] |

The other 36 missed rolls were 31 with another input first and five with no intervening command. Recovery restored 12 of those 31. Across all 3,072 starts, the paired intervals for change in incoming damage per fight were [−0.35, +0.40] for recovery and [−0.28, +0.39] for delay. [Combat counts](queue-results.json)

## Forcing Entangle at the first interception signal

There were 596 first signals. The original model chose chase 391 times, continuation 95 times and Entangle 110 times. The [control run](queue_study.py) forced Entangle at that same decision in each timing arm. These 1,788 extra fights reuse the main seeds. [Forced counts](queue-results.json)

| Timing | Rolls | Roll rate | Freezes | KO conversion | Quick KOs | Wins | Survivals | Score |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Current | 424 | 71.14% | 112 | 38.39% | 16 | 162 | 557 | 1.0195 |
| Recover after prayer | 569 | 95.47% | 152 | 37.50% | 18 | 166 | 558 | 1.0275 |
| Delay first cast | 515 | 86.41% | 136 | 39.71% | 18 | 172 | 563 | 1.0443 |

[Paired score differences](queue-results.json)

| First signal comparison | Change in wins | Change in survivals | Score change | Paired 95% interval |
| --- | ---: | ---: | ---: | ---: |
| Recovery vs immediate | +4 | +1 | +0.0081 | [−0.0140, +0.0286] |
| Delay vs immediate | +10 | +6 | +0.0248 | [+0.0068, +0.0431] |
| Delay vs recovery | +6 | +5 | +0.0168 | [+0.0041, +0.0305] |
| Delay vs original choices | 0 | +5 | +0.0067 | [−0.0339, +0.0476] |

In the forced comparison, 160 starts had prayer first. Delay produced 53 wins and 156 survivals there, against 45 and 151 for immediate casting. That accounts for eight of the ten extra wins. This pattern did not repeat across ordinary decisions. [Subgroups](queue-results.json)

The last row is an additional check against [what the model actually chose](queue_report.py) on those 596 starts. It had 172 wins, 558 survivals and a score of 1.0376. Forcing a delayed bind gained 51 wins and lost 51. No forced arm had a score interval excluding zero against the original choices. [Original-choice comparison](queue-results.json)

**Next test.** Keep the learned choice intact and delay only when it selects Entangle at the first signal. Use current timing for later casts. Compare against the unchanged policy on fresh paired seeds. Report the score across all starts and separately on the preselected first-signal casts. Track missed cooldowns, nature runes, wins and survival. [Why restrict the test](queue-results.json)

## What changed

Each of the three casting rules runs on the same [retreat-signals checkpoint](intercept-signal-model.json). The [study](queue_study.py) varies only the evaluated fighter’s [Entangle timing](../../../server/engine/tools/lockstep/entangle-queue.ts). A decision is the first tick the original [freeze gate](../../../server/engine/tools/lockstep/freeze.ts) commits to casting, even if the delayed rule never sends its request. The original window includes the decision tick and the next five ticks.

- **Current** sends immediately. A failed request consumes the opportunity.
- **Recovery** sends immediately. If a change to an active protection prayer is visible while the request is pending, the controller can send one more request at or after estimated readiness. The original nature rune count must be unchanged, with no visible impact. The target must still have visible positive HP, be one to nine tiles away and pass the rune and special-attack checks. No additional opportunity opens.
- **Delay** waits until estimated readiness before sending the first request, subject to the same eligibility checks. A zero estimated delay sends immediately. Delay has no retry. If the window expires, the controller returns to normal play.
- [Food, escape, protection and movement](../../../server/engine/tools/lockstep/tactics.ts) keep their priority. A prayer can take the ready tick itself. Recovery then waits for a free eligible tick within the original window.

The [estimator](../../../server/engine/tools/lockstep/entangle-queue.ts) uses the existing fighter view and updates before priority actions. A two-blood-rune decrease sets four remaining ticks at observation time. A special energy decrease sets three. When the estimate has expired, outgoing hitmarks can set two ticks for adjacent whip or dagger combat, or one for darts. A meal adds three ticks to the estimated deadline. These are heuristics. Damage may appear after a gear change, and attacks can lack visible hitmarks. The [engine cooldown](../../../server/engine/tools/lockstep/combat-audit.ts) is referee evidence only.

### Pairing and measurement

[Schedule](queue_study.py) · [Checks and estimates](queue_report.py) · [Outcomes](walk_rl.py) · [Saved counts](queue-results.json)

The local direct bench uses level 30 open fights, safety 50, fresh seeds 86,500,000–86,501,535, both seats, and 768 starts per reaction delay from zero through three ticks. Every full-panel row has 768 frozen self-play starts and 384 each against release, darts, robes, rush, exit and tactical. The arena release and learned weights are unchanged.

The verifier compares visible history digests, previous commands, decision features, frames and readiness estimates before any scheduling change. The first changed input must be a withheld original cast or an extra request on an otherwise idle tick. It requires identical play when no command changes. A second request needs a preceding protection command. The verifier reconciles actual rolls with nature runes spent and checks for at most one roll and one confirmed impact per fighter under study.

The prayer subgroup uses the **current** trajectory for every arm. Its first input after an Entangle request issued on cooldown must be prayer, through and including the original ready tick. A meal or walk first belongs to the other-input group. A prayer at some later point can still activate recovery outside this subgroup. The [forced comparison](matched.py) uses all first interception signals, including those where the model originally chose chase or continuation. It shares starts with the main comparison and must not be added as independent evidence.

Win means the opponent died and the candidate survived. Survivals include exits and separation draws. KO conversion divides wins following a confirmed visible freeze by all such freezes. Quick KOs end within 30 ticks of impact. Positive hits exclude poison and zeroes. Engine rolls and visible impacts measure different events. A splash spends runes. An unrolled request does not. The report counts each opportunity once even if recovery sends two commands.

All intervals are pointwise paired 95% bootstrap intervals over 10,000 seed draws, keeping both seats and every strategy together. Conversion denominators are recomputed in each draw. Execution rates use shared decisions, and the prayer subgroup uses all reference-selected starts, including unrolled attempts. No post-freeze comparison assumes that the same fighters froze in every arm. [Paired estimator](confirm_escape.py) · [Queue analysis](queue_report.py)


## Verification and reproduction

[Six client replays](queue_replay.py) matched all 1,079 frames and the measured command histories. Selection used the first reference prayer case in each seat where both alternatives changed dispatch, without filtering for outcomes. The [Lite check](mobile_compare.py) covers this private arena. The [full-world long-exit question](SAFETY50.md) remains open.

| Seed | Seat | Current frames | Recovery frames | Delayed frames |
|---|---:|---:|---:|---:|
| 86500002 | 0 | 187 | 150 | 150 |
| 86500008 | 1 | 198 | 197 | 197 |

The [Python suite](test_queue_study.py) passed 90 tests and the [two engine suites](../../../server/engine/test/pvp-duel.test.ts) passed 41. Engine-wide `tsc --noEmit` produced the same two diagnostics on [the base commit](https://github.com/notdiogenes/rs-sdk/commit/1fba9d26ae262ead7fa51e39457ad4f08b3ef713) and this change, TS2558 at line 20 and TS2353 at line 64 of [websocket-compression.ts](../../../server/engine/tools/bench/websocket-compression.ts).

Use the [packed-engine setup](README.md#reproduce) with Bun 1.3.14, Python 3.10+ and NumPy. The [smoke test](queue_study.py) reuses 32 old starts to compare original and measured queue behavior. On this run all 32 paths matched. Seven cases retried, and 12 delayed paths changed. Keep the raw traces private.

```sh
set -e
p=control/bench/pvp
out=$(mktemp -d)
export RS_BENCH_LITE_CACHE_DIR="$out/cache"
python3 "$p/queue_study.py" "$out/smoke" --smoke
python3 "$p/queue_study.py" "$out/study" --jobs 6
OPENBLAS_NUM_THREADS=1 python3 "$p/queue_report.py" "$out/study"
cmp "$out/study/queue-results.json" "$p/queue-results.json"
python3 "$p/queue_replay.py" "$out/study" "$out/lite"
python3 -m unittest discover -s "$p"
(cd server/engine && bun test test/pvp-duel.test.ts test/lockstep.test.ts)
```
