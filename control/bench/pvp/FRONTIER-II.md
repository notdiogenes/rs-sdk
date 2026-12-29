# Frontier II at safety 50

**Keep Frontier II in local testing.** It won 83 more Deathmatches than Frontier, but Reaper won 28 more than Frontier II. In Escape, Frontier II's 37 extra wins came with 37 extra deaths. [Scorecards](frontier-ii/scores.csv) · [Paired differences](frontier-ii/paired.csv) · [Opponent results](frontier-ii/opponents.csv)

## How it plays

The [composite](frontier_ii.py) selects a frozen policy once, using only the starting level and round rules. The [registered plan](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8173459750) picked the first pooled rank-1 entry in [v1 file order](benchmark-v1/scores.csv) for each setting. Each row below has 704 fresh starts. [Routes, seeds and fingerprints](frontier-ii/manifest.json)

| Rules | Level | Policy | Wins | Deaths | Frontier wins | Frontier deaths |
|---|---:|---|---:|---:|---:|---:|
| Escape | 1 | split-redDM-g1-alt1 | 94 | 34 | 61 | 2 |
| Escape | 30 | Rush | 202 | 47 | 198 | 42 |
| Deathmatch | 1 | Reaper (population-red-g2-alt1) | 546 | 158 | 488 | 216 |
| Deathmatch | 30 | Population Blue (popBlue) | 515 | 189 | 490 | 214 |

## Results against the eleven fixed slots

Both levels and both fresh blocks give 1,408 starts per fighter per mode. Escape score is win fraction plus 0.8 times survival fraction. Net DPS is direct damage dealt minus direct damage received per second, excluding poison. [Scorecards](frontier-ii/scores.csv) · [Definitions](BENCHMARK.md#reading-the-scorecard)

| Model | Escape wins | Survival | Score | Escape net DPS | Deathmatch wins | Win rate | Deathmatch net DPS |
|---|---:|---:|---:|---:|---:|---:|---:|
| Frontier II | 296 | 94.25% | 0.9642 | +0.269 | 1,061 | 75.36% | +0.650 |
| Frontier v4 | 259 | 96.88% | 0.9589 | +0.707 | 978 | 69.46% | +0.515 |
| Rush | 263 | 96.52% | 0.9589 | +0.752 | 978 | 69.46% | +0.515 |
| Depth Blue | 271 | 95.45% | 0.9561 | +0.800 | 973 | 69.11% | +0.512 |
| Wide Blue | 255 | 96.09% | 0.9499 | +0.740 | 975 | 69.25% | +0.513 |
| Reaper | 261 | 89.49% | 0.9013 | +0.185 | 1,089 | 77.34% | +0.711 |
| Original script | 0 | 0.00% | 0.0000 | -4.832 | 0 | 0.00% | -5.040 |

**Escape.** The score difference versus Frontier was −0.0105 on the first block and +0.0210 on repeat. Pooled, the difference was +0.0053 with a paired 95% interval of −0.0108 to +0.0219. Survival fell 2.63 percentage points (−3.76 to −1.56). The level 30 branch tied Frontier on score. At level 1, the three Red opponents accounted for 45 of Frontier II's 94 wins and 20 of its 34 deaths. Against those three Frontier had three wins and two deaths. [Paired estimates](frontier-ii/paired.csv) · [By opponent](frontier-ii/opponents.csv)

**Deathmatch.** Frontier II beat Frontier by 7.24 percentage points in the first block and 4.55 on repeat. Pooled, the gain was 5.89 points (+2.34 to +9.45). Reaper and Frontier II share the same level 1 policy. At level 30, Reaper won 543 of 704 compared with Population Blue's 515. The pooled difference against Reaper was −1.99 points (−4.62 to +0.57). [Paired estimates](frontier-ii/paired.csv) · [Scores by level](frontier-ii/scores.csv)

## Additional opponents

Against Red Deathmatch, Red Escape and Depth, Frontier II scored 0.9479 in Escape compared with Frontier's 0.8604. In Deathmatch it won 56 of 96, ahead of Frontier's 49 and behind Reaper's 58. Against the three reactive tactics at level 30, Frontier II recorded 7 wins and 8 deaths in 48 starts. Depth and Wide Blue each had 7 wins and 6 deaths. These checks used eight seeds per setting. They are separate from the primary field. [Scorecards](frontier-ii/scores.csv) · [Current opponents](evolving.py)

## Replication

The [seed audit](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8173459750) checked 8,474 prior seeds. For Escape 1, Escape 30, Deathmatch 1 and Deathmatch 30 in that order, add 0, 10,000, 20,000 and 30,000 to 1,346,000,000 for the fixed field or 1,347,000,000 for the additional opponents. The fixed field uses 32 consecutive seeds per setting split into two blocks of 16. The additional opponents use eight. Each seed runs both seats. [Manifest](frontier-ii/manifest.json)

Identical policy and kit fingerprints share results within a setting. The [eight archives](frontier-ii/) contain 15,792 actual fights. The [report](frontier_ii_report.py) restores all named slots, checks both seats and applies the [v1 metrics](scorecard.py). It draws 5,000 paired bootstrap samples within each level and block, keeping each seed's seats and opponents together. All reported differences subtract the control from Frontier II. The historical leaderboard and [live Arena roster](ARENA.md) are unchanged by this experiment.

From this directory, use the [local engine setup](README.md#reproduce) for new simulations. The first two commands only require the archived results and Python dependencies. The last two replay the experiment into a separate directory and compare the output. [Runner](frontier_ii.py) · [Tests](test_frontier_ii.py)

```sh
export OPENBLAS_NUM_THREADS=1
python3 frontier_ii.py verify
python3 -m unittest test_frontier_ii
out=$(mktemp -d)
python3 frontier_ii.py run "$out" --jobs 6
diff -r "$out" frontier-ii
```
