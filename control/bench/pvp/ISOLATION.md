# Isolating the level 30 forecast decisions

**Keep the current arena policy.** The safety 50 escape regression repeated on fresh seeds. The strongest leads are the new style selection and the melee protection override. Turning both off recovered 20 of the 22 lost wins on 768 fresh starts but still left 7 fewer survivals and 4 fewer post-freeze wins than adaptive walking. This combination was selected after examining the individual tests and needs independent confirmation. [Counts and paired intervals](isolation.json)

## Safety 50 with escape enabled

The [original comparison](OPPONENT.md) reproduced exactly. Adaptive walking won 80 of 384 starts and survived 333. The combined policy won 64 and survived 320. On 768 fresh starts the corresponding counts were 159 → 137 wins and 679 → 670 survivals. The paired 95% interval for the win change was −6.38 to +0.65 percentage points. [Original and fresh evidence](isolation.json)

The last column gives the original win count. Other columns use 384 fresh seeds with both seats. “Changed” counts fights in which the intervention changed at least one action versus adaptive walking, or versus all five for each removal. A dash means that comparison was not instrumented. [Comparison design](isolate.py)

| Policy | Changed | KOs / freezes | KO rate | Wins | Survival | Original wins / 384 |
|---|---:|---:|---:|---:|---:|---:|
| Adaptive | — | 40 / 114 | 35.09% | 20.70% | 88.41% | 80 |
| Style forecast | 767 | 38 / 127 | 29.92% | 19.27% | 86.07% | 71 |
| Earlier meals | 205 | 38 / 114 | 33.33% | 20.57% | 87.63% | 77 |
| Protect melee | 479 | 35 / 110 | 31.82% | 19.01% | 85.68% | 75 |
| Early Entangle | 33 | 38 / 113 | 33.63% | 20.70% | 88.28% | 81 |
| Dagger timing | 0 | 40 / 114 | 35.09% | 20.70% | 88.41% | 80 |
| All five | — | 35 / 130 | 26.92% | 17.84% | 87.24% | 64 |
| Without style forecast | 768 | 31 / 112 | 27.68% | 18.49% | 86.72% | 77 |
| Without earlier meals | 223 | 33 / 130 | 25.38% | 18.36% | 87.24% | 59 |
| Without protect melee | 500 | 41 / 128 | 32.03% | 18.10% | 85.55% | 81 |
| Without early entangle | 35 | 33 / 126 | 26.19% | 18.49% | 87.37% | 66 |
| Without dagger timing | 0 | 35 / 130 | 26.92% | 17.84% | 87.24% | 64 |
| Style + protection only | — | 30 / 126 | 23.81% | 18.62% | 87.37% | 61 |
| Both disabled | — | 36 / 113 | 31.86% | 20.44% | 87.50% | 80 |

- The protection override alone cost 13 wins and 21 survivals on fresh starts. Its survival change was −2.73 percentage points (paired 95% interval −5.08 to −0.39). Removing it from the combined policy restored 17 wins on the original panel but only 2 on fresh starts. [Paired results](isolation.json)
- The style forecast alone cost 11 wins and 18 survivals on fresh starts. Together the two decisions cost 16 wins. Their effects depend on which other actions are enabled. The exploratory recovery from disabling both was +2.60 percentage points (−0.91 to +6.12). [Paired results](isolation.json)
- Dagger timing never changed an action in either safety 50 escape panel. Its value when it actually triggers remains unresolved. [Action comparisons](isolation.json)

## All six settings

| Mode | Safety | Policy | Changed | KOs / freezes | KO rate | Wins | Survival |
|---|---:|---|---:|---:|---:|---:|---:|
| Escape | 0 | Adaptive | — | 17 / 26 | 65.38% | 31.67% | 70.42% |
| Escape | 0 | Style forecast | 240 | 14 / 19 | 73.68% | 34.17% | 74.58% |
| Escape | 0 | Earlier meals | 78 | 17 / 25 | 68.00% | 33.75% | 74.58% |
| Escape | 0 | Protect melee | 185 | 13 / 23 | 56.52% | 28.33% | 72.50% |
| Escape | 0 | Early Entangle | 38 | 16 / 30 | 53.33% | 30.42% | 69.58% |
| Escape | 0 | Dagger timing | 0 | 17 / 26 | 65.38% | 31.67% | 70.42% |
| Escape | 0 | All five | — | 16 / 28 | 57.14% | 35.42% | 77.50% |
| Escape | 50 | Adaptive | — | 40 / 114 | 35.09% | 20.70% | 88.41% |
| Escape | 50 | Style forecast | 767 | 38 / 127 | 29.92% | 19.27% | 86.07% |
| Escape | 50 | Earlier meals | 205 | 38 / 114 | 33.33% | 20.57% | 87.63% |
| Escape | 50 | Protect melee | 479 | 35 / 110 | 31.82% | 19.01% | 85.68% |
| Escape | 50 | Early Entangle | 33 | 38 / 113 | 33.63% | 20.70% | 88.28% |
| Escape | 50 | Dagger timing | 0 | 40 / 114 | 35.09% | 20.70% | 88.41% |
| Escape | 50 | All five | — | 35 / 130 | 26.92% | 17.84% | 87.24% |
| Escape | 100 | Adaptive | — | 3 / 8 | 37.50% | 16.67% | 97.08% |
| Escape | 100 | Style forecast | 238 | 9 / 12 | 75.00% | 17.08% | 96.67% |
| Escape | 100 | Earlier meals | 73 | 4 / 8 | 50.00% | 16.67% | 95.83% |
| Escape | 100 | Protect melee | 173 | 4 / 9 | 44.44% | 12.50% | 97.92% |
| Escape | 100 | Early Entangle | 53 | 9 / 21 | 42.86% | 17.50% | 97.08% |
| Escape | 100 | Dagger timing | 0 | 3 / 8 | 37.50% | 16.67% | 97.08% |
| Escape | 100 | All five | — | 8 / 16 | 50.00% | 16.25% | 97.50% |
| Deathmatch | 0 | Adaptive | — | 10 / 16 | 62.50% | 62.08% | 62.08% |
| Deathmatch | 0 | Style forecast | 240 | 16 / 18 | 88.89% | 62.08% | 62.08% |
| Deathmatch | 0 | Earlier meals | 83 | 11 / 15 | 73.33% | 63.33% | 63.33% |
| Deathmatch | 0 | Protect melee | 183 | 17 / 22 | 77.27% | 60.42% | 60.42% |
| Deathmatch | 0 | Early Entangle | 0 | 10 / 16 | 62.50% | 62.08% | 62.08% |
| Deathmatch | 0 | Dagger timing | 0 | 10 / 16 | 62.50% | 62.08% | 62.08% |
| Deathmatch | 0 | All five | — | 19 / 24 | 79.17% | 63.75% | 63.75% |
| Deathmatch | 50 | Adaptive | — | 23 / 32 | 71.88% | 55.83% | 55.83% |
| Deathmatch | 50 | Style forecast | 240 | 28 / 37 | 75.68% | 59.17% | 59.17% |
| Deathmatch | 50 | Earlier meals | 63 | 27 / 36 | 75.00% | 55.00% | 55.00% |
| Deathmatch | 50 | Protect melee | 169 | 26 / 35 | 74.29% | 52.08% | 52.08% |
| Deathmatch | 50 | Early Entangle | 0 | 23 / 32 | 71.88% | 55.83% | 55.83% |
| Deathmatch | 50 | Dagger timing | 0 | 23 / 32 | 71.88% | 55.83% | 55.83% |
| Deathmatch | 50 | All five | — | 26 / 33 | 78.79% | 62.92% | 62.92% |
| Deathmatch | 100 | Adaptive | — | 18 / 21 | 85.71% | 61.67% | 61.67% |
| Deathmatch | 100 | Style forecast | 240 | 25 / 34 | 73.53% | 63.75% | 63.75% |
| Deathmatch | 100 | Earlier meals | 77 | 16 / 19 | 84.21% | 62.08% | 62.08% |
| Deathmatch | 100 | Protect melee | 177 | 16 / 23 | 69.57% | 62.50% | 62.50% |
| Deathmatch | 100 | Early Entangle | 0 | 18 / 21 | 85.71% | 61.67% | 61.67% |
| Deathmatch | 100 | Dagger timing | 0 | 18 / 21 | 85.71% | 61.67% | 61.67% |
| Deathmatch | 100 | All five | — | 29 / 32 | 90.63% | 65.83% | 65.83% |

The safety 50 escape rows use 768 starts. Each other group uses 240 starts. For an equal-weight comparison the [history graph](HISTORY.md) uses the first 120 fresh seeds in all six groups. Across those 1,440 fights, the full challenger won 630 versus 604 for adaptive walking and survived 1,096 versus 1,053. Its paired intervals include zero for wins and survival. Protection alone won 563 (−2.85 points, interval −5.49 to −0.35). These intervals are exploratory and unadjusted for multiple comparisons. [Balanced panel](isolation.json)

## What changed

The five switches isolate decisions. Each retains all forecasts needed for that decision, including shared inputs. The frozen adaptive policy and the opponent schedule stay fixed. [Controller](../../../server/engine/tools/lockstep/tactics.ts)

| Intervention | Decision enabled |
|---|---|
| Style forecast | Feed the predicted opponent overhead into the tribrid style selector |
| Earlier meals | Raise the eating threshold under simultaneous special and incoming hit risk |
| Protect melee | Override the normal protection choice on high special risk |
| Early Entangle | Advance a freeze on predicted retreat in escape-enabled fights |
| Dagger timing | Select a legal dagger finisher on predicted eating and low melee protection |

KO conversion is wins following confirmed Entangle divided by confirmed impacts. A different action can change who gets frozen, so the conditional rates can reflect different opponents and opportunities. Win and survival rates use every start. The [counts](isolation.json) also include conversion within 30 ticks, draws and hit totals. [Scoring](walk_rl.py)

## Reproduction

The original safety 50 replay starts at seed 83200000. New seeds start at 84100000 and end at 84100383 for the expanded panel, or 84100119 for the common panel. Paired intervals use 5,000 bootstrap resamples of seeds with both seats together. The full and adaptive runs each compare independent controllers on identical visible states up to their first different action. Each divergence runs again from the seed and must reproduce the first differing tick in reverse. We also reran 83 unchanged paths and checked their counts. [Harness](isolate.py) · [Recorder](../../../server/engine/tools/lockstep/pvp.ts)

On seed 84100006 two hitmarks exhausted the remaining three HP while regeneration still displayed one. The [recorder](../../../server/engine/tools/lockstep/experiment.ts) accepts a blocked prayer in that sequence only if the next frame confirms death. Three separate [Lite replays](mobile_compare.py) checked isolated style selection, protection and eating on seeds 84100001, 84100011 and 84100004. Observations and decisions matched across 150, 154 and 125 frames. [Replay cases](isolate.py)

Use the [local benchmark setup](README.md#reproduce) with NumPy.

```sh
export OPENBLAS_NUM_THREADS=1
python3 control/bench/pvp/isolate.py /tmp/rs-isolate --jobs 4
cmp /tmp/rs-isolate/isolation.json control/bench/pvp/isolation.json
python3 control/bench/pvp/isolate.py /tmp/rs-isolate-lite --replay
python3 -m unittest discover -s control/bench/pvp
bun test server/engine/test/pvp-duel.test.ts server/engine/test/lockstep.test.ts
```
