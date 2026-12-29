# Red and Blue population self-play at safety 50

**Keep Frontier and Rush in Fleet. Keep Red as a deathmatch sparring partner and Blue as a level 30 escape candidate.** Red beat Blue 76–52 in direct deathmatches, but won 46 fewer deathmatches than Frontier against the historical lineup. Blue's escape gain against that lineup repeated at level 30. Direct games did not establish a Blue advantage. [Main results](population-results.json) · [Repeat and parent results](population-parent.json) · [Experiment log](https://github.com/notdiogenes/rs-sdk/issues/235)

[Next experiment with separate Red specialists and Blue](SPLIT.md)

## Direct games on fresh seeds

Each row has 128 starts, split evenly between levels 1 and 30. Both fighters played both seats on each seed. The difference is the first fighter's score minus the second's. The [referee](population_referee.py) kept the two modes separate. [Match records](population-results.json)

| Mode | Matchup | Wins | Draws | Losses | Difference [paired 95% interval] |
|---|---|---:|---:|---:|---|
| Escape | Red vs Frontier | 2 | 105 | 21 | −0.2672 [−0.3516, −0.1688] |
| Escape | Red vs Rush | 2 | 105 | 21 | −0.2672 [−0.3516, −0.1688] |
| Escape | Blue vs Frontier | 5 | 115 | 8 | −0.0422 [−0.1269, +0.0422] |
| Escape | Blue vs Rush | 5 | 115 | 8 | −0.0422 [−0.1269, +0.0422] |
| Escape | Red vs Blue | 2 | 111 | 15 | −0.1828 [−0.2813, −0.0844] |
| Deathmatch | Red vs Frontier | 75 | 0 | 53 | +0.3094 [−0.0007, +0.6469] |
| Deathmatch | Red vs Rush | 75 | 0 | 53 | +0.3094 [−0.0007, +0.6469] |
| Deathmatch | Blue vs Frontier | 66 | 1 | 61 | +0.0703 [−0.2250, +0.3656] |
| Deathmatch | Blue vs Rush | 66 | 1 | 61 | +0.0703 [−0.2250, +0.3656] |
| Deathmatch | Red vs Blue | 76 | 0 | 52 | +0.3375 [+0.0281, +0.6469] |

Rush uses Frontier outside level 30 escape. In level 30 escape the controls returned identical direct records and Rush matched Frontier in all 320 starts against the five historical opponents. Count those comparisons once. Rush differed from Frontier in all 384 initial starts against the three reserved reactive tactics. [Control definitions](population.py) · [Control records](population-results.json) · [Control check](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8168154387)

## Same historical opponents for all four fighters

Each fighter faced feint, field, tri, mixed and bis in both seats on 32 fresh seeds per level and mode. Each row covers 640 starts. A mutual death counts as a draw and as a death. The [score](referee.py) is the win fraction plus 0.8 times the survival fraction. The paired intervals use 5,000 bootstrap resamples of whole seeds, keeping seats and opponents together and sampling within level. Intervals apply to individual comparisons. [Results by level and mode](population-results.json)

| Mode | Fighter | Wins | Deaths | Survival | Score | Difference from Frontier [95% interval] |
|---|---|---:|---:|---:|---:|---|
| Escape | Red | 198 | 42 | 93.44% | 1.0569 | −0.0384 [−0.0784, +0.0009] |
| Escape | Blue | 201 | 4 | 99.38% | 1.1091 | +0.0138 [−0.0141, +0.0409] |
| Escape | Frontier or Rush | 193 | 5 | 99.22% | 1.0953 | — |
| Deathmatch | Red | 528 | 112 | 82.50% | 1.4850 | −0.1294 [−0.1884, −0.0731] |
| Deathmatch | Blue | 590 | 50 | 92.19% | 1.6594 | +0.0450 [−0.0084, +0.1013] |
| Deathmatch | Frontier or Rush | 574 | 66 | 89.69% | 1.6144 | — |

Removing the new Red policy on the same historical starts raised its escape score from 1.0569 to 1.0931 and its deathmatch score from 1.4850 to 1.6144. All 80 replays with the neutral policy removed matched the original records after excluding the decision counters. [Parent check](population_parent.py) · [Parent results](population-parent.json)

## Two fresh level 30 escape repeats

**Blue against the historical lineup.** On the [first 320 starts](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8168129477), Blue recorded 139 wins and four deaths, compared with 124 and four for each control. Its score advantage was +0.0469 [+0.0044, +0.0900]. On the [next 320 starts](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8168231937), Blue recorded 149 wins and six deaths, compared with 131 and eight. Its advantage was +0.0613 [+0.0156, +0.1056]. Red recorded 123 wins and 30 deaths, then 124 wins and 26 deaths. Blue went 3 / 57 / 4 directly against each control on the new seeds.

**Red against the three reserved reactive tactics.** The [first run](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8168102670) and [repeat](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8168191088) each used 64 seeds and 384 starts per fighter. Red led both runs. Its advantage over Frontier narrowed and the second interval included zero. Neither run established an advantage over Rush. [Initial data](population-results.json) · [Repeat data](population-parent.json)

| Run | Red | Blue | Frontier | Rush | Red minus Frontier | Red minus Rush |
|---|---:|---:|---:|---:|---|---|
| First | 0.8453 | 0.7786 | 0.7786 | 0.7995 | +0.0667 [+0.0047, +0.1297] | +0.0458 [−0.0208, +0.1151] |
| Repeat | 0.8276 | 0.8010 | 0.8099 | 0.7745 | +0.0177 [−0.0630, +0.0958] | +0.0531 [−0.0255, +0.1323] |

## How training worked

[Red](population_red.py) had four generations of 12 candidates and [Blue](population_blue.py) had three of six. Red moved first and last. Each candidate played 20 openings in both seats each generation, five openings per mode and level combination. Seven openings used the latest opposing checkpoint, four an older opponent, four Frontier, three Rush and two an earlier teammate. Before enough checkpoints existed, the [scheduler](population.py) used Red Open and prior Blue fighters. Training and validation used 2,720 Red starts and 1,360 Blue starts. [Protocol](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8167965877)

The [learned decisions](../../../server/engine/tools/lockstep/population.ts) use 20 features from the current view and recent events. Red can inherit the normal attack, choose whip, darts or Flames, switch against protection, feint or cast Fire Wave. Blue can defer or select a single whip, darts or Flames reply after new information. The counters measure choices. Timing can prevent an attack from executing. Movement, food and prayer remain under the existing [tactics](../../../server/engine/tools/lockstep/tactics.ts).

Selection used whole-fight returns. Red started from hand-initialized tactics and evolved weights through crossover and mutation. Blue mutated selected policies. Each team checked its generation leaders and a neutral policy on 80 new openings each, both seats. The teams used separate validation schedules. [Frozen model](population-model.json) · [Selection records](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8168082837)

| Validation fighter | Wins | Deaths | Score |
|---|---:|---:|---:|
| Red Open | 53 | 49 | 0.8863 |
| Red generation 2 | 47 | 45 | 0.8688 |
| Inherited Blue | 38 | 50 | 0.7875 |
| Blue generation 3 | 50 | 39 | 0.9175 |

Red generations 3 and 4 had identical weights. Generation 2 was the strongest active Red but trailed Red Open. Blue generation 3 won Blue's validation. Both active challengers were [frozen before evaluation](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8168082837).

## Reproduce

Run from this directory after [engine setup](README.md#reproduce). The [compressed fight records](league/) cover 17,280 starts across 588 distinct seeds. The [main run](population-results.json) used 4,080 training and validation starts and 7,936 test starts. The [additional checks](population-parent.json) reused seeds for 1,744 matched parent and neutral comparisons, then used new seeds for 1,920 reactive and 1,600 historical and direct starts. The repeats did not change the selected policies.

Verify the saved records without simulating fights.

```sh
export OPENBLAS_NUM_THREADS=1
python3 population.py verify
python3 population_parent.py verify
```

Rerun locally and compare all three files.

```sh
export OPENBLAS_NUM_THREADS=1
out=$(mktemp -d)
python3 population.py train "$out" --jobs 7
python3 population.py evaluate "$out" --jobs 7
python3 population_parent.py run "$out" --jobs 7
cmp "$out/population-model.json" population-model.json
cmp "$out/population-results.json" population-results.json
cmp "$out/population-parent.json" population-parent.json
```
