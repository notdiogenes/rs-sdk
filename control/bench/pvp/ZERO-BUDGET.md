# Project Zero · Does more self-play help against Timed v12?

See the [persistent opponent study](ZERO-POPULATION.md) for a fresh comparison with both original budgets.

**Keep the 7,680-fight Plain control for budget comparisons.** At 15,360 fights the change in combined win rate was inconclusive. At 30,720 the five models lost 287 wins against v12 on the same 2,560 starts. Escape accounted for 262 of those lost wins. No budget increase cleared the [registered requirement](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8223708031) for gains in both modes. [Adjusted comparisons](zero-budget/referee/family.csv) · [Scores](zero-budget/referee/scores.csv)

## Fresh results against v12

| Budget | Fights per model | Escape wins | Deathmatch wins | Combined wins | Win rate |
|---|---:|---:|---:|---:|---:|
| 1× | 7,680 | 484/1,280 | 524/1,280 | 1,008/2,560 | 39.38% |
| 2× | 15,360 | 429/1,280 | 529/1,280 | 958/2,560 | 37.42% |
| 4× | 30,720 | 222/1,280 | 499/1,280 | 721/2,560 | 28.16% |
| v12 mirror | — | 127/256 | 127/256 | 254/512 | 49.61% |

The local run added **115,200 training starts** over 10,950,709 ticks. The independent Referee scored **8,192 starts** over 808,235 ticks. Neither run had timeouts. All three budgets were evaluated against the same frozen v12 on the same fresh seeds. Compare the baseline within this table, since the [previous holdout](ZERO-SYSTEMS.md) used different starts. [Training](zero-budget/training.json) · [Evaluation](zero-budget/referee/study.json)

## Paired changes

Brackets are simultaneous 95% intervals across all nine comparisons. Escape score awards one point for a win and 0.8 for surviving, so it ranges from 0 to 1.8. The two win-rate columns use percentage points. The [pointwise comparisons](zero-budget/referee/paired.csv) are separate from these [adjusted intervals](zero-budget/referee/family.csv).

| Comparison | Escape score | Deathmatch win rate | Combined win rate |
|---|---:|---:|---:|
| 2× vs 1× | −0.074 [−0.162, +0.016] | +0.39 [−4.77, +5.70] | −1.95 [−5.55, +1.72] |
| 4× vs 1× | −0.369 [−0.458, −0.284] | −1.95 [−7.42, +3.44] | −11.21 [−14.92, −7.61] |
| 4× vs 2× | −0.295 [−0.390, −0.201] | −2.34 [−7.11, +2.34] | −9.26 [−12.81, −5.78] |

**The decline was concentrated in Escape.** At 4×, all five models lost Escape wins relative to 1×. The losses were 52, 80, 34, 21 and 75 in replica order. Both levels declined (−129 wins at 22 and −133 at 30), as did both seed blocks (−119 and −143). All three adjusted Deathmatch intervals include zero. [Model, level and block comparisons](zero-budget/referee/paired.csv)

**The models attacked less often in Escape.** Across 1×, 2× and 4×, Escape attacks per minute fell from 31.72 to 28.96 to 22.13. Damage per attack rose from 5.24 to 5.46 to 5.80, while damage per second fell from 2.77 to 2.63 to 2.14. Deathmatch attack rates were 31.54, 31.43 and 31.00 per minute. These observations describe performance against v12. The experiment leaves the cause of the shift unresolved. [Combat metrics](zero-budget/referee/scores.csv)

## How the budgets were compared

All five [Plain models](zero-prayer/training.json) continued along their existing training paths. The 2× snapshot is an intermediate point on the way to 4×. The budget counts self-play starts per model after the original 256 demonstrations. Training used the unchanged [continuation driver](zero_followup.py) and [Plain configuration](zero_prayer.py), with the same 24-unit network, optimizer, terminal rewards, 75% self-play, 25% archive draws, and measurement-only prayer logging. No intermediate result selected a model or altered training. [Training manifest](zero-budget/training.json) · [Trainer](zero_budget.py)

The [registered Referee comparison](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8223708031) paired both seats of every model on 256 fresh seeds in two blocks, at safety 50 in Escape and Deathmatch at levels 22 and 30. Each budget received 2,560 starts, plus 512 starts for the v12 mirror across the study. The intervals resample seeds within block and setting, keeping both seats and all five models together. They measure uncertainty over starts for these five training histories. [Referee](zero_budget_referee.py) · [Frozen weights and schedule](zero-budget/referee/study.json) · [Start records](zero-budget/referee/starts.csv.gz)

### Recorder verification

On training seed 3,903,004,712, replica 3 took 15 damage at 15 HP on tick 88. Regeneration left 1 HP visible. On tick 89 the opponent died while the fighter was in the [death delay](../../../server/content/scripts/player/scripts/death.rs2#L1-L8). The recorder had required another frame to confirm a blocked walk. The opposing KO ended the fight before that frame. [Regression test](../../../server/engine/test/pvp-duel.test.ts) · [Recorder](../../../server/engine/tools/lockstep/experiment.ts)

Only [the recorder](../../../server/engine/tools/lockstep/pvp.ts) reads the death flag for this check. A terminal blocked walk still requires lethal-hit evidence and two 1 HP observations. On the final frame it also requires an opposing KO and the fighter's active death delay. The original terminal observation still gives this fighter a win. The first 256 starts of this batch and the full continuation state matched the diagnostic replay. The restarted worker used the same seeds and counted each start once. A separate replay of all 3,072 original baseline and mirror starts with this check produced a byte-identical ledger. Only the original starts entered scoring. [Four-tick trace](zero-budget/terminal-walk.csv) · [Training records](zero-budget/extensions-3.json.gz)

## Reproduction

Use the [pilot environment](ZERO.md). From the repository root, check the archived results without running new games.

```sh
set -e
(cd server/engine && bun test test/pvp-duel.test.ts test/zero*.test.ts)
export OPENBLAS_NUM_THREADS=1
cd control/bench/pvp
python3 zero_budget.py
python3 zero_budget_referee.py
python3 -m unittest test_zero_budget test_zero_budget_referee
```

To reproduce the study from that directory, use a fresh scratch directory. Pass `--states` to the trainer to reuse the prior [Plain training run](zero_prayer.py)'s scratch directory of Plain chunks. Without it, the driver reconstructs the five parents. Reuse the same scratch directory to resume interrupted work. [Continuation and verification](zero_budget.py)

```sh
out=$(mktemp -d)
python3 zero_budget.py --run "$out" --jobs 5
python3 zero_budget_referee.py --models "$out/zero-budget" --run "$out/holdout" --jobs 5
```

The [archive](zero-budget) includes both evaluated weight sets and the five final `resume-*.json.gz` files. Each resume file contains the full 30,720-fight state for further training, including the optimizer, random-stream progress, reward baselines and 32 archived opponents. [State format](../../../server/engine/tools/lockstep/zero-train.ts#L313-L324)
