# Matched interception at safety 50

**Keep the arena defaults frozen.** All five forecasts led the fresh level 30 open panel on score. Retreat signals won four more fights than adaptive walking and nine fewer than early pursuit. The score intervals against adaptive include zero for the leader and both interception models. [Aggregate results](matched-results.json) · [History](HISTORY.md) · [#235](https://github.com/notdiogenes/rs-sdk/issues/235)

## Five frozen models

Each row covers the same 3,072 starts. Survival includes draws and successful exits. KO conversion counts wins after a confirmed Entangle divided by confirmed impacts. Quick KOs end within 30 ticks of impact. Positive hitmarks exclude poison and zeroes. [Definitions](walk_rl.py) · [Counts and paired estimates](matched-results.json)

| Policy | Wins | Survived | Wins / freezes | Quick KOs | Hits for / against | Score |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Retreat signals · latest | 567 (18.46%) | 2643 (86.04%) | 117 / 463 (25.27%) | 31 | 36792 / 35942 | 0.8729 |
| Early pursuit · previous | 576 (18.75%) | 2646 (86.13%) | 100 / 424 (23.58%) | 11 | 36865 / 35843 | 0.8766 |
| All five forecasts · best score | 613 (19.95%) | 2625 (85.45%) | 136 / 498 (27.31%) | 29 | 35962 / 36245 | 0.8831 |
| Adaptive walking | 563 (18.33%) | 2646 (86.13%) | 108 / 447 (24.16%) | 24 | 36786 / 35897 | 0.8723 |
| Style and protection off | 569 (18.52%) | 2664 (86.72%) | 114 / 470 (24.26%) | 24 | 36773 / 35936 | 0.8790 |

The [prior panel](INTERCEPT.md) favored adaptive walking. This time all five forecasts gained 50 wins and lost 21 survivals against adaptive. The paired 95% score interval was [−0.014648, +0.036720]. The reduced model retained the most survivors. Against rush the full model won 167 versus 144 for adaptive, compared with 148 versus 170 on the prior panel. Against frozen self-play it won 133 versus 107 here. The leader is specific to these seeds. [Opponent counts](matched-results.json) · [Earlier counts](intercept-signal-results.json)

Retreat signals earned 31 quick KOs versus 11 for early pursuit, with a +1.523 to +6.732 percentage point paired interval for quick conversion per freeze. The freeze denominators changed. Overall win and survival differences remained uncertain. [Paired results](matched-results.json)

| Latest minus | Win change, pp (95%) | Survival change, pp (95%) | Score change (95%) |
|---|---:|---:|---:|
| Previous | −0.29 [−1.628, +1.042] | −0.10 [−1.302, +1.107] | −0.00371 [−0.022202, +0.014455] |
| Best observed | −1.50 [−3.353, +0.293] | +0.59 [−1.074, +2.246] | −0.01029 [−0.035809, +0.015104] |
| Adaptive | +0.13 [−0.391, +0.651] | −0.10 [−0.456, +0.260] | +0.00052 [−0.006055, +0.007161] |

## What happened at the same 565 opportunities?

Retreat signals chose chase 389 times, immediate bind 91 times and ordinary pressure 85 times. The earliest signal was the only assignment point. Every row below starts from those same 565 decisions, including passes. Outcomes cover the entire fight. [Matched counts](matched-results.json)

| Policy | Wins | Survived | Wins / freezes | Quick KOs | Hits for / against | Score |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Continue | 121 (21.42%) | 524 (92.74%) | 27 / 58 (46.55%) | 17 | 6798 / 5761 | 0.9561 |
| Retreat signals | 125 (22.12%) | 521 (92.21%) | 36 / 74 (48.65%) | 24 | 6804 / 5806 | 0.9589 |
| Bind now | 121 (21.42%) | 526 (93.10%) | 27 / 95 (28.42%) | 13 | 6813 / 5809 | 0.9589 |
| Chase | 120 (21.24%) | 516 (91.33%) | 30 / 55 (54.55%) | 20 | 6803 / 5779 | 0.9430 |
| Pure chase | 116 (20.53%) | 516 (91.33%) | 27 / 44 (61.36%) | 19 | 6780 / 5773 | 0.9359 |
| Retry +1 | 118 (20.88%) | 519 (91.86%) | 28 / 77 (36.36%) | 18 | 6831 / 5792 | 0.9437 |
| Retry +2 | 123 (21.77%) | 524 (92.74%) | 29 / 72 (40.28%) | 18 | 6834 / 5797 | 0.9596 |

- **Bind versus chase.** The command paths differed on all 565 starts. Bind produced 40 more freezes, 54 newly won fights and 53 lost wins. The net win change was +0.18 percentage points [−3.328, +3.725]. Survival rose by 10 [−0.938, +4.553 pp]. The paired score interval was [−0.029368, +0.062222]. Bind won three fewer fights after a freeze despite its larger denominator. [Paired counts](matched-results.json)
- **Pure chase.** Disabling the automatic bind changed 121 command paths, gained two wins, lost six and changed no survival outcomes. The paired score interval versus chase was [−0.017066, +0.001832]. Pure chase can still cast after the eight-tick window. [Controller](../../../server/engine/tools/lockstep/intercept.ts) · [Counts](matched-results.json)
- **Reconsideration.** The +1 retry ran 351 times, expired 214 times and changed 227 trajectories versus continuation. The +2 retry ran 292 times, expired 273 times and changed 194. The two-tick option gained 17 wins and lost 15 versus continuing, with four gains and four losses in survival. Its matched score interval was [−0.017832, +0.025304]. [Execution and retries](matched-results.json)

### Full-panel estimates for the same assignments

The verified 2,507 untriggered starts contribute identical outcomes to every assignment. Continue equals adaptive walking in the model table. These are hypothetical fixed choices at the signal. The five trained configurations determine the model ranking. [All-start counts](matched-results.json)

| Policy | Wins | Survived | Wins / freezes | Quick KOs | Hits for / against | Score |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Bind now | 563 (18.33%) | 2648 (86.20%) | 108 / 484 (22.31%) | 20 | 36801 / 35945 | 0.8729 |
| Chase | 562 (18.29%) | 2638 (85.87%) | 111 / 444 (25.00%) | 27 | 36791 / 35915 | 0.8699 |
| Pure chase | 558 (18.16%) | 2638 (85.87%) | 108 / 433 (24.94%) | 26 | 36768 / 35909 | 0.8686 |
| Retry +1 | 560 (18.23%) | 2641 (85.97%) | 109 / 466 (23.39%) | 25 | 36819 / 35928 | 0.8701 |
| Retry +2 | 565 (18.39%) | 2646 (86.13%) | 110 / 461 (23.86%) | 25 | 36822 / 35933 | 0.8730 |

## When the command failed to reach combat

Of 565 immediate Entangles, 392 reached an accuracy roll, 295 splashed, 97 passed accuracy and 95 had a visible impact. The two other accurate casts did not produce a confirmed impact before termination. No explicit freeze-immunity check failed. All 152 commands issued ready rolled. Only 240 of 413 issued on cooldown rolled. [Combat audit](../../../server/engine/tools/lockstep/combat-audit.ts) · [Execution counts](matched-results.json)

| First subsequent input by the original cooldown deadline | Rolled | No roll |
|---|---:|---:|
| No input | 240 | 2 |
| Prayer before deadline | 0 | 87 |
| Prayer on deadline | 0 | 78 |
| Eat | 0 | 4 |
| Walk | 0 | 2 |

The [cast script](../../../server/content/scripts/skill_combat/scripts/pvp/pvp_magic.rs2) reissues a spell when the action delay is active. These input counts describe sequence only. No experiment here disabled prayer or established why the queued cast disappeared. [Timing counters](combat_metrics.py) · [Matched bind totals](matched-results.json)

**Next test.** Keep prayer, food and retreat priorities intact. After an intervening prayer, retry Entangle once at the first estimated ready tick if the target remains eligible, no runes were spent and no impact appeared. Compare against leaving the queue alone and delaying the initial cast. Estimate readiness from visible actions. Keep the engine cooldown private to the referee. Predeclare a fresh panel and score wins and survival alongside extra rolls, freeze conversions and incoming damage. [Observed queue counts](matched-results.json) · [Current freeze policy](../../../server/engine/tools/lockstep/freeze.ts)

## How the fight changed

Changed input counts the starts on which the controller issued a different command from continuation at any point. Binds, rolls, splashes and freezes refer to Entangle after assignment. Hit by +8 counts starts with a positive outgoing hit. The last column uses the offer tick as its origin. Quick KO in the model tables uses the impact tick. [Execution results](matched-results.json) · [Windows](combat_metrics.py)

| Assignment | Changed input | Binds sent | Rolls | Splashes | Freezes | Hit by +8 | Damage for / against at +8 | Win / death by +30 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Continue | 0 | 301 | 217 | 156 | 58 | 220 | 2571 / 2295 | 24 / 8 |
| Retreat signals | 373 | 397 | 295 | 218 | 74 | 248 | 2843 / 2279 | 21 / 10 |
| Bind now | 537 | 565 | 392 | 295 | 95 | 177 | 1458 / 2254 | 26 / 10 |
| Chase | 436 | 381 | 285 | 226 | 55 | 265 | 3234 / 2108 | 22 / 12 |
| Pure chase | 369 | 285 | 198 | 150 | 44 | 260 | 3230 / 2108 | 22 / 12 |
| Retry +1 | 227 | 394 | 303 | 222 | 77 | 250 | 2746 / 2192 | 23 / 10 |
| Retry +2 | 194 | 383 | 288 | 213 | 72 | 239 | 2714 / 2297 | 27 / 6 |

Only 50 decisions preceded a reference retreat by one to six ticks. The largest descriptive win gain for the latest policy was after the reference retreat order, with eight wins versus two. These groups use the first enemy retreat command in the adaptive run for analysis only. [Timing groups](matched_report.py) · [Counts](matched-results.json)

| Timing | Starts | Continue wins | Latest | Bind | Chase | Pure | Retry +1 | Retry +2 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Over six ticks early | 179 | 23 | 20 | 19 | 21 | 21 | 23 | 21 |
| One to six early | 50 | 5 | 3 | 6 | 3 | 2 | 5 | 4 |
| Same tick | 8 | 0 | 1 | 1 | 1 | 2 | 0 | 0 |
| After | 98 | 2 | 8 | 6 | 6 | 3 | 4 | 8 |
| No reference order | 230 | 91 | 93 | 89 | 89 | 88 | 86 | 90 |

## Combat measurements across the five frozen models

Totals are over 3,072 starts per model unless marked per fight, per freeze or as a mean. The [results file](matched-results.json) also includes both directions for each attack style, survival by opponent, separation draws, own and opponent exits, retry outcomes, observation windows, and paired differences. See the [measurement code](combat_metrics.py).

| Measure | Retreat signals | Early pursuit | All five forecasts | Adaptive walking | Style and protection off |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ready ticks with a roll | 38.90% | 38.86% | 39.35% | 38.84% | 38.84% |
| Expected / rolled damage per fight | 104.01 / 103.38 | 104.08 / 103.63 | 102.45 / 102.40 | 103.99 / 103.48 | 104.25 / 103.61 |
| Damage dealt / received per fight | 103.18 / 99.76 | 103.40 / 99.40 | 102.03 / 98.48 | 103.23 / 99.55 | 103.35 / 99.50 |
| Unprotected expected exposure per fight | 9.80 | 9.77 | 8.40 | 9.78 | 9.90 |
| Incoming rolls protected | 81.71% | 81.73% | 84.83% | 81.75% | 81.67% |
| Protected rolls per prayer point | 0.63 | 0.63 | 0.67 | 0.63 | 0.63 |
| Physical attacks into robes | 22.06% | 21.77% | 32.53% | 22.30% | 22.59% |
| Equipment changes per fight | 28.29 | 27.93 | 29.98 | 28.41 | 28.57 |
| Ready ticks with a switch and no roll per fight | 11.54 | 11.36 | 11.04 | 11.57 | 11.64 |
| Mean switch to next roll, ticks | 2.04 | 2.04 | 2.16 | 2.04 | 2.04 |
| Visible lethal melee windows with a roll | 59.15% | 57.52% | 58.98% | 59.60% | 59.47% |
| Dagger opportunities with a special roll | 51.80% | 51.82% | 47.10% | 51.74% | 51.70% |
| Healing / overheal | 101400 / 0 | 101040 / 0 | 98840 / 0 | 101000 / 0 | 101920 / 0 |
| Mean meal to next roll, ticks | 5.08 | 5.07 | 5.04 | 5.08 | 4.95 |
| Deaths with food | 0 | 0 | 0 | 0 | 0 |
| Entangle inputs / rolls / impacts | 2460 / 1736 / 463 | 2574 / 1599 / 424 | 2496 / 1815 / 498 | 2364 / 1658 / 447 | 2436 / 1717 / 470 |
| Mean Entangle input to roll, ticks | 0.84 | 1.00 | 0.89 | 0.85 | 0.86 |
| Mean Entangle input to impact, ticks | 1.89 | 2.01 | 1.88 | 1.90 | 1.97 |
| Damage for / against in 24 ticks per freeze | 13.28 / 10.27 | 13.60 / 10.71 | 14.68 / 10.58 | 13.04 / 10.57 | 13.58 / 10.59 |

### Reading the measurements

- **Ready time and switches.** Ready means the engine action delay has elapsed at the input boundary. Equipment, movement, targeting and higher priority actions may still prevent an attack. A switch and a roll can share a tick. Delay means include only commands with a subsequent roll or impact, counting same-tick rolls as zero. Multiple switches can precede one roll. [Recorder](../../../server/engine/tools/lockstep/combat-audit.ts)
- **Damage.** The recorder reads the engine’s two inclusive accuracy draws and checks damage ceilings on successful rolls. Expected damage is the probability of strictly winning accuracy times the mean of the uniform damage roll capped at target HP. Rolled damage can precede delivery. Positive hitmarks measure delivery and exclude poison. Each [dagger strike](../../../server/content/scripts/skill_combat/scripts/pvp/specs/scripts/pvp_dragon_dagger.rs2) is a separate roll. [Accuracy](../../../server/content/scripts/skill_combat/scripts/pvp/pvp_combat.rs2) · [Damage](../../../server/content/scripts/skill_combat/scripts/pvp/pvp_combat_damage.rs2)
- **Prayer and equipment.** Protection is checked at the roll. Exposure is the expected reduction from applying the 40% max-hit reduction to off-prayer attacks while holding accuracy and HP constant. It does not establish that a prayer switch was possible or would have saved that damage. Physical robe exposure counts melee, dagger and ranged rolls against a robe top or bottom. [Damage rules](../../../server/content/scripts/skill_combat/scripts/pvp/pvp_combat_damage.rs2) · [Roll counters](combat_metrics.py)
- **Finishing.** A visible lethal window is a ready, adjacent whip or dagger tick with a positive visible HP estimate at or below the protected or unprotected single-hit ceiling. A dagger opportunity requires readiness, adjacency, dagger equipped and at least 25 energy. These tick-level estimates can repeat. Availability and same-tick rolls are proxies. Separate lethal roll counters use target HP at the actual roll. [Window definitions](../../../server/engine/tools/lockstep/combat-audit.ts)
- **Food and freezes.** Shark healing is read at the heal instruction, with excess above actual healing counted as overheal. Meal delay and attacks after switching are associations. A bind roll must agree with nature rune consumption. An unrolled command remains distinct from a splash, an explicit failed freeze check and an accurate roll without a confirmed impact. Damage windows use both positive hitmark slots strictly after the starting boundary through the end of the window. [Food](../../../server/content/scripts/player/configs/consumption/consume_normal.dbrow) · [Scoring](walk_rl.py) · [Spell checks](../../../server/content/scripts/skill_combat/scripts/pvp/pvp_magic.rs2)

## How the experiment works

The [runner](matched.py) uses [the same opponent mix](isolate.py) as the [earlier study](INTERCEPT.md). Seeds 86,400,000–86,401,535, both seats, 768 starts at each reaction delay from zero to three ticks. Each model faces 768 frozen self-play starts and 384 each against release, darts, robes, rush, exit and tactical. All 15,360 model fights and 3,390 additional branch fights ran in local direct lockstep. The [arena release](arena.py) and learned weights are unchanged.

The [controller](../../../server/engine/tools/lockstep/intercept.ts) uses the first eligible retreat signal. Eligibility includes observed southward progress in the last two ticks or a retreat forecast of at least 0.15. Normal priority for eating, defense, escape and other higher priority actions is preserved. The [matched report](matched_report.py) requires the same seed, seat, kit, history digest of visible views and both controllers’ prior commands, identical recorded pre-decision frames, decision tick and all 15 features. The opponent responds freely after divergence.

- Continue delegates to adaptive pressure, including its ordinary freeze logic. Its complete trajectory must match the unmodified reference.
- Bind requests immediate Entangle. Normal range, special, rune and engine checks still apply. The assignment survives failure to dispatch, rejection, delay, splash and early termination.
- Chase uses the existing eight-tick pursuit, with an automatic bind when the opponent moves south and opens a gap. Pure chase disables only this transition. Ordinary decisions resume after the chase.
- Retry gives normal pressure one or two ticks, then evaluates the frozen signal selector once with fresh inputs if still eligible at the exact deadline. A higher priority action, lost signal, ordinary freeze or fight end can consume that opportunity. Expired retries must reproduce continuation.
- The [verifier](matched_report.py) also checks that the latest model reproduces its chosen branch. The 2,507 starts without an offer must match adaptive exactly. All-start probe estimates reuse those verified paths. Only the 565 offers belong in the action comparison. Other policies’ outcomes on this subset are descriptive as they can diverge earlier.

The [bootstrap](confirm_escape.py) takes 10,000 paired draws by parent seed, retaining both seats and every arm together. It recomputes the freeze denominator in each draw. Ranking uses observed win rate + 0.8 × survival rate. Intervals are pointwise. Timing and opponent splits are exploratory. No policy was fitted on this panel.

## Client verification

[Replays](matched_replay.py) select the first changed path in each seat for pure chase versus chase and each retry versus continuation. Uninstrumented direct commands matched the measured batch and the [Lite arena comparison](mobile_compare.py) matched all 950 frames. These six checks cover the private arena. The full-world long escape question remains open in [SAFETY50.md](SAFETY50.md).

| Case | Seat 0 seed · frames | Seat 1 seed · frames |
|---|---:|---:|
| Pure chase | 86400033 · 133 | 86400030 · 222 |
| Retry at +1 | 86400024 · 160 | 86400001 · 145 |
| Retry at +2 | 86400033 · 132 | 86400020 · 158 |

## Reproduce

Follow the [packed-engine setup](README.md#reproduce) with Bun 1.3.14, Python 3.10+ and NumPy. Use a fresh private directory. Only aggregate output belongs in version control.

```sh
set -e
p=control/bench/pvp
out=$(mktemp -d)
export RS_BENCH_LITE_CACHE_DIR="$out/cache"
python3 "$p/matched.py" "$out/panel" --jobs 5
python3 "$p/matched_report.py" "$out/panel"
cmp "$out/panel/matched-results.json" "$p/matched-results.json"
for side in 0 1; do
    python3 "$p/matched_replay.py" "$out/panel" "$out/lite-$side" --side "$side"
done
python3 -m unittest discover -s "$p"
(cd server/engine && bun test test/pvp-duel.test.ts test/lockstep.test.ts)
```
