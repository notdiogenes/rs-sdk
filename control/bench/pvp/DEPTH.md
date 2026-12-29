# Blue escape specialists at Wilderness levels 1 and 30

**Keep Wide Blue as the level 1 research baseline. Leave Fleet unchanged.** The level 1 challenger matched Wide’s five deaths but won three fewer fights. At level 30, the challenger died five fewer times and won five fewer fights. Its score advantage in the first block reversed on repeat. [Level 1](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8169868509) · [Level 30](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8169910046)

[Frozen policies](depth-model.json) · [All results](depth-results.json) · [Test plan](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8169725087) · [Previous Wide Blue](WIDE.md) · [Earlier Split Blue](SPLIT.md)

## Safety 50 against shared opponents

Each fighter played 2,304 escape starts and 1,152 deathmatch starts against the [same nine opponents](wide_pool.py). The separate reactive test used 384 level 30 escape starts per fighter against three tactics excluded from this training run. Deathmatch tests used the escape weights for the corresponding level. Rush uses Frontier outside level 30 escape. [Test design](depth_referee.py) · [Records](depth-results.json)

| Mode | Fighter | Wins | Win rate | Deaths | Survival | Score | Direct DPS |
|---|---|---:|---:|---:|---:|---:|---:|
| Escape | Level-specific Blue | 515 | 22.35% | 71 | 96.92% | 0.9989 | 2.555 |
| Escape | Wide Blue | 523 | 22.70% | 76 | 96.70% | 1.0006 | 2.539 |
| Escape | Split Blue | 483 | 20.96% | 115 | 95.01% | 0.9697 | 2.447 |
| Escape | Frontier | 466 | 20.23% | 72 | 96.88% | 0.9773 | 2.543 |
| Escape | Rush | 486 | 21.09% | 79 | 96.57% | 0.9835 | 2.576 |
| Deathmatch | Level-specific Blue | 837 | 72.66% | 315 | 72.66% | 1.3078 | 2.168 |
| Deathmatch | Wide Blue | 834 | 72.40% | 318 | 72.40% | 1.3031 | 2.157 |
| Deathmatch | Split Blue | 826 | 71.70% | 326 | 71.70% | 1.2906 | 2.100 |
| Deathmatch | Frontier | 840 | 72.92% | 312 | 72.92% | 1.3125 | 2.162 |
| Deathmatch | Rush | 840 | 72.92% | 312 | 72.92% | 1.3125 | 2.162 |
| Reactive | Level-specific Blue | 38 | 9.90% | 41 | 89.32% | 0.8135 | 1.553 |
| Reactive | Wide Blue | 38 | 9.90% | 41 | 89.32% | 0.8135 | 1.553 |
| Reactive | Split Blue | 39 | 10.16% | 43 | 88.80% | 0.8120 | 1.550 |
| Reactive | Frontier | 41 | 10.68% | 49 | 87.24% | 0.8047 | 1.529 |
| Reactive | Rush | 51 | 13.28% | 84 | 78.12% | 0.7578 | 2.170 |

The safety-50 score is win fraction plus 0.8 times survival fraction. A mutual knockout counts as a draw and a death. Direct DPS excludes poison. The [referee](depth_referee.py) kept both seats and all opponents together for each seed and resampled seeds 5,000 times within each level and block. The 95% intervals below apply to individual comparisons. [Metrics](hybrid_report.py) · [Paired estimates](depth-results.json)

| Specialist minus | Escape | Deathmatch | Reactive escape |
|---|---|---|---|
| Wide Blue | -0.0017 [-0.0189, +0.0153] | +0.0047 [-0.0234, +0.0328] | +0.0000 [+0.0000, +0.0000] |
| Split Blue | +0.0292 [+0.0109, +0.0483] | +0.0172 [-0.0156, +0.0500] | +0.0016 [-0.0151, +0.0198] |
| Frontier | +0.0216 [+0.0021, +0.0415] | -0.0047 [-0.0563, +0.0469] | +0.0089 [-0.0495, +0.0688] |
| Rush | +0.0154 [-0.0034, +0.0346] | -0.0047 [-0.0563, +0.0469] | +0.0557 [-0.0130, +0.1255] |

## Head-to-head results

The specialists played each comparison fighter directly in both seats on 64 escape seeds and 32 deathmatch seeds per level. The entries show wins, draws and losses from the specialist’s perspective. All pooled direct score intervals include zero. [Direct records](depth-results.json) · [Deathmatch](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8169962718)

| Opponent | Escape W / D / L | Score difference [95% interval] | Deathmatch W / D / L | Score difference [95% interval] |
|---|---|---|---|---|
| Wide Blue | 8 / 234 / 14 | -0.0422 [-0.0914, +0.0141] | 64 / 0 / 64 | +0.0000 [+0.0000, +0.0000] |
| Split Blue | 13 / 230 / 13 | +0.0000 [-0.0352, +0.0352] | 65 / 0 / 63 | +0.0281 [+0.0000, +0.0844] |
| Frontier | 15 / 232 / 9 | +0.0422 [-0.0211, +0.1055] | 53 / 0 / 75 | -0.3094 [-0.6188, +0.0281] |
| Rush | 15 / 232 / 9 | +0.0422 [-0.0211, +0.1055] | 53 / 0 / 75 | -0.3094 [-0.6188, +0.0281] |

## Did the results repeat?

Entries show wins / deaths per fighter. Each escape block has 576 starts per fighter, each deathmatch block 288 and each reactive block 192. The [first and repeat blocks](depth_referee.py) used different seeds and the same [frozen weights](depth-model.json). [Block results](depth-results.json)

| Test | Block | Specialist | Wide Blue | Split Blue | Frontier | Rush | Specialist score minus Wide [95% interval] |
|---|---|---:|---:|---:|---:|---:|---|
| Escape 1 | First | 64 / 3 | 66 / 3 | 66 / 8 | 60 / 4 | 60 / 4 | -0.0035 [-0.0087, +0.0000] |
| Escape 1 | Repeat | 78 / 2 | 79 / 2 | 67 / 14 | 62 / 5 | 62 / 5 | -0.0017 [-0.0087, +0.0035] |
| Escape 30 | First | 182 / 37 | 183 / 41 | 173 / 46 | 171 / 35 | 182 / 43 | +0.0038 [-0.0531, +0.0604] |
| Escape 30 | Repeat | 191 / 29 | 195 / 30 | 177 / 47 | 173 / 28 | 182 / 27 | -0.0056 [-0.0472, +0.0326] |
| Deathmatch 1 | First | 209 / 79 | 210 / 78 | 205 / 83 | 210 / 78 | 210 / 78 | -0.0063 [-0.0625, +0.0437] |
| Deathmatch 1 | Repeat | 207 / 81 | 210 / 78 | 207 / 81 | 208 / 80 | 208 / 80 | -0.0187 [-0.0563, +0.0250] |
| Deathmatch 30 | First | 206 / 82 | 204 / 84 | 211 / 77 | 212 / 76 | 212 / 76 | +0.0125 [-0.0437, +0.0813] |
| Deathmatch 30 | Repeat | 215 / 73 | 210 / 78 | 203 / 85 | 210 / 78 | 210 / 78 | +0.0312 [-0.0312, +0.1000] |
| Reactive 30 | First | 20 / 22 | 20 / 22 | 21 / 25 | 17 / 28 | 27 / 43 | +0.0000 [+0.0000, +0.0000] |
| Reactive 30 | Repeat | 18 / 19 | 18 / 19 | 18 / 18 | 24 / 21 | 24 / 41 | +0.0000 [+0.0000, +0.0000] |

## Escape against Red

Each cell covers 128 starts against one Red at one level. Against Red Escape at level 30, deaths fell from 10 for Wide to six for the specialist in the first block, then rose from 13 to 16 in the repeat. [First block](league/depth-first-escape30.jsonl.gz) · [Repeat](league/depth-repeat-escape30.jsonl.gz) · [Opponent results](depth-results.json)

| Escape opponent | Level | Specialist wins / deaths | Wide wins / deaths | Split wins / deaths |
|---|---:|---:|---:|---:|
| Red Deathmatch | 1 | 1 / 0 | 1 / 0 | 1 / 0 |
| Red Deathmatch | 30 | 34 / 9 | 30 / 5 | 24 / 8 |
| Red Escape | 1 | 5 / 2 | 5 / 2 | 2 / 16 |
| Red Escape | 30 | 14 / 22 | 16 / 23 | 16 / 33 |
| Red Open | 1 | 2 / 1 | 2 / 1 | 4 / 2 |
| Red Open | 30 | 17 / 25 | 23 / 27 | 17 / 36 |

## Training and selection

The [trainer](depth.py) ran two independent evolutionary searches over Blue’s three attack rows. Each ran three generations of six challengers alongside Wide and Split. Each fighter faced both Red specialists, previous Red, Red Open, Feint, Field, Tri, Mixed, BiS, Frontier, Rush and Split Blue. Level 30 added three reactive opponents. Every generation used three openings per opponent with both seats. Validation used eight new openings per opponent. [Pool](wide_pool.py) · [Training records](depth-model.json)

- At level 1 the trainer first minimized deaths above Wide’s count, then maximized wins. Wide and all three generation leaders tied at eight wins and one death in 192 starts. The first distinct challenger mixed 70% Wide and 30% Split. [Validation](league/depth-L1-check.jsonl.gz)
- At level 30 the trainer combined 75% mean score with 25% mean score against the weakest three opponents, then subtracted any survival shortfall relative to Wide. The second generation’s range variant won validation with 61 wins and 23 deaths in 240 starts. Wide had 54 wins and 23 deaths. [Validation](league/depth-L30-check.jsonl.gz) · [Freeze](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8169820764)

## What changed in the fights?

Comparing the two death flags for the same seed, seat and opponent, the specialist changed five of 1,152 level 1 escape outcomes and 250 of 1,152 at level 30. On the three held-out tactics, Wide and the specialist produced identical action counts, damage, durations and outcomes on all 384 paired starts. [Level 1 first](league/depth-first-escape1.jsonl.gz) · [Repeat](league/depth-repeat-escape1.jsonl.gz) · [Level 30 first](league/depth-first-escape30.jsonl.gz) · [Repeat](league/depth-repeat-escape30.jsonl.gz) · [Reactive first](league/depth-first-reactive.jsonl.gz) · [Repeat](league/depth-repeat-reactive.jsonl.gz)

**Proposed next experiment.** Let Blue decide whether to take one more attack before exiting. Keep Wide’s weapon weights fixed and compare survival and wins against Wide on two new blocks. Blue currently defers or chooses a weapon after a visible event. Movement remains in the existing tactics. [Blue decisions](../../../server/engine/tools/lockstep/population.ts) · [Movement](../../../server/engine/tools/lockstep/tactics.ts)

## Reproduce

The 18 archives contain 3,888 training, 2,160 validation and 20,736 evaluation fights. None of the 715 seeds overlapped the 6,847 seed values in the 130 earlier league archives. [Verification](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8169986827) · [Counts and hashes](depth-results.json)

Run from this directory after [engine setup](README.md#reproduce). The first two Python commands use the archives. The remaining commands rerun the simulations. [Trainer](depth.py) · [Tests](test_depth.py)

```sh
export OPENBLAS_NUM_THREADS=1
python3 -m unittest test_depth
python3 depth.py verify
out=$(mktemp -d)
python3 depth.py train "$out" --jobs 8
python3 depth.py evaluate "$out" --jobs 9
cmp "$out/depth-model.json" depth-model.json
cmp "$out/depth-results.json" depth-results.json
```
