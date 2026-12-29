# Red Deathmatch, Red Escape and Blue at safety 50

**Keep both Reds as training opponents and leave Fleet unchanged.** Red Deathmatch went 88–40 directly against Frontier but won 50 fewer games against the historical lineup. Red Escape beat Rush on score in both reactive tests while paying a survival cost. Blue had the highest historical escape score and tied previous Blue for the highest historical deathmatch score. Neither Blue comparison with Frontier established a gain. [Escape](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8168614500) · [Deathmatch](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8168670359) · [Reactive repeat](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8168691512)

[Selected policies](split-model.json) · [Main results](split-results.json) · [Follow-up](split-repeat.json) · [Protocol](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8168347157)

[Next experiment training Blue for consistency and survival](WIDE.md)

## Direct matches

Each matchup has 128 starts per mode, with 32 new seeds per level and each seat played once per seed. The first fighter owns the win, draw and loss counts. The difference compares the two sides of those same fights. The [referee](split_referee.py) scores a win as one point and survival as 0.8 points. A mutual knockout counts as both a draw and a death. The 95% intervals resample paired seeds 5,000 times within each level and apply to individual comparisons. [Scoring](referee.py) · [Records](split-results.json)

| Fighter | Opponent | Escape W / D / L | Score difference [95% interval] | Deathmatch W / D / L | Score difference [95% interval] |
|---|---|---|---|---|---|
| Red Deathmatch | Frontier | 5 / 110 / 13 | -0.1125 [-0.2250, +0.0000] | 88 / 0 / 40 | +0.6750 [+0.3937, +0.9563] |
| Red Deathmatch | Rush | 5 / 110 / 13 | -0.1125 [-0.2250, +0.0000] | 88 / 0 / 40 | +0.6750 [+0.3937, +0.9563] |
| Red Escape | Frontier | 10 / 112 / 6 | +0.0563 [-0.0422, +0.1547] | 47 / 0 / 81 | -0.4781 [-0.7031, -0.2531] |
| Red Escape | Rush | 18 / 97 / 13 | +0.0703 [-0.0844, +0.2250] | 47 / 0 / 81 | -0.4781 [-0.7031, -0.2531] |
| Blue | Frontier | 7 / 116 / 5 | +0.0281 [-0.0703, +0.1266] | 59 / 0 / 69 | -0.1406 [-0.4500, +0.1688] |
| Blue | Rush | 7 / 116 / 5 | +0.0281 [-0.0703, +0.1266] | 59 / 0 / 69 | -0.1406 [-0.4500, +0.1688] |
| Red Deathmatch | Red Escape | 25 / 80 / 23 | +0.0281 [-0.1547, +0.2250] | 91 / 0 / 37 | +0.7594 [+0.4500, +1.0406] |
| Red Deathmatch | Blue | 2 / 114 / 12 | -0.1406 [-0.2391, -0.0422] | 80 / 0 / 48 | +0.4500 [+0.1688, +0.7312] |
| Red Escape | Blue | 16 / 101 / 11 | +0.0703 [-0.0844, +0.2250] | 47 / 0 / 81 | -0.4781 [-0.7594, -0.1969] |

Rush uses Frontier outside level 30 escape. In level 30 escape, Red Escape went 9 / 49 / 6 against Frontier and 17 / 34 / 13 against Rush. The other two challengers had identical records against the controls. [Escape results](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8168614500) · [Control definitions](population.py)

## Common historical opponents

All seven fighters faced feint, field, tri, mixed and bis on the same 640 starts per mode. The previous fighters are the [frozen Red and Blue from population self-play](POPULATION.md). Direct DPS excludes poison. Frontier and Rush produced the same records throughout this lineup. The [full results](split-results.json) also include incoming damage, each level and opponent, and paired differences from the previous fighters. [Metric definitions](hybrid_report.py)

| Mode | Fighter | W / D / L | Deaths | Win rate | Survival | Direct DPS | Score | Difference from Frontier [95% interval] |
|---|---|---|---:|---:|---:|---:|---:|---|
| Escape | Red Deathmatch | 170 / 438 / 32 | 32 | 26.56% | 95.00% | 2.539 | 1.0256 | -0.0400 [-0.0772, -0.0050] |
| Escape | Red Escape | 162 / 436 / 42 | 42 | 25.31% | 93.44% | 2.339 | 1.0006 | -0.0650 [-0.1081, -0.0206] |
| Escape | Blue | 190 / 438 / 12 | 12 | 29.69% | 98.12% | 2.654 | 1.0819 | +0.0163 [-0.0119, +0.0444] |
| Escape | Frontier | 174 / 461 / 5 | 5 | 27.19% | 99.22% | 2.679 | 1.0656 | — |
| Escape | Rush | 174 / 461 / 5 | 5 | 27.19% | 99.22% | 2.679 | 1.0656 | +0.0000 [+0.0000, +0.0000] |
| Escape | Previous Red | 158 / 451 / 31 | 31 | 24.69% | 95.16% | 2.524 | 1.0081 | -0.0575 [-0.0934, -0.0225] |
| Escape | Previous Blue | 188 / 441 / 11 | 11 | 29.38% | 98.28% | 2.674 | 1.0800 | +0.0144 [-0.0100, +0.0372] |
| Deathmatch | Red Deathmatch | 525 / 1 / 114 | 115 | 82.03% | 82.03% | 2.453 | 1.4766 | -0.1406 [-0.2081, -0.0675] |
| Deathmatch | Red Escape | 509 / 2 / 129 | 131 | 79.53% | 79.53% | 2.372 | 1.4316 | -0.1856 [-0.2587, -0.1097] |
| Deathmatch | Blue | 586 / 2 / 52 | 54 | 91.56% | 91.56% | 2.778 | 1.6481 | +0.0309 [-0.0225, +0.0873] |
| Deathmatch | Frontier | 575 / 2 / 63 | 65 | 89.84% | 89.84% | 2.875 | 1.6172 | — |
| Deathmatch | Rush | 575 / 2 / 63 | 65 | 89.84% | 89.84% | 2.875 | 1.6172 | +0.0000 [+0.0000, +0.0000] |
| Deathmatch | Previous Red | 528 / 0 / 112 | 112 | 82.50% | 82.50% | 2.435 | 1.4850 | -0.1322 [-0.1913, -0.0675] |
| Deathmatch | Previous Blue | 586 / 1 / 53 | 54 | 91.56% | 91.56% | 2.828 | 1.6481 | +0.0309 [-0.0225, +0.0844] |

## Level 30 escape against the reserved tactics

The [initial test](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8168549945) used 64 fresh seeds, both seats and three reactive tactics. After seeing Red Escape's initial lead, we ran a separate [repeat](split-repeat.json) on 64 more seeds without changing the models. Each fighter had 384 starts per test.

| Test | Fighter | Wins | Deaths | Survival | Score |
|---|---|---:|---:|---:|---:|
| Initial | Red Deathmatch | 78 | 86 | 77.60% | 0.8240 |
| Initial | Red Escape | 127 | 99 | 74.22% | 0.9245 |
| Initial | Blue | 49 | 62 | 83.85% | 0.7984 |
| Initial | Frontier | 48 | 50 | 86.98% | 0.8208 |
| Initial | Rush | 55 | 70 | 81.77% | 0.7974 |
| Initial | Previous Red | 75 | 93 | 75.78% | 0.8016 |
| Initial | Previous Blue | 48 | 60 | 84.38% | 0.8000 |
| Repeat | Red Escape | 121 | 108 | 71.88% | 0.8901 |
| Repeat | Frontier | 46 | 61 | 84.11% | 0.7927 |
| Repeat | Rush | 44 | 71 | 81.51% | 0.7667 |
| Repeat | Previous Red | 60 | 88 | 77.08% | 0.7729 |

| Red Escape against | Initial wins / deaths | Repeat wins / deaths |
|---|---:|---:|
| 6/darts/10/weapon | 41 / 32 | 38 / 38 |
| 9/whip/14/cast | 39 / 37 | 38 / 34 |
| 12/weave/17/prayer | 47 / 30 | 45 / 36 |

| Red Escape score minus | Initial [95% interval] | Repeat [95% interval] |
|---|---|---|
| Frontier | +0.1036 [+0.0005, +0.2078] | +0.0974 [-0.0172, +0.2203] |
| Rush | +0.1271 [+0.0307, +0.2245] | +0.1234 [+0.0078, +0.2427] |
| Previous Red | +0.1229 [+0.0135, +0.2349] | +0.1172 [-0.0021, +0.2386] |

In the repeat, Red Escape scored higher than all three comparisons. Only the interval against Rush excluded zero. Red Escape died 47 more times than Frontier and 37 more times than Rush. [Follow-up records](league/split-repeat.jsonl.gz)

## Training and selection

The [trainer](split.py) ran three rounds of Red Deathmatch, Red Escape and Blue in that order. Each Red trained exclusively in one mode with ten candidates per generation. Blue trained in both modes with eight. All used levels 1 and 30. Each candidate played 24 mirrored openings per round. Eight were against the current opponent, four against older opponents, four against Frontier, four against Rush, two against the same team and two against the opposite Red specialist. Initial slots used inherited or prior fighters when no corresponding checkpoint existed. [First screens](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8168389106) · [Completed searches](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8168457083)

[Red](split_red.py) explored weapon timing and protection in Deathmatch and emphasized distance, finishing opportunities and protection in Escape. [Blue](split_blue.py) mutated its single-attack responses to visible events. Both inherit the existing [combat controller](../../../server/engine/tools/lockstep/population.ts). The search varied only the weights for offensive choices. The controller counts preferences, which may be prevented from executing by combat timing.

The [selection rule](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8168417651) ranks new active policies by whole-fight returns, preserving each control score. Each team validated its distinct generation leaders on 72 new mirrored openings. Selection preferred policies that changed recorded fights relative to both controls. Teams had different schedules. Compare within a row. [Frozen selections](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8168501017)

| Team | Selected wins / deaths | Previous wins / deaths | Inherited wins / deaths | Validation leader |
|---|---|---|---|---|
| Red Deathmatch | 90 / 54 | 89 / 55 | 71 / 73 | Deathmatch specialist |
| Red Escape | 17 / 18 | 12 / 27 | 19 / 8 | Red Open |
| Blue | 43 / 39 | 38 / 42 | 44 / 41 | New Blue |

Red Deathmatch retained an older [third-generation Red checkpoint](population-model.json) throughout training. Red Escape selected its second generation and Blue selected its third. The first Blue candidate duplicated all previous Blue validation records. The selected Blue changed 77 of 144 terminal records and chose 394 interventions in 9,776 opportunities, compared with 244 in 9,443 for its predecessor. [Weights and counts](split-model.json) · [Validation fights](league/split-blueCheck.jsonl.gz)

## Reproduction

The [records](league/) cover 21,392 starts and 688 distinct seeds. The [main run](split-results.json) used 4,032 training starts, 1,872 validation starts and 13,952 independent test starts. The [follow-up](split-repeat.json) added 1,536 starts. The model stayed fixed across both modes. [Schedule checks](test_split.py)

Run from this directory after [engine setup](README.md#reproduce). To verify the archived selections and estimates without simulating new fights, run the first two commands. The remaining commands rerun all matches locally.

```sh
export OPENBLAS_NUM_THREADS=1
python3 split.py verify

out=$(mktemp -d)
python3 split.py train "$out" --jobs 8
python3 split.py evaluate "$out" --jobs 8
python3 split.py repeat "$out" --jobs 8
cmp "$out/split-model.json" split-model.json
cmp "$out/split-results.json" split-results.json
cmp "$out/split-repeat.json" split-repeat.json
```
