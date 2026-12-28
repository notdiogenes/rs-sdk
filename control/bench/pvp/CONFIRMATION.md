# Safety 50 escape confirmation at Wilderness level 30

**Keep adaptive walking as the benchmark.** Disabling forecast-driven style selection and the special-risk melee protection override recovered the earlier loss in point estimates. Against adaptive walking the reduced policy finished just one win ahead and one survival behind in 3,072 starts. There is no clear reason to promote it. [Results and paired intervals](escape-confirmation.json)

## Independent sample

| Policy | Wins | Survival | KO after freeze | KO within 30 ticks |
|---|---:|---:|---:|---:|
| Adaptive walking | 597 (19.43%) | 2,658 (86.52%) | 145 / 450 (32.22%) | 32 / 450 (7.11%) |
| All five | 563 (18.33%) | 2,623 (85.38%) | 131 / 520 (25.19%) | 32 / 520 (6.15%) |
| Style and protection overrides off | 598 (19.47%) | 2,657 (86.49%) | 153 / 484 (31.61%) | 33 / 484 (6.82%) |

Relative to all five, the reduced policy gained 410 wins and lost 375 on paired starts. The net gain of 35 wins was +1.14 percentage points (95% interval −0.59 to +2.87). The [exploratory sample](ISOLATION.md) had shown +2.60 points. Survival rose by 34, or +1.11 points (−0.59 to +2.80). Both intervals include zero. [Paired counts](escape-confirmation.json)

KO conversion rose by 6.42 points (+0.74 to +12.22). The reduced policy converted 22 more post-freeze wins from 36 fewer freezes. This is a conditional rate across different freeze opportunities. Conversion within 30 ticks moved by only +0.66 points (−2.35 to +3.69). [Impact totals](escape-confirmation.json)

## Wins by reaction delay and opponent

The largest gains against all five were 25 wins at zero delay and 20 wins against rush opponents. The reduced policy lost 13 wins at two ticks. Delay rows and opponent rows are separate breakdowns of the same fights. [All subgroup outcomes](escape-confirmation.json)

| Group | Starts | Adaptive | All five | Both off | Both off − all five |
|---|---:|---:|---:|---:|---:|
| Delay 0 | 768 | 158 | 136 | 161 | +25 |
| Delay 1 | 768 | 154 | 138 | 149 | +11 |
| Delay 2 | 768 | 133 | 145 | 132 | -13 |
| Delay 3 | 768 | 152 | 144 | 156 | +12 |
| darts | 384 | 135 | 127 | 134 | +7 |
| exit | 384 | 4 | 9 | 7 | -2 |
| release | 384 | 69 | 63 | 70 | +7 |
| robes | 384 | 43 | 38 | 44 | +6 |
| rush | 384 | 158 | 139 | 159 | +20 |
| self | 768 | 126 | 125 | 123 | -2 |
| tactical | 384 | 62 | 62 | 61 | -1 |

## Design and verification

The [exploratory test](ISOLATION.md) selected the configuration with the forecast for style selection and the forced melee protection override disabled. The primary comparison here is its win rate versus all five interventions. The adaptive reference uses none of the five. All three use the same frozen adaptive walking model. Both standard prayer and style decisions remain available when the overrides are disabled. [Policy settings](isolate.py) · [Controller](../../../server/engine/tools/lockstep/tactics.ts)

We used 1,536 untouched seeds (85100000–85101535), 384 per reaction delay from zero through three ticks. We repeated the earlier assignment rotation four times with different seeds. Each start was simulated independently for every policy, in both seats, at safety 50 under normal level 30 escape rules. The 9,216 rounds give 3,072 fights per policy. These results describe the existing opponent mix. [Frozen schedule](confirm_escape.py)

The 95% intervals resample 1,536 paired seeds 10,000 times. Each draw keeps both seats and all three policies together. Knockout conversion divides wins after a confirmed Entangle by confirmed impacts, so the denominator can change. Wins and survival use all starts. Draws and escapes count toward survival. The delay and opponent breakdowns are descriptive. [Scoring](walk_rl.py) · [Analysis](confirm_escape.py)

Six [Lite comparisons](mobile_compare.py) matched over 1,074 frames. On seed 85100255, all five produced a draw and both alternatives won. On seed 85100244, all three won. These replay examples were selected to check both seats and different outcomes. [Replay cases](confirm_escape.py)

## Reproduce

Use the [local benchmark setup](README.md#reproduce) with NumPy and fresh output directories. [Evaluation script](confirm_escape.py)

```sh
export OPENBLAS_NUM_THREADS=1
python3 control/bench/pvp/confirm_escape.py /tmp/pvp-confirm --jobs 4
cmp /tmp/pvp-confirm/escape-confirmation.json control/bench/pvp/escape-confirmation.json
python3 control/bench/pvp/confirm_escape.py /tmp/pvp-confirm-lite --replay
python3 -m unittest discover -s control/bench/pvp
```
