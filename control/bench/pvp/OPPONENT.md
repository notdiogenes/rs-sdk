# Opponent prediction at Wilderness level 30

**Keep the current arena policy.** Four forecasts improved probability error on held-out fights. The combined challenger gained 9 survivals and lost 9 wins across 2,304 starts. Escape-enabled wins fell by 34 and deathmatch wins rose by 25. [Paired results](opponent-results.json)

## Forecasts from observed behavior

| Target | Horizon | Score | Snapshot | History |
|---|---:|---|---:|---:|
| First retreat order | 6 ticks | AP | 7.66% | 9.33% |
| Food consumed | 4 ticks | AP | 15.67% | 38.66% |
| Overhead prayer | 2 ticks | Accuracy | 87.20% | 92.13% |
| Incoming combat hitmark | 1 tick | AP | 33.67% | 76.05% |
| Special energy spent | 4 ticks | AP | 50.70% | 74.14% |

Average precision (AP) measures how well a predictor ranks future events across decision thresholds. It is not the percentage of correct predictions. Prayer accuracy counts correct choices among no overhead, melee, ranged and magic. The older two-tick prayer lookup scored 85.27% on the same frames. [Scoring](opponent.py) · [Existing forecast](../../../server/engine/tools/lockstep/forecast.ts)

The paired 95% intervals for the reduction in Brier score excluded zero for all targets except retreat. The retreat model ranked upcoming orders better but had slightly higher probability error (0.01613 versus 0.01602). Only 2,900 of 173,046 eligible windows preceded a retreat. The score describes a simulated opponent's next command, with no claim about human intent. [Per-target scores and intervals](opponent-results.json)

## Fight outcomes

Adaptive walking → forecasts enabled. Each row compares 384 starts. The number of freezes can change with the policy, so the KO column shows both counts. [Fight counts](opponent-results.json)

| Mode | Safety | Wins | Survival | KOs after freeze / freezes |
|---|---:|---:|---:|---:|
| Escape | 0 | 29.17% → 24.74% | 73.70% → 72.66% | 28 / 41 → 26 / 54 |
| Escape | 50 | 20.83% → 16.67% | 86.72% → 83.33% | 11 / 57 → 11 / 58 |
| Escape | 100 | 15.89% → 15.63% | 97.14% → 97.40% | 12 / 16 → 14 / 24 |
| Deathmatch | 0 | 61.98% → 64.32% | 61.98% → 64.32% | 33 / 38 → 34 / 40 |
| Deathmatch | 50 | 59.11% → 58.85% | 59.11% → 58.85% | 47 / 61 → 42 / 60 |
| Deathmatch | 100 | 62.24% → 66.67% | 62.24% → 66.67% | 28 / 34 → 36 / 39 |

Overall wins were 41.54% → 41.15% and survival was 73.48% → 73.87%. The paired 95% intervals for the changes were −2.95 to +2.26 percentage points for wins and −2.43 to +3.26 for survival. Positive hits landed / received went from 29,761 / 27,936 to 29,055 / 28,287. The number of KOs within 30 ticks of Entangle fell from 87 to 76. [Combat totals](opponent-results.json)

## How predictions affect combat

- **Escape.** A 15% retreat forecast can advance Entangle if the staff is equipped and visible opponent HP is at most 45. The initial 35% threshold exceeded the highest training leaf (34.71%). The retest used a lower threshold chosen from training scores. With this override disabled the challenger won 949 fights and survived 1,700. Enabling it changed 137 fight durations, lost one win and gained two survivals. [Freeze rule](../../../server/engine/tools/lockstep/freeze.ts) · [Comparison](opponent-results.json)
- **Eating.** The model observes visible HP, recent damage, the lowest visible pre-recovery HP and time since a rise. It forecasts food use within four ticks. It never receives an opponent's inventory. A forecast of at least 45% can favor a dagger special when a finisher is already legal and predicted melee protection is below 30%. This changed just four option selections. [Inputs](../../../server/engine/tools/lockstep/opponent.ts) · [Controller](../../../server/engine/tools/lockstep/tactics.ts)
- **Prayer.** New overhead probabilities feed the existing frozen tribrid Q function. Prior styles and time since switches provide context. This experiment predicts the overhead at a future tick. It does not identify whether a player deliberately anticipated a switch. [Policy inputs](../../../server/engine/tools/lockstep/forecast.ts)
- **Attack rhythm and special risk.** The model tracks the last hitmark interval, recent spells and double marks. The controller raises the existing meal threshold by 8 HP when special risk reaches 40% and next-tick hit probability reaches 30%. It favors melee protection at 60% special risk. The test recorded 738 earlier meals and 514 prayer overrides. An incoming combat mark includes zero damage and excludes poison. It measures impact timing, which can differ from attack initiation. A drop of at least 20 special-energy points labels special use. [Controller](../../../server/engine/tools/lockstep/tactics.ts) · [Labels](opponent.py) · [Counters](opponent-results.json)

## Study design and reproduction

Training used 240 seeds starting at 83100000, 2,880 fights and 484,139 ticks. The held-out panel used 192 seeds starting at 83200000, 2,304 fights and 395,068 ticks. Every seed includes both seats, both modes, and safeties 0, 50 and 100. One delay from zero through three ticks is assigned per seed. The [opponent rotation](pursuit_rl.py) includes frozen self-play, tactical opponents and scripts. Both arms face identical assignments. Paired intervals resample seeds 3,000 times. Results cover this opponent mix. [Schedule and analysis](opponent.py)

Each history tree uses 33 inputs from the current and previous visible observations of one fighter. The snapshot trees receive only the first 10 inputs. The referee records outcomes separately. Future windows cannot cross round boundaries. Retreat labels exclude deathmatches and frames from the first order onward. Other outcomes are measured over the next complete window, with prayer scored exactly two ticks ahead. [Recorder](../../../server/engine/tools/lockstep/pvp.ts) · [Input order](../../../server/engine/tools/lockstep/opponent.ts) · [Frozen trees](opponent-history.json)

Use the [local setup](README.md#reproduce) with NumPy and scikit-learn 1.8.0 for training. The saved trees run in Bun. Three [Lite comparisons](mobile_compare.py) on seeds 83200004, 83200007 and 83200050 matched all recorded observations and actions over 162, 176 and 150 frames. [Replay cases](opponent.py)

```sh
export OPENBLAS_NUM_THREADS=1
python3 control/bench/pvp/opponent.py /tmp/pvp-profile --jobs 4
cmp /tmp/pvp-profile/opponent-history.json control/bench/pvp/opponent-history.json
cmp /tmp/pvp-profile/opponent-results.json control/bench/pvp/opponent-results.json
python3 control/bench/pvp/opponent.py /tmp/pvp-profile-lite --replay
python3 -m unittest discover -s control/bench/pvp
bun test server/engine/test/pvp-duel.test.ts server/engine/test/lockstep.test.ts
```
