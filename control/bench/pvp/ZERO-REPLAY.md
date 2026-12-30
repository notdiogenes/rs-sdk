# Project Zero · Replay pruning and Red/Blue

**Advance Red and Blue to a fresh Escape qualification. Keep v12 for Deathmatch and retain the replay archive.** Both policies improved Escape score and combined win rate against the three-release panel. They matched v12 exactly in Deathmatch. Neither met the [predeclared requirement](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8228537681) for gains in both modes. No live policy changed. [Adjusted results](zero-replay/referee/family.csv) · [Referee audit](zero-replay/referee/study.json)

## Fresh-seed results

The Referee recorded 27,648 starts, 2,847,149 ticks and zero timeouts. Each opponent column contains 1,024 starts per actor across both modes. The final column is the change in combined win rate from v12, in percentage points, with simultaneous 95% intervals. Prior policies were rerun on these same seeds for comparison. [Raw starts](zero-replay/referee/starts.csv.gz) · [Paired results](zero-replay/referee/paired.csv) · [Adjusted intervals](zero-replay/referee/family.csv)

| Actor | vs v12 | vs v11 | vs v10 | Wins / 3,072 | Overall | Change vs Timed |
|---|---:|---:|---:|---:|---:|---:|
| Timed v12 | 49.61% | 56.84% | 61.52% | 1,720 | 55.99% | — |
| Red | 52.44% | 59.67% | 65.72% | 1,821 | 59.28% | +3.29 [+0.52, +6.02] |
| Blue | 54.10% | 61.33% | 62.11% | 1,818 | 59.18% | +3.19 [+1.07, +5.24] |
| Keep all | 49.90% | 56.35% | 61.72% | 1,720 | 55.99% | +0.00 [−0.85, +0.88] |
| Age prune | 50.00% | 57.23% | 61.52% | 1,728 | 56.25% | +0.26 [−0.59, +1.11] |
| Random prune | 50.00% | 57.23% | 61.62% | 1,729 | 56.28% | +0.29 [−0.91, +1.53] |
| Prior contrast | 49.22% | 56.54% | 61.82% | 1,716 | 55.86% | — |
| Prior Red | 55.18% | 55.08% | 55.66% | 1,699 | 55.31% | — |
| Prior Blue | 49.41% | 53.22% | 57.91% | 1,644 | 53.52% | — |

## Where the improvement came from

- **Escape.** Red won 888 of 1,536 fights and Blue won 885, against 787 for Timed. On the objective of win + 0.8 × survival, the adjusted differences from Timed were +0.121 [+0.023, +0.218] and +0.117 [+0.041, +0.190]. [Wins and survival](zero-replay/referee/scores.csv) · [Intervals](zero-replay/referee/family.csv)
- **Transfer.** Against v12, Blue gained 46 Escape wins and Red gained 29. Against v10, excluded from new training, Red gained 43 and Blue gained six. Weighting the two distinct Escape controllers equally gives score changes of +0.130 for Red and +0.093 for Blue. These opponent splits are descriptive. The study did not predeclare a Red versus Blue comparison. [Opponent splits](zero-replay/referee/paired.csv)
- **Deathmatch.** Both selected v12 and each matched Timed's 933 wins in 1,536 fights. The Referee compared the full matched records. Against their own previous generations the gains in Deathmatch were 6.51 and 9.64 percentage points. The adjusted Escape intervals against those parents both include zero. [Checks](zero_transfer_referee.py) · [Parent comparisons](zero-replay/referee/family.csv)

## Is pruning worthwhile?

**Keep the data at this scale.** Age pruning gained eight wins over retention and lost one to random removal. Its adjusted combined-win differences were +0.26 percentage points [−0.85, +1.33] against retention and −0.03 [−1.46, +1.37] against random removal. It failed the performance test against both controls. [Pruning comparisons](zero-replay/referee/family.csv)

| Replay policy | Examples | Fit arrays | Median fit | Escape swaps | Deathmatch swaps |
|---|---:|---:|---:|---:|---:|
| Keep all | 10,179 | 4.40 MB | 1.57 ms | 6 | 722 |
| Age prune | 6,771 | 2.93 MB | 1.11 ms | 0 | 679 |
| Random prune | 6,793 | 2.93 MB | 1.11 ms | 155 | 553 |
| Prior contrast | 3,408 | — | — | 1,346 | 1,486 |

Fit arrays count the features and targets only. Every fit additionally used the same 2.87 MB calibration array. The local benchmark timed 100 randomized repetitions of the ridge solve and threshold per variant with preloaded arrays. Age pruning saved 1.47 MB and 0.46 ms per fit. All variants used the same 10,240 new simulation starts. [Timings](zero-replay/fit-cost.json) · [Benchmark](zero_replay_cost.py) · [Swap counts](zero-replay/referee/scores.csv) · [Prior examples](zero-transfer/contrast/gate.json)

The age-pruned selector never replaced a decision in Escape. The retained selector did so six times in 1,536 fights. Before collecting more contrasts, I would compare thresholds calibrated separately by mode on the *fraction of fights* with a swap, keeping the underlying proposals unchanged. [Mode breakdown](zero-replay/referee/scores.csv)

## What changed

We [fixed the comparisons before play](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8228537681) and ran two training streams locally in parallel. They used 22,528 new starts and 2,291,613 ticks with no timeouts. Both inherited the existing action set. No new action targets, combat rules or tactical rewards were supplied. [Manifest](zero-replay/development.json) · [Training code](zero_replay.py)

### Contrastive learning

The [previous selector](ZERO-TRANSFER.md) swapped decisions in 718 of 768 fights. We kept the frozen v12 controller, Plain replica 0 proposal and single intervention limit. We sampled one decision from each 24-tick window through tick 95. For each seat and seed, four such replays shared the same unchanged baseline. Only actual exchanges entered the fit, including those with unchanged terminal score. [Archived replays](zero-transfer/contrast/probes.json.gz) · [New replays](zero-replay/probes.json.gz)

We added 5,120 starts against v12 and 2,560 each against the previous Red and Blue. All three variants use the same 53 features and ridge penalty of 32. Each uses the greater of zero and its 99.5th percentile prediction on the same fresh inputs, up from the previous 95th percentile. A fight can provide many opportunities to cross a decision-level threshold. Comparing retention to the previous selector changes both the data and the threshold. [Feature extraction](zero_transfer_contrast.py) · [Fit](zero_replay.py)

### What the pruning test removes

- [Retention](zero-replay/keep.json) includes all 512 older and 1,024 new seed groups.
- [Age pruning](zero-replay/prune.json) drops the older v12 data, retaining every new group.
- [Random pruning](zero-replay/random.json) samples 128 of 256 v12 groups per mode and level across both vintages, retaining 252 older groups. It keeps the same new Red and Blue data as age pruning.

Each group includes both seats and all five replays per seat. Random and age pruning match the number of groups per opponent, mode and level. The numbers of actual exchanges differ. The two v12 collections share the same frozen actors. This tests the value of older samples of that matchup. It leaves old opponents in the league and all network weights intact. No record was deleted from either study. [Sampling and checks](test_zero_replay.py)

### Red/Blue

Both finalists resumed from the [prior study](ZERO-TRANSFER.md). Each of two cycles evaluated the parent, six seeded variants of its positive integer settings and v12. Red faced Blue and v12, ranking by total terminal utility and then the weakest matchup. Blue faced the new Red, preceding Red, v12 and v11, ranking by the weakest matchup first and then the total. Within each mode the ranking counts each distinct opponent once, minimizes timeouts first and favors the parent on a tie. [Search](zero_replay.py) · [Mutation](zero_transfer_league.py)

Red and Blue both selected Timed v12 in Deathmatch in the second cycle. Their final Escape controllers differ from their parents and v12. No new training used Interceptor v10. [Round winners](zero-replay/development.json) · [Red](zero-replay/red.json) · [Blue](zero-replay/blue.json)

## Independent evaluation

The Referee paired nine actors with v12, v11 and v10 in both seats. Two blocks of 64 seeds per mode and level gave 512 fresh seeds and 3,072 fights per actor. The schedule used safety 50 and levels 22 and 30. v10 retained its Standard spellbook and staff. v11 and v12 used Ancients and share an Escape controller. The main panel gives every release equal weight. The Escape sensitivity gives the two distinct controllers equal weight. [Schedule](zero_replay_referee.py) · [Audit](zero-replay/referee/study.json)

The ten predeclared comparisons cover each new policy against Timed, retained replay against previous contrast, both search policies against their parents and age pruning against both alternatives. The Referee drew seeds 50,000 times within each block, mode and level, keeping opponents and seats together. Bonferroni adjustment covers 30 intervals simultaneously at 95%. These intervals describe the fixed finalists across seeds. They do not measure variability across new training runs. [Estimator](zero_transfer_referee.py) · [Tests](test_zero_replay_referee.py)

## Reproduction

From `control/bench/pvp`, verify the existing archive and repeat the local fitting benchmark.

```sh
export OPENBLAS_NUM_THREADS=1
python3 zero_replay.py
python3 zero_replay_referee.py
python3 -m unittest test_zero_replay test_zero_replay_referee test_zero_transfer test_zero_transfer_referee
python3 zero_replay_cost.py
```

For an independent run, point `$scratch` at an empty local directory. The training driver runs two streams in parallel with two workers apiece. The Referee can then score all actors from the frozen archive.

```sh
python3 zero_replay.py --run "$scratch" --jobs 2
python3 zero_replay_referee.py --models "$scratch/zero-replay" --run "$scratch/evaluation" --jobs 4
```

Next study · [Independent Escape qualification for Red and Blue](ZERO-ESCAPE.md)
