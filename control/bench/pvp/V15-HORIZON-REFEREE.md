# Independent Referee · Four unified v15 continuations

**Keep v14 · Break Contact as Frontier.** Across 4,096 Escape starts, the 16 trained checkpoints recorded zero boundary crossings by the measured player and zero verified logouts. Every checkpoint trailed v14 in both Escape tests and matched staff Duel. None of the 96 pooled comparisons with v14 had a paired interval entirely above zero. [Scorecard](v15-horizon-referee/qualification.json) · [Starts](v15-horizon-referee/starts.json.gz)

**Lasting Intent showed its clearest gain in browser Deathmatch.** Update 4 won 42 of 128 starts, compared with 33 for the same architecture before training. The gain was 7.0 percentage points with a pointwise 95% interval of +2.3 to +11.7. The interval against v14 ranged from −5.5 to +11.7. [Scorecard](v15-horizon-referee/qualification.json)

**Randomized and matched Duels gave different answers.** Lasting Intent 4 retained all 18 randomized Duel wins from Sequence 0.15 and added five. In matched staff Duels it retained five of 12 and added 13. Shared Experience increased adjacent Snare requests from 31 at update 1 to 67 at update 4 while its staff wins fell from 15 to seven. [Scorecard](v15-horizon-referee/qualification.json) · [Starts](v15-horizon-referee/starts.json.gz)

## Direct scores against v14 · Break Contact

Every row faced v14, including the v14 control. Both seats were tested. In browser trials the measured fighter kept the defender equipment and used the combat assistant in each seat. The opponent used the simulator’s combat policy directly. This makes v14 in the measured role the relevant control. The rival pursued in Deathmatch mode during Escape. Each fighter used one model across all scenarios. The v15 rows identify each model by codename and update number. [Referee](v15_horizon_referee.py) · [Browser Duel](../../../server/engine/test/sim/browser-qualification.sim.ts) · [Controller roles](../../../server/engine/tools/lockstep/mixed-fixture.ts) · [Loadouts](browser_qualifier.py)

Sequence 0.15 is the frozen v15 · Sequence Combat baseline with sampling at temperature 0.15. The four studies are v15 · Adaptive Starts, v15 · Lasting Intent, v15 · Future Value and v15 · Shared Experience. Lasting Intent 0 adds the new untrained decision to the baseline. All v15 rows use temperature 0.15. [Referee](v15_horizon_referee.py) · [Training ledger](v15-horizon/training.json) · [Decision model](../../../server/engine/tools/lockstep/v15-sequence.ts)

Each Wilderness score covers 128 starts, split evenly between levels 22 and 30. Each Duel score covers 64 starts. Escape awards half credit for survival and half for verified disengagement by the measured fighter. Deathmatch and Duel count sole knockouts. Timeouts score zero. The 7 delayed double knockouts in Duel scored zero for both fighters. [Escape scoring](aligned_arena_referee.py) · [Browser Duel](../../../server/engine/test/sim/browser-qualification.sim.ts) · [Scorecard](v15-horizon-referee/qualification.json)

| Fighter and update | Arena Escape | Browser Escape | Arena Deathmatch | Browser Deathmatch | Random Duel | Staff Duel |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 62.5% | 80.9% | 49.2% | 29.7% | 29.7% | 48.4% |
| Sequence 0.15 | 25.4% | 17.2% | 46.1% | 25.8% | 28.1% | 18.8% |
| Adaptive Starts 1 | 26.6% | 16.8% | 49.2% | 30.5% | 28.1% | 15.6% |
| Adaptive Starts 2 | 24.6% | 16.0% | 46.1% | 26.6% | 26.6% | 20.3% |
| Adaptive Starts 3 | 23.4% | 15.2% | 44.5% | 26.6% | 29.7% | 15.6% |
| Adaptive Starts 4 | 22.7% | 16.4% | 43.8% | 31.2% | 26.6% | 17.2% |
| Lasting Intent 0 | 23.8% | 15.6% | 44.5% | 25.8% | 32.8% | 20.3% |
| Lasting Intent 1 | 24.2% | 16.8% | 45.3% | 27.3% | 28.1% | 18.8% |
| Lasting Intent 2 | 23.8% | 15.6% | 44.5% | 28.1% | 34.4% | 26.6% |
| Lasting Intent 3 | 24.2% | 14.8% | 47.7% | 31.2% | 31.2% | 21.9% |
| Lasting Intent 4 | 23.8% | 14.5% | 41.4% | 32.8% | 35.9% | 28.1% |
| Future Value 1 | 25.8% | 17.6% | 46.9% | 32.0% | 31.2% | 17.2% |
| Future Value 2 | 24.2% | 16.8% | 45.3% | 31.2% | 31.2% | 20.3% |
| Future Value 3 | 24.6% | 18.0% | 45.3% | 31.2% | 31.2% | 23.4% |
| Future Value 4 | 24.6% | 17.2% | 43.8% | 28.9% | 31.2% | 23.4% |
| Shared Experience 1 | 25.0% | 16.0% | 47.7% | 32.0% | 34.4% | 23.4% |
| Shared Experience 2 | 25.8% | 16.0% | 44.5% | 33.6% | 29.7% | 18.8% |
| Shared Experience 3 | 25.0% | 17.2% | 45.3% | 28.1% | 31.2% | 23.4% |
| Shared Experience 4 | 24.6% | 16.8% | 46.1% | 29.7% | 29.7% | 10.9% |

## Did the new intent decision help?

Every six decisions, Lasting Intent can retain its previous plan or sample a new one. Even before training, the zero-initialized extra weights introduce another random choice. Compare update 0 to Sequence 0.15 to measure that change. The next four columns compare trained checkpoints with Lasting Intent 0 on the same openings. Values are percentage points with pointwise paired 95% intervals. [Decision model](../../../server/engine/tools/lockstep/v15-sequence.ts) · [Referee](v15_horizon_referee.py) · [Scorecard](v15-horizon-referee/qualification.json)

| Scenario | Update 0 − Sequence 0.15 | Update 1 − 0 | Update 2 − 0 | Update 3 − 0 | Update 4 − 0 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Arena Escape | -1.6 [-4.3, +1.2] | +0.4 [-1.6, +2.3] | +0.0 [-1.6, +1.6] | +0.4 [-1.6, +2.3] | +0.0 [-2.3, +2.3] |
| Browser Escape | -1.6 [-4.7, +1.2] | +1.2 [-1.6, +3.9] | +0.0 [-3.1, +3.5] | -0.8 [-3.5, +2.0] | -1.2 [-4.3, +2.0] |
| Arena Deathmatch | -1.6 [-7.8, +4.7] | +0.8 [-3.9, +5.5] | +0.0 [-4.7, +4.7] | +3.1 [-2.3, +8.6] | -3.1 [-8.6, +2.3] |
| Browser Deathmatch | +0.0 [-6.2, +6.2] | +1.6 [-1.6, +5.5] | +2.3 [-3.1, +7.8] | +5.5 [+0.8, +10.2] | +7.0 [+2.3, +11.7] |
| Random Duel | +4.7 [+0.0, +10.9] | -4.7 [-10.9, +1.6] | +1.6 [-4.7, +7.8] | -1.6 [-10.9, +6.2] | +3.1 [-3.1, +9.4] |
| Staff Duel | +1.6 [-10.9, +15.6] | -1.6 [-12.5, +9.4] | +6.2 [-3.1, +15.6] | +1.6 [-7.8, +10.9] | +7.8 [-1.6, +17.2] |

## Training distance and Escape

Adaptive Starts advanced from training depths 0–1 to 2–3 after 31 of 192 Escape starts ended in disengagement. The threshold for advancing again was 10%. The next two batches fell short and the final batch reached it. The Referee used standard openings for every test. The table separates training outcomes from the 256 evaluation starts per checkpoint. The model used to collect an update’s training data precedes the corresponding evaluated checkpoint. [Trainer](v15_horizon.py) · [Training ledger](v15-horizon/training.json) · [Referee](v15_horizon_referee.py) · [Scorecard](v15-horizon-referee/qualification.json)

| Update | Training radius | Training disengagements | Arena exits | Arena logouts | Browser exits | Browser logouts |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 1 | 31 | 0 | 0 | 0 | 0 |
| 2 | 3 | 15 | 0 | 0 | 0 | 0 |
| 3 | 3 | 18 | 0 | 0 | 0 | 0 |
| 4 | 3 | 21 | 0 | 0 | 0 | 0 |

## Water staff at melee distance

Both players had the same standard spellbook, water staff, whip, food and runes. Eligible decisions count opportunities to select Snare one tile away. Requests count dispatches. A request cannot establish whether the spell landed. [Fixture](v15_duel.py) · [Decision audit](../../../server/engine/tools/lockstep/v15.ts) · [Scorecard](v15-horizon-referee/qualification.json)

| Fighter and update | Wins / 64 | Adjacent choices / eligible | Adjacent requests | All requests | Starts requesting Snare |
| --- | ---: | ---: | ---: | ---: | ---: |
| v14 | 31 | — | 0 | 40 | 40 |
| Sequence 0.15 | 12 | 20/4,592 | 20 | 21 | 18 |
| Adaptive Starts 1 | 10 | 22/4,531 | 22 | 23 | 19 |
| Adaptive Starts 2 | 13 | 21/4,557 | 21 | 22 | 18 |
| Adaptive Starts 3 | 10 | 33/4,318 | 33 | 35 | 30 |
| Adaptive Starts 4 | 11 | 35/4,356 | 35 | 37 | 31 |
| Lasting Intent 0 | 13 | 23/4,665 | 23 | 23 | 20 |
| Lasting Intent 1 | 12 | 23/4,428 | 23 | 24 | 20 |
| Lasting Intent 2 | 17 | 19/4,644 | 19 | 20 | 18 |
| Lasting Intent 3 | 14 | 25/4,502 | 25 | 25 | 20 |
| Lasting Intent 4 | 18 | 20/4,605 | 20 | 21 | 20 |
| Future Value 1 | 11 | 23/4,471 | 23 | 25 | 21 |
| Future Value 2 | 13 | 20/4,479 | 20 | 22 | 18 |
| Future Value 3 | 15 | 17/4,550 | 17 | 18 | 16 |
| Future Value 4 | 15 | 12/4,695 | 12 | 13 | 12 |
| Shared Experience 1 | 15 | 31/4,304 | 31 | 34 | 27 |
| Shared Experience 2 | 12 | 39/4,098 | 39 | 42 | 34 |
| Shared Experience 3 | 15 | 56/3,982 | 56 | 60 | 38 |
| Shared Experience 4 | 7 | 67/3,796 | 67 | 71 | 46 |

## Wilderness by level

Each column covers 32 fresh seeds with both seats. The scorecard includes per-level paired intervals. [Scorecard](v15-horizon-referee/qualification.json)

| Fighter and update | Arena Escape 22 | Arena Escape 30 | Browser Escape 22 | Browser Escape 30 | Arena Deathmatch 22 | Arena Deathmatch 30 | Browser Deathmatch 22 | Browser Deathmatch 30 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 100.0% | 25.0% | 73.4% | 88.3% | 50.0% | 48.4% | 34.4% | 25.0% |
| Sequence 0.15 | 25.8% | 25.0% | 19.5% | 14.8% | 43.8% | 48.4% | 28.1% | 23.4% |
| Adaptive Starts 1 | 26.6% | 26.6% | 20.3% | 13.3% | 46.9% | 51.6% | 35.9% | 25.0% |
| Adaptive Starts 2 | 25.8% | 23.4% | 20.3% | 11.7% | 42.2% | 50.0% | 32.8% | 20.3% |
| Adaptive Starts 3 | 24.2% | 22.7% | 17.2% | 13.3% | 40.6% | 48.4% | 34.4% | 18.8% |
| Adaptive Starts 4 | 22.7% | 22.7% | 19.5% | 13.3% | 39.1% | 48.4% | 37.5% | 25.0% |
| Lasting Intent 0 | 24.2% | 23.4% | 18.0% | 13.3% | 43.8% | 45.3% | 32.8% | 18.8% |
| Lasting Intent 1 | 25.0% | 23.4% | 15.6% | 18.0% | 48.4% | 42.2% | 35.9% | 18.8% |
| Lasting Intent 2 | 25.8% | 21.9% | 18.0% | 13.3% | 45.3% | 43.8% | 31.2% | 25.0% |
| Lasting Intent 3 | 23.4% | 25.0% | 17.2% | 12.5% | 46.9% | 48.4% | 40.6% | 21.9% |
| Lasting Intent 4 | 25.0% | 22.7% | 17.2% | 11.7% | 42.2% | 40.6% | 39.1% | 26.6% |
| Future Value 1 | 26.6% | 25.0% | 18.8% | 16.4% | 45.3% | 48.4% | 37.5% | 26.6% |
| Future Value 2 | 25.8% | 22.7% | 20.3% | 13.3% | 42.2% | 48.4% | 35.9% | 26.6% |
| Future Value 3 | 25.8% | 23.4% | 19.5% | 16.4% | 42.2% | 48.4% | 39.1% | 23.4% |
| Future Value 4 | 26.6% | 22.7% | 19.5% | 14.8% | 39.1% | 48.4% | 35.9% | 21.9% |
| Shared Experience 1 | 25.0% | 25.0% | 18.0% | 14.1% | 45.3% | 50.0% | 37.5% | 26.6% |
| Shared Experience 2 | 26.6% | 25.0% | 18.8% | 13.3% | 42.2% | 46.9% | 40.6% | 26.6% |
| Shared Experience 3 | 25.8% | 24.2% | 20.3% | 14.1% | 40.6% | 50.0% | 35.9% | 20.3% |
| Shared Experience 4 | 24.2% | 25.0% | 17.2% | 16.4% | 43.8% | 48.4% | 37.5% | 21.9% |

## Escape survival and disengagement

Each venue contributed 128 starts per row. Survival excludes timeouts. Logout requires verification of a clear gap. In the live browser the player handles logout. [Scoring](aligned_arena_referee.py) · [Browser release](UNIFIED-BROWSER.md) · [Scorecard](v15-horizon-referee/qualification.json)

| Fighter and update | Arena survived | Own exits | Logouts | Browser survived | Own exits | Logouts |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 80 | 32 | 48 | 104 | 0 | 103 |
| Sequence 0.15 | 65 | 0 | 0 | 44 | 0 | 0 |
| Adaptive Starts 1 | 68 | 0 | 0 | 43 | 0 | 0 |
| Adaptive Starts 2 | 63 | 0 | 0 | 41 | 0 | 0 |
| Adaptive Starts 3 | 60 | 0 | 0 | 39 | 0 | 0 |
| Adaptive Starts 4 | 58 | 0 | 0 | 42 | 0 | 0 |
| Lasting Intent 0 | 61 | 0 | 0 | 40 | 0 | 0 |
| Lasting Intent 1 | 62 | 0 | 0 | 43 | 0 | 0 |
| Lasting Intent 2 | 61 | 0 | 0 | 40 | 0 | 0 |
| Lasting Intent 3 | 62 | 0 | 0 | 38 | 0 | 0 |
| Lasting Intent 4 | 61 | 0 | 0 | 37 | 0 | 0 |
| Future Value 1 | 66 | 0 | 0 | 45 | 0 | 0 |
| Future Value 2 | 62 | 0 | 0 | 43 | 0 | 0 |
| Future Value 3 | 63 | 0 | 0 | 46 | 0 | 0 |
| Future Value 4 | 63 | 0 | 0 | 44 | 0 | 0 |
| Shared Experience 1 | 64 | 0 | 0 | 41 | 0 | 0 |
| Shared Experience 2 | 66 | 0 | 0 | 41 | 0 | 0 |
| Shared Experience 3 | 64 | 0 | 0 | 44 | 0 | 0 |
| Shared Experience 4 | 63 | 0 | 0 | 43 | 0 | 0 |

## Timeouts

All timeouts count in the denominator. The second number in browser and Duel columns counts the subset that timed out before contact. Arena does not report the same contact field. [Scorecard](v15-horizon-referee/qualification.json) · [Referee](v15_horizon_referee.py)

| Fighter and update | Arena Escape | Browser Escape | Arena Deathmatch | Browser Deathmatch | Random Duel | Staff Duel |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 0 | 0 / 0 | 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Sequence 0.15 | 0 | 0 / 0 | 0 | 12 / 0 | 0 / 0 | 0 / 0 |
| Adaptive Starts 1 | 0 | 0 / 0 | 0 | 9 / 0 | 0 / 0 | 0 / 0 |
| Adaptive Starts 2 | 0 | 1 / 0 | 0 | 8 / 0 | 0 / 0 | 0 / 0 |
| Adaptive Starts 3 | 0 | 2 / 0 | 0 | 13 / 0 | 0 / 0 | 0 / 0 |
| Adaptive Starts 4 | 0 | 2 / 0 | 0 | 17 / 0 | 0 / 0 | 0 / 0 |
| Lasting Intent 0 | 0 | 0 / 0 | 0 | 15 / 0 | 0 / 0 | 0 / 0 |
| Lasting Intent 1 | 0 | 0 / 0 | 0 | 7 / 0 | 0 / 0 | 0 / 0 |
| Lasting Intent 2 | 0 | 1 / 0 | 0 | 7 / 0 | 0 / 0 | 0 / 0 |
| Lasting Intent 3 | 0 | 2 / 0 | 0 | 13 / 0 | 0 / 0 | 0 / 0 |
| Lasting Intent 4 | 0 | 1 / 0 | 0 | 7 / 0 | 0 / 0 | 0 / 0 |
| Future Value 1 | 0 | 0 / 0 | 0 | 6 / 0 | 0 / 0 | 0 / 0 |
| Future Value 2 | 0 | 0 / 0 | 0 | 7 / 0 | 0 / 0 | 0 / 0 |
| Future Value 3 | 0 | 0 / 0 | 0 | 5 / 0 | 0 / 0 | 0 / 0 |
| Future Value 4 | 0 | 0 / 0 | 0 | 7 / 0 | 0 / 0 | 0 / 0 |
| Shared Experience 1 | 0 | 0 / 0 | 0 | 6 / 0 | 0 / 0 | 0 / 0 |
| Shared Experience 2 | 0 | 0 / 0 | 0 | 7 / 0 | 0 / 0 | 0 / 0 |
| Shared Experience 3 | 0 | 2 / 0 | 0 | 14 / 0 | 0 / 0 | 0 / 0 |
| Shared Experience 4 | 0 | 0 / 0 | 0 | 13 / 0 | 0 / 0 | 0 / 0 |

## Paired changes and retained wins

Changes are percentage points with pointwise 95% bootstrap intervals. Each of 10,000 draws resamples whole seeds within each level, keeping both seats together. The v14 column uses v14 in the measured role as the reference. There is no adjustment for multiple comparisons. Treat individual differences as exploratory. [Estimator](v15_sequence_referee.py) · [Scorecard](v15-horizon-referee/qualification.json)

Better and worse count starts whose terminal score changed relative to Sequence 0.15. Retained wins count baseline knockouts won again on the same seeds and seats. The final column counts starts whose command digest changed relative to Sequence 0.15. [Retention calculation](v15_retention_referee.py) · [Scorecard](v15-horizon-referee/qualification.json)

### Arena Escape

| Fighter and update | Change from Sequence 0.15 | Change from v14 | Better | Worse | Retained wins | Changed commands |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Sequence 0.15 | — | -37.1 [-43.8, -30.5] | — | — | — | — |
| Adaptive Starts 1 | +1.2 [+0.0, +2.7] | -35.9 [-43.0, -28.9] | 3 | 0 | 65/65 | 85 |
| Adaptive Starts 2 | -0.8 [-2.7, +1.2] | -37.9 [-44.9, -30.9] | 2 | 4 | 61/65 | 110 |
| Adaptive Starts 3 | -2.0 [-4.3, +0.4] | -39.1 [-46.1, -32.0] | 2 | 7 | 58/65 | 116 |
| Adaptive Starts 4 | -2.7 [-5.9, +0.0] | -39.8 [-46.9, -33.2] | 5 | 12 | 53/65 | 127 |
| Lasting Intent 0 | -1.6 [-4.3, +1.2] | -38.7 [-44.9, -32.4] | 4 | 8 | 57/65 | 128 |
| Lasting Intent 1 | -1.2 [-4.3, +1.6] | -38.3 [-44.9, -31.6] | 6 | 9 | 56/65 | 128 |
| Lasting Intent 2 | -1.6 [-4.3, +1.2] | -38.7 [-44.9, -32.4] | 6 | 10 | 55/65 | 128 |
| Lasting Intent 3 | -1.2 [-3.5, +1.2] | -38.3 [-45.3, -31.2] | 4 | 7 | 58/65 | 128 |
| Lasting Intent 4 | -1.6 [-4.3, +1.2] | -38.7 [-45.3, -32.0] | 4 | 8 | 57/65 | 128 |
| Future Value 1 | +0.4 [+0.0, +1.2] | -36.7 [-43.4, -30.1] | 1 | 0 | 65/65 | 86 |
| Future Value 2 | -1.2 [-3.1, +0.8] | -38.3 [-44.9, -32.0] | 3 | 6 | 59/65 | 123 |
| Future Value 3 | -0.8 [-2.7, +1.2] | -37.9 [-44.1, -31.6] | 3 | 5 | 60/65 | 109 |
| Future Value 4 | -0.8 [-3.1, +1.2] | -37.9 [-44.5, -31.6] | 4 | 6 | 59/65 | 120 |
| Shared Experience 1 | -0.4 [-2.7, +2.0] | -37.5 [-44.5, -30.5] | 5 | 6 | 59/65 | 94 |
| Shared Experience 2 | +0.4 [-2.0, +2.7] | -36.7 [-44.1, -29.7] | 7 | 6 | 59/65 | 118 |
| Shared Experience 3 | -0.4 [-3.5, +2.7] | -37.5 [-44.9, -30.5] | 8 | 9 | 56/65 | 128 |
| Shared Experience 4 | -0.8 [-4.3, +2.3] | -37.9 [-45.7, -30.9] | 9 | 11 | 54/65 | 128 |

### Browser Escape

| Fighter and update | Change from Sequence 0.15 | Change from v14 | Better | Worse | Retained wins | Changed commands |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Sequence 0.15 | — | -63.7 [-71.9, -55.1] | — | — | — | — |
| Adaptive Starts 1 | -0.4 [-2.3, +1.6] | -64.1 [-71.9, -55.9] | 5 | 6 | 38/44 | 74 |
| Adaptive Starts 2 | -1.2 [-4.3, +2.0] | -64.8 [-72.7, -56.2] | 6 | 9 | 35/44 | 98 |
| Adaptive Starts 3 | -2.0 [-4.7, +0.8] | -65.6 [-73.4, -57.8] | 3 | 8 | 36/44 | 110 |
| Adaptive Starts 4 | -0.8 [-3.9, +2.3] | -64.5 [-71.9, -56.6] | 8 | 10 | 34/44 | 116 |
| Lasting Intent 0 | -1.6 [-4.7, +1.2] | -65.2 [-73.0, -57.0] | 6 | 10 | 34/44 | 123 |
| Lasting Intent 1 | -0.4 [-3.5, +2.3] | -64.1 [-72.3, -55.9] | 8 | 9 | 35/44 | 125 |
| Lasting Intent 2 | -1.6 [-4.3, +0.8] | -65.2 [-73.0, -57.4] | 7 | 11 | 33/44 | 121 |
| Lasting Intent 3 | -2.3 [-5.1, +0.0] | -66.0 [-73.8, -57.8] | 3 | 9 | 35/44 | 121 |
| Lasting Intent 4 | -2.7 [-5.9, +0.0] | -66.4 [-74.2, -58.6] | 3 | 10 | 34/44 | 121 |
| Future Value 1 | +0.4 [-1.2, +2.0] | -63.3 [-71.1, -55.1] | 3 | 2 | 42/44 | 86 |
| Future Value 2 | -0.4 [-3.1, +2.0] | -64.1 [-71.9, -55.9] | 5 | 6 | 38/44 | 108 |
| Future Value 3 | +0.8 [-2.0, +3.5] | -62.9 [-71.1, -54.3] | 8 | 6 | 38/44 | 113 |
| Future Value 4 | +0.0 [-2.7, +2.7] | -63.7 [-71.9, -55.5] | 6 | 6 | 38/44 | 116 |
| Shared Experience 1 | -1.2 [-3.9, +1.2] | -64.8 [-72.7, -56.6] | 3 | 6 | 38/44 | 110 |
| Shared Experience 2 | -1.2 [-3.9, +1.6] | -64.8 [-72.7, -56.6] | 5 | 8 | 36/44 | 118 |
| Shared Experience 3 | +0.0 [-3.5, +3.5] | -63.7 [-71.9, -55.1] | 8 | 8 | 36/44 | 128 |
| Shared Experience 4 | -0.4 [-3.5, +2.3] | -64.1 [-71.5, -56.2] | 8 | 9 | 35/44 | 127 |

### Arena Deathmatch

| Fighter and update | Change from Sequence 0.15 | Change from v14 | Better | Worse | Retained wins | Changed commands |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Sequence 0.15 | — | -3.1 [-10.9, +4.7] | — | — | — | — |
| Adaptive Starts 1 | +3.1 [+0.8, +6.2] | +0.0 [-7.8, +7.8] | 4 | 0 | 59/59 | 125 |
| Adaptive Starts 2 | +0.0 [-2.3, +2.3] | -3.1 [-10.9, +4.7] | 1 | 1 | 58/59 | 125 |
| Adaptive Starts 3 | -1.6 [-6.2, +2.3] | -4.7 [-13.3, +3.9] | 3 | 5 | 54/59 | 128 |
| Adaptive Starts 4 | -2.3 [-7.0, +2.3] | -5.5 [-13.3, +2.3] | 3 | 6 | 53/59 | 128 |
| Lasting Intent 0 | -1.6 [-7.8, +4.7] | -4.7 [-11.7, +3.1] | 7 | 9 | 50/59 | 128 |
| Lasting Intent 1 | -0.8 [-6.2, +4.7] | -3.9 [-11.7, +3.9] | 7 | 8 | 51/59 | 128 |
| Lasting Intent 2 | -1.6 [-7.8, +4.7] | -4.7 [-11.7, +2.3] | 8 | 10 | 49/59 | 128 |
| Lasting Intent 3 | +1.6 [-4.7, +7.8] | -1.6 [-8.6, +5.5] | 10 | 8 | 51/59 | 128 |
| Lasting Intent 4 | -4.7 [-10.9, +1.6] | -7.8 [-14.8, -0.8] | 5 | 11 | 48/59 | 128 |
| Future Value 1 | +0.8 [-1.6, +3.9] | -2.3 [-10.2, +5.5] | 2 | 1 | 58/59 | 128 |
| Future Value 2 | -0.8 [-3.1, +1.6] | -3.9 [-11.7, +3.9] | 1 | 2 | 57/59 | 126 |
| Future Value 3 | -0.8 [-3.9, +2.3] | -3.9 [-11.7, +3.9] | 2 | 3 | 56/59 | 126 |
| Future Value 4 | -2.3 [-6.2, +1.6] | -5.5 [-12.5, +1.6] | 2 | 5 | 54/59 | 126 |
| Shared Experience 1 | +1.6 [-3.9, +7.0] | -1.6 [-10.2, +7.0] | 7 | 5 | 54/59 | 128 |
| Shared Experience 2 | -1.6 [-7.0, +3.9] | -4.7 [-13.3, +3.1] | 6 | 8 | 51/59 | 128 |
| Shared Experience 3 | -0.8 [-6.2, +4.7] | -3.9 [-11.7, +3.9] | 6 | 7 | 52/59 | 126 |
| Shared Experience 4 | +0.0 [-7.0, +7.0] | -3.1 [-10.9, +4.7] | 11 | 11 | 48/59 | 128 |

### Browser Deathmatch

| Fighter and update | Change from Sequence 0.15 | Change from v14 | Better | Worse | Retained wins | Changed commands |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Sequence 0.15 | — | -3.9 [-13.3, +6.2] | — | — | — | — |
| Adaptive Starts 1 | +4.7 [-0.8, +10.9] | +0.8 [-7.8, +10.2] | 9 | 3 | 30/33 | 84 |
| Adaptive Starts 2 | +0.8 [-3.9, +5.5] | -3.1 [-11.7, +5.5] | 6 | 5 | 28/33 | 95 |
| Adaptive Starts 3 | +0.8 [-6.2, +7.8] | -3.1 [-11.7, +6.2] | 9 | 8 | 25/33 | 118 |
| Adaptive Starts 4 | +5.5 [-1.6, +12.5] | +1.6 [-7.8, +10.9] | 12 | 5 | 28/33 | 120 |
| Lasting Intent 0 | +0.0 [-6.2, +6.2] | -3.9 [-11.7, +3.9] | 8 | 8 | 25/33 | 120 |
| Lasting Intent 1 | +1.6 [-4.7, +7.0] | -2.3 [-10.2, +5.5] | 8 | 6 | 27/33 | 123 |
| Lasting Intent 2 | +2.3 [-4.7, +9.4] | -1.6 [-8.6, +5.5] | 11 | 8 | 25/33 | 122 |
| Lasting Intent 3 | +5.5 [-1.6, +12.5] | +1.6 [-6.2, +10.2] | 13 | 6 | 27/33 | 124 |
| Lasting Intent 4 | +7.0 [+0.0, +14.1] | +3.1 [-5.5, +11.7] | 15 | 6 | 27/33 | 123 |
| Future Value 1 | +6.2 [-0.8, +13.3] | +2.3 [-7.8, +12.5] | 13 | 5 | 28/33 | 101 |
| Future Value 2 | +5.5 [-0.8, +11.7] | +1.6 [-7.8, +10.9] | 11 | 4 | 29/33 | 106 |
| Future Value 3 | +5.5 [-1.6, +12.5] | +1.6 [-7.0, +10.2] | 12 | 5 | 28/33 | 111 |
| Future Value 4 | +3.1 [-1.6, +7.8] | -0.8 [-9.4, +7.8] | 8 | 4 | 29/33 | 114 |
| Shared Experience 1 | +6.2 [-0.8, +14.1] | +2.3 [-5.5, +10.2] | 13 | 5 | 28/33 | 108 |
| Shared Experience 2 | +7.8 [+0.0, +15.6] | +3.9 [-4.7, +12.5] | 15 | 5 | 28/33 | 120 |
| Shared Experience 3 | +2.3 [-4.7, +9.4] | -1.6 [-10.2, +7.0] | 11 | 8 | 25/33 | 126 |
| Shared Experience 4 | +3.9 [-3.9, +11.7] | +0.0 [-9.4, +10.2] | 13 | 8 | 25/33 | 126 |

### Random Duel

| Fighter and update | Change from Sequence 0.15 | Change from v14 | Better | Worse | Retained wins | Changed commands |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Sequence 0.15 | — | -1.6 [-12.5, +9.4] | — | — | — | — |
| Adaptive Starts 1 | +0.0 [-6.2, +6.2] | -1.6 [-10.9, +9.4] | 2 | 2 | 16/18 | 42 |
| Adaptive Starts 2 | -1.6 [-7.8, +3.1] | -3.1 [-15.6, +9.4] | 1 | 2 | 16/18 | 45 |
| Adaptive Starts 3 | +1.6 [-3.1, +7.8] | +0.0 [-9.4, +9.4] | 3 | 2 | 16/18 | 57 |
| Adaptive Starts 4 | -1.6 [-6.2, +3.1] | -3.1 [-15.6, +7.8] | 2 | 3 | 15/18 | 59 |
| Lasting Intent 0 | +4.7 [+0.0, +10.9] | +3.1 [-7.8, +15.6] | 4 | 1 | 17/18 | 63 |
| Lasting Intent 1 | +0.0 [-6.2, +6.2] | -1.6 [-14.1, +9.4] | 2 | 2 | 16/18 | 64 |
| Lasting Intent 2 | +6.2 [+0.0, +14.1] | +4.7 [-3.1, +14.1] | 5 | 1 | 17/18 | 62 |
| Lasting Intent 3 | +3.1 [-6.2, +10.9] | +1.6 [-7.8, +12.5] | 5 | 3 | 15/18 | 64 |
| Lasting Intent 4 | +7.8 [+1.6, +14.1] | +6.2 [-4.7, +18.8] | 5 | 0 | 18/18 | 62 |
| Future Value 1 | +3.1 [+0.0, +7.8] | +1.6 [-10.9, +14.1] | 2 | 0 | 18/18 | 52 |
| Future Value 2 | +3.1 [+0.0, +7.8] | +1.6 [-10.9, +14.1] | 2 | 0 | 18/18 | 53 |
| Future Value 3 | +3.1 [+0.0, +7.8] | +1.6 [-7.8, +12.5] | 3 | 1 | 17/18 | 54 |
| Future Value 4 | +3.1 [+0.0, +7.8] | +1.6 [-7.8, +12.5] | 3 | 1 | 17/18 | 55 |
| Shared Experience 1 | +6.2 [+1.6, +12.5] | +4.7 [-6.2, +15.6] | 4 | 0 | 18/18 | 53 |
| Shared Experience 2 | +1.6 [+0.0, +4.7] | +0.0 [-9.4, +9.4] | 1 | 0 | 18/18 | 58 |
| Shared Experience 3 | +3.1 [-3.1, +9.4] | +1.6 [-10.9, +14.1] | 3 | 1 | 17/18 | 61 |
| Shared Experience 4 | +1.6 [-4.7, +9.4] | +0.0 [-7.8, +9.4] | 2 | 1 | 17/18 | 63 |

### Staff Duel

| Fighter and update | Change from Sequence 0.15 | Change from v14 | Better | Worse | Retained wins | Changed commands |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Sequence 0.15 | — | -29.7 [-46.9, -12.5] | — | — | — | — |
| Adaptive Starts 1 | -3.1 [-9.4, +3.1] | -32.8 [-48.4, -17.2] | 1 | 3 | 9/12 | 16 |
| Adaptive Starts 2 | +1.6 [-4.7, +9.4] | -28.1 [-43.8, -10.9] | 2 | 1 | 11/12 | 23 |
| Adaptive Starts 3 | -3.1 [-12.5, +4.7] | -32.8 [-48.4, -17.2] | 3 | 5 | 7/12 | 48 |
| Adaptive Starts 4 | -1.6 [-10.9, +7.8] | -31.2 [-45.3, -17.2] | 5 | 6 | 6/12 | 56 |
| Lasting Intent 0 | +1.6 [-10.9, +15.6] | -28.1 [-42.2, -12.5] | 9 | 8 | 4/12 | 59 |
| Lasting Intent 1 | +0.0 [-12.5, +12.5] | -29.7 [-43.8, -14.1] | 7 | 7 | 5/12 | 59 |
| Lasting Intent 2 | +7.8 [-4.7, +21.9] | -21.9 [-35.9, -6.2] | 11 | 6 | 6/12 | 59 |
| Lasting Intent 3 | +3.1 [-10.9, +17.2] | -26.6 [-42.2, -9.4] | 9 | 7 | 5/12 | 60 |
| Lasting Intent 4 | +9.4 [-6.2, +25.0] | -20.3 [-32.8, -7.8] | 13 | 7 | 5/12 | 60 |
| Future Value 1 | -1.6 [-9.4, +4.7] | -31.2 [-46.9, -14.1] | 2 | 3 | 9/12 | 31 |
| Future Value 2 | +1.6 [-4.7, +7.8] | -28.1 [-43.8, -10.9] | 3 | 2 | 10/12 | 33 |
| Future Value 3 | +4.7 [-3.1, +12.5] | -25.0 [-42.2, -6.2] | 5 | 2 | 10/12 | 39 |
| Future Value 4 | +4.7 [-6.2, +15.6] | -25.0 [-40.6, -9.4] | 7 | 4 | 8/12 | 44 |
| Shared Experience 1 | +4.7 [-3.1, +12.5] | -25.0 [-40.6, -7.8] | 5 | 2 | 10/12 | 37 |
| Shared Experience 2 | +0.0 [-9.4, +9.4] | -29.7 [-43.8, -14.1] | 5 | 5 | 7/12 | 51 |
| Shared Experience 3 | +4.7 [-7.8, +17.2] | -25.0 [-43.8, -4.7] | 9 | 6 | 6/12 | 63 |
| Shared Experience 4 | -7.8 [-20.3, +3.1] | -37.5 [-54.7, -17.2] | 4 | 9 | 3/12 | 64 |

## Verification

The Referee checked all 16 updates against the training manifest, independently reconstructed the schedule and terminal scores for 6,912 development starts and checked the 320 evaluation seeds for historical and development overlap. No checkpoint was selected on these tests. [Referee](v15_horizon_referee.py) · [Training ledger](v15-horizon/training.json) · [Baseline](v15-four/model.json)

The local run covered 12,160 starts and 1,894,756 recorded fight ticks at safety 50. Arena used native equipment. Browser trials used eight equipment strata and a separate matched staff fixture. [Starts](v15-horizon-referee/starts.json.gz) · [Loadouts](browser_qualifier.py) · [Scorecard](v15-horizon-referee/qualification.json)

The initial concurrent browser Wilderness run slowed under memory pressure. The Referee retained completed Arena and control trials and restarted the affected browser batches sequentially with two workers. It checked the generated fixtures against the same schedule, frozen model weights and paired openings before scoring. [Referee](v15_horizon_referee.py) · [Scorecard](v15-horizon-referee/qualification.json) · [Starts](v15-horizon-referee/starts.json.gz)

From this directory, verify the saved results, run the tests and reproduce the simulation separately. [Referee](v15_horizon_referee.py) · [Tests](test_v15_horizon_referee.py)

```sh
python3 v15_horizon_referee.py
python3 -m unittest test_v15_horizon_referee
scratch=$(mktemp -d)
python3 v15_horizon_referee.py --run "$scratch/run" --output "$scratch/results" --jobs 2 --pools 1
```
