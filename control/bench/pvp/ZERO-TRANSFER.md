# Project Zero · Transfer across three PvP releases

**Keep Timed v12.** Red posted the most wins against v12, but finished behind it across all three opponents. The single-swap selector picked up six wins across the panel. Neither learned intervention improved on ordinary continuation in combined wins. All 18 adjusted intervals include zero. No candidate passed the [predeclared two-mode test](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8227707247). [Adjusted results](zero-transfer/referee/family.csv)

## Fresh-seed results

The Referee recorded **18,432 fights** on 128 seeds, with 1,894,210 ticks and no timeouts. Development used 44,832 starts and 4,380,134 ticks with no timeouts. The 640 replayed calibration fights came from earlier training and are excluded from those totals. [Referee audit](zero-transfer/referee/study.json) · [Development](zero-transfer/development.json)

The first four rows have 256 fights per opponent. The last four pool five fixed learners, giving 1,280 per opponent. Percentages count wins in both modes. Opponent splits are descriptive. [Raw starts](zero-transfer/referee/starts.csv.gz) · [Mode and replica breakdown](zero-transfer/referee/scores.csv)

| Actor | vs v12 Timed | vs v11 Frozen Range | vs v10 Interceptor | Panel wins | Win rate |
|---|---:|---:|---:|---:|---:|
| Timed v12 | 125 (48.83%) | 150 (58.59%) | 165 (64.45%) | 440/768 | 57.29% |
| Contrast | 129 (50.39%) | 153 (59.77%) | 164 (64.06%) | 446/768 | 58.07% |
| Red | 140 (54.69%) | 136 (53.12%) | 155 (60.55%) | 431/768 | 56.12% |
| Blue | 129 (50.39%) | 139 (54.30%) | 157 (61.33%) | 425/768 | 55.34% |
| Plain 7,680 | 482 (37.66%) | 471 (36.80%) | 646 (50.47%) | 1,599/3,840 | 41.64% |
| Ordinary 9,984 | 509 (39.77%) | 461 (36.02%) | 736 (57.50%) | 1,706/3,840 | 44.43% |
| Subgoals 9,984 | 512 (40.00%) | 485 (37.89%) | 707 (55.23%) | 1,704/3,840 | 44.38% |
| Temporal credit 9,984 | 513 (40.08%) | 484 (37.81%) | 668 (52.19%) | 1,665/3,840 | 43.36% |

## Where the wins changed

The table shows differences from each specified reference with simultaneous 95% intervals. Escape uses score units. Deathmatch and combined win rates use percentage points. [All 18 comparisons](zero-transfer/referee/family.csv)

| Candidate vs reference | Escape score | Deathmatch wins | Combined wins |
|---|---:|---:|---:|
| Contrast vs Timed | +0.033 [−0.108, +0.173] | −0.26 [−5.87, +5.21] | +0.78 [−4.04, +5.47] |
| Red vs Timed | +0.113 [−0.033, +0.258] | −8.59 [−19.53, +2.49] | −1.17 [−8.07, +5.73] |
| Blue vs Timed | +0.107 [−0.047, +0.253] | −9.64 [−19.27, +0.52] | −1.95 [−8.33, +4.56] |
| Ordinary vs Plain | +0.041 [−0.063, +0.146] | +3.28 [−0.68, +7.22] | +2.79 [−0.70, +6.35] |
| Subgoals vs ordinary | −0.021 [−0.092, +0.048] | +0.78 [−2.40, +3.80] | −0.05 [−2.60, +2.40] |
| Temporal credit vs ordinary | −0.012 [−0.106, +0.079] | −1.46 [−5.57, +2.55] | −1.07 [−4.42, +2.19] |

- **Contrast** intervened in 718 of 768 fights. Relative to v12 it gained 65 wins and lost 59. A threshold at the 95th percentile of individual decisions still produced a swap in most fights. [Swap counts](zero-transfer/referee/scores.csv) · [Matched outcomes](zero-transfer/referee/paired.csv)
- **Red** gained 15 wins against v12, lost 14 against v11 and lost 10 against v10. Its largest loss was in Deathmatch against v11, where it won 60 of 128 versus Timed's 87. Blue also gained Escape wins and lost Deathmatch wins. Counting each distinct Escape controller once reduced Red's score gain to 0.077 and Blue's to 0.080. [Opponent and mode splits](zero-transfer/referee/paired.csv)
- **Ordinary continuation** gained 107 wins over Plain. The changes against v12, v11 and v10 were +27, −10 and +90. Against ordinary continuation, subgoals gained 15 Deathmatch wins and lost 17 Escape wins. Temporal credit lost 41 wins overall. This experiment ends at 9,984 fights. It does not resolve the [longer-run regression](ZERO-SPECIALIST.md). [Paired results](zero-transfer/referee/paired.csv)

## Four parallel workstreams

We [fixed the design before evaluation](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8227707247). Development, control fights and evaluation ran on the local engine. No new combat rules, preferred actions, action labels or demonstrations entered the search. The policies inherit their existing action sets and training histories. [Development manifest](zero-transfer/development.json) · [Prior study](ZERO-SPECIALIST.md)

### A. Does changing one decision help v12?

We replayed 1,024 v12 mirrors and compared each to four runs with the same seed and seat. A frozen Plain 7,680 replica proposed a whole action bundle at one sampled tick in each 24-tick window through tick 95. A replay stayed unchanged if the fight had ended or the proposals agreed. After a swap, v12 resumed control. During development, an initial run stopped on a meal cooldown violation. Both actors now see the last meal actually selected. We restarted the probe schedule and checked the unchanged controller against ordinary v12. [Replay code](zero_transfer_contrast.py) · [Engine](../../../server/engine/tools/lockstep/pvp.ts)

Of **3,408 actual swaps**, 253 raised the normalized terminal score, 256 lowered it and 2,899 tied. We fit ridge regression with penalty 32 on the paired differences, including ties. Its 53 inputs include the visible observation, both proposed main action categories, counts of extra actions and a constant. In evaluation the first disagreement above both zero and the 95th percentile of development predictions triggered the only allowed swap. [Fit and counts](zero-transfer/contrast/gate.json) · [Decision code](../../../server/engine/tools/lockstep/zero-transfer.ts)

### B. Can a counter and a defender generalize?

Red searched against the current Blue. Blue selected against the new Red, the preceding Red (initially v12) and Combined. Both started at v12. Each of two cycles tested each parent and six variants, perturbing positive integer settings independently with probability 0.4. The underlying networks and categorical choices stayed fixed. Within each mode, fewer timeouts took priority, then higher terminal utility, then the earliest entry, with the parent first. The four rounds used 5,152 starts. [Search and reconstruction](zero_transfer_league.py) · [Red](zero-transfer/league/red.json) · [Blue](zero-transfer/league/blue.json)

### C. Can the outcome teach intermediate decisions?

Each of five 7,680-fight Plain checkpoints resumed for 2,304 fights per arm. The 15 continuations shared the usual self-play schedule, optimizer, terminal objectives and seeds within replica. The archive verifier compares the first eight fight records before each arm's first update. Subsequent opponent weights may diverge with the learner. [Continuation](zero_followup.py) · [Training and verification](zero_transfer_learning.py)

We replayed 128 already recorded fights per replica from the last Plain training batch, verifying exact results. For each mode we grouped visible observation vectors into 16 clusters using 15 deterministic Lloyd iterations. Each fight contributed its final normalized score once per cluster visited. Each estimate included 20 additional observations at the mode mean. We froze all estimates before training. [Centers and visit counts](zero-transfer/learning/centers.json)

- **Ordinary** used the terminal score minus the running mode baseline.
- **Subgoals** used up to four above-average clusters per mode. At the first qualifying visit with a positive difference from the running baseline, earlier decisions received that credit and the remaining terminal reward fell by the same amount. Repeat visits paid nothing.
- **Temporal credit** used the same fixed state values for temporal differences with λ = 0.95, no discount and a zero terminal bootstrap.

The intermediate values describe associations with prior results. We made no assumption that causing a visit would improve the outcome. [Credit calculations](../../../server/engine/tools/lockstep/zero-transfer.ts) · [Policy updates](../../../server/engine/tools/lockstep/zero-train.ts)

### D. Independent Referee

The Referee used 128 fresh seeds across two blocks, levels 22 and 30, and both modes, with safety 50 and both seats. The 24 actors each played all three frozen releases. Control results stayed sealed during development. Escape score is win + 0.8 × survival. Deathmatch uses wins. Combined wins give the two modes equal weight. Each release receives one third of the weight. Because [v11 and v12 use the same Escape controller](TIMED-CLOSE.md), the Referee also reports a sensitivity check with equal weight per distinct controller. [Schedule and estimator](zero_transfer_referee.py) · [Audit](zero-transfer/referee/study.json)

Six comparisons each use three metrics, giving 18 simultaneous intervals. The Referee resampled seeds 50,000 times within each mode, level and block. It kept opponents, seats and fixed replicas together. A broad gain requires both mode-specific lower bounds to exceed zero after Bonferroni adjustment. The uncertainty describes these fixed trained policies across fresh seeds. [Adjusted family](zero-transfer/referee/family.csv) · [Descriptive splits](zero-transfer/referee/paired.csv)

## Reproduction

From `control/bench/pvp`, check the archived experiments without starting the engine.

```sh
export OPENBLAS_NUM_THREADS=1
python3 zero_transfer.py
python3 zero_transfer_referee.py
python3 -m unittest test_zero_transfer test_zero_transfer_referee
```

For a new local run, use a fresh scratch directory. The driver restores the Plain checkpoints first. Passing `--states` to the first command reuses the matching Plain training states from the earlier experiment.

```sh
python3 zero_transfer.py --run "$scratch" --jobs 2
python3 zero_transfer_referee.py --models "$scratch/zero-transfer" --run "$scratch/evaluation" --jobs 4
```

Next study · [Age-based replay pruning and Red/Blue continuation](ZERO-REPLAY.md)
