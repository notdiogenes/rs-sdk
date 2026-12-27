# Pursuit under normal level 30 rules

**Keep the current arena default.** The [specialist](runner-model.json) converted three more distant freezes than the original follow-up, with one fewer survival in 13,824 matched situations. On the 91 distant impacts that is a change of +3.30 percentage points with a 95% paired interval from −4.55 to +11.11. [Counts and intervals](runner-normal.json) · [Training history](HISTORY.md)

## Results by safety

Each row has 2,304 fights per policy. Figures read from original selective Entangle to the distant-only specialist. A win requires the opponent dead and the candidate alive. Both exits and separation draws count as surviving. Conversion means an eventual win after a visible impact. Quick KOs are the subset won within 30 ticks including the impact tick as tick zero. [Scoring](mobile.py) · [Evaluator](runner_normal.py) · [Results](runner-normal.json)

| Mode | Safety | Win % | Survive % | KOs per impact | Quick KOs | Draws |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Escape | 0 | 27.52 → 27.52 | 70.66 → 70.57 | 117 → 117 / 201 | 82 → 81 | 994 → 992 |
| Escape | 50 | 18.79 → 18.84 | 86.07 → 86.11 | 90 → 91 / 314 | 26 → 27 | 1,474 → 1,475 |
| Escape | 100 | 15.19 → 15.28 | 97.09 → 97.09 | 68 → 70 / 121 | 54 → 56 | 1,815 → 1,813 |
| Deathmatch | 0 | 59.85 → 59.85 | 59.85 → 59.85 | 156 → 156 / 198 | 120 → 120 | 0 |
| Deathmatch | 50 | 55.86 → 55.86 | 55.86 → 55.86 | 228 → 228 / 302 | 120 → 120 | 0 |
| Deathmatch | 100 | 62.07 → 62.07 | 62.07 → 62.07 | 174 → 174 / 220 | 133 → 133 | 0 |

## Distant opportunities

Of 1,356 impact fights, three ended on impact, 1,262 had a decision at one tile or less and 91 had a decision farther away. The specialist picked a new action in 66 of those 91. Each entry below is eventual KOs / survivors. [Raw results](runner-normal.json)

| Mode | Safety | Opportunities | Original | General | Specialist |
| --- | ---: | ---: | ---: | ---: | ---: |
| Escape | 0 | 46 | 32 / 45 | 31 / 44 | 32 / 43 |
| Escape | 50 | 18 | 8 / 17 | 8 / 18 | 9 / 18 |
| Escape | 100 | 23 | 17 / 23 | 17 / 23 | 19 / 23 |
| Deathmatch | 0 | 1 | 1 / 1 | 1 / 1 | 1 / 1 |
| Deathmatch | 50 | 2 | 2 / 2 | 2 / 2 | 2 / 2 |
| Deathmatch | 100 | 1 | 0 / 0 | 0 / 0 | 0 / 0 |
| Total | | 91 | 60 / 88 | 61 / 88 | 63 / 87 |

Quick distant KOs rose from 53 to 55 and distant draws fell from 26 to 23. Only four distant impacts occurred in deathmatches, with one changed decision. The zero-width empirical intervals in those cells reflect identical observed outcomes and give no useful estimate of future differences. [Counts](runner-normal.json)

## Walking under

The [controller](../../../server/engine/tools/lockstep/field.ts) uses an impact, an estimated thaw time and rune changes to move under the opponent between casts. The [earlier tactical test](field-evaluation.json) recorded 406 same-tile ticks and 168 returns to an exposed position. Its opponents [decide each tick](../../../server/engine/tools/lockstep/pvp.ts). Neither that study nor this one varied target reacquisition latency or counted missed return attacks attributable to delayed clicks. The human reaction-time benefit remains unmeasured.

## Method and checks

The [runner](runner_normal.py) retains the [normal held-out opponent rotation and self-play](pursuit_rl.py), original cast timing, tribrid kits and normal retreat settings on fresh seeds 80100000–80101151. The early-retreat [training experiment](PURSUIT.md) used different thresholds. Each seed covers both seats, all three safety settings and both modes. A paired bootstrap resamples whole seeds 10,000 times and skips draws containing no distant opportunities.

A zero-score observer records the first impact without changing the original decision. The general model replays the 1,353 actionable impacts. The specialist replays the 91 beyond one tile. The evaluator checks that tick, distance and model inputs match before action selection. The unchanged results are shared elsewhere. This amounts to 15,268 actual local simulations, with 13,824 outcomes per policy. The timed batches processed 2,576,895 ticks in 266.22 seconds including startup. The [tick retrospective](tick-history.json) ran concurrently for part of the study. [Evaluator](runner_normal.py)

The [private Lite checks](mobile_compare.py) matched direct simulation over 86 frames for seed 80100245 (safety 100 escape) and 162 for 80100415 (safety 50 deathmatch). The local Python suite passed 60 tests. No arena defaults or VPS services changed. [Replay cases](runner_normal.py)

After [benchmark setup](README.md), use fresh output directories.

```sh
python3 control/bench/pvp/runner_normal.py /tmp/normal-pursuit --jobs 4
cmp /tmp/normal-pursuit/runner-normal.json control/bench/pvp/runner-normal.json
python3 control/bench/pvp/runner_normal.py /tmp/normal-pursuit-lite --replay
python3 -m unittest discover -s control/bench/pvp
```
