# Armor pressure and southbound interception against Adaptive

The combined candidate won **935 of 1,024** head-to-head starts against the [released Tribrid v9 · Adaptive](ADAPTIVE-SARA.md). In a separate set of 576 fights against dedicated runners it reduced opponent exits from **351 to 140**. These local experiments leave Fleet Desk’s v9 selection and ratings unchanged. [Scores](interception/scores.csv) · [Direct matchups](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8192346324) · [Runners](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8192444670)

## What changed

- **Pressure** keeps melee protection at contact even when an opponent shows the staff. After five consecutive observations of melee protection, it can switch to Saradomin Strike at contact. At range it keeps the charged opening. The signal is visible prayer, with no armor label passed into the decision. [Policy](../../../server/engine/tools/lockstep/saradomin.ts)
- **Intercept** activates after two net tiles south in Escape. It sends gear changes with Entangle, runs during cooldown and attacks with the whip through a confirmed hold. It estimates thaw from the visible impact and prayer, then attempts the next freeze after immunity once ready and in range. Visible movement can shorten the estimate. The base policy retains meals and exits. [Chase](../../../server/engine/tools/lockstep/sara-chase.ts) · [Trigger](../../../server/engine/tools/lockstep/saradomin.ts)
- **Combined** applies both choices. The same frozen settings are used at both levels, in both modes and in either seat. The released policy is the reference arm. [Four configurations](interception/policies.json) · [Release comparison tests](test_interception.py)

## Direct fights with Adaptive

Each arm played the same 128 seeds in both seats per setting. Adaptive in the first column is the mirror control. A win requires a surviving KO. Deaths include mutual KOs. The combined candidate lost one more start than pressure alone over all four settings. Its larger change against the mirror was the reduction in incoming damage per second. [Direct scorecards](interception/scores.csv) · [Paired intervals](interception/paired.csv)

| Mode and depth | Adaptive wins | Pressure | Intercept | Combined | Combined win rate | DPS out, Adaptive → combined | DPS in, Adaptive → combined |
|---|---:|---:|---:|---:|---:|---:|---:|
| Escape 30 | 128 | 235 | 128 | 235 | 91.80% | 4.437 → 4.688 | 4.437 → 2.839 |
| Deathmatch 30 | 126 | 240 | 126 | 240 | 93.75% | 4.432 → 4.746 | 4.432 → 2.761 |
| Escape 22 | 128 | 227 | 128 | 226 | 88.28% | 4.609 → 4.649 | 4.609 → 3.037 |
| Deathmatch 22 | 128 | 234 | 128 | 234 | 91.41% | 4.504 → 4.681 | 4.504 → 2.959 |

## Equipment comparisons

Each arm faced nine opponent policies over 16 fresh seeds in both seats for 288 starts per row. The evaluated fighter always used Goondelf's gear. The matched panel gives the rival the same kit. Original gear restores the rival's usual equipment. Heavy armor sets its starting torso and legs to dragon chainbody and dragon platelegs while preserving its policy and inventory. Rivals can still switch equipment. Panels have separate seeds. [Fixtures](interception.py) · [Items](../../../server/content/pack/obj.pack) · [By opponent](interception/rivals.csv)

Goondelf’s spectator-derived target was **3.5568 DPS**. The combined candidate cleared it against heavy armor in all four settings. Against original gear it missed in Escape 30 at **3.55121**. The target is an estimate from different fights and cannot establish a head-to-head result against Goondelf. [Target calculation](ADAPTIVE-SARA.md#what-the-observations-support) · [Full scores](interception/scores.csv)

| Rival gear | Setting | Adaptive DPS | Pressure DPS | Intercept DPS | Combined DPS | Wins, Adaptive → combined | Deaths, Adaptive → combined | Score change vs Adaptive (95% interval) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Heavy | Escape 30 | 2.489 | 3.739 | 2.344 | 3.692 | 251 → 270 | 37 → 7 | +0.149 [0.016, 0.298] |
| Heavy | Deathmatch 30 | 2.766 | 4.155 | 2.766 | 4.155 | 256 → 274 | 32 → 14 | +0.062 [-0.014, 0.132] |
| Heavy | Escape 22 | 2.428 | 3.491 | 2.569 | 4.078 | 245 → 273 | 41 → 0 | +0.211 [0.110, 0.325] |
| Heavy | Deathmatch 22 | 2.645 | 3.933 | 2.645 | 3.933 | 249 → 280 | 39 → 8 | +0.108 [0.028, 0.181] |
| Original | Escape 30 | 2.270 | 3.700 | 2.163 | 3.551 | 248 → 275 | 33 → 1 | +0.183 [0.064, 0.303] |
| Original | Deathmatch 30 | 2.483 | 3.687 | 2.483 | 3.687 | 227 → 270 | 61 → 18 | +0.149 [0.042, 0.250] |
| Original | Escape 22 | 2.263 | 3.274 | 2.461 | 3.766 | 228 → 280 | 57 → 6 | +0.322 [0.188, 0.460] |
| Original | Deathmatch 22 | 2.320 | 3.811 | 2.320 | 3.811 | 220 → 265 | 68 → 23 | +0.156 [0.031, 0.288] |
| Matched | Escape 30 | 3.953 | 4.091 | 3.940 | 3.984 | 272 → 275 | 12 → 13 | +0.008 [-0.075, 0.095] |
| Matched | Deathmatch 30 | 5.080 | 5.122 | 5.080 | 5.122 | 287 → 287 | 1 → 1 | +0.000 [-0.010, 0.010] |
| Matched | Escape 22 | 3.761 | 3.605 | 4.180 | 4.167 | 269 → 270 | 14 → 18 | -0.008 [-0.113, 0.072] |
| Matched | Deathmatch 22 | 5.342 | 5.390 | 5.342 | 5.390 | 282 → 282 | 6 → 6 | +0.000 [0.000, 0.000] |

The heavy-armor DPS gains were 1.203–1.650. All four paired intervals for DPS gains were above zero. Against matched kits the score intervals all included zero. At 22 in Escape, the combined candidate avoided all five rival exits but died four more times. Against heavy armor the combined candidate had 26 draws versus two for Adaptive over all four settings. These outcomes matter for a policy intended to prevent escapes. [Intervals](interception/paired.csv) · [Outcomes](interception/scores.csv)

## Southbound runners

Nine profiles combine three departure times with fixed magic protection, fixed melee protection or weapon-reactive prayer. Each profile has 32 starts per arm at each level. Opponent exits declined in all 18 profile-by-depth comparisons. Reactive prayer remained difficult, with 18/32 exits after immediate departure at 30 and 19/32 after the short opening at 22. [Runner behavior](../../../server/engine/tools/lockstep/breakaway.ts) · [Profile scores](interception/rivals.csv)

| Level | Policy | KOs / 288 | Deaths | Exits | DPS out | DPS in | First legal re-freeze | Score |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 30 | Adaptive | 149 | 0 | 139 | 1.481 | 0.336 | 29.88% | 1.317 |
| 30 | Pressure | 147 | 0 | 141 | 1.491 | 0.335 | 30.04% | 1.310 |
| 30 | Intercept | 246 | 2 | 40 | 1.893 | 0.479 | 39.64% | 1.649 |
| 30 | Combined | 250 | 1 | 37 | 1.882 | 0.479 | 40.16% | 1.665 |
| 22 | Adaptive | 76 | 0 | 212 | 1.510 | 0.351 | 36.22% | 1.064 |
| 22 | Pressure | 79 | 0 | 209 | 1.536 | 0.362 | 35.09% | 1.074 |
| 22 | Intercept | 187 | 1 | 100 | 2.104 | 0.466 | 35.93% | 1.447 |
| 22 | Combined | 184 | 1 | 103 | 2.105 | 0.465 | 35.90% | 1.436 |

At 22, the first legal re-freeze rate was almost unchanged. The combined candidate landed 1,284 holds versus 709, registered 5,240 whip rolls versus 2,059 and got at least one freeze in 288 fights versus 255. Conversion to a surviving KO among fights with a freeze rose from 29.80% to 63.89%. At 30, conversion rose from 51.74% to 86.81%. Damage per second during holds dipped at both depths. [Freeze metrics](interception/scores.csv) · [Definitions](encounter_report.py)

## Evaluation and reproduction

The local development runs used 7,056 starts to compare prayer responses, wait thresholds and six chase variants with Adaptive. Rushing delivered the most surviving KOs among tested chase strategies at both depths. The five-observation threshold combined 103/108 wins against original gear with 108/108 against matched gear at Escape 22. The choices were frozen before the held-out starts. No neural weights changed. [Development scores](interception/training.csv) · [Development rows](interception/development.csv.gz) · [Configuration and schedule](interception.py)

At safety 50 the final comparison ran 20,224 starts over 736 fresh seeds and 2,087,562 ticks. Each setting has two disjoint blocks. Direct DPS uses total delivered hitmarks divided by elapsed time at 0.4 seconds per tick, including losses and draws. The target excludes poison. Escape score is win fraction plus 0.8 times survival fraction. Deathmatch score is win fraction. The 95% intervals use 5,000 paired bootstrap draws resampling whole seeds within blocks and retaining both seats and all opponents. The intervals describe simulation differences, with no adjustment for multiple comparisons. [Scorer](counterplay_report.py) · [Start records](interception/starts.csv.gz) · [Blocks](interception/blocks.csv)

[Full scores](interception/scores.csv) include attack and hit rates, incoming and net damage, spells, protection, switches, deaths, survival, freezes, positioning and outcomes. [All metric changes](interception/differences.csv) subtract Adaptive from each arm, with percentage changes in percentage points. [Paired results](interception/paired.csv) cover all six arm pairs. Empty rates have no denominator. Stair and logout trials were outside these panels. Legacy step and spell order counters include proposals from the inner planner. Use server rolls and delivered hitmarks to measure executed attacks. [Inner planner](../../../server/engine/tools/lockstep/successor.ts) · [Action selection](../../../server/engine/tools/lockstep/saradomin.ts)

Run from `control/bench/pvp` with the [local benchmark prerequisites](README.md). The first command verifies the committed records offline. Use an empty scratch location for new traces and replays. [Harness](interception.py) · [Release equality and Deathmatch checks](test_interception.py)

```sh
python3 interception.py verify
python3 interception.py train --raw "$WORK/raw"
python3 interception.py benchmark --raw "$WORK/raw" --output "$WORK/results"
python3 interception.py replay --raw "$WORK/replays"
```

Six direct-versus-Lite runs matched across 560 frames, including 312 auxiliary actions from the combined candidate. The four duel fixtures use Adaptive on the other side. The two additional Escape fixtures use immediate and short-opening runners. This checks local input parity. No hosted Arena deployment was part of the comparison. [Replay results](interception/replay.json) · [Comparison](mobile_compare.py) · [Replay fixtures](sara_replay.py)
