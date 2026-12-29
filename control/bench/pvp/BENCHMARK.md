# Permanent PvP leaderboard · v1

[Interactive leaderboard](benchmark-v1/leaderboard.html) · [Scorecard CSV](benchmark-v1/scores.csv) · [History and aliases](benchmark-v1/history.csv) · [Opponent CSV, gzip](benchmark-v1/opponents.csv.gz) · [Paired differences, gzip](benchmark-v1/comparisons.csv.gz)

Download the HTML and open it in a current browser. It works offline. Choose a mode, level and seed block. Select a fighter to see its comparison with the preceding checkpoint, the reference leader, the original script and Frontier. Click a column to sort. Search and family filters leave the ranks unchanged. [Dashboard](leaderboard.html) · [Report generator](scorecard.py)

## Results at safety 50

**Escape.** Rush and 11 other entries shared the top pooled score of 0.9790 with 71 wins and 10 deaths in 352 starts. Their recorded outcomes, durations and damage matched throughout the fixed field. Response Trial led the reference block and Blue 2 led confirmation. [Scores](benchmark-v1/scores.csv) · [Tie check](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8172068201)

**Deathmatch.** Population Red g2-alt1 won 278 of 352 starts (78.98%). It led on reference, while two Wide Blue checkpoints led confirmation. Depth Blue won 274 (77.84%). The paired difference for Depth against the leader was −1.14 percentage points, with a 95% interval from −9.38 to +7.39. [Scores](benchmark-v1/scores.csv) · [Paired estimates](benchmark-v1/comparisons.csv.gz)

**Latest versus previous.** Depth Blue gained 3.98 percentage points in Deathmatch win rate against the same field as Wide Blue (95% interval −0.28 to +8.24). Its Escape score changed by −0.0074 (−0.0244 to +0.0074). In Escape it had higher net DPS than Rush (+0.783 versus +0.764) but won 13 fewer fights and died four more times. Use DPS to investigate how a fighter performs. Keep the mode objectives for ranking and repeat the close comparisons on fresh seeds before promoting a model. [Paired estimates](benchmark-v1/comparisons.csv.gz) · [Scorecards](benchmark-v1/scores.csv)

### Selected results across both levels

Each mode has 352 starts per entry. Scores, ranks and net DPS below pool the reference and confirmation blocks. [All 175 entries](benchmark-v1/scores.csv) · [Model names](benchmark-v1/history.csv)

| Model | Escape rank | Wins | Survival | Score | Net DPS | Deathmatch rank | Wins | Win rate | Net DPS |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Original script | 100 | 0 | 0.00% | 0.0000 | -4.692 | 78 | 0 | 0.00% | -5.336 |
| Frontier | 11 | 63 | 96.59% | 0.9517 | +0.754 | 23 | 237 | 67.33% | +0.485 |
| Rush | 1 | 71 | 97.16% | 0.9790 | +0.764 | 23 | 237 | 67.33% | +0.485 |
| Population Red g2-alt1 | 37 | 63 | 91.48% | 0.9108 | +0.116 | 1 | 278 | 78.98% | +0.731 |
| Red Deathmatch | 33 | 68 | 90.91% | 0.9205 | +0.119 | 24 | 236 | 67.05% | +0.425 |
| Red Escape | 48 | 59 | 88.07% | 0.8722 | +0.146 | 35 | 191 | 54.26% | +0.219 |
| Population Blue | 25 | 61 | 95.17% | 0.9347 | +0.700 | 5 | 273 | 77.56% | +0.600 |
| Split Blue | 35 | 56 | 94.89% | 0.9182 | +0.635 | 14 | 259 | 73.58% | +0.554 |
| Wide Blue | 18 | 63 | 95.17% | 0.9403 | +0.751 | 13 | 260 | 73.86% | +0.542 |
| Depth Blue | 27 | 58 | 96.02% | 0.9330 | +0.783 | 4 | 274 | 77.84% | +0.616 |

## The fixed benchmark

The [v1 manifest](benchmark-v1/manifest.json) pins the ordered roster, four sets of fighter fingerprints, eleven opponent slots, safety 50 and seed schedule. [Frozen snapshots](benchmark-v1/) contain the actual gear, weights and mode-specific decisions. The [runner](permanent.py) checks the manifest and every actor snapshot. Create a new version to change the field. The historical runs used [70edfcc0](https://github.com/notdiogenes/rs-sdk/commit/70edfcc039f4d7ca657bf3c0a61bc7b386593599) with [damage recording and the original eating policy adapter](../../../server/engine/tools/lockstep/pvp.ts), Bun 1.3.14 and the same simulator for all entrants. A sample of 228 fights replayed on [1dbb182d](https://github.com/notdiogenes/rs-sdk/commit/1dbb182de8b5083f9b6b8bc8c0d4cd7a9f3f4a5a) with the benchmark patch matched every recorded field. [Replay check](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8172354270)

Each entry plays Mixed, BiS, Tri, Field, Feint, Frontier, Rush, Red Open, Red Deathmatch, Red Escape and Wide Blue, including mirrors. Slots have equal weight. Rush inherits Frontier outside level 30 escape. The 11 slots contain 10, 11, 9 and 9 distinct opponents respectively in Escape 1, Escape 30, Deathmatch 1 and Deathmatch 30. [Opponent definitions](permanent_pool.py) · [Snapshot identities](benchmark-v1/manifest.json)

The four cells use offsets of 0, 10,000, 20,000 and 30,000 from 1,205,000,000. Each block uses four consecutive seeds, with confirmation starting 1,000 higher. Play each opening in both seats. The 32 seeds were checked against prior league archives. Reserve the reference seeds for evaluation. The published confirmation set is now historical. Choose a new range for future comparisons. [Seed audit](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8171095687)

The roster has 175 names and 132 distinct gear and policy combinations across all four cells. Each model has 88 starts per block and level, 352 per mode. The 123,200 scored starts include shared results. The archives hold 80,608 rows after sharing identical candidates. 72,960 engine fights contributed to these rows, with identical opponent slots shared after the first group. Training, compatibility checks and the separate evolving panel are excluded. [Archives](benchmark-v1/) · [Checksums](benchmark-v1/checksums.json)

Each archived row stores the candidate fingerprint, seed, opponent slot, candidate seat, ticks, outcome, two death flags, direct damage dealt and received, poison dealt and received, then an indicator for a confirmed Entangle. The candidate comes first for paired fields. [Capture and validation](permanent.py)

## Reading the scorecard

[Calculations](scorecard.py) · [Historical metrics](hybrid_report.py) · [KO convention](MATCHED.md)

| Measure | Definition |
|---|---|
| Escape rank | Win fraction + 0.8 × survival fraction. A surviving win scores 1.8, a surviving draw or exit 0.8 and a death 0. |
| Deathmatch rank | Wins divided by starts. A mutual knockout counts as a draw and a death. |
| DPS out / in / net | Direct damage dealt, received, or their difference, divided by total ticks × 0.4 seconds. Longer fights contribute more seconds. Poison is separate. |
| Damage ratio | Total direct damage dealt divided by total direct damage received. |
| KO conversion | Percentage of fights with a confirmed Entangle that end in a surviving win. Opportunity counts vary by fighter. A blank rate has no denominator. |
| Weakest three | Mean safety score for the three lowest-scoring opponent slots for that fighter in the selected block, level and mode. |
| Differences | Ties share a dense rank. Rate differences use percentage points. The paired file lists all four controls for each entry. |

The 95% intervals resample whole paired seeds 5,000 times within level and block. Both seats and all opponents travel together. The scorecard gives intervals for the ranking metric and paired intervals for wins, survival, score and net DPS. The first reference leader in catalogue order remains the comparison for that level and mode on confirmation. Pooled ranks include both blocks. Intervals cover individual comparisons and have no adjustment for the number of models searched. With four independent seeds per level and block, treat rankings as descriptive. Require a larger independent repeat before promotion. [Sampling and comparisons](scorecard.py)

## Historical coverage

The [catalogue](permanent_pool.py) covers the original script and eating learner, mobile and loadout releases, tick archives, tribrid and field fighters, movement, freeze, prediction, style and hybrid experiments, co-op replies and safety-50 population checkpoints. It includes saved generation leaders, alternates, final selections and named historical controls. The unit is a recoverable safety-50 policy or controller variant. Transient unselected training mutations, outcome-only tables and policies exclusive to other safety levels are outside this ranking. The [comparison map](benchmark_history.py) groups related checkpoints in development order. A previous entry is a comparison within that branch. Alternates compare with their generation leader. Shared configurations are identified in [history.csv](benchmark-v1/history.csv).

- The original [meal policies](../../../server/engine/tools/lockstep/duel.ts) retain their decisions in mobile fights. Their opponents can move. These results describe the new fixture. Low and BiS use their native kits. Random-loadout policies always wear the Mixed kit to fix gear variance. Fighters retain their equipment differences, so ranks measure the combination of gear and decisions. [Equipment](loadouts.py)
- The [recovery script](permanent_recover.py) uses the original training seeds. For v1 the runs used [8e041f07](https://github.com/notdiogenes/rs-sdk/commit/8e041f07a3695e8633d55a438fa78fc39b4d8f9d). The current engine diverged during Q recovery. The historical revision matched all four tick counts and the final Q and sequence weights. Earlier mobile and loadout selections matched published policies. The two tribrid leaders precede the selection gate. [Recovered policies](recovered/) · [Verification](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8171332286)
- Trial-only deep escape replies use Frontier in other cells. Their Red counters use Red Open there. The two Depth tracks are paired by generation and use the matching level in both modes. Individual movement and attack policies without a native four-cell router use the requested depth, deathmatch retreat settings and their historical parent. [Assembly](permanent_pool.py) · [Round rules](arena.py)
- The separate [current panel](evolving.py) measures recent fighters against both Red specialists and Depth Blue. Level 30 escape adds three reactive tactics. After seeing the fixed-panel tie, we included all tied names and the two block leaders in that cell. The exploratory results stay outside v1 ranks. [Current matchups](current-v1/current.csv)

The separate panel contains 2,688 starts. Eight Deathmatch starts hit the 3,000-tick limit in Red Escape mirrors, two at level 1 and six at level 30. Both players were alive at the limit. The CSV labels these as timeouts, with no win or death. The [recorder](../../../server/engine/tools/lockstep/pvp.ts) requires an explicit opt-in. Historical Deathmatch requires a knockout. [Current records](current-v1/current.csv) · [Validation](permanent.py)

The three reactive opponents separated the 12 names tied in pooled Escape. In 48 level 30 starts per fighter, Once had 7 wins and 8 deaths (0.8125), Rush 4 wins and 6 deaths (0.7833), and Intervene 5 wins and 8 deaths (0.7708). Frontier had 5 wins and 4 deaths (0.8375). The test used eight independent seeds in this setting. [Matchup totals](current-v1/current.csv) · [Test scope and replay check](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8172354270)

## Reproduce and extend

From this directory with Python 3.11+ and NumPy, verify the saved scores and run the tests. The archived replay needs no live account. [Commands](benchmark_v1.py) · [Tests](test_permanent.py)

```sh
export OPENBLAS_NUM_THREADS=1
python3 benchmark_v1.py verify
python3 evolving.py current-v1 --verify
python3 -m unittest test_permanent
```

After [local engine setup](README.md#reproduce), run the historical simulations or regenerate the separate current panel. Use the same output directory to resume interrupted work. The runner validates complete files, and keeps the case hashes as filenames. Use a new directory when changing engines.

```sh
out=$(mktemp -d)
python3 benchmark_v1.py run "$out" --jobs 6
cmp "$out/scores.csv" benchmark-v1/scores.csv
python3 evolving.py "$out/current" --jobs 6
```

For a new entrant, supply a JSON object keyed by escape1, escape30, deathmatch1 and deathmatch30. Each value is a pair containing the kit and the policy, with any network embedded. This example exports the frozen Depth fighter to demonstrate the input. Replace its four entries with the next generation to test it. [Entrant format](permanent.py)

```sh
python3 - <<'PY' > candidate.json
import json, permanent
plans = {}
for cell in permanent.CELLS:
    actors, ids = permanent.frozen(cell)
    plans[cell] = actors[ids['depth']]
print(json.dumps(plans))
PY
python3 benchmark_v1.py challenge "$(mktemp -d)" --plans candidate.json --previous depth --fresh 1305000000 --jobs 6
```

Choose an unused confirmation base above 1,205,040,000. Reserve the four ranges at offsets 1,000, 11,000, 21,000 and 31,000. The command retains v1 reference seeds, reruns both seats for the challenger and selected incumbents, and writes score, opponent and paired comparison CSVs. The comparison includes the previous model, all v1 reference leaders, the original script and the eleven field entries. Challenge ranks cover this subset. Record each new range with its results. [Runner](benchmark_v1.py)
