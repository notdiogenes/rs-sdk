# Independent Referee · v16 · Sustained Intent

**Keep v14 · Break Contact as Frontier.** Training stalled after update 18 at depths 16–31. The first three batches in this band produced 27 verified disengagements and the next three produced 20. No individual batch reached the 20-of-192 threshold. The run stopped before a standard-distance training batch. [Training ledger](v15-sustain/training.json) · [Independent stopping check](v15_sustain_referee.py)

**Movement changed without a survival gain.** Across 4,608 standard Escape starts, the 18 trained checkpoints never opened a 12-tile gap or disengaged. On browser Escape starts, step 18 finished closer to the boundary 105 times out of 128, up from 41 at step 0. It finished with 37 knockout wins, down from 38. In Arena Escape it won 42 knockouts, the same total as step 0. [Starts](v15-sustain-referee/starts.json.gz) · [Scorecard](v15-sustain-referee/qualification.json)

**Step 18 gained ground in the matched staff test.** It won 21 of 64 starts, up from nine at step 0. The paired gain was 18.75 percentage points with a pointwise 95% interval from +4.69 to +31.25. Only three baseline wins carried over. Random Duel wins fell from 15 to 13, with an interval spanning zero. [Scorecard](v15-sustain-referee/qualification.json)

## Training distance and stopping decision

Training started from v16 · Lasting Intent update 4. Each row describes the preceding policy’s 192 Escape training starts, split evenly between venues. Training also included 192 Deathmatches per update. A band advances at 20 verified disengagements. Six consecutive batches below 20 in the same band trigger a stall if the last three counts total no more than the previous three. Reaching the standard opening calls for one full batch. The Referee independently reconstructed each decision. [Training](v15_sustain.py) · [Training ledger](v15-sustain/training.json) · [Referee](v15_sustain_referee.py)

| Update | Depth band | Arena / 96 | Browser / 96 | Combined / 192 | Decision |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 0–1 | 1 | 13 | 14 | repeat |
| 2 | 0–1 | 1 | 33 | 34 | advance |
| 3 | 2–3 | 0 | 24 | 24 | advance |
| 4 | 4–7 | 0 | 11 | 11 | repeat |
| 5 | 4–7 | 0 | 8 | 8 | repeat |
| 6 | 4–7 | 0 | 26 | 26 | advance |
| 7 | 8–15 | 0 | 7 | 7 | repeat |
| 8 | 8–15 | 0 | 6 | 6 | repeat |
| 9 | 8–15 | 0 | 18 | 18 | repeat |
| 10 | 8–15 | 0 | 9 | 9 | repeat |
| 11 | 8–15 | 0 | 13 | 13 | repeat |
| 12 | 8–15 | 0 | 30 | 30 | advance |
| 13 | 16–31 | 0 | 14 | 14 | repeat |
| 14 | 16–31 | 0 | 11 | 11 | repeat |
| 15 | 16–31 | 0 | 2 | 2 | repeat |
| 16 | 16–31 | 0 | 9 | 9 | repeat |
| 17 | 16–31 | 0 | 6 | 6 | repeat |
| 18 | 16–31 | 0 | 5 | 5 | stall |

## Standard openings against v14 · Break Contact

Step 0 is the frozen Lasting Intent checkpoint. Steps 1–18 are successive updates of Sustained Intent. Each v16 fighter uses the same vector across scenarios and samples at temperature 0.15. Every row faced v14, including the v14 control. The Referee used standard starting distances at every update, independently of training depth. [Referee](v15_sustain_referee.py) · [Baseline](v15-horizon/model.json) · [Decision model](../../../server/engine/tools/lockstep/v15-sequence.ts)

Each Wilderness score covers 128 starts in both seats, split evenly between levels 22 and 30. Each Duel score covers 64 starts. In browser trials the measured role used the combat assistant with the defender equipment in each seat. The rival used the simulator’s policy directly and pursued in Deathmatch mode during Escape. [Controller roles](../../../server/engine/tools/lockstep/mixed-fixture.ts) · [Loadouts](browser_qualifier.py) · [Browser Duel](../../../server/engine/test/sim/browser-qualification.sim.ts) · [Referee](v15_sustain_referee.py)

Escape gives half credit for survival and half for a verified logout or crossing the boundary yourself. Deathmatch and Duel count sole knockouts. Timeouts score zero. The 22 delayed double knockouts in Duel scored zero for both fighters. [Escape scoring](aligned_arena_referee.py) · [Browser Duel](../../../server/engine/test/sim/browser-qualification.sim.ts) · [Scorecard](v15-sustain-referee/qualification.json)

| Checkpoint | Arena Escape | Browser Escape | Arena Deathmatch | Browser Deathmatch | Random Duel | Staff Duel |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 59.4% | 85.5% | 49.2% | 32.0% | 32.8% | 42.2% |
| Step 0 | 16.4% | 14.8% | 42.2% | 28.1% | 23.4% | 14.1% |
| Step 1 | 17.2% | 15.6% | 41.4% | 27.3% | 21.9% | 10.9% |
| Step 2 | 16.8% | 17.2% | 35.9% | 28.1% | 17.2% | 28.1% |
| Step 3 | 17.6% | 15.6% | 35.9% | 25.0% | 26.6% | 28.1% |
| Step 4 | 17.2% | 16.4% | 39.1% | 32.8% | 23.4% | 23.4% |
| Step 5 | 16.8% | 16.0% | 40.6% | 24.2% | 20.3% | 23.4% |
| Step 6 | 16.4% | 13.3% | 43.8% | 23.4% | 18.8% | 25.0% |
| Step 7 | 18.8% | 14.8% | 43.8% | 29.7% | 18.8% | 23.4% |
| Step 8 | 16.4% | 16.0% | 41.4% | 28.9% | 23.4% | 21.9% |
| Step 9 | 14.8% | 15.2% | 40.6% | 28.1% | 18.8% | 26.6% |
| Step 10 | 17.6% | 15.6% | 41.4% | 24.2% | 21.9% | 23.4% |
| Step 11 | 17.2% | 11.7% | 37.5% | 24.2% | 18.8% | 28.1% |
| Step 12 | 18.0% | 14.1% | 39.8% | 27.3% | 18.8% | 26.6% |
| Step 13 | 18.4% | 17.2% | 40.6% | 25.8% | 20.3% | 34.4% |
| Step 14 | 17.2% | 16.8% | 42.2% | 25.0% | 21.9% | 34.4% |
| Step 15 | 18.4% | 17.2% | 39.1% | 28.1% | 23.4% | 23.4% |
| Step 16 | 18.0% | 14.5% | 42.2% | 25.0% | 18.8% | 26.6% |
| Step 17 | 17.2% | 14.1% | 42.2% | 25.8% | 21.9% | 26.6% |
| Step 18 | 16.4% | 14.5% | 40.6% | 25.8% | 20.3% | 32.8% |

## Escape outcomes

Survival excludes timeouts. Logout requires a verified clear gap. In the live browser the player handles logout. [Scoring](aligned_arena_referee.py) · [Browser release](UNIFIED-BROWSER.md) · [Scorecard](v15-sustain-referee/qualification.json)

| Checkpoint | Arena survived | Own exits | Logouts | Browser survived | Own exits | Logouts |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 76 | 32 | 44 | 111 | 0 | 108 |
| Step 0 | 42 | 0 | 0 | 38 | 0 | 0 |
| Step 1 | 44 | 0 | 0 | 40 | 0 | 0 |
| Step 2 | 43 | 0 | 0 | 44 | 0 | 0 |
| Step 3 | 45 | 0 | 0 | 40 | 0 | 0 |
| Step 4 | 44 | 0 | 0 | 42 | 0 | 0 |
| Step 5 | 43 | 0 | 0 | 41 | 0 | 0 |
| Step 6 | 42 | 0 | 0 | 34 | 0 | 0 |
| Step 7 | 48 | 0 | 0 | 38 | 0 | 0 |
| Step 8 | 42 | 0 | 0 | 41 | 0 | 0 |
| Step 9 | 38 | 0 | 0 | 39 | 0 | 0 |
| Step 10 | 45 | 0 | 0 | 40 | 0 | 0 |
| Step 11 | 44 | 0 | 0 | 30 | 0 | 0 |
| Step 12 | 46 | 0 | 0 | 36 | 0 | 0 |
| Step 13 | 47 | 0 | 0 | 44 | 0 | 0 |
| Step 14 | 44 | 0 | 0 | 43 | 0 | 0 |
| Step 15 | 47 | 0 | 0 | 44 | 0 | 0 |
| Step 16 | 46 | 0 | 0 | 37 | 0 | 0 |
| Step 17 | 44 | 0 | 0 | 36 | 0 | 0 |
| Step 18 | 42 | 0 | 0 | 37 | 0 | 0 |

## Movement and separation at standard depth

Columns count starts among 128 per venue. Walk counts at least one dispatched walking order. Closer counts a final position nearer the boundary than the opening position. Gap counts a recorded separation of at least 12 tiles at any point. These measures describe movement and do not by themselves establish a successful exit or safe logout. [Replay extraction](v15_sequence_referee.py) · [Scoring](aligned_arena_referee.py) · [Starts](v15-sustain-referee/starts.json.gz)

| Checkpoint | Arena walk | Closer | Gap | Browser walk | Closer | Gap |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 128 | 95 | 98 | 128 | 8 | 127 |
| Step 0 | 128 | 5 | 0 | 73 | 41 | 0 |
| Step 1 | 128 | 6 | 0 | 81 | 50 | 0 |
| Step 2 | 128 | 8 | 0 | 99 | 68 | 0 |
| Step 3 | 128 | 12 | 0 | 98 | 70 | 0 |
| Step 4 | 128 | 14 | 0 | 104 | 74 | 0 |
| Step 5 | 128 | 16 | 0 | 112 | 87 | 0 |
| Step 6 | 128 | 20 | 0 | 108 | 83 | 0 |
| Step 7 | 128 | 19 | 0 | 104 | 75 | 0 |
| Step 8 | 128 | 13 | 0 | 105 | 75 | 0 |
| Step 9 | 128 | 18 | 0 | 112 | 87 | 0 |
| Step 10 | 128 | 21 | 0 | 121 | 95 | 0 |
| Step 11 | 128 | 30 | 0 | 122 | 107 | 0 |
| Step 12 | 128 | 23 | 0 | 122 | 104 | 0 |
| Step 13 | 128 | 28 | 0 | 121 | 101 | 0 |
| Step 14 | 128 | 28 | 0 | 122 | 103 | 0 |
| Step 15 | 128 | 22 | 0 | 115 | 92 | 0 |
| Step 16 | 128 | 29 | 0 | 121 | 103 | 0 |
| Step 17 | 128 | 19 | 0 | 120 | 104 | 0 |
| Step 18 | 128 | 26 | 0 | 122 | 105 | 0 |

## Water staff at melee distance

Both players had the same standard spellbook, water staff, whip, food and runes. Eligible decisions count opportunities to select Snare one tile away. Requests count dispatches. A request cannot establish whether the spell landed. [Fixture](v15_duel.py) · [Decision audit](../../../server/engine/tools/lockstep/v15.ts) · [Scorecard](v15-sustain-referee/qualification.json)

| Checkpoint | Wins / 64 | Adjacent choices / eligible | Adjacent requests | All requests | Starts requesting Snare |
| --- | ---: | ---: | ---: | ---: | ---: |
| v14 | 27 | — | 0 | 36 | 36 |
| Step 0 | 9 | 9/4,651 | 9 | 11 | 11 |
| Step 1 | 7 | 9/4,695 | 9 | 10 | 9 |
| Step 2 | 18 | 15/4,679 | 15 | 16 | 15 |
| Step 3 | 18 | 18/4,693 | 18 | 19 | 19 |
| Step 4 | 15 | 27/4,483 | 27 | 28 | 23 |
| Step 5 | 15 | 42/4,266 | 42 | 44 | 35 |
| Step 6 | 16 | 31/4,344 | 31 | 32 | 28 |
| Step 7 | 15 | 27/4,557 | 27 | 28 | 25 |
| Step 8 | 14 | 28/4,640 | 28 | 29 | 24 |
| Step 9 | 17 | 26/4,482 | 26 | 27 | 24 |
| Step 10 | 15 | 18/4,536 | 18 | 19 | 17 |
| Step 11 | 18 | 40/4,483 | 40 | 42 | 30 |
| Step 12 | 17 | 25/4,373 | 25 | 26 | 22 |
| Step 13 | 22 | 25/4,364 | 25 | 27 | 22 |
| Step 14 | 22 | 22/4,480 | 22 | 23 | 18 |
| Step 15 | 15 | 14/4,620 | 14 | 15 | 15 |
| Step 16 | 17 | 18/4,503 | 18 | 19 | 16 |
| Step 17 | 17 | 13/4,619 | 13 | 15 | 14 |
| Step 18 | 21 | 19/4,578 | 19 | 21 | 20 |

## Wilderness scores by level

Each column covers 32 fresh seeds with both seats. The scorecard includes per-level paired intervals. [Scorecard](v15-sustain-referee/qualification.json)

| Checkpoint | Arena Escape 22 | Arena Escape 30 | Browser Escape 22 | Browser Escape 30 | Arena Deathmatch 22 | Arena Deathmatch 30 | Browser Deathmatch 22 | Browser Deathmatch 30 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 100.0% | 18.8% | 74.2% | 96.9% | 48.4% | 50.0% | 34.4% | 29.7% |
| Step 0 | 19.5% | 13.3% | 14.1% | 15.6% | 42.2% | 42.2% | 28.1% | 28.1% |
| Step 1 | 21.1% | 13.3% | 16.4% | 14.8% | 43.8% | 39.1% | 29.7% | 25.0% |
| Step 2 | 20.3% | 13.3% | 20.3% | 14.1% | 37.5% | 34.4% | 28.1% | 28.1% |
| Step 3 | 20.3% | 14.8% | 18.8% | 12.5% | 37.5% | 34.4% | 23.4% | 26.6% |
| Step 4 | 21.9% | 12.5% | 18.8% | 14.1% | 43.8% | 34.4% | 31.2% | 34.4% |
| Step 5 | 20.3% | 13.3% | 18.8% | 13.3% | 45.3% | 35.9% | 25.0% | 23.4% |
| Step 6 | 21.1% | 11.7% | 14.8% | 11.7% | 48.4% | 39.1% | 20.3% | 26.6% |
| Step 7 | 23.4% | 14.1% | 15.6% | 14.1% | 46.9% | 40.6% | 25.0% | 34.4% |
| Step 8 | 20.3% | 12.5% | 18.8% | 13.3% | 43.8% | 39.1% | 31.2% | 26.6% |
| Step 9 | 19.5% | 10.2% | 18.0% | 12.5% | 45.3% | 35.9% | 29.7% | 26.6% |
| Step 10 | 20.3% | 14.8% | 15.6% | 15.6% | 42.2% | 40.6% | 25.0% | 23.4% |
| Step 11 | 20.3% | 14.1% | 12.5% | 10.9% | 37.5% | 37.5% | 25.0% | 23.4% |
| Step 12 | 21.1% | 14.8% | 14.1% | 14.1% | 39.1% | 40.6% | 31.2% | 23.4% |
| Step 13 | 20.3% | 16.4% | 17.2% | 17.2% | 42.2% | 39.1% | 25.0% | 26.6% |
| Step 14 | 19.5% | 14.8% | 17.2% | 16.4% | 43.8% | 40.6% | 26.6% | 23.4% |
| Step 15 | 23.4% | 13.3% | 20.3% | 14.1% | 40.6% | 37.5% | 29.7% | 26.6% |
| Step 16 | 20.3% | 15.6% | 18.0% | 10.9% | 45.3% | 39.1% | 23.4% | 26.6% |
| Step 17 | 20.3% | 14.1% | 14.1% | 14.1% | 46.9% | 37.5% | 23.4% | 28.1% |
| Step 18 | 18.8% | 14.1% | 15.6% | 13.3% | 43.8% | 37.5% | 31.2% | 20.3% |

## Timeouts

All timeouts count in the denominator. The second number in browser and Duel columns counts the subset that timed out before contact. Arena does not report the same contact field. [Scorecard](v15-sustain-referee/qualification.json) · [Referee](v15_sustain_referee.py)

| Checkpoint | Arena Escape | Browser Escape | Arena Deathmatch | Browser Deathmatch | Random Duel | Staff Duel |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 0 | 0 / 0 | 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Step 0 | 0 | 0 / 0 | 0 | 6 / 0 | 0 / 0 | 0 / 0 |
| Step 1 | 0 | 0 / 0 | 0 | 8 / 0 | 0 / 0 | 0 / 0 |
| Step 2 | 0 | 2 / 0 | 0 | 11 / 0 | 0 / 0 | 0 / 0 |
| Step 3 | 0 | 2 / 0 | 0 | 11 / 0 | 0 / 0 | 0 / 0 |
| Step 4 | 0 | 0 / 0 | 0 | 8 / 0 | 0 / 0 | 0 / 0 |
| Step 5 | 0 | 0 / 0 | 0 | 9 / 0 | 0 / 0 | 0 / 0 |
| Step 6 | 0 | 2 / 0 | 0 | 11 / 0 | 0 / 0 | 0 / 0 |
| Step 7 | 0 | 0 / 0 | 0 | 9 / 0 | 0 / 0 | 0 / 0 |
| Step 8 | 0 | 0 / 0 | 0 | 9 / 0 | 0 / 0 | 0 / 0 |
| Step 9 | 0 | 3 / 0 | 0 | 13 / 0 | 0 / 0 | 0 / 0 |
| Step 10 | 0 | 5 / 0 | 0 | 17 / 0 | 0 / 0 | 0 / 0 |
| Step 11 | 0 | 10 / 0 | 0 | 16 / 0 | 0 / 0 | 0 / 0 |
| Step 12 | 0 | 11 / 0 | 0 | 18 / 0 | 0 / 0 | 0 / 0 |
| Step 13 | 0 | 2 / 0 | 0 | 16 / 0 | 0 / 0 | 0 / 0 |
| Step 14 | 0 | 4 / 0 | 0 | 9 / 0 | 0 / 0 | 0 / 0 |
| Step 15 | 0 | 5 / 0 | 0 | 11 / 0 | 0 / 0 | 0 / 0 |
| Step 16 | 0 | 6 / 0 | 0 | 13 / 0 | 0 / 0 | 0 / 0 |
| Step 17 | 0 | 3 / 0 | 0 | 14 / 0 | 0 / 0 | 0 / 0 |
| Step 18 | 0 | 7 / 0 | 0 | 9 / 0 | 0 / 0 | 0 / 0 |

## Paired changes and retained wins

Changes are percentage points with pointwise 95% bootstrap intervals. Each of 10,000 draws resamples whole seeds within each level, keeping both seats together. The v14 column uses v14 in the measured role as the reference. There is no adjustment for multiple comparisons. Treat individual differences as exploratory. [Estimator](v15_sequence_referee.py) · [Scorecard](v15-sustain-referee/qualification.json)

Better and worse count starts whose terminal score changed relative to step 0. Retained wins count baseline knockouts won again on the same seeds and seats. The final column counts starts whose command digest changed relative to step 0. [Retention calculation](v15_retention_referee.py) · [Scorecard](v15-sustain-referee/qualification.json)

### Arena Escape

| Checkpoint | Change from step 0 | Change from v14 | Better | Worse | Retained wins | Changed commands |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Step 0 | — | -43.0 [-48.4, -37.5] | — | — | — | — |
| Step 1 | +0.8 [-0.8, +2.3] | -42.2 [-48.0, -36.7] | 3 | 1 | 41/42 | 128 |
| Step 2 | +0.4 [-1.6, +2.3] | -42.6 [-48.8, -36.7] | 4 | 3 | 39/42 | 128 |
| Step 3 | +1.2 [-1.2, +3.5] | -41.8 [-48.0, -35.9] | 6 | 3 | 39/42 | 128 |
| Step 4 | +0.8 [-1.2, +2.7] | -42.2 [-48.0, -36.7] | 5 | 3 | 39/42 | 128 |
| Step 5 | +0.4 [-2.0, +2.7] | -42.6 [-48.4, -37.5] | 6 | 5 | 37/42 | 128 |
| Step 6 | +0.0 [-2.7, +2.7] | -43.0 [-48.8, -37.5] | 7 | 7 | 35/42 | 128 |
| Step 7 | +2.3 [+0.0, +5.1] | -40.6 [-46.5, -35.2] | 9 | 3 | 39/42 | 128 |
| Step 8 | +0.0 [-2.0, +2.0] | -43.0 [-49.2, -37.1] | 4 | 4 | 38/42 | 128 |
| Step 9 | -1.6 [-3.5, +0.4] | -44.5 [-50.4, -39.1] | 2 | 6 | 36/42 | 128 |
| Step 10 | +1.2 [-1.6, +3.9] | -41.8 [-48.0, -35.9] | 8 | 5 | 37/42 | 128 |
| Step 11 | +0.8 [-2.3, +3.9] | -42.2 [-48.0, -36.7] | 8 | 6 | 36/42 | 128 |
| Step 12 | +1.6 [-2.3, +5.5] | -41.4 [-47.3, -35.9] | 14 | 10 | 32/42 | 128 |
| Step 13 | +2.0 [-2.0, +5.9] | -41.0 [-47.3, -35.2] | 14 | 9 | 33/42 | 128 |
| Step 14 | +0.8 [-2.7, +4.3] | -42.2 [-48.0, -36.7] | 12 | 10 | 32/42 | 128 |
| Step 15 | +2.0 [-1.6, +5.5] | -41.0 [-47.3, -35.2] | 13 | 8 | 34/42 | 128 |
| Step 16 | +1.6 [-2.3, +5.5] | -41.4 [-47.7, -35.5] | 13 | 9 | 33/42 | 128 |
| Step 17 | +0.8 [-2.3, +3.9] | -42.2 [-48.0, -36.3] | 9 | 7 | 35/42 | 128 |
| Step 18 | +0.0 [-3.5, +3.5] | -43.0 [-49.2, -37.1] | 11 | 11 | 31/42 | 128 |

### Browser Escape

| Checkpoint | Change from step 0 | Change from v14 | Better | Worse | Retained wins | Changed commands |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Step 0 | — | -70.7 [-77.7, -63.7] | — | — | — | — |
| Step 1 | +0.8 [-1.2, +3.1] | -69.9 [-77.0, -62.5] | 5 | 3 | 35/38 | 105 |
| Step 2 | +2.3 [-1.2, +5.9] | -68.4 [-75.0, -61.3] | 13 | 7 | 31/38 | 119 |
| Step 3 | +0.8 [-2.0, +3.5] | -69.9 [-76.6, -63.3] | 9 | 7 | 31/38 | 118 |
| Step 4 | +1.6 [-1.6, +4.3] | -69.1 [-75.8, -62.1] | 10 | 6 | 32/38 | 125 |
| Step 5 | +1.2 [-2.7, +4.7] | -69.5 [-76.2, -62.5] | 12 | 9 | 29/38 | 127 |
| Step 6 | -1.6 [-4.7, +1.2] | -72.3 [-78.5, -65.6] | 5 | 9 | 29/38 | 127 |
| Step 7 | +0.0 [-3.5, +3.1] | -70.7 [-77.3, -64.1] | 8 | 8 | 30/38 | 127 |
| Step 8 | +1.2 [-3.1, +5.1] | -69.5 [-76.2, -62.9] | 13 | 10 | 28/38 | 125 |
| Step 9 | +0.4 [-3.1, +3.9] | -70.3 [-76.6, -64.1] | 12 | 11 | 27/38 | 125 |
| Step 10 | +0.8 [-2.7, +4.3] | -69.9 [-76.6, -62.9] | 11 | 9 | 29/38 | 125 |
| Step 11 | -3.1 [-6.6, +0.4] | -73.8 [-80.1, -67.2] | 7 | 15 | 23/38 | 128 |
| Step 12 | -0.8 [-4.3, +2.7] | -71.5 [-77.7, -64.8] | 11 | 13 | 25/38 | 126 |
| Step 13 | +2.3 [-2.0, +6.6] | -68.4 [-75.0, -61.3] | 16 | 10 | 28/38 | 127 |
| Step 14 | +2.0 [-1.2, +5.5] | -68.8 [-75.4, -61.7] | 13 | 8 | 30/38 | 128 |
| Step 15 | +2.3 [-2.0, +6.6] | -68.4 [-75.0, -61.3] | 17 | 11 | 27/38 | 125 |
| Step 16 | -0.4 [-4.3, +3.5] | -71.1 [-77.7, -64.5] | 12 | 13 | 25/38 | 127 |
| Step 17 | -0.8 [-3.9, +2.3] | -71.5 [-78.1, -64.8] | 6 | 8 | 30/38 | 127 |
| Step 18 | -0.4 [-3.9, +3.1] | -71.1 [-77.7, -64.5] | 8 | 9 | 29/38 | 127 |

### Arena Deathmatch

| Checkpoint | Change from step 0 | Change from v14 | Better | Worse | Retained wins | Changed commands |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Step 0 | — | -7.0 [-14.1, +0.0] | — | — | — | — |
| Step 1 | -0.8 [-4.7, +3.1] | -7.8 [-15.6, +0.0] | 3 | 4 | 50/54 | 125 |
| Step 2 | -6.2 [-12.5, -0.8] | -13.3 [-21.1, -5.5] | 4 | 12 | 42/54 | 128 |
| Step 3 | -6.2 [-12.5, -0.8] | -13.3 [-21.9, -4.7] | 3 | 11 | 43/54 | 128 |
| Step 4 | -3.1 [-8.6, +2.3] | -10.2 [-18.0, -2.3] | 5 | 9 | 45/54 | 128 |
| Step 5 | -1.6 [-7.0, +3.9] | -8.6 [-16.4, -1.6] | 7 | 9 | 45/54 | 128 |
| Step 6 | +1.6 [-4.7, +7.8] | -5.5 [-13.3, +2.3] | 11 | 9 | 45/54 | 128 |
| Step 7 | +1.6 [-4.7, +7.8] | -5.5 [-13.3, +2.3] | 9 | 7 | 47/54 | 128 |
| Step 8 | -0.8 [-5.5, +3.9] | -7.8 [-15.6, +0.0] | 4 | 5 | 49/54 | 128 |
| Step 9 | -1.6 [-7.0, +3.9] | -8.6 [-16.4, +0.0] | 6 | 8 | 46/54 | 128 |
| Step 10 | -0.8 [-7.0, +5.5] | -7.8 [-15.6, +0.0] | 9 | 10 | 44/54 | 128 |
| Step 11 | -4.7 [-11.7, +2.3] | -11.7 [-19.5, -3.9] | 9 | 15 | 39/54 | 128 |
| Step 12 | -2.3 [-8.6, +4.7] | -9.4 [-16.4, -2.3] | 11 | 14 | 40/54 | 128 |
| Step 13 | -1.6 [-7.8, +4.7] | -8.6 [-16.4, -0.8] | 9 | 11 | 43/54 | 128 |
| Step 14 | +0.0 [-6.2, +6.2] | -7.0 [-15.6, +1.6] | 11 | 11 | 43/54 | 128 |
| Step 15 | -3.1 [-8.6, +2.3] | -10.2 [-18.8, -1.6] | 6 | 10 | 44/54 | 128 |
| Step 16 | +0.0 [-6.2, +6.2] | -7.0 [-15.6, +0.8] | 10 | 10 | 44/54 | 128 |
| Step 17 | +0.0 [-5.5, +5.5] | -7.0 [-14.8, +0.8] | 10 | 10 | 44/54 | 128 |
| Step 18 | -1.6 [-7.8, +4.7] | -8.6 [-16.4, -0.8] | 9 | 11 | 43/54 | 128 |

### Browser Deathmatch

| Checkpoint | Change from step 0 | Change from v14 | Better | Worse | Retained wins | Changed commands |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Step 0 | — | -3.9 [-13.3, +5.5] | — | — | — | — |
| Step 1 | -0.8 [-7.0, +4.7] | -4.7 [-13.3, +3.1] | 6 | 7 | 29/36 | 116 |
| Step 2 | +0.0 [-5.5, +4.7] | -3.9 [-12.5, +3.9] | 7 | 7 | 29/36 | 125 |
| Step 3 | -3.1 [-8.6, +1.6] | -7.0 [-15.6, +1.6] | 3 | 7 | 29/36 | 121 |
| Step 4 | +4.7 [-0.8, +10.2] | +0.8 [-7.0, +8.6] | 10 | 4 | 32/36 | 127 |
| Step 5 | -3.9 [-10.9, +3.1] | -7.8 [-16.4, +0.0] | 6 | 11 | 25/36 | 127 |
| Step 6 | -4.7 [-10.9, +0.8] | -8.6 [-16.4, -0.8] | 5 | 11 | 25/36 | 127 |
| Step 7 | +1.6 [-3.1, +6.2] | -2.3 [-10.9, +6.2] | 6 | 4 | 32/36 | 126 |
| Step 8 | +0.8 [-3.9, +5.5] | -3.1 [-10.9, +4.7] | 7 | 6 | 30/36 | 124 |
| Step 9 | +0.0 [-6.2, +5.5] | -3.9 [-11.7, +3.1] | 7 | 7 | 29/36 | 125 |
| Step 10 | -3.9 [-10.9, +3.1] | -7.8 [-16.4, +0.0] | 9 | 14 | 22/36 | 126 |
| Step 11 | -3.9 [-11.7, +3.1] | -7.8 [-15.6, +0.0] | 6 | 11 | 25/36 | 128 |
| Step 12 | -0.8 [-7.8, +5.5] | -4.7 [-14.1, +4.7] | 8 | 9 | 27/36 | 127 |
| Step 13 | -2.3 [-9.4, +3.9] | -6.2 [-14.8, +2.3] | 7 | 10 | 26/36 | 127 |
| Step 14 | -3.1 [-10.2, +3.9] | -7.0 [-14.8, +0.0] | 8 | 12 | 24/36 | 127 |
| Step 15 | +0.0 [-5.5, +4.7] | -3.9 [-12.5, +4.7] | 6 | 6 | 30/36 | 125 |
| Step 16 | -3.1 [-10.2, +3.9] | -7.0 [-15.6, +0.8] | 8 | 12 | 24/36 | 126 |
| Step 17 | -2.3 [-7.8, +3.1] | -6.2 [-14.8, +1.6] | 5 | 8 | 28/36 | 126 |
| Step 18 | -2.3 [-9.4, +3.9] | -6.2 [-14.8, +1.6] | 7 | 10 | 26/36 | 126 |

### Random Duel

| Checkpoint | Change from step 0 | Change from v14 | Better | Worse | Retained wins | Changed commands |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Step 0 | — | -9.4 [-21.9, +3.1] | — | — | — | — |
| Step 1 | -1.6 [-6.2, +3.1] | -10.9 [-23.4, +0.0] | 1 | 2 | 13/15 | 56 |
| Step 2 | -6.2 [-15.6, +3.1] | -15.6 [-28.1, -4.7] | 2 | 6 | 9/15 | 61 |
| Step 3 | +3.1 [-4.7, +10.9] | -6.2 [-20.3, +6.2] | 4 | 2 | 13/15 | 61 |
| Step 4 | +0.0 [-9.4, +7.8] | -9.4 [-20.3, +1.6] | 4 | 4 | 11/15 | 62 |
| Step 5 | -3.1 [-9.4, +3.1] | -12.5 [-26.6, +1.6] | 1 | 3 | 12/15 | 64 |
| Step 6 | -4.7 [-10.9, +1.6] | -14.1 [-26.6, -1.6] | 2 | 5 | 10/15 | 63 |
| Step 7 | -4.7 [-14.1, +3.1] | -14.1 [-26.6, -3.1] | 1 | 4 | 11/15 | 62 |
| Step 8 | +0.0 [-7.8, +7.8] | -9.4 [-23.4, +3.1] | 4 | 4 | 11/15 | 62 |
| Step 9 | -4.7 [-14.1, +3.1] | -14.1 [-26.6, -3.1] | 2 | 5 | 10/15 | 62 |
| Step 10 | -1.6 [-6.2, +3.1] | -10.9 [-23.4, +1.6] | 1 | 2 | 13/15 | 63 |
| Step 11 | -4.7 [-17.2, +6.2] | -14.1 [-29.7, +0.0] | 4 | 7 | 8/15 | 64 |
| Step 12 | -4.7 [-12.5, +3.1] | -14.1 [-28.1, -1.6] | 2 | 5 | 10/15 | 63 |
| Step 13 | -3.1 [-7.8, +0.0] | -12.5 [-23.4, -3.1] | 0 | 2 | 13/15 | 63 |
| Step 14 | -1.6 [-10.9, +6.2] | -10.9 [-23.4, +0.0] | 2 | 3 | 12/15 | 63 |
| Step 15 | +0.0 [-6.2, +6.2] | -9.4 [-21.9, +1.6] | 2 | 2 | 13/15 | 62 |
| Step 16 | -4.7 [-10.9, +1.6] | -14.1 [-26.6, -1.6] | 1 | 4 | 11/15 | 63 |
| Step 17 | -1.6 [-7.8, +4.7] | -10.9 [-23.4, +0.0] | 2 | 3 | 12/15 | 62 |
| Step 18 | -3.1 [-9.4, +3.1] | -12.5 [-25.0, -1.6] | 1 | 3 | 12/15 | 64 |

### Staff Duel

| Checkpoint | Change from step 0 | Change from v14 | Better | Worse | Retained wins | Changed commands |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Step 0 | — | -28.1 [-42.2, -14.1] | — | — | — | — |
| Step 1 | -3.1 [-12.5, +4.7] | -31.2 [-45.3, -17.2] | 3 | 5 | 4/9 | 28 |
| Step 2 | +14.1 [+1.6, +28.1] | -14.1 [-28.1, +0.0] | 13 | 4 | 5/9 | 59 |
| Step 3 | +14.1 [+3.1, +26.6] | -14.1 [-29.7, +1.6] | 11 | 2 | 7/9 | 54 |
| Step 4 | +9.4 [-3.1, +21.9] | -18.8 [-34.4, -3.1] | 10 | 4 | 5/9 | 62 |
| Step 5 | +9.4 [-3.1, +23.4] | -18.8 [-35.9, -1.6] | 12 | 6 | 3/9 | 63 |
| Step 6 | +10.9 [-1.6, +23.4] | -17.2 [-32.8, -1.6] | 12 | 5 | 4/9 | 63 |
| Step 7 | +9.4 [-1.6, +21.9] | -18.8 [-32.8, -3.1] | 11 | 5 | 4/9 | 61 |
| Step 8 | +7.8 [-3.2, +20.3] | -20.3 [-32.8, -7.8] | 9 | 4 | 5/9 | 59 |
| Step 9 | +12.5 [+0.0, +25.0] | -15.6 [-29.7, -1.6] | 13 | 5 | 4/9 | 61 |
| Step 10 | +9.4 [-3.1, +23.4] | -18.8 [-32.8, -4.7] | 13 | 7 | 2/9 | 62 |
| Step 11 | +14.1 [+1.6, +26.6] | -14.1 [-26.6, +0.0] | 16 | 7 | 2/9 | 64 |
| Step 12 | +12.5 [+0.0, +25.0] | -15.6 [-28.1, -3.1] | 13 | 5 | 4/9 | 61 |
| Step 13 | +20.3 [+6.2, +34.4] | -7.8 [-21.9, +6.2] | 17 | 4 | 5/9 | 62 |
| Step 14 | +20.3 [+7.8, +34.4] | -7.8 [-20.3, +4.7] | 16 | 3 | 6/9 | 61 |
| Step 15 | +9.4 [-3.1, +23.4] | -18.8 [-34.4, -3.1] | 11 | 5 | 4/9 | 58 |
| Step 16 | +12.5 [+0.0, +26.6] | -15.6 [-26.6, -3.1] | 14 | 6 | 3/9 | 62 |
| Step 17 | +12.5 [+1.6, +23.4] | -15.6 [-31.2, +0.0] | 13 | 5 | 4/9 | 61 |
| Step 18 | +18.8 [+4.7, +31.2] | -9.4 [-25.0, +7.8] | 18 | 6 | 3/9 | 63 |

## Verification

The Referee checked all 18 updates against the final training manifest and reconstructed the schedule and terminal scores for 6,912 development starts. It checked the 320 evaluation seeds against earlier campaigns, including the previous depth probe, then reused these openings across checkpoints. Training decisions use development outcomes only. [Referee](v15_sustain_referee.py) · [Training ledger](v15-sustain/training.json) · [Previous probe](v15-horizon/depth.json)

The local run covered 12,800 starts and 2,224,735 recorded fight ticks at safety 50. Arena used native equipment. Browser trials used eight equipment strata and a separate matched staff fixture. [Starts](v15-sustain-referee/starts.json.gz) · [Loadouts](browser_qualifier.py) · [Scorecard](v15-sustain-referee/qualification.json)

From this directory, verify the saved results, run the tests and reproduce the simulation separately. [Referee](v15_sustain_referee.py) · [Tests](test_v15_sustain_referee.py)

```sh
python3 v15_sustain_referee.py
python3 -m unittest test_v15_sustain_referee
scratch=$(mktemp -d)
python3 v15_sustain_referee.py --run "$scratch/run" --output "$scratch/results" --jobs 2
```
