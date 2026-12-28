# Adaptive walking under at level 30

**Keep the current arena default.** Fixed late step-outs had the highest observed win rate. Adaptive walking had the highest survival. Relative to fixed timing, adaptive walking gained 10 survivals, lost 6 wins and converted 28 more KOs within 30 ticks across 18,432 delay-weighted results. The paired 95% intervals include zero for wins (−0.22 to +0.15 percentage points), survival (−0.09 to +0.20) and quick KOs (−0.79 to +3.71). [Paired comparisons](adaptive-results.json)

| Policy | Hits for / against | KO ≤30 | KO by end | Win | Survival |
|---|---:|---:|---:|---:|---:|
| Pressure | 3880 / 2549 | 37.27% | 63.14% | 40.43% | 72.87% |
| Prior | 3375 / 2019 | 33.76% | 63.09% | 40.42% | 72.98% |
| Fixed | 3215 / 1597 | 34.27% | 63.59% | 40.48% | 72.99% |
| Adaptive | 3442 / 1814 | 35.69% | 63.29% | 40.45% | 73.05% |

Pressure keeps attacking normally after Entangle. Prior uses the [previous checkpoint](WALK.md). Fixed steps out one tick before estimated spell recovery. Adaptive starts with that same timing and can return to pressure after observing the first exchange. [Policies](adaptive.py)

## What changed with reaction delay?

| Delay | Decisions | Early mark | Any return mark | HP rose | Prayer changed | Weapon changed | Resumed pressure | Fixed hits | Adaptive hits |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 0 | 429 | 92 | 241 | 84 | 292 | 320 | 199 | 810 / 577 | 859 / 590 |
| 1 | 433 | 58 | 225 | 83 | 296 | 320 | 210 | 794 / 423 | 851 / 472 |
| 2 | 434 | 59 | 196 | 83 | 297 | 320 | 209 | 804 / 321 | 856 / 405 |
| 3 | 434 | 59 | 165 | 83 | 297 | 320 | 205 | 807 / 276 | 876 / 347 |

A return mark appeared in 241 of 429 immediate-response decisions and 165 of 434 three-tick decisions. Weapon changes were equally frequent at every delay. The model resumed pressure 823 times in 1,730 decisions. It changed its choice in 49 of 429 starts reaching a decision at all four delays. In 14 of those starts the first 12 state features stayed identical, isolating the effect of the observed behavior features. [Counts and examples](adaptive-results.json)

For instance, at tick 166 on seed 82200148, the bot resumed pressure after taking an unanswered hit at zero delay. At three ticks it kept cycling without that hit. The reverse was also possible. On seed 82200204 with the opponent at 20 visible HP or less, the bot resumed pressure when it saw no reply. These examples describe the model's choices. Neither identifies a player's actual click time. [Recorded decisions](adaptive-results.json) · [Feature order](../../../server/engine/tools/lockstep/adaptive.ts)

## Safety and fight mode

At safety 50, adaptive walking lost 17 escape-enabled wins and gained 7 deathmatch wins against fixed late timing. The win-rate intervals include zero in both modes. The 24-tick trade improved by 10 net hits overall, with 227 additional hits landed and 217 additional hits received. [Matched results](adaptive-results.json)

Hits are totals in the 24 ticks after confirmed Entangle, excluding poison, misses and the impact tick. The last column shows means across entire fights. KO rates use confirmed impacts, including terminal ones. Win and survival use every start. Survival includes escapes and draws. Each row pools four delays across 768 starts. [Scoring](walk_rl.py) · [All counts](adaptive-results.json)

| Mode | Safety | Policy | Hits for / against | KO ≤30 | KO by end | Win | Survival | Full-fight hits for / against |
|---|---:|---|---:|---:|---:|---:|---:|---:|
| Escape | 0 | Pressure | 472 / 260 | 40.32% | 70.97% | 29.04% | 73.83% | 12.52 / 11.77 |
| Escape | 0 | Prior | 443 / 221 | 40.32% | 68.15% | 28.81% | 73.67% | 12.52 / 11.77 |
| Escape | 0 | Fixed | 418 / 192 | 39.52% | 69.76% | 28.94% | 73.80% | 12.51 / 11.75 |
| Escape | 0 | Adaptive | 438 / 218 | 39.11% | 69.35% | 28.91% | 73.83% | 12.51 / 11.75 |
| Escape | 50 | Pressure | 1160 / 800 | 3.97% | 25.40% | 20.05% | 86.59% | 12.15 / 11.84 |
| Escape | 50 | Prior | 901 / 596 | 2.98% | 25.00% | 19.99% | 87.14% | 12.12 / 11.81 |
| Escape | 50 | Fixed | 911 / 496 | 3.97% | 26.19% | 20.18% | 87.17% | 12.12 / 11.78 |
| Escape | 50 | Adaptive | 1003 / 583 | 4.37% | 22.82% | 19.63% | 87.11% | 12.14 / 11.82 |
| Escape | 100 | Pressure | 308 / 157 | 50.00% | 63.64% | 14.32% | 97.66% | 10.78 / 10.40 |
| Escape | 100 | Prior | 276 / 120 | 46.02% | 66.48% | 14.49% | 97.79% | 10.78 / 10.38 |
| Escape | 100 | Fixed | 265 / 101 | 45.45% | 67.05% | 14.52% | 97.75% | 10.78 / 10.38 |
| Escape | 100 | Adaptive | 276 / 121 | 47.73% | 66.48% | 14.49% | 97.69% | 10.78 / 10.38 |
| Deathmatch | 0 | Pressure | 460 / 292 | 57.35% | 83.82% | 61.33% | 61.33% | 13.78 / 13.00 |
| Deathmatch | 0 | Prior | 417 / 258 | 51.47% | 82.72% | 61.23% | 61.23% | 13.78 / 13.00 |
| Deathmatch | 0 | Fixed | 383 / 187 | 48.90% | 79.41% | 60.94% | 60.94% | 13.77 / 12.97 |
| Deathmatch | 0 | Adaptive | 428 / 227 | 52.21% | 81.62% | 61.13% | 61.13% | 13.78 / 12.97 |
| Deathmatch | 50 | Pressure | 820 / 560 | 41.18% | 76.47% | 57.29% | 57.29% | 14.03 / 13.42 |
| Deathmatch | 50 | Prior | 755 / 461 | 39.95% | 78.43% | 57.55% | 57.55% | 14.03 / 13.41 |
| Deathmatch | 50 | Fixed | 718 / 357 | 43.14% | 79.66% | 57.71% | 57.71% | 14.04 / 13.39 |
| Deathmatch | 50 | Adaptive | 755 / 378 | 43.63% | 81.37% | 57.94% | 57.94% | 14.05 / 13.39 |
| Deathmatch | 100 | Pressure | 660 / 480 | 56.18% | 79.78% | 60.55% | 60.55% | 13.92 / 12.92 |
| Deathmatch | 100 | Prior | 583 / 363 | 46.07% | 79.21% | 60.48% | 60.48% | 13.93 / 12.93 |
| Deathmatch | 100 | Fixed | 520 / 264 | 46.63% | 80.06% | 60.58% | 60.58% | 13.91 / 12.90 |
| Deathmatch | 100 | Adaptive | 542 / 287 | 50.00% | 80.06% | 60.58% | 60.58% | 13.90 / 12.90 |

## What the bot can infer

The first late step-out doubles as a test of how the opponent responds. The bot waits three ticks after that separation, then chooses once between continuing late step-outs and returning to ordinary tribrid pressure. An opponent who is already attacking can still land a hit. The model sees neither the delay assignment nor private timers. [Controller](../../../server/engine/tools/lockstep/walk-under.ts) · [Inputs](../../../server/engine/tools/lockstep/adaptive.ts)

| Visible evidence | What the controller measures |
|---|---|
| Return pressure | Any incoming hitmark from separation through tick three, an early mark by tick one and positive damage separately |
| Unanswered attacks | A received mark without a positive outgoing mark, or visible opponent HP at most 35 with no return mark |
| Defensive reactions | Changes to the opponent's overhead prayer and weapon since impact |
| Visible recovery | An increase between consecutive visible opponent HP readings. This cannot identify a food item or distinguish regeneration |
| Attack opportunity | Visible HP bands, HP lead, incoming spell animation, own food, current protection and estimated time left on the freeze |

## Method

Training used seeds 82100000–82100383, both seats, six safety and mode settings, scripted opponents, the release policy, tactical opponents and frozen self-play. The 4,608 starts yielded 401 adjacent impacts. Each was replayed with two continuations at delays 0–3. There were 1,523 paired decisions. In the remaining trials, the decision point was never reached. A ridge-regularized contextual bandit fits the gain from resuming pressure. It adds 0.20 per KO within 30 ticks and 0.02 per net positive hit to the [safety-weighted outcome](mobile.py). [Training counts](adaptive-training.json) · [Weights](adaptive-model.json) · [Learner](adaptive.py)

The independent panel used the same opponent mix on seeds 82200000–82200383. The previous model stayed frozen as the self-play opponent for all policies. Each delay uses the same 4,608 starts. All 491 confirmed impacts were replayed for four policies at four delays (7,856 branches). Fights without an impact share their control result. For uncertainty, 5,000 paired bootstrap samples resample the 384 seeds, keeping all policies, seats, safeties, rules and delays together. [Schedule](pursuit_rl.py) · [Results by safety, mode, delay and policy](adaptive-results.json)

## Reproduce

Use the [packed local benchmark setup](README.md#reproduce). The Lite checks cover continued step-outs at zero delay and a return to pressure at delay three on seed 82200005, plus the opposite seat in escape mode on seed 82200047. The recorded observations and actions matched across 179, 164 and 140 frames. [Replay](adaptive.py) · [Comparator](mobile_compare.py)

```sh
export OPENBLAS_NUM_THREADS=1
python3 control/bench/pvp/adaptive.py /tmp/rs-adaptive --jobs 4
cmp /tmp/rs-adaptive/adaptive-results.json control/bench/pvp/adaptive-results.json
python3 control/bench/pvp/adaptive.py /tmp/rs-adaptive-lite --replay
python3 -m unittest discover -s control/bench/pvp
bun test server/engine/test/pvp-duel.test.ts server/engine/test/lockstep.test.ts
```
