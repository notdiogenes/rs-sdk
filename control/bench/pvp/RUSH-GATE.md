# When should Blue switch from Frontier to Rush?

**Keep Frontier as the Fleet default. Advance the level 30 escape switch for further testing.** Against Red Open at level 30, switching on tick 3 produced 44 more wins and 10 fewer deaths in 256 starts. The level 1 switch lost one win and two survivals. The switch stayed off against all five earlier releases and Frontier. [Full paired results](rush-gate-results.json) · [Frozen choices](rush-gate-model.json) · [Follow-up on imitated openings](PIVOT.md)

The [previous experiment](RESPONSE.md) found that always using Rush with learned Entangle gained 31 wins against Red Open but cost 26 wins and 17 survivals against the five earlier releases. This experiment asks whether Blue can recognize an opening from visible behavior and use Rush selectively. [Registered comparison](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8161195359)

## Fresh escape fights against Red Open

Each policy faced the same 512 starts at safety 50, split evenly across Wilderness levels 1 and 30 and both seats. The primary comparison uses the [timings frozen before testing](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8161307176). [Fight records](league/rush-gate-redOpen.jsonl.gz)

| Policy | Wins | Draws | Losses | Survival | Direct DPS dealt / taken | Safety score |
|---|---:|---:|---:|---:|---:|---:|
| Frontier | 33 | 422 | 57 | 88.87% | 2.299 / 2.162 | 0.7754 |
| Selected switch | 76 | 387 | 49 | 90.43% | 2.473 / 2.062 | 0.8719 |
| Immediate switch | 72 | 395 | 45 | 91.21% | 2.449 / 2.036 | 0.8703 |
| Always Rush | 51 | 408 | 53 | 89.65% | 2.420 / 2.059 | 0.8168 |

The selected switch raised wins by 8.40 percentage points over Frontier (paired 95% interval +4.88 to +11.91). Its safety score improved by 0.0965 (+0.0484 to +0.1457). Survival rose by 1.56 points, with an interval spanning zero (−1.95 to +5.08). [Paired estimates](rush-gate-results.json)

| Level | Selected tick | Switches | Wins vs Frontier wins | Deaths vs Frontier deaths | Score change and 95% interval |
|---|---:|---:|---:|---:|---:|
| 1 | 7 | 256/256 | 5 vs 6 | 11 vs 9 | −0.010 [−0.047, +0.028] |
| 30 | 3 | 256/256 | 71 vs 27 | 38 vs 48 | +0.203 [+0.113, +0.294] |

## Regression checks

The selected switch matched Frontier on every paired panel result, including duration, direct damage, poison and the original hybrid switch log. Whip Feint is a subset of the escape panel. Deathmatch uses the unchanged Frontier policy. Its two panel draws were mutual deaths. [Escape records](league/rush-gate-escape.jsonl.gz) · [Deathmatch records](league/rush-gate-deathmatch.jsonl.gz) · [Results](rush-gate-results.json)

| Opponent or panel | Selected W / D / L | Frontier W / D / L | Always Rush W / D / L | Selected switches |
|---|---:|---:|---:|---:|
| Escape, five releases | 199 / 436 / 5 | 199 / 436 / 5 | 194 / 429 / 17 | 0/640 |
| Escape, Whip Feint | 21 / 107 / 0 | 21 / 107 / 0 | 13 / 109 / 6 | 0/128 |
| Deathmatch, five releases | 597 / 2 / 41 | 597 / 2 / 41 | — | 0/640 |

In direct duels against Frontier, the selected fighter went 9 / 110 / 9 in escape and 64 / 0 / 64 in deathmatch with zero activations. Always Rush went 11 / 111 / 6 in escape. [Direct comparisons](rush-gate-results.json)

## Does the switch still work if Red changes later decisions?

The [additional exploratory check](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8161363655) kept Red's level 1 finish and level 30 rush tactics, replacing the late food and retreat table with each of base, early and commit. The switch activated on all 384 starts. At level 30 the switch won more against each variant, though it had two extra deaths against base. At level 1 it again lost two survivals. [Red configurations](red_open.py) · [Variant records](league/rush-gate-variants.jsonl.gz) · [Results](rush-gate-results.json)

| Level | Switch W / D / L | Frontier W / D / L | Score change and 95% interval |
|---|---:|---:|---:|
| 1 | 3 / 182 / 7 | 3 / 184 / 5 | −0.008 [−0.050, +0.030] |
| 30 | 37 / 117 / 38 | 11 / 137 / 44 | +0.160 [+0.045, +0.272] |

These variants share the learned openings. A rival who imitates the same first few ticks can trigger the switch, and Blue stays with that decision for the rest of the fight. The next useful test is a level 30 opponent that shows the same opening and then changes tactics. No Fleet policy was promoted. [Runtime decision](../../../server/engine/tools/lockstep/rush-read.ts)

## What Blue learned

1. The [trainer](rush_gate.py) fits an exact match on sequences of visible distance, weapon class, overhead protection, dagger and incoming spell. It uses Red Open as the positive label during fitting. In 1,120 [opening traces](league/rush-gate-fit.jsonl.gz), it keeps sequences seen at least eight times with no examples from the other six opponents. It maximizes coverage, breaking ties in favor of earlier recognition. Three sequences qualified at tick 5 at level 1 and one at tick 3 at level 30. [Fitted model](rush-gate-model.json)
2. The [validation rule](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8161231719) compares immediate activation, a two-tick delay and Frontier. In 2,016 [validation fights](league/rush-gate-validation.jsonl.gz), waiting at level 1 traded one win for two extra survivals against Red. At level 30 immediate activation gained two wins and five survivals. Both timings matched all 576 non-Red starts apiece. [Validation decisions](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8161307176)
3. The [fighter](../../../server/engine/tools/lockstep/tactics.ts) starts as Frontier. It receives the fitted sequences and timing, without a rival label, seed or referee state. A match changes pressure, movement, protection confirmation and the [Entangle rule](../../../server/engine/tools/lockstep/freeze.ts) in the same controller. Existing cooldowns and pending spells carry over. Unknown sequences keep Frontier. The combat network and the [previously learned Entangle weights](blue-response-model.json) stay fixed.

## Reproduction

The [schedule](rush_gate.py) uses 40 training and 24 validation seeds per depth, starting at 97100000 and 97200000 respectively with an offset of 100 for level 30. The 7,168 test starts use 976100000–976100255 for Red, 978100000–978100127 for the historical panels and direct duels, and 979100000–979100063 for the additional variants. All starts were simulated separately. The [paired evaluation](response_eval.py) resamples seeds 5,000 times within depth, keeping both seats and opponents together. The [score](referee.py) is wins per start plus 0.8 times survival rate. The [scorer](hybrid_report.py) counts a win only when the fighter survives its opponent's death. Direct DPS uses 0.4 seconds per tick and excludes poison.

From this directory, verify the archived starts, refit the switch and recompute every table with Python and NumPy.

```sh
export OPENBLAS_NUM_THREADS=1
python3 rush_gate.py verify
python3 -m unittest test_rush_gate
```

For a full rerun after [local engine setup](README.md#reproduce), use Python 3.12, NumPy 2.3.5 and Bun 1.3.14. These commands write to a fresh directory.

```sh
set -e
export OPENBLAS_NUM_THREADS=1
out=$(mktemp -d)
python3 rush_gate.py train "$out" --jobs 7
python3 rush_gate.py test "$out" --jobs 7
cmp "$out/rush-gate-model.json" rush-gate-model.json
cmp "$out/rush-gate-results.json" rush-gate-results.json
```
