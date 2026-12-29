# Training Blue for consistency and survival at safety 50

**Keep the new Blue as a level 1 escape candidate. Leave Fleet unchanged.** It died nine fewer times than prior Blue in each level 1 test, while winning six fewer fights initially and four fewer on repeat. The combined escape score improvement did not repeat. Deathmatch and direct comparisons did not establish an advantage over the controls. [First escape run](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8169008305) · [Confirmation](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8169087266) · [Deathmatch](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8169053856)

[Frozen Blue](wide-model.json) · [Main results](wide-results.json) · [Nine-opponent confirmation](wide-confirm.json) · [Reactive repeat](wide-repeat.json) · [Protocol](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8168839343)

[Next experiment with separate escape policies](DEPTH.md)

## Performance against the same nine opponents

Each fighter played 1,152 starts per mode. For each level, 32 new seeds were paired across both seats and all nine opponents. The standard safety-50 score is win fraction plus 0.8 times survival fraction. A mutual knockout counts as a draw and a death. Direct damage per second excludes poison. [Fight metrics](hybrid_report.py) · [Escape](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8169008305) · [Deathmatch](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8169053856)

| Mode | Fighter | Wins | Win rate | Deaths | Survival | Score | Mean of weakest three | Direct DPS |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Escape | New Blue | 272 | 23.61% | 37 | 96.79% | 1.0104 | 0.81875 | 2.589 |
| Escape | Prior Blue | 260 | 22.57% | 53 | 95.40% | 0.9889 | 0.7786 | 2.446 |
| Escape | Frontier | 255 | 22.14% | 37 | 96.79% | 0.9957 | 0.8104 | 2.605 |
| Escape | Rush | 266 | 23.09% | 34 | 97.05% | 1.0073 | 0.8453 | 2.623 |
| Deathmatch | New Blue | 851 | 73.87% | 301 | 73.87% | 1.3297 | 0.7641 | 2.168 |
| Deathmatch | Prior Blue | 836 | 72.57% | 316 | 72.57% | 1.30625 | 0.7547 | 2.140 |
| Deathmatch | Frontier | 856 | 74.31% | 296 | 74.31% | 1.3375 | 0.8297 | 2.166 |
| Deathmatch | Rush | 856 | 74.31% | 296 | 74.31% | 1.3375 | 0.8297 | 2.166 |

The [referee](wide_referee.py) paired all fighters on each seed, kept seats and opponents together and resampled 5,000 times within each level. The three weakest opponents for each fighter were selected again in each draw. Intervals below are 95% intervals for individual comparisons. Survival differences use percentage points (pp). [Raw estimates](wide-results.json)

| Mode | Blue minus | Survival (pp) | Safety-50 score | Mean of weakest three |
|---|---|---|---|---|
| Escape | Prior Blue | +1.3889 [+0.2604, +2.5174] | +0.0215 [+0.0030, +0.0417] | +0.0401 [+0.0000, +0.0802] |
| Escape | Frontier | +0.0000 [-1.5625, +1.5625] | +0.0148 [-0.0113, +0.0410] | +0.0083 [-0.0307, +0.0578] |
| Escape | Rush | -0.2604 [-1.9965, +1.5625] | +0.0031 [-0.0281, +0.0340] | -0.0266 [-0.0714, +0.0370] |
| Deathmatch | Prior Blue | +1.3021 [-0.5208, +3.2118] | +0.0234 [-0.0094, +0.0578] | +0.0094 [-0.0422, +0.0611] |
| Deathmatch | Frontier | -0.4340 [-3.1250, +2.4306] | -0.0078 [-0.0563, +0.0437] | -0.0656 [-0.1969, +0.0656] |
| Deathmatch | Rush | -0.4340 [-3.1250, +2.4306] | -0.0078 [-0.0563, +0.0437] | -0.0656 [-0.1969, +0.0656] |

## Direct matches

New Blue played each opponent 128 times per mode, half at each level. Records show Blue's wins, draws and losses. Frontier and Rush gave identical direct records. Rush uses Frontier outside level 30 escape. In the common panel, the controls differed against Red Escape and Red Open at level 30. [Fighter definitions](wide_pool.py) · [Head-to-head records](wide-results.json)

| Opponent | Escape W / D / L | Score difference [95% interval] | Deathmatch W / D / L | Score difference [95% interval] |
|---|---|---|---|---|
| Prior Blue | 7 / 119 / 2 | +0.0703 [-0.0141, +0.1688] | 63 / 0 / 65 | -0.0281 [-0.1406, +0.0844] |
| Frontier | 1 / 122 / 5 | -0.0563 [-0.1266, +0.0000] | 67 / 0 / 61 | +0.0844 [-0.2250, +0.3937] |
| Rush | 1 / 122 / 5 | -0.0563 [-0.1266, +0.0000] | 67 / 0 / 61 | +0.0844 [-0.2250, +0.3937] |

## Consistency across opponents

Blue’s score rose against six escape opponents, tied two and fell against one. In deathmatch it improved against four, tied one and declined against four. Each entry compares 128 starts for each Blue at both levels combined. [Opponent records](wide-results.json)

| Opponent | Escape score, new / prior | Deaths, new / prior | Deathmatch score, new / prior | Deaths, new / prior |
|---|---|---|---|---|
| Red Deathmatch | 0.9234 / 0.9078 | 4 / 4 | 0.6047 / 0.6188 | 85 / 84 |
| Red Escape | 0.8047 / 0.7594 | 13 / 19 | 1.2094 / 1.2797 | 42 / 37 |
| Previous Red | 0.9313 / 0.9328 | 4 / 5 | 0.7453 / 0.7594 | 75 / 74 |
| Red Open | 0.7625 / 0.7188 | 11 / 18 | 0.9422 / 0.8859 | 61 / 65 |
| Feint | 0.8891 / 0.8875 | 2 / 1 | 1.4766 / 1.3781 | 23 / 30 |
| Field | 0.9422 / 0.8578 | 1 / 2 | 1.6594 / 1.6453 | 10 / 11 |
| Tri | 0.9437 / 0.9391 | 2 / 4 | 1.7578 / 1.5891 | 3 / 15 |
| Mixed | 1.4328 / 1.4328 | 0 / 0 | 1.7719 / 1.8000 | 2 / 0 |
| BiS | 1.4641 / 1.4641 | 0 / 0 | 1.8000 / 1.8000 | 0 / 0 |

## Did the survival gain repeat?

The [level 1 test](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8168988708) ended with 72 wins and zero deaths for new Blue versus 78 and nine for prior Blue. On the [new seeds](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8169087266), those records were 68 and one versus 72 and ten. Against Red Escape alone, level 1 deaths went from seven to zero initially and from nine to zero on repeat. At level 30 the corresponding counts went from 12 to 13 and from 11 to 18. Each comparison is prior Blue to new Blue. [Level 1](league/wide-escape1.jsonl.gz) · [Level 30](league/wide-escape30.jsonl.gz) · [Confirmation](league/wide-confirm.jsonl.gz)

The [reactive test](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8168965500) used three tactics excluded from training. Each fighter played 384 level 30 escape starts per run. The initial advantage over prior Blue reversed on [new seeds](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8169071497). Both follow-ups were chosen after viewing the first results. They stay separate from those results.

| Test | Fighter | Wins | Deaths | Survival | Score |
|---|---|---:|---:|---:|---:|
| Reactive initial | New Blue | 35 | 55 | 85.68% | 0.7766 |
| Reactive initial | Prior Blue | 34 | 61 | 84.11% | 0.7615 |
| Reactive initial | Frontier | 49 | 41 | 89.32% | 0.8422 |
| Reactive initial | Rush | 53 | 67 | 82.55% | 0.7984 |
| Reactive repeat | New Blue | 41 | 60 | 84.38% | 0.7818 |
| Reactive repeat | Prior Blue | 43 | 52 | 86.46% | 0.8036 |
| Reactive repeat | Frontier | 45 | 53 | 86.20% | 0.8068 |
| Reactive repeat | Rush | 48 | 70 | 81.77% | 0.7792 |
| Nine-opponent repeat | New Blue | 252 | 42 | 96.35% | 0.9896 |
| Nine-opponent repeat | Prior Blue | 260 | 50 | 95.66% | 0.9910 |

| New Blue minus prior Blue | Survival difference (pp) [95% interval] | Score difference [95% interval] |
|---|---|---|
| Reactive initial | +1.5625 [+0.2604, +2.8646] | +0.0151 [+0.0042, +0.0276] |
| Reactive repeat | -2.0833 [-4.1667, +0.0000] | -0.0219 [-0.0401, -0.0047] |
| Nine-opponent repeat | +0.6944 [-0.6076, +1.9965] | -0.0014 [-0.0214, +0.0189] |

## Training and selection

The [pool](wide_pool.py) includes the two frozen [Red specialists and prior Blue](SPLIT.md), previous Red, Red Open, five historical opponents, Frontier and Rush. The [search](wide_blue.py) varies the weights for choosing whip, darts, Flames or inherited play after a visible event. It retains the [existing combat controller](../../../server/engine/tools/lockstep/population.ts). Each of three generations compares six learned candidates with prior Blue and a policy that always defers. The 12 opponent labels receive equal exposure even when some use the same fallback. Every candidate shares the seeds and seats for its round. [Training rounds](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8168906440)

The [training objective](wide.py) in each mode weights standard score by 50%, the average score against the three weakest matchups by 25% and survival by 25%. The final value averages the modes and subtracts the largest survival shortfall relative to prior Blue in either mode, or zero when neither mode regresses. The independent evaluation reports the standard score and survival separately.

The second generation won [validation](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8168943724) at 0.95781 against prior Blue at 0.94798 and inherited play at 0.90749. Blue chose 630 whip and 893 darts interventions. Prior Blue chose 337 whip, 1,670 darts and 19 Flames interventions. These are decisions. Timing may prevent an attack from executing. [Model and counts](wide-model.json) · [Validation records](league/wide-validate.jsonl.gz)

## Reproduction

The [11 archives](league/) contain 23,808 starts on 992 distinct seeds. The [main experiment](wide-results.json) used 4,608 training starts, 3,840 validation starts and 11,520 evaluation starts. The [reactive repeat](wide-repeat.json) added 1,536 starts and the [escape confirmation](wide-confirm.json) added 2,304. All tests used both seats at safety 50.

After [engine setup](README.md#reproduce), run from this directory. Verify saved results without running the simulator.

```sh
export OPENBLAS_NUM_THREADS=1
python3 wide.py verify
python3 wide_confirm.py verify
```

To replay all fights and compare the records, run the following commands.

```sh
out=$(mktemp -d)
python3 wide.py train "$out"
python3 wide.py evaluate "$out"
python3 wide.py repeat "$out"
python3 wide_confirm.py run "$out"
for f in wide-model.json wide-results.json wide-repeat.json wide-confirm.json
do
    cmp "$out/$f" "$f"
done
```
