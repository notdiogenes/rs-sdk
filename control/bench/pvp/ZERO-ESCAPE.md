# Independent Escape qualification · Red and Blue

**Blue is the new qualified Escape benchmark. Keep Timed v12 for Deathmatch.** Both candidates passed the Arena comparisons. Only Blue also cleared the historical requirements at both levels. Blue won the direct duel, but neither adjusted panel comparison separated Red from Blue. The [predeclared rule](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8229270843) therefore leaves the overall lead unresolved. This was a local qualification. Fleet Desk and the released roster are unchanged. [Combined decision](zero-escape/qualification.json)

## Fresh-seed results

The Referee checked 27,200 fights on 1,376 fresh seeds across 2,777,696 ticks with zero timeouts. There were 18,432 release matches, 2,048 direct Red–Blue duels and 6,720 historical starts. [Arena decision](zero-escape/arena/qualification.json) · [Historical decision](zero-escape/history/qualification.json)

Each opponent column covers 2,048 Escape fights per policy. Panel wins exclude the direct Red–Blue duels. Score is the average of win + 0.8 × survival. [All metrics](zero-escape/arena/scores.csv) · [Paired changes](zero-escape/arena/paired.csv) · [Fight records](zero-escape/arena/starts.csv.gz)

| Policy | vs v12 | vs v11 | vs v10 | Wins / 6,144 | Win rate | Score |
|---|---:|---:|---:|---:|---:|---:|
| Timed v12 | 1,017 | 1,017 | 1,214 | 3,248 | 52.86% | 0.9533 |
| Red | 1,108 | 1,108 | 1,225 | 3,441 | 56.01% | 1.0119 |
| Blue | 1,123 | 1,123 | 1,221 | 3,467 | 56.43% | 1.0190 |

**Head-to-head.** Blue won 1,095 of 2,048 (53.47%) and Red won 934 (45.61%). There were 15 mutual knockouts and four draws. Blue's advantage was 7.86 percentage points, with a simultaneous 95% interval of +1.95 to +13.62. [Duel counts](zero-escape/arena/qualification.json) · [Adjusted intervals](zero-escape/arena/family.csv)

To qualify, a candidate needed a majority against every release, positive adjusted lower bounds over Timed under both panel weightings, all historical requirements and zero timeouts. The table gives score differences with simultaneous 95% intervals. [Decision rules](zero_escape.py) · [All seven comparisons](zero-escape/arena/family.csv)

| Comparison | Equal release weights | Equal distinct-controller weights |
|---|---:|---:|
| Red − Timed | +0.0586 [+0.0155, +0.1013] | +0.0470 [+0.0022, +0.0912] |
| Blue − Timed | +0.0657 [+0.0312, +0.1004] | +0.0508 [+0.0245, +0.0773] |
| Red − Blue | −0.0071 [−0.0617, +0.0477] | −0.0039 [−0.0549, +0.0478] |

## Historical requirements

We used the [v12 release conditions](TIMED-V12.md#historical-gates) separately at both levels. Field DPS must exceed 3.5568006182380216. Field score must be at least the v9 result minus 0.02. Each candidate also needs a direct majority over v9, fewer southbound crossings than v9 and no timeouts. [Historical decision](zero-escape/history/qualification.json) · [Independent audit](zero-escape/arena/history-audit.json)

| Level | Policy | Field DPS | Field score | Required score | Wins vs v9 / 256 | Runner crossings / 288 |
|---|---|---:|---:|---:|---:|---:|
| 30 | v9 | 4.05701 | 1.75937 | — | 127 | 120 |
| 30 | Red | 3.86247 | 1.68993 | 1.73937 | 235 | 0 |
| 30 | Blue | 4.63426 | 1.76840 | 1.73937 | 233 | 0 |
| 22 | v9 | 3.92847 | 1.74583 | — | 128 | 193 |
| 22 | Red | 3.87180 | 1.68056 | 1.72583 | 235 | 10 |
| 22 | Blue | 4.58238 | 1.76146 | 1.72583 | 235 | 12 |

Red beat v9 directly 235 times out of 256 at each level, yet its score fell below v9's on eight of nine field matchups when pooling levels. Across 1,152 field starts, Red won 1,075, v9 won 1,119 and Blue won 1,126. Only Blue passed every historical condition. [Red results](zero-escape/history/red/scores.csv) · [Blue results](zero-escape/history/blue/scores.csv)

The historical tables retain the v12 reader's column names. The arm named `timed` means the candidate named by its directory. Each pair of files contains identical v9 rows so either comparison can be replayed independently. The 6,720-start total counts the shared v9 controls once. [Historical reader](zero_escape_history.py) · [Referee verification](zero_escape_referee.py)

## Protocol and reproduction

We [published the decision rule before play](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8229270843). All runs were local, with no training or candidate selection. The [frozen finalists](ZERO-REPLAY.md) faced the same openings and opponents in both seats at safety 50. The Referee checked both Deathmatch policies against Timed v12 by digest. Only Escape was played. [Schedule and identities](zero_escape_referee.py) · [Checks](test_zero_escape_referee.py)

The Arena used two blocks of 256 seeds per level. Each seed supplied 18 release matches and two direct Red–Blue matches. Both seats and all opponents stayed together across 50,000 bootstrap draws within level and block. Seven simultaneous intervals use a 95% familywise Bonferroni correction. The main comparison gives v12, v11 and v10 equal weight. The second comparison counts the identical v12 and v11 Escape controller once. Direct wins exclude mutual KOs for both sides. [Arena audit](zero-escape/arena/qualification.json) · [Adjusted intervals](zero-escape/arena/family.csv)

From `control/bench/pvp`, verify the archived records and tests.

```sh
export OPENBLAS_NUM_THREADS=1
python3 zero_escape.py
python3 -m unittest test_zero_escape test_zero_escape_history test_zero_escape_referee
```

To rerun the same qualification with a fresh local engine, choose an empty scratch directory. These commands keep the published archive intact.

```sh
python3 zero_escape_history.py --run "$scratch/legacy" --output "$scratch/results/history" --jobs 4
python3 zero_escape_referee.py --run "$scratch/arena-run" --output "$scratch/results" --audit-history --jobs 4
python3 zero_escape.py --output "$scratch/results" --write
```
