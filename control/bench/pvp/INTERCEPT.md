# Earlier pursuit and escape interception at safety 50

**Keep adaptive walking as the reference.** On 3,072 fresh level 30 escape fights per policy, retreat signals recovered 24 wins over early pursuit. The latest model finished four wins and one survival behind adaptive walking. Adaptive walking had the highest safety 50 score. Neither new model earned promotion. [Final counts](intercept-signal-results.json)

## Independent five-policy comparison

| Model | KO / freezes | KO rate | Win | Survival | Score |
|---|---:|---:|---:|---:|---:|
| Retreat signals (latest) | 127 / 450 | 28.22% | 19.60% | 86.95% | 0.8915 |
| Early pursuit (previous) | 119 / 418 | 28.47% | 18.82% | 87.01% | 0.8842 |
| Adaptive walking (best overall) | 126 / 440 | 28.64% | 19.73% | 86.98% | 0.8931 |
| Style and protection off | 132 / 463 | 28.51% | 19.99% | 86.52% | 0.8921 |
| All five forecasts | 145 / 546 | 26.56% | 19.47% | 86.91% | 0.8900 |

The reduced forecast policy had the most wins (614). Early pursuit had the most survivals (2,673). Adaptive walking had 606 wins and 2,672 survivals, enough to lead the combined score. The latest policy won 602 and survived 2,671. It had one more win after a confirmed freeze than adaptive walking from ten more impacts. Both converted 22 within 30 ticks. [Counts and scores](intercept-signal-results.json)

Differences below are percentage points from unrounded counts, with paired 95% intervals in parentheses. Every interval includes zero. The score ranking is descriptive. [Paired estimates](intercept-signal-results.json)

| Latest minus | KO conversion | Win | Survival |
|---|---:|---:|---:|
| Adaptive walking | −0.41 (−2.25 to +1.43) | −0.13 (−0.62 to +0.36) | −0.03 (−0.39 to +0.33) |
| Early pursuit | −0.25 (−4.86 to +4.32) | +0.78 (−0.46 to +1.99) | −0.07 (−1.24 to +1.11) |
| Style and protection off | −0.29 (−3.21 to +2.63) | −0.39 (−1.27 to +0.49) | +0.42 (−0.49 to +1.33) |
| All five forecasts | +1.67 (−3.77 to +7.10) | +0.13 (−1.69 to +1.95) | +0.03 (−1.66 to +1.69) |

## Did the timing change?

On the same final starts, the early version intervened 2,305 times. The revised model intervened 472 times, kept adaptive walking at 96 decisions and never reached the trigger on 2,504 starts. For timing, the reference is the opposing fighter’s first retreat command in the adaptive run. It is only used after play. [Decision logs and analysis](intercept.py) · [Timing counts](intercept-signal-results.json)

| Intervention | More than 6 ticks before | 0–6 ticks before | After | No reference retreat |
|---|---:|---:|---:|---:|
| Early pursuit | 1,021 | 6 | 0 | 1,278 |
| Retreat signals | 153 | 45 | 75 | 199 |

On the 1,294 starts with a reference retreat, the latest model won 112 and adaptive walking won 116. Across all starts, chase decisions lost six net wins against adaptive walking and immediate binds gained two. These groups were selected by the model. They do not establish what replacing a chase with a bind would have done. **Next test** — compare both actions on the same starts near a retreat, keeping adaptive pressure as a third choice. [Matched subsets](intercept-signal-results.json)

Each cell below shows wins / survivals. Action and opponent groups overlap. The action rows use the latest policy’s choice for every comparison. [Opponent and action counts](intercept-signal-results.json)

| Matched set | Starts | Retreat signals | Early pursuit | Reduced forecasts | Adaptive walking | All five forecasts |
|---|---:|---:|---:|---:|---:|---:|
| Adaptive opponent retreated | 1294 | 112 / 1267 | 108 / 1244 | 119 / 1251 | 116 / 1267 | 95 / 1196 |
| Chase selected | 382 | 87 / 358 | 74 / 357 | 92 / 354 | 93 / 360 | 75 / 340 |
| Bind selected | 90 | 17 / 87 | 18 / 83 | 21 / 87 | 15 / 86 | 13 / 82 |
| release | 384 | 54 / 327 | 50 / 328 | 61 / 329 | 58 / 329 | 54 / 324 |
| self | 768 | 118 / 673 | 110 / 669 | 130 / 672 | 123 / 672 | 161 / 699 |
| darts | 384 | 150 / 308 | 142 / 301 | 147 / 302 | 149 / 307 | 135 / 286 |
| robes | 384 | 32 / 344 | 36 / 343 | 32 / 348 | 33 / 344 | 34 / 355 |
| rush | 384 | 170 / 313 | 168 / 323 | 168 / 306 | 170 / 314 | 148 / 288 |
| exit | 384 | 6 / 354 | 4 / 357 | 3 / 348 | 3 / 354 | 5 / 367 |
| tactical | 384 | 72 / 352 | 68 / 352 | 73 / 353 | 70 / 352 | 61 / 351 |

## Why change the first trigger?

On the first fresh panel, the model pursued or tried to bind on 2,281 starts. The adaptive opponent issued a retreat command on 1,010 of those starts. The decision came more than six ticks before that command on 1,007, between zero and six ticks before it on two, and after it on one. The [retreat forecast](OPPONENT.md) looks six ticks ahead. [First evaluation](intercept-results.json)

Early pursuit finished 18 wins behind adaptive walking, including 17 fewer against frozen self-play, and survived 15 more starts. The revised version waits for a retreat signal before choosing. [Counts by opponent](intercept-results.json)

| Model | KO / freezes | KO rate | Win | Survival | Score |
|---|---:|---:|---:|---:|---:|
| Early pursuit (latest) | 115 / 421 | 27.32% | 18.68% | 86.26% | 0.8770 |
| Style and protection off (previous) | 134 / 486 | 27.57% | 18.72% | 85.94% | 0.8747 |
| All five forecasts (best overall) | 140 / 534 | 26.22% | 19.76% | 86.85% | 0.8924 |
| Adaptive walking | 141 / 477 | 29.56% | 19.27% | 85.77% | 0.8789 |

## What the model learns

The base policy is adaptive walking in escape-enabled level 30 tribrid fights at safety 50. A contextual bandit chooses once per fight between keeping that policy, attempting Entangle now and pursuing in melee for up to eight ticks. During pursuit it can try Entangle if the opponent moves south and opens a gap. Food, defensive prayer, our own exit and active walking under retain priority. Range, rune and special checks still apply. The arena defaults are unchanged. [Controller](../../../server/engine/tools/lockstep/tactics.ts) · [Decision](../../../server/engine/tools/lockstep/intercept.ts) · [Freeze checks](../../../server/engine/tools/lockstep/freeze.ts)

Each model used 768 training seeds starting at 86100000. For both seats, all three choices were played from the same start, giving 4,608 training fights per model. The trainer rejects any divergence in the tick or the 15 observed features before the decision. It fits two regularized linear estimates of the change in terminal reward against continuing adaptive walking. If neither estimated gain is positive, the model keeps adaptive walking. No opponent ID, referee retreat order or future frame is an input. [Trainer](intercept.py) · [Regression](walk_rl.py) · [Features](../../../server/engine/tools/lockstep/intercept.ts)

| Training version | Decision trigger | Matched decisions | Southward movement visible |
|---|---|---:|---:|
| [Early pursuit](intercept-results.json) | HP ≤42, or HP ≤55 with recent southward movement or a retreat forecast ≥6% | 1,250 | 0 |
| [Retreat signals](intercept-signal-results.json) | Retreat forecast ≥15% or visible southward movement in the last two ticks | 276 | 32 |

## Evaluation design

Each panel uses 1,536 fresh seeds with side swaps, 3,072 fights per policy. The first panel starts at 86200000 and the second at 86300000. The second trigger was designed after seeing the first panel. Only the second panel tests both learned models together. Each policy faces 768 frozen self-play starts and 384 starts each against release, darts, robes, rush, exit and tactical opponents. Reaction delays from zero through three ticks are balanced. [Schedule](isolate.py) · [Pairing checks](test_intercept.py)

Win and survival use all starts. A surviving draw or escape counts toward survival. KO conversion is the fraction of fights with a confirmed Entangle that end in a win. A different policy can change both the number and difficulty of those fights. The quick version requires a win within 30 ticks of impact. [Outcome](mobile.py) · [Post-impact metrics](walk_rl.py)

Best overall means highest observed win rate plus 0.8 times survival rate among the policies on that panel. This is the [safety 50 utility](mobile.py). The previous policy in panel one is the [reduced forecast configuration](CONFIRMATION.md). The first learned pursuit model is previous in panel two. All five uses every [forecast intervention](OPPONENT.md). The paired 95% intervals resample seeds 10,000 times, preserving both seats and every policy in each draw. Results by opponent, delay and action are descriptive. [Bootstrap](confirm_escape.py) · [Panel definitions](intercept.py)

## Lite verification and reproduction

Four selected replays matched across 630 frames in the Lite arena and direct engine. Both seats and both actions are represented. These are behavior checks. The rates use every test fight. [Replay cases](intercept.py) · [Frame comparison](mobile_compare.py)

| Version | Seed | Seat | Action | Decision tick | Frames | Result |
|---|---:|---:|---|---:|---:|---|
| Early pursuit | 86200262 | 0 | Chase | 65 | 113 | KO |
| Early pursuit | 86200116 | 1 | Bind | 74 | 120 | KO |
| Retreat signals | 86300366 | 1 | Chase | 98 | 151 | KO |
| Retreat signals | 86300153 | 0 | Bind | 218 | 246 | Draw |

Use the [benchmark setup](README.md#reproduce) with NumPy and fresh output directories. [Runner](intercept.py)

```sh
export OPENBLAS_NUM_THREADS=1
p=control/bench/pvp
python3 "$p/intercept.py" /tmp/pvp-intercept --jobs 4
for kind in model results
do
    cmp "/tmp/pvp-intercept/intercept-$kind.json" "$p/intercept-$kind.json"
    cmp "/tmp/pvp-intercept/signal/intercept-$kind.json" "$p/intercept-signal-$kind.json"
done
python3 "$p/intercept.py" /tmp/pvp-intercept-lite --replay
python3 -m unittest discover -s "$p"
python3 "$p/history.py"
```
