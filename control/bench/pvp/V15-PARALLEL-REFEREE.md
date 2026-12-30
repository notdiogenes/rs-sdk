# Independent Referee · v15 · Parallel Starts

**Keep v14 · Break Contact as Frontier.** Against the same v14 pursuer, step 26 of Parallel Starts scored 18.75% in Arena Escape and 10.94% in browser Escape. The v14 control scored 60.16% and 82.42%. Step 26 had no Arena disengagements. In browser trials it logged out four times and never crossed the boundary in 128 starts. [Scorecard](v15-parallel-referee/qualification.json)

**At the same budget, neither schedule had a clear advantage.** After 18 updates, Parallel Starts scored 1.95 percentage points above Sustained Intent on Arena Escape and 0.39 higher on browser Escape. Step 18 recorded one browser exit and one verified logout. The paired intervals for all six comparisons to Sustained Intent included zero. [Scorecard](v15-parallel-referee/qualification.json) · [Pooled ledger](v15-sustain/training.json)

**The policy moved south in both scenarios.** From step 0 to 26, median progress toward the boundary in browser Escape rose from 0 to 24.5 tiles. In browser Deathmatch it rose from 2 to 23.5 tiles. Deathmatch timeouts there increased from 0 to 33 of 128 and wins fell from 40 to 27. The paired win-rate change was −10.2 percentage points, with a pointwise 95% interval of −19.5 to −0.8. The comparison cannot establish whether movement caused those losses. [Starts](v15-parallel-referee/starts.json.gz) · [Scorecard](v15-parallel-referee/qualification.json)

**Water-staff Duel retained a gain over the starting policy.** Step 26 won 20 of 64, up from 9 at step 0. It requested Snare 32 times, including 26 adjacent requests. The gain was 17.2 percentage points, with a pointwise 95% interval from 6.25 to 28.125. Pooled 18 won 25 of 64 and v14 won 24. Both paired intervals for step 26 against those controls include zero. [Scorecard](v15-parallel-referee/qualification.json)

**Disengagement was rare at standard distance.** Across 26 updates, Arena recorded a single verified logout at step 24 and no exits. Browser recorded 8 exits and 40 verified logouts on 18 distinct seeds. Each venue reused the same 128 openings across updates, so these are repeated observations. [Starts](v15-parallel-referee/starts.json.gz)

## Independent starting distances

The two venues shared a policy. Each venue had 96 Escape starts and 96 Deathmatches per training update. Each advanced independently after at least 10 verified disengagements in its 96 Escape starts. The counts below are training outcomes collected before the corresponding update. [Training](v15_parallel.py) · [Training ledger](v15-parallel/training.json)

Each venue compares the last three counts to the preceding three in the same band after six consecutive misses. An equal or smaller total marks a stall. A stalled venue keeps participating and can advance while the other venue progresses. Training ends when both venues simultaneously report a stall or a full-distance batch. The Referee independently reconstructed every venue and joint decision. [Referee](v15_parallel_referee.py) · [Training ledger](v15-parallel/training.json)

| Update | Arena depth | Away / 96 | Decision | Browser depth | Away / 96 | Decision | Joint status |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0–1 | 1 | repeat | 0–1 | 13 | advance | repeat |
| 2 | 0–1 | 1 | repeat | 2–3 | 10 | advance | repeat |
| 3 | 0–1 | 5 | repeat | 4–7 | 10 | advance | repeat |
| 4 | 0–1 | 8 | repeat | 8–15 | 3 | repeat | repeat |
| 5 | 0–1 | 19 | advance | 8–15 | 7 | repeat | repeat |
| 6 | 2–3 | 6 | repeat | 8–15 | 16 | advance | repeat |
| 7 | 2–3 | 13 | advance | 16–31 | 2 | repeat | repeat |
| 8 | 4–7 | 1 | repeat | 16–31 | 7 | repeat | repeat |
| 9 | 4–7 | 3 | repeat | 16–31 | 16 | advance | repeat |
| 10 | 4–7 | 8 | repeat | 32–63 | 3 | repeat | repeat |
| 11 | 4–7 | 37 | advance | 32–63 | 2 | repeat | repeat |
| 12 | 8–15 | 17 | advance | 32–63 | 8 | repeat | repeat |
| 13 | 16–31 | 2 | repeat | 32–63 | 11 | advance | repeat |
| 14 | 16–31 | 0 | repeat | 64–127 | 1 | repeat | repeat |
| 15 | 16–31 | 1 | repeat | 64–127 | 0 | repeat | repeat |
| 16 | 16–31 | 4 | repeat | 64–127 | 1 | repeat | repeat |
| 17 | 16–31 | 2 | repeat | 64–127 | 0 | repeat | repeat |
| 18 | 16–31 | 4 | repeat | 64–127 | 4 | repeat | repeat |
| 19 | 16–31 | 15 | advance | 64–127 | 2 | repeat | repeat |
| 20 | 32–63 | 4 | repeat | 64–127 | 6 | repeat | repeat |
| 21 | 32–63 | 5 | repeat | 64–127 | 7 | repeat | repeat |
| 22 | 32–63 | 17 | advance | 64–127 | 5 | repeat | repeat |
| 23 | 64–127 | 4 | repeat | 64–127 | 7 | repeat | repeat |
| 24 | 64–127 | 10 | advance | 64–127 | 5 | repeat | repeat |
| 25 | Standard | 12 | full | 64–127 | 7 | repeat | repeat |
| 26 | Standard | 24 | full | 64–127 | 7 | stall | stall |

## Standard openings against v14 · Break Contact

Step 0 is v15 · Lasting Intent update 4. Steps 1–26 are successive updates of v15 · Parallel Starts. Pooled 18 is v15 · Sustained Intent update 18 from the earlier run that combined the venues’ disengagement counts. Every row faced v14, including the v14 control. Each v15 fighter used one vector across all scenarios with sampling temperature 0.15. [Referee](v15_parallel_referee.py) · [Starting bank](v15-horizon/model.json) · [Pooled training](v15_sustain.py) · [Decision model](../../../server/engine/tools/lockstep/v15-sequence.ts)

The two training runs deliberately shared development seeds. Their first updates produced identical weights. The pooled comparison uses the earlier run’s final checkpoint, so the update counts may differ. The Referee used fresh common openings at standard distances for all rows. [Parallel weights](v15-parallel/model.json) · [Pooled weights](v15-sustain/model.json) · [Referee](v15_parallel_referee.py)

Each Wilderness score covers 128 starts in both seats, split evenly between levels 22 and 30. Each Duel score covers 64 starts. In browser trials the measured role used the combat assistant with the defender equipment in each seat. The rival used the simulator’s policy directly and pursued in Deathmatch mode during Escape. [Controller roles](../../../server/engine/tools/lockstep/mixed-fixture.ts) · [Loadouts](browser_qualifier.py) · [Browser Duel](../../../server/engine/test/sim/browser-qualification.sim.ts) · [Referee](v15_parallel_referee.py)

Escape gives half credit for survival and half for a verified logout or crossing the boundary yourself. Deathmatch and Duel count sole knockouts. Timeouts score zero. The 43 delayed double knockouts in Duel scored zero for both fighters. [Escape scoring](aligned_arena_referee.py) · [Browser Duel](../../../server/engine/test/sim/browser-qualification.sim.ts) · [Scorecard](v15-parallel-referee/qualification.json)

| Checkpoint | Arena Escape | Browser Escape | Arena Deathmatch | Browser Deathmatch | Random Duel | Staff Duel |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 60.2% | 82.4% | 50.0% | 25.8% | 32.8% | 37.5% |
| Step 0 | 21.5% | 15.2% | 44.5% | 31.2% | 29.7% | 14.1% |
| Pooled 18 | 19.5% | 14.1% | 48.4% | 28.9% | 28.1% | 39.1% |
| Step 1 | 22.3% | 14.8% | 46.9% | 30.5% | 29.7% | 15.6% |
| Step 2 | 21.9% | 15.6% | 47.7% | 32.0% | 34.4% | 23.4% |
| Step 3 | 19.1% | 16.0% | 48.4% | 35.9% | 35.9% | 14.1% |
| Step 4 | 19.5% | 14.8% | 45.3% | 28.1% | 34.4% | 32.8% |
| Step 5 | 21.1% | 14.5% | 40.6% | 28.9% | 32.8% | 26.6% |
| Step 6 | 19.9% | 13.3% | 49.2% | 24.2% | 37.5% | 20.3% |
| Step 7 | 18.8% | 15.2% | 53.1% | 27.3% | 28.1% | 32.8% |
| Step 8 | 20.7% | 15.6% | 46.1% | 22.7% | 25.0% | 32.8% |
| Step 9 | 22.3% | 14.8% | 40.6% | 22.7% | 26.6% | 28.1% |
| Step 10 | 23.4% | 16.4% | 38.3% | 28.1% | 26.6% | 28.1% |
| Step 11 | 20.7% | 15.2% | 39.1% | 30.5% | 29.7% | 37.5% |
| Step 12 | 21.9% | 14.5% | 38.3% | 27.3% | 21.9% | 35.9% |
| Step 13 | 21.9% | 14.8% | 43.8% | 29.7% | 28.1% | 42.2% |
| Step 14 | 23.8% | 13.7% | 46.1% | 23.4% | 29.7% | 37.5% |
| Step 15 | 20.3% | 14.5% | 38.3% | 28.9% | 31.2% | 31.2% |
| Step 16 | 22.7% | 12.5% | 43.8% | 25.8% | 31.2% | 39.1% |
| Step 17 | 23.0% | 16.0% | 44.5% | 26.6% | 29.7% | 34.4% |
| Step 18 | 21.5% | 14.5% | 42.2% | 25.8% | 31.2% | 46.9% |
| Step 19 | 20.7% | 15.6% | 40.6% | 25.8% | 29.7% | 32.8% |
| Step 20 | 19.9% | 14.5% | 42.2% | 26.6% | 29.7% | 34.4% |
| Step 21 | 19.1% | 15.6% | 47.7% | 18.8% | 29.7% | 42.2% |
| Step 22 | 21.1% | 13.3% | 45.3% | 23.4% | 35.9% | 40.6% |
| Step 23 | 18.8% | 13.7% | 41.4% | 20.3% | 32.8% | 42.2% |
| Step 24 | 20.3% | 14.5% | 39.1% | 23.4% | 25.0% | 53.1% |
| Step 25 | 16.8% | 16.4% | 42.2% | 16.4% | 32.8% | 51.6% |
| Step 26 | 18.8% | 10.9% | 35.2% | 21.1% | 26.6% | 31.2% |

## Equal training budget

Each policy had 6,912 development starts over 18 updates. This comparison uses the same 320 held-out seeds and v14 opponents on both sides. Differences are Parallel Starts minus Sustained Intent, in percentage points with pointwise 95% intervals. [Pooled ledger](v15-sustain/training.json) · [Training ledger](v15-parallel/training.json) · [Scorecard](v15-parallel-referee/qualification.json)

| Scenario | Pooled 18 | Step 18 | Difference [95% interval] |
| --- | ---: | ---: | ---: |
| Arena Escape | 19.5% | 21.5% | +2.0 [-3.1, +7.0] |
| Browser Escape | 14.1% | 14.5% | +0.4 [-3.1, +3.9] |
| Arena Deathmatch | 48.4% | 42.2% | -6.2 [-17.2, +4.7] |
| Browser Deathmatch | 28.9% | 25.8% | -3.1 [-10.9, +4.7] |
| Random Duel | 28.1% | 31.2% | +3.1 [-6.2, +14.1] |
| Staff Duel | 39.1% | 46.9% | +7.8 [-10.9, +26.6] |

## Escape outcomes

Survival excludes timeouts. Logout requires a verified clear gap. In the live browser the player handles logout. [Scoring](aligned_arena_referee.py) · [Browser release](UNIFIED-BROWSER.md) · [Scorecard](v15-parallel-referee/qualification.json)

| Checkpoint | Arena survived | Own exits | Logouts | Browser survived | Own exits | Logouts |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 77 | 32 | 45 | 107 | 2 | 102 |
| Step 0 | 55 | 0 | 0 | 39 | 0 | 0 |
| Pooled 18 | 50 | 0 | 0 | 36 | 0 | 0 |
| Step 1 | 57 | 0 | 0 | 38 | 0 | 0 |
| Step 2 | 56 | 0 | 0 | 40 | 0 | 0 |
| Step 3 | 49 | 0 | 0 | 41 | 0 | 0 |
| Step 4 | 50 | 0 | 0 | 38 | 0 | 0 |
| Step 5 | 54 | 0 | 0 | 37 | 0 | 0 |
| Step 6 | 51 | 0 | 0 | 34 | 0 | 0 |
| Step 7 | 48 | 0 | 0 | 39 | 0 | 0 |
| Step 8 | 53 | 0 | 0 | 40 | 0 | 0 |
| Step 9 | 57 | 0 | 0 | 38 | 0 | 0 |
| Step 10 | 60 | 0 | 0 | 40 | 0 | 2 |
| Step 11 | 53 | 0 | 0 | 38 | 0 | 1 |
| Step 12 | 56 | 0 | 0 | 37 | 0 | 0 |
| Step 13 | 56 | 0 | 0 | 38 | 0 | 0 |
| Step 14 | 61 | 0 | 0 | 34 | 1 | 0 |
| Step 15 | 52 | 0 | 0 | 34 | 1 | 2 |
| Step 16 | 58 | 0 | 0 | 31 | 0 | 1 |
| Step 17 | 59 | 0 | 0 | 41 | 0 | 0 |
| Step 18 | 55 | 0 | 0 | 35 | 1 | 1 |
| Step 19 | 53 | 0 | 0 | 36 | 3 | 1 |
| Step 20 | 51 | 0 | 0 | 35 | 0 | 2 |
| Step 21 | 49 | 0 | 0 | 36 | 0 | 4 |
| Step 22 | 54 | 0 | 0 | 30 | 0 | 4 |
| Step 23 | 48 | 0 | 0 | 30 | 0 | 5 |
| Step 24 | 51 | 0 | 1 | 31 | 2 | 4 |
| Step 25 | 43 | 0 | 0 | 33 | 0 | 9 |
| Step 26 | 48 | 0 | 0 | 24 | 0 | 4 |

## Escape movement and separation at standard depth

Columns count starts among 128 per venue. Walk counts at least one dispatched walking order. Closer counts a final position nearer the boundary than the opening position. Gap counts a recorded separation of at least 12 tiles at any point. These measures describe movement and do not by themselves establish a successful exit or safe logout. [Replay extraction](v15_sequence_referee.py) · [Scoring](aligned_arena_referee.py) · [Starts](v15-parallel-referee/starts.json.gz)

| Checkpoint | Arena walk | Closer | Gap | Browser walk | Closer | Gap |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 128 | 95 | 98 | 124 | 20 | 119 |
| Step 0 | 122 | 2 | 0 | 80 | 37 | 0 |
| Pooled 18 | 128 | 28 | 0 | 118 | 94 | 1 |
| Step 1 | 126 | 3 | 0 | 92 | 43 | 0 |
| Step 2 | 126 | 4 | 0 | 103 | 57 | 0 |
| Step 3 | 127 | 6 | 0 | 108 | 61 | 0 |
| Step 4 | 127 | 12 | 0 | 111 | 76 | 0 |
| Step 5 | 127 | 19 | 0 | 115 | 84 | 0 |
| Step 6 | 128 | 31 | 0 | 119 | 95 | 0 |
| Step 7 | 128 | 44 | 0 | 120 | 101 | 0 |
| Step 8 | 128 | 47 | 0 | 122 | 104 | 0 |
| Step 9 | 128 | 58 | 0 | 123 | 108 | 0 |
| Step 10 | 128 | 77 | 0 | 124 | 118 | 2 |
| Step 11 | 128 | 98 | 0 | 124 | 117 | 2 |
| Step 12 | 128 | 95 | 0 | 124 | 120 | 0 |
| Step 13 | 128 | 101 | 0 | 124 | 123 | 2 |
| Step 14 | 128 | 89 | 0 | 124 | 120 | 0 |
| Step 15 | 128 | 109 | 0 | 124 | 123 | 4 |
| Step 16 | 128 | 94 | 0 | 124 | 123 | 1 |
| Step 17 | 128 | 97 | 0 | 124 | 123 | 0 |
| Step 18 | 128 | 120 | 0 | 124 | 122 | 2 |
| Step 19 | 128 | 123 | 0 | 124 | 123 | 1 |
| Step 20 | 128 | 122 | 0 | 124 | 124 | 3 |
| Step 21 | 128 | 126 | 0 | 124 | 123 | 7 |
| Step 22 | 128 | 126 | 0 | 124 | 123 | 5 |
| Step 23 | 128 | 128 | 1 | 124 | 123 | 6 |
| Step 24 | 128 | 128 | 2 | 124 | 123 | 7 |
| Step 25 | 128 | 128 | 1 | 124 | 124 | 15 |
| Step 26 | 128 | 128 | 2 | 124 | 123 | 10 |

## Movement in both modes

For each group of 128 starts, closer counts a finish south of the starting tile. The median gives the signed distance in tiles from start to finish on that axis, positive toward the boundary. This measures displacement, regardless of how a fight ended. [Openings and coordinates](v15_sequence_referee.py) · [Starts](v15-parallel-referee/starts.json.gz)

| Checkpoint | Arena Escape closer | Median | Arena Deathmatch closer | Median | Browser Escape closer | Median | Browser Deathmatch closer | Median |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 95 | +47 | 71 | +1 | 20 | +0 | 60 | +0 |
| Step 0 | 2 | +0 | 9 | +0 | 37 | +0 | 95 | +2 |
| Pooled 18 | 28 | +0 | 52 | +0 | 94 | +3 | 114 | +6 |
| Step 1 | 3 | +0 | 13 | +0 | 43 | +0 | 97 | +3 |
| Step 2 | 4 | +0 | 22 | +0 | 57 | +0 | 104 | +3.5 |
| Step 3 | 6 | +0 | 22 | +0 | 61 | +0 | 105 | +4 |
| Step 4 | 12 | +0 | 35 | +0 | 76 | +1 | 109 | +5 |
| Step 5 | 19 | +0 | 61 | +0 | 84 | +2 | 119 | +9 |
| Step 6 | 31 | +0 | 81 | +1 | 95 | +3 | 119 | +11 |
| Step 7 | 44 | +0 | 87 | +1 | 101 | +4.5 | 119 | +12 |
| Step 8 | 47 | +0 | 88 | +1 | 104 | +3 | 119 | +11 |
| Step 9 | 58 | +0 | 98 | +1 | 108 | +4.5 | 118 | +9 |
| Step 10 | 77 | +1 | 108 | +2 | 118 | +7 | 122 | +13 |
| Step 11 | 98 | +2 | 115 | +2 | 117 | +9 | 121 | +15 |
| Step 12 | 95 | +2 | 117 | +2 | 120 | +10 | 122 | +13.5 |
| Step 13 | 101 | +3 | 105 | +2 | 123 | +10.5 | 121 | +14 |
| Step 14 | 89 | +3 | 101 | +2 | 120 | +9 | 119 | +13.5 |
| Step 15 | 109 | +4 | 117 | +3 | 123 | +13 | 122 | +14 |
| Step 16 | 94 | +3 | 108 | +2 | 123 | +12 | 119 | +13 |
| Step 17 | 97 | +3 | 104 | +2 | 123 | +11 | 121 | +13 |
| Step 18 | 120 | +7 | 117 | +3 | 122 | +15 | 122 | +16 |
| Step 19 | 123 | +9 | 113 | +3 | 123 | +18 | 124 | +17 |
| Step 20 | 122 | +10 | 113 | +3 | 124 | +19.5 | 122 | +17 |
| Step 21 | 126 | +11 | 116 | +3 | 123 | +21.5 | 124 | +18 |
| Step 22 | 126 | +11 | 118 | +3 | 123 | +18.5 | 125 | +16 |
| Step 23 | 128 | +13 | 112 | +3 | 123 | +21 | 126 | +19 |
| Step 24 | 128 | +14 | 115 | +3 | 123 | +22 | 124 | +18.5 |
| Step 25 | 128 | +17 | 120 | +3 | 124 | +25.5 | 125 | +22 |
| Step 26 | 128 | +18 | 115 | +3 | 123 | +24.5 | 126 | +23.5 |

## Which openings showed disengagement?

Each row covers 64 unique seed and seat combinations across 26 updates. An opening counts once even if several updates disengaged from it. The last two columns show the number of distinct openings with an exit or verified logout at each named checkpoint. [Starts](v15-parallel-referee/starts.json.gz) · [Referee](v15_parallel_referee.py)

| Scenario | Updates with a disengagement | Distinct seeds / 32 | Distinct openings / 64 | Step 18 | Step 26 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Arena 22 | 0 | 0 | 0 | 0 | 0 |
| Arena 30 | 1 | 1 | 1 | 0 | 0 |
| Browser 22 | 13 | 6 | 8 | 1 | 2 |
| Browser 30 | 11 | 12 | 18 | 1 | 2 |

## Water staff at melee distance

Both players had the same standard spellbook, water staff, whip, food and runes. Eligible decisions count opportunities to select Snare one tile away. Requests count dispatches. A request cannot establish whether the spell landed. [Fixture](v15_duel.py) · [Decision audit](../../../server/engine/tools/lockstep/v15.ts) · [Scorecard](v15-parallel-referee/qualification.json)

| Checkpoint | Wins / 64 | Adjacent choices / eligible | Adjacent requests | All requests | Starts requesting Snare |
| --- | ---: | ---: | ---: | ---: | ---: |
| v14 | 24 | — | 0 | 36 | 36 |
| Step 0 | 9 | 17/4,679 | 17 | 19 | 18 |
| Pooled 18 | 25 | 19/4,466 | 19 | 24 | 23 |
| Step 1 | 10 | 16/4,604 | 16 | 18 | 16 |
| Step 2 | 15 | 17/4,557 | 17 | 20 | 19 |
| Step 3 | 9 | 18/4,457 | 18 | 21 | 17 |
| Step 4 | 21 | 28/4,528 | 28 | 31 | 26 |
| Step 5 | 17 | 27/4,393 | 27 | 30 | 27 |
| Step 6 | 13 | 24/3,978 | 24 | 27 | 23 |
| Step 7 | 21 | 25/4,028 | 25 | 28 | 24 |
| Step 8 | 21 | 31/4,000 | 31 | 34 | 28 |
| Step 9 | 18 | 37/4,169 | 37 | 41 | 35 |
| Step 10 | 18 | 36/3,951 | 36 | 39 | 32 |
| Step 11 | 24 | 35/3,635 | 35 | 39 | 34 |
| Step 12 | 23 | 38/3,773 | 38 | 42 | 36 |
| Step 13 | 27 | 32/4,166 | 32 | 36 | 30 |
| Step 14 | 24 | 30/3,967 | 30 | 34 | 32 |
| Step 15 | 20 | 30/3,817 | 30 | 33 | 29 |
| Step 16 | 25 | 27/4,076 | 27 | 31 | 24 |
| Step 17 | 22 | 29/4,083 | 29 | 33 | 25 |
| Step 18 | 30 | 24/3,968 | 24 | 28 | 23 |
| Step 19 | 21 | 36/3,928 | 36 | 40 | 32 |
| Step 20 | 22 | 36/3,672 | 36 | 41 | 36 |
| Step 21 | 27 | 33/3,765 | 33 | 35 | 30 |
| Step 22 | 26 | 24/3,979 | 24 | 29 | 25 |
| Step 23 | 27 | 28/3,478 | 28 | 36 | 31 |
| Step 24 | 34 | 46/3,380 | 46 | 53 | 40 |
| Step 25 | 33 | 31/3,072 | 31 | 44 | 34 |
| Step 26 | 20 | 26/3,265 | 26 | 32 | 28 |

## Wilderness scores by level

Each column covers 32 fresh seeds with both seats. The scorecard includes per-level paired intervals. [Scorecard](v15-parallel-referee/qualification.json)

| Checkpoint | Arena Escape 22 | Arena Escape 30 | Browser Escape 22 | Browser Escape 30 | Arena Deathmatch 22 | Arena Deathmatch 30 | Browser Deathmatch 22 | Browser Deathmatch 30 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 100.0% | 20.3% | 71.9% | 93.0% | 50.0% | 50.0% | 28.1% | 23.4% |
| Step 0 | 21.1% | 21.9% | 17.2% | 13.3% | 39.1% | 50.0% | 29.7% | 32.8% |
| Pooled 18 | 20.3% | 18.8% | 17.2% | 10.9% | 43.8% | 53.1% | 26.6% | 31.2% |
| Step 1 | 21.9% | 22.7% | 17.2% | 12.5% | 42.2% | 51.6% | 26.6% | 34.4% |
| Step 2 | 21.9% | 21.9% | 18.0% | 13.3% | 39.1% | 56.2% | 29.7% | 34.4% |
| Step 3 | 18.8% | 19.5% | 18.0% | 14.1% | 42.2% | 54.7% | 34.4% | 37.5% |
| Step 4 | 18.8% | 20.3% | 18.0% | 11.7% | 37.5% | 53.1% | 21.9% | 34.4% |
| Step 5 | 20.3% | 21.9% | 16.4% | 12.5% | 31.2% | 50.0% | 23.4% | 34.4% |
| Step 6 | 18.8% | 21.1% | 15.6% | 10.9% | 40.6% | 57.8% | 21.9% | 26.6% |
| Step 7 | 19.5% | 18.0% | 18.0% | 12.5% | 42.2% | 64.1% | 21.9% | 32.8% |
| Step 8 | 20.3% | 21.1% | 18.0% | 13.3% | 37.5% | 54.7% | 17.2% | 28.1% |
| Step 9 | 21.1% | 23.4% | 19.5% | 10.2% | 26.6% | 54.7% | 15.6% | 29.7% |
| Step 10 | 22.7% | 24.2% | 18.0% | 14.8% | 34.4% | 42.2% | 23.4% | 32.8% |
| Step 11 | 23.4% | 18.0% | 18.0% | 12.5% | 34.4% | 43.8% | 28.1% | 32.8% |
| Step 12 | 23.4% | 20.3% | 17.2% | 11.7% | 35.9% | 40.6% | 23.4% | 31.2% |
| Step 13 | 24.2% | 19.5% | 15.6% | 14.1% | 34.4% | 53.1% | 25.0% | 34.4% |
| Step 14 | 26.6% | 21.1% | 14.8% | 12.5% | 37.5% | 54.7% | 18.8% | 28.1% |
| Step 15 | 23.4% | 17.2% | 16.4% | 12.5% | 28.1% | 48.4% | 25.0% | 32.8% |
| Step 16 | 26.6% | 18.8% | 16.4% | 8.6% | 40.6% | 46.9% | 21.9% | 29.7% |
| Step 17 | 25.0% | 21.1% | 19.5% | 12.5% | 39.1% | 50.0% | 23.4% | 29.7% |
| Step 18 | 21.9% | 21.1% | 13.3% | 15.6% | 34.4% | 50.0% | 23.4% | 28.1% |
| Step 19 | 23.4% | 18.0% | 17.2% | 14.1% | 35.9% | 45.3% | 23.4% | 28.1% |
| Step 20 | 23.4% | 16.4% | 17.2% | 11.7% | 39.1% | 45.3% | 23.4% | 29.7% |
| Step 21 | 20.3% | 18.0% | 16.4% | 14.8% | 39.1% | 56.2% | 15.6% | 21.9% |
| Step 22 | 22.7% | 19.5% | 14.8% | 11.7% | 32.8% | 57.8% | 18.8% | 28.1% |
| Step 23 | 21.1% | 16.4% | 14.1% | 13.3% | 42.2% | 40.6% | 20.3% | 20.3% |
| Step 24 | 21.9% | 18.8% | 14.1% | 14.8% | 34.4% | 43.8% | 20.3% | 26.6% |
| Step 25 | 14.8% | 18.8% | 13.3% | 19.5% | 39.1% | 45.3% | 9.4% | 23.4% |
| Step 26 | 15.6% | 21.9% | 10.9% | 10.9% | 31.2% | 39.1% | 18.8% | 23.4% |

## Timeouts

All timeouts count in the denominator. The second number in browser and Duel columns counts the subset that timed out before contact. Arena does not report the same contact field. [Scorecard](v15-parallel-referee/qualification.json) · [Referee](v15_parallel_referee.py)

| Checkpoint | Arena Escape | Browser Escape | Arena Deathmatch | Browser Deathmatch | Random Duel | Staff Duel |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 0 | 0 / 0 | 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Step 0 | 0 | 0 / 0 | 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Pooled 18 | 0 | 4 / 0 | 0 | 6 / 0 | 0 / 0 | 0 / 0 |
| Step 1 | 0 | 0 / 0 | 0 | 3 / 0 | 0 / 0 | 0 / 0 |
| Step 2 | 0 | 0 / 0 | 0 | 2 / 0 | 0 / 0 | 0 / 0 |
| Step 3 | 0 | 1 / 0 | 0 | 4 / 0 | 0 / 0 | 0 / 0 |
| Step 4 | 0 | 1 / 0 | 0 | 6 / 0 | 0 / 0 | 0 / 0 |
| Step 5 | 0 | 3 / 0 | 0 | 9 / 0 | 0 / 0 | 0 / 0 |
| Step 6 | 0 | 4 / 0 | 0 | 18 / 0 | 0 / 0 | 0 / 0 |
| Step 7 | 0 | 6 / 0 | 0 | 13 / 0 | 0 / 0 | 0 / 0 |
| Step 8 | 0 | 7 / 0 | 0 | 13 / 0 | 0 / 0 | 0 / 0 |
| Step 9 | 0 | 7 / 0 | 0 | 13 / 0 | 0 / 0 | 0 / 0 |
| Step 10 | 0 | 9 / 0 | 0 | 17 / 0 | 0 / 0 | 0 / 0 |
| Step 11 | 0 | 15 / 0 | 0 | 14 / 0 | 0 / 0 | 0 / 0 |
| Step 12 | 0 | 16 / 0 | 0 | 14 / 0 | 0 / 0 | 0 / 0 |
| Step 13 | 0 | 11 / 0 | 0 | 13 / 0 | 0 / 0 | 0 / 0 |
| Step 14 | 0 | 12 / 0 | 0 | 12 / 0 | 0 / 0 | 0 / 0 |
| Step 15 | 0 | 15 / 0 | 0 | 12 / 0 | 0 / 0 | 0 / 0 |
| Step 16 | 0 | 14 / 0 | 0 | 12 / 0 | 0 / 0 | 0 / 0 |
| Step 17 | 0 | 14 / 0 | 0 | 11 / 0 | 0 / 0 | 0 / 0 |
| Step 18 | 0 | 11 / 0 | 0 | 18 / 0 | 0 / 0 | 0 / 0 |
| Step 19 | 0 | 12 / 0 | 0 | 22 / 0 | 0 / 0 | 0 / 0 |
| Step 20 | 0 | 14 / 0 | 0 | 16 / 0 | 0 / 0 | 0 / 0 |
| Step 21 | 0 | 23 / 0 | 0 | 22 / 0 | 0 / 0 | 0 / 0 |
| Step 22 | 0 | 20 / 0 | 0 | 21 / 0 | 0 / 0 | 0 / 0 |
| Step 23 | 0 | 22 / 0 | 0 | 28 / 0 | 0 / 0 | 0 / 0 |
| Step 24 | 0 | 16 / 0 | 0 | 25 / 0 | 0 / 0 | 0 / 0 |
| Step 25 | 0 | 19 / 0 | 0 | 26 / 0 | 0 / 0 | 0 / 0 |
| Step 26 | 0 | 13 / 0 | 0 | 33 / 0 | 0 / 0 | 0 / 0 |

## What happened to the 40 browser Deathmatch wins?

The first three columns split the 40 openings won by step 0. Each row follows the same seeds and seats. New wins come from the other 88 openings. Step 26 retained 18 wins, timed out on 15 and had seven other nonwins. It gained nine wins elsewhere to finish with 27. [Starts](v15-parallel-referee/starts.json.gz) · [Scorecard](v15-parallel-referee/qualification.json)

| Checkpoint | Retained | Became timeouts | Other nonwins | New wins | Total wins |
| --- | ---: | ---: | ---: | ---: | ---: |
| v14 | 22 | 0 | 18 | 11 | 33 |
| Step 0 | 40 | 0 | 0 | 0 | 40 |
| Pooled 18 | 29 | 1 | 10 | 8 | 37 |
| Step 1 | 34 | 0 | 6 | 5 | 39 |
| Step 2 | 32 | 0 | 8 | 9 | 41 |
| Step 3 | 36 | 1 | 3 | 10 | 46 |
| Step 4 | 29 | 3 | 8 | 7 | 36 |
| Step 5 | 29 | 4 | 7 | 8 | 37 |
| Step 6 | 26 | 6 | 8 | 5 | 31 |
| Step 7 | 27 | 6 | 7 | 8 | 35 |
| Step 8 | 26 | 4 | 10 | 3 | 29 |
| Step 9 | 25 | 3 | 12 | 4 | 29 |
| Step 10 | 31 | 7 | 2 | 5 | 36 |
| Step 11 | 28 | 6 | 6 | 11 | 39 |
| Step 12 | 26 | 6 | 8 | 9 | 35 |
| Step 13 | 28 | 4 | 8 | 10 | 38 |
| Step 14 | 24 | 6 | 10 | 6 | 30 |
| Step 15 | 27 | 6 | 7 | 10 | 37 |
| Step 16 | 26 | 5 | 9 | 7 | 33 |
| Step 17 | 29 | 5 | 6 | 5 | 34 |
| Step 18 | 25 | 8 | 7 | 8 | 33 |
| Step 19 | 26 | 5 | 9 | 7 | 33 |
| Step 20 | 25 | 5 | 10 | 9 | 34 |
| Step 21 | 17 | 12 | 11 | 7 | 24 |
| Step 22 | 25 | 9 | 6 | 5 | 30 |
| Step 23 | 20 | 10 | 10 | 6 | 26 |
| Step 24 | 27 | 11 | 2 | 3 | 30 |
| Step 25 | 18 | 11 | 11 | 3 | 21 |
| Step 26 | 18 | 15 | 7 | 9 | 27 |

## Paired changes and retained wins

Changes are percentage points with pointwise 95% bootstrap intervals. Each of 10,000 draws resamples whole seeds within each level, keeping both seats together. All changes compare the named policies in the measured role against the same v14 opponent. There is no adjustment for multiple comparisons. Treat individual differences as exploratory. [Estimator](v15_sequence_referee.py) · [Scorecard](v15-parallel-referee/qualification.json)

Better and worse count starts whose terminal score changed relative to step 0. Retained wins count baseline knockouts won again on the same seeds and seats. The final column counts starts whose command digest changed relative to step 0. [Retention calculation](v15_retention_referee.py) · [Scorecard](v15-parallel-referee/qualification.json)

### Arena Escape

| Checkpoint | From step 0 | From Pooled 18 | From v14 | Better | Worse | Retained wins | Changed commands |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Step 0 | — | +2.0 [-2.0, +5.9] | -38.7 [-44.1, -33.2] | — | — | — | — |
| Pooled 18 | -2.0 [-5.9, +2.0] | — | -40.6 [-46.9, -34.4] | 10 | 15 | 40/55 | 128 |
| Step 1 | +0.8 [-0.8, +2.3] | +2.7 [-1.2, +6.6] | -37.9 [-43.4, -32.4] | 3 | 1 | 54/55 | 125 |
| Step 2 | +0.4 [-1.2, +2.0] | +2.3 [-1.6, +5.9] | -38.3 [-43.8, -32.8] | 3 | 2 | 53/55 | 126 |
| Step 3 | -2.3 [-5.1, +0.4] | -0.4 [-4.7, +3.5] | -41.0 [-46.9, -35.5] | 3 | 9 | 46/55 | 127 |
| Step 4 | -2.0 [-4.7, +0.8] | +0.0 [-3.5, +3.1] | -40.6 [-46.9, -34.4] | 5 | 10 | 45/55 | 127 |
| Step 5 | -0.4 [-3.5, +2.7] | +1.6 [-2.0, +5.5] | -39.1 [-44.5, -33.6] | 8 | 9 | 46/55 | 127 |
| Step 6 | -1.6 [-4.3, +1.2] | +0.4 [-3.1, +3.5] | -40.2 [-45.7, -34.8] | 5 | 9 | 46/55 | 128 |
| Step 7 | -2.7 [-6.2, +0.8] | -0.8 [-4.3, +2.7] | -41.4 [-46.9, -35.9] | 7 | 14 | 41/55 | 128 |
| Step 8 | -0.8 [-4.3, +2.7] | +1.2 [-2.0, +4.3] | -39.5 [-45.3, -33.6] | 11 | 13 | 42/55 | 128 |
| Step 9 | +0.8 [-3.5, +5.5] | +2.7 [-1.2, +7.0] | -37.9 [-44.5, -31.6] | 16 | 14 | 41/55 | 128 |
| Step 10 | +2.0 [-2.3, +6.2] | +3.9 [-0.4, +8.2] | -36.7 [-42.6, -31.2] | 20 | 15 | 40/55 | 128 |
| Step 11 | -0.8 [-5.5, +3.9] | +1.2 [-3.5, +5.9] | -39.5 [-45.7, -33.2] | 19 | 21 | 34/55 | 128 |
| Step 12 | +0.4 [-4.7, +5.5] | +2.3 [-2.3, +7.0] | -38.3 [-44.5, -32.4] | 21 | 20 | 35/55 | 128 |
| Step 13 | +0.4 [-4.7, +5.5] | +2.3 [-2.3, +7.0] | -38.3 [-44.1, -32.0] | 21 | 20 | 35/55 | 128 |
| Step 14 | +2.3 [-2.7, +7.4] | +4.3 [-0.8, +9.8] | -36.3 [-42.6, -30.1] | 23 | 17 | 38/55 | 128 |
| Step 15 | -1.2 [-6.6, +4.3] | +0.8 [-4.7, +6.2] | -39.8 [-46.5, -33.6] | 22 | 25 | 30/55 | 128 |
| Step 16 | +1.2 [-3.5, +5.9] | +3.1 [-1.6, +7.8] | -37.5 [-44.1, -30.9] | 19 | 16 | 39/55 | 128 |
| Step 17 | +1.6 [-3.5, +6.6] | +3.5 [-1.6, +8.6] | -37.1 [-43.8, -30.9] | 24 | 20 | 35/55 | 128 |
| Step 18 | +0.0 [-5.1, +5.1] | +2.0 [-3.1, +7.0] | -38.7 [-45.7, -32.0] | 22 | 22 | 33/55 | 128 |
| Step 19 | -0.8 [-6.2, +4.7] | +1.2 [-3.9, +6.2] | -39.5 [-45.7, -33.2] | 25 | 27 | 28/55 | 128 |
| Step 20 | -1.6 [-6.6, +3.5] | +0.4 [-4.7, +5.5] | -40.2 [-46.9, -34.0] | 21 | 25 | 30/55 | 128 |
| Step 21 | -2.3 [-7.4, +2.7] | -0.4 [-5.5, +4.7] | -41.0 [-47.3, -34.8] | 20 | 26 | 29/55 | 128 |
| Step 22 | -0.4 [-5.9, +5.1] | +1.6 [-3.9, +7.0] | -39.1 [-44.9, -33.2] | 27 | 28 | 27/55 | 128 |
| Step 23 | -2.7 [-7.8, +2.3] | -0.8 [-5.9, +4.3] | -41.4 [-48.4, -34.8] | 19 | 26 | 29/55 | 128 |
| Step 24 | -1.2 [-6.6, +4.3] | +0.8 [-5.1, +6.6] | -39.8 [-46.1, -34.0] | 25 | 28 | 26/55 | 128 |
| Step 25 | -4.7 [-10.2, +0.8] | -2.7 [-9.0, +3.5] | -43.4 [-48.8, -37.9] | 21 | 33 | 22/55 | 128 |
| Step 26 | -2.7 [-8.2, +2.7] | -0.8 [-7.0, +5.5] | -41.4 [-46.9, -35.9] | 27 | 34 | 21/55 | 128 |

### Browser Escape

| Checkpoint | From step 0 | From Pooled 18 | From v14 | Better | Worse | Retained wins | Changed commands |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Step 0 | — | +1.2 [-1.6, +3.9] | -67.2 [-74.6, -59.8] | — | — | — | — |
| Pooled 18 | -1.2 [-3.9, +1.6] | — | -68.4 [-75.8, -60.5] | 5 | 8 | 31/39 | 122 |
| Step 1 | -0.4 [-1.6, +0.8] | +0.8 [-2.0, +3.5] | -67.6 [-75.0, -59.8] | 2 | 3 | 36/39 | 107 |
| Step 2 | +0.4 [-1.2, +2.0] | +1.6 [-1.2, +4.7] | -66.8 [-74.6, -59.0] | 5 | 4 | 35/39 | 109 |
| Step 3 | +0.8 [-1.2, +2.7] | +2.0 [-0.8, +4.7] | -66.4 [-73.8, -58.6] | 6 | 4 | 35/39 | 110 |
| Step 4 | -0.4 [-2.7, +2.0] | +0.8 [-1.6, +3.1] | -67.6 [-75.0, -59.8] | 7 | 8 | 31/39 | 117 |
| Step 5 | -0.8 [-3.5, +2.0] | +0.4 [-2.3, +2.7] | -68.0 [-75.8, -59.8] | 8 | 10 | 29/39 | 119 |
| Step 6 | -2.0 [-4.7, +0.4] | -0.8 [-3.1, +1.2] | -69.1 [-76.6, -61.3] | 6 | 11 | 28/39 | 121 |
| Step 7 | +0.0 [-2.7, +2.7] | +1.2 [-1.2, +3.5] | -67.2 [-74.6, -59.4] | 9 | 9 | 30/39 | 122 |
| Step 8 | +0.4 [-2.7, +3.5] | +1.6 [-1.6, +4.7] | -66.8 [-74.2, -59.4] | 9 | 8 | 31/39 | 123 |
| Step 9 | -0.4 [-3.9, +3.1] | +0.8 [-2.3, +3.9] | -67.6 [-74.6, -60.2] | 10 | 11 | 28/39 | 123 |
| Step 10 | +1.2 [-2.3, +5.1] | +2.3 [-0.8, +5.9] | -66.0 [-73.8, -57.8] | 12 | 10 | 28/39 | 124 |
| Step 11 | +0.0 [-3.5, +3.5] | +1.2 [-2.3, +4.7] | -67.2 [-73.8, -60.2] | 10 | 11 | 28/39 | 124 |
| Step 12 | -0.8 [-4.3, +3.1] | +0.4 [-3.1, +3.9] | -68.0 [-75.4, -60.2] | 9 | 11 | 28/39 | 124 |
| Step 13 | -0.4 [-3.5, +2.7] | +0.8 [-2.3, +3.9] | -67.6 [-75.0, -59.8] | 9 | 10 | 29/39 | 124 |
| Step 14 | -1.6 [-5.9, +2.7] | -0.4 [-4.3, +3.1] | -68.8 [-77.0, -60.2] | 11 | 16 | 23/39 | 124 |
| Step 15 | -0.8 [-5.1, +3.9] | +0.4 [-3.9, +4.7] | -68.0 [-75.8, -59.8] | 13 | 16 | 21/39 | 124 |
| Step 16 | -2.7 [-6.6, +1.2] | -1.6 [-5.1, +2.0] | -69.9 [-77.3, -62.5] | 8 | 16 | 23/39 | 124 |
| Step 17 | +0.8 [-3.1, +4.7] | +2.0 [-1.6, +5.5] | -66.4 [-73.4, -59.0] | 14 | 12 | 27/39 | 124 |
| Step 18 | -0.8 [-4.3, +2.7] | +0.4 [-3.1, +3.9] | -68.0 [-75.4, -59.8] | 8 | 10 | 27/39 | 124 |
| Step 19 | +0.4 [-4.3, +5.9] | +1.6 [-3.1, +7.0] | -66.8 [-74.6, -58.2] | 10 | 12 | 26/39 | 124 |
| Step 20 | -0.8 [-4.7, +3.5] | +0.4 [-3.9, +4.7] | -68.0 [-75.4, -60.2] | 10 | 13 | 25/39 | 124 |
| Step 21 | +0.4 [-3.5, +4.7] | +1.6 [-2.7, +6.2] | -66.8 [-74.2, -58.6] | 9 | 11 | 27/39 | 124 |
| Step 22 | -2.0 [-5.9, +2.3] | -0.8 [-5.1, +3.5] | -69.1 [-76.6, -60.9] | 9 | 17 | 21/39 | 124 |
| Step 23 | -1.6 [-5.5, +2.3] | -0.4 [-4.3, +3.5] | -68.8 [-76.2, -60.9] | 10 | 17 | 20/39 | 124 |
| Step 24 | -0.8 [-5.5, +3.9] | +0.4 [-3.9, +5.1] | -68.0 [-76.2, -59.4] | 13 | 17 | 18/39 | 124 |
| Step 25 | +1.2 [-3.5, +6.2] | +2.3 [-3.1, +8.2] | -66.0 [-75.0, -56.6] | 14 | 16 | 19/39 | 124 |
| Step 26 | -4.3 [-9.4, +1.2] | -3.1 [-8.2, +2.0] | -71.5 [-79.3, -62.9] | 11 | 24 | 13/39 | 124 |

### Arena Deathmatch

| Checkpoint | From step 0 | From Pooled 18 | From v14 | Better | Worse | Retained wins | Changed commands |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Step 0 | — | -3.9 [-13.3, +5.5] | -5.5 [-14.1, +3.1] | — | — | — | — |
| Pooled 18 | +3.9 [-5.5, +13.3] | — | -1.6 [-10.2, +7.0] | 20 | 15 | 42/57 | 128 |
| Step 1 | +2.3 [-3.1, +7.8] | -1.6 [-10.2, +7.0] | -3.1 [-11.7, +4.7] | 9 | 6 | 51/57 | 126 |
| Step 2 | +3.1 [-3.9, +10.2] | -0.8 [-8.6, +7.0] | -2.3 [-10.2, +4.7] | 13 | 9 | 48/57 | 128 |
| Step 3 | +3.9 [-3.1, +10.2] | +0.0 [-7.8, +7.8] | -1.6 [-9.4, +5.5] | 11 | 6 | 51/57 | 128 |
| Step 4 | +0.8 [-8.6, +10.2] | -3.1 [-9.4, +3.1] | -4.7 [-12.5, +3.1] | 14 | 13 | 44/57 | 128 |
| Step 5 | -3.9 [-14.1, +6.2] | -7.8 [-14.8, -0.8] | -9.4 [-17.2, -1.6] | 15 | 20 | 37/57 | 128 |
| Step 6 | +4.7 [-6.2, +14.8] | +0.8 [-8.6, +9.4] | -0.8 [-9.4, +7.8] | 25 | 19 | 38/57 | 128 |
| Step 7 | +8.6 [-1.6, +18.8] | +4.7 [-3.9, +13.3] | +3.1 [-5.5, +11.7] | 27 | 16 | 41/57 | 128 |
| Step 8 | +1.6 [-9.4, +11.7] | -2.3 [-10.2, +5.5] | -3.9 [-12.5, +4.7] | 22 | 20 | 37/57 | 128 |
| Step 9 | -3.9 [-14.8, +7.0] | -7.8 [-16.4, +0.8] | -9.4 [-18.0, -0.8] | 20 | 25 | 32/57 | 128 |
| Step 10 | -6.2 [-14.8, +2.3] | -10.2 [-19.5, -0.8] | -11.7 [-20.3, -3.1] | 12 | 20 | 37/57 | 128 |
| Step 11 | -5.5 [-15.6, +3.9] | -9.4 [-21.1, +2.3] | -10.9 [-18.8, -3.1] | 16 | 23 | 34/57 | 128 |
| Step 12 | -6.2 [-16.4, +3.9] | -10.2 [-21.1, +1.6] | -11.7 [-19.5, -3.1] | 19 | 27 | 30/57 | 128 |
| Step 13 | -0.8 [-10.2, +9.4] | -4.7 [-14.1, +5.5] | -6.2 [-13.3, +1.6] | 22 | 23 | 34/57 | 128 |
| Step 14 | +1.6 [-9.4, +12.5] | -2.3 [-11.7, +7.0] | -3.9 [-12.5, +4.7] | 25 | 23 | 34/57 | 128 |
| Step 15 | -6.2 [-15.6, +3.1] | -10.2 [-20.3, +0.0] | -11.7 [-19.5, -3.9] | 17 | 25 | 32/57 | 128 |
| Step 16 | -0.8 [-10.2, +8.6] | -4.7 [-14.8, +5.5] | -6.2 [-14.1, +1.6] | 21 | 22 | 35/57 | 128 |
| Step 17 | +0.0 [-10.2, +9.4] | -3.9 [-14.1, +6.2] | -5.5 [-14.1, +3.1] | 22 | 22 | 35/57 | 128 |
| Step 18 | -2.3 [-12.5, +7.8] | -6.2 [-17.2, +4.7] | -7.8 [-15.6, +0.0] | 22 | 25 | 32/57 | 128 |
| Step 19 | -3.9 [-14.8, +7.0] | -7.8 [-18.8, +3.1] | -9.4 [-18.0, -0.8] | 22 | 27 | 30/57 | 128 |
| Step 20 | -2.3 [-11.7, +7.0] | -6.2 [-16.4, +3.9] | -7.8 [-16.4, +0.8] | 21 | 24 | 33/57 | 128 |
| Step 21 | +3.1 [-8.6, +14.8] | -0.8 [-10.9, +10.9] | -2.3 [-9.4, +5.5] | 30 | 26 | 31/57 | 128 |
| Step 22 | +0.8 [-10.2, +12.5] | -3.1 [-14.8, +8.6] | -4.7 [-13.3, +4.7] | 25 | 24 | 33/57 | 128 |
| Step 23 | -3.1 [-14.8, +8.6] | -7.0 [-17.2, +3.9] | -8.6 [-16.4, +0.0] | 24 | 28 | 29/57 | 128 |
| Step 24 | -5.5 [-16.4, +6.2] | -9.4 [-21.1, +3.1] | -10.9 [-19.5, -2.3] | 26 | 33 | 24/57 | 128 |
| Step 25 | -2.3 [-13.3, +8.6] | -6.2 [-19.5, +7.0] | -7.8 [-15.6, +0.0] | 23 | 26 | 31/57 | 128 |
| Step 26 | -9.4 [-20.3, +1.6] | -13.3 [-25.0, -2.3] | -14.8 [-22.7, -7.0] | 23 | 35 | 22/57 | 128 |

### Browser Deathmatch

| Checkpoint | From step 0 | From Pooled 18 | From v14 | Better | Worse | Retained wins | Changed commands |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Step 0 | — | +2.3 [-3.9, +9.4] | +5.5 [-5.5, +15.6] | — | — | — | — |
| Pooled 18 | -2.3 [-9.4, +3.9] | — | +3.1 [-7.0, +13.3] | 8 | 11 | 29/40 | 125 |
| Step 1 | -0.8 [-6.2, +4.7] | +1.6 [-4.7, +8.6] | +4.7 [-6.2, +15.6] | 5 | 6 | 34/40 | 115 |
| Step 2 | +0.8 [-5.5, +7.0] | +3.1 [-3.1, +9.4] | +6.2 [-3.1, +14.8] | 9 | 8 | 32/40 | 121 |
| Step 3 | +4.7 [+0.0, +10.2] | +7.0 [+0.8, +14.1] | +10.2 [-1.6, +21.9] | 10 | 4 | 36/40 | 119 |
| Step 4 | -3.1 [-10.2, +3.9] | -0.8 [-7.0, +6.2] | +2.3 [-9.4, +13.3] | 7 | 11 | 29/40 | 122 |
| Step 5 | -2.3 [-8.6, +3.9] | +0.0 [-6.2, +6.2] | +3.1 [-7.0, +13.3] | 8 | 11 | 29/40 | 124 |
| Step 6 | -7.0 [-14.1, -0.8] | -4.7 [-10.2, +0.8] | -1.6 [-11.7, +7.8] | 5 | 14 | 26/40 | 126 |
| Step 7 | -3.9 [-10.9, +3.1] | -1.6 [-9.4, +6.2] | +1.6 [-10.2, +13.3] | 8 | 13 | 27/40 | 126 |
| Step 8 | -8.6 [-14.8, -2.3] | -6.2 [-14.1, +2.3] | -3.1 [-12.5, +5.5] | 3 | 14 | 26/40 | 126 |
| Step 9 | -8.6 [-16.4, -1.6] | -6.2 [-11.7, -0.8] | -3.1 [-13.3, +7.0] | 4 | 15 | 25/40 | 126 |
| Step 10 | -3.1 [-10.2, +3.1] | -0.8 [-8.6, +6.2] | +2.3 [-7.0, +11.7] | 5 | 9 | 31/40 | 126 |
| Step 11 | -0.8 [-8.6, +7.0] | +1.6 [-5.5, +9.4] | +4.7 [-6.2, +15.6] | 11 | 12 | 28/40 | 126 |
| Step 12 | -3.9 [-13.3, +4.7] | -1.6 [-10.2, +7.0] | +1.6 [-9.4, +12.5] | 9 | 14 | 26/40 | 126 |
| Step 13 | -1.6 [-9.4, +6.2] | +0.8 [-5.5, +7.0] | +3.9 [-8.6, +16.4] | 10 | 12 | 28/40 | 126 |
| Step 14 | -7.8 [-16.4, +0.0] | -5.5 [-12.5, +0.8] | -2.3 [-12.5, +7.8] | 6 | 16 | 24/40 | 126 |
| Step 15 | -2.3 [-10.9, +5.5] | +0.0 [-7.0, +7.8] | +3.1 [-7.0, +13.3] | 10 | 13 | 27/40 | 126 |
| Step 16 | -5.5 [-13.3, +1.6] | -3.1 [-10.2, +3.9] | +0.0 [-10.2, +10.2] | 7 | 14 | 26/40 | 126 |
| Step 17 | -4.7 [-11.7, +1.6] | -2.3 [-7.8, +3.1] | +0.8 [-8.6, +10.2] | 5 | 11 | 29/40 | 126 |
| Step 18 | -5.5 [-13.3, +2.3] | -3.1 [-10.9, +4.7] | +0.0 [-11.7, +11.7] | 8 | 15 | 25/40 | 126 |
| Step 19 | -5.5 [-12.5, +1.6] | -3.1 [-9.4, +3.9] | +0.0 [-11.7, +11.7] | 7 | 14 | 26/40 | 126 |
| Step 20 | -4.7 [-11.7, +1.6] | -2.3 [-8.6, +3.9] | +0.8 [-9.4, +10.9] | 9 | 15 | 25/40 | 126 |
| Step 21 | -12.5 [-21.9, -3.9] | -10.2 [-18.0, -3.1] | -7.0 [-17.2, +3.1] | 7 | 23 | 17/40 | 126 |
| Step 22 | -7.8 [-14.8, -0.8] | -5.5 [-11.7, +0.0] | -2.3 [-12.5, +8.6] | 5 | 15 | 25/40 | 126 |
| Step 23 | -10.9 [-19.5, -3.1] | -8.6 [-17.2, +0.0] | -5.5 [-15.6, +3.9] | 6 | 20 | 20/40 | 126 |
| Step 24 | -7.8 [-14.8, -1.6] | -5.5 [-12.5, +1.6] | -2.3 [-12.5, +7.8] | 3 | 13 | 27/40 | 126 |
| Step 25 | -14.8 [-23.4, -7.0] | -12.5 [-19.5, -5.5] | -9.4 [-20.3, +0.8] | 3 | 22 | 18/40 | 126 |
| Step 26 | -10.2 [-19.5, -0.8] | -7.8 [-15.6, -0.8] | -4.7 [-15.6, +6.2] | 9 | 22 | 18/40 | 126 |

### Random Duel

| Checkpoint | From step 0 | From Pooled 18 | From v14 | Better | Worse | Retained wins | Changed commands |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Step 0 | — | +1.6 [-7.8, +10.9] | -3.1 [-15.6, +9.4] | — | — | — | — |
| Pooled 18 | -1.6 [-10.9, +7.8] | — | -4.7 [-15.6, +7.8] | 4 | 5 | 14/19 | 64 |
| Step 1 | +0.0 [-7.8, +7.8] | +1.6 [-6.2, +9.4] | -3.1 [-15.6, +10.9] | 3 | 3 | 16/19 | 54 |
| Step 2 | +4.7 [-3.1, +14.1] | +6.2 [+1.6, +12.5] | +1.6 [-7.8, +12.5] | 5 | 2 | 17/19 | 60 |
| Step 3 | +6.2 [-3.1, +17.2] | +7.8 [+1.6, +14.1] | +3.1 [-7.8, +15.6] | 6 | 2 | 17/19 | 59 |
| Step 4 | +4.7 [-4.7, +15.6] | +6.2 [-1.6, +15.6] | +1.6 [-10.9, +14.1] | 5 | 2 | 17/19 | 60 |
| Step 5 | +3.1 [-6.2, +14.1] | +4.7 [-1.6, +10.9] | +0.0 [-7.8, +9.4] | 6 | 4 | 15/19 | 61 |
| Step 6 | +7.8 [-1.6, +18.8] | +9.4 [+1.6, +18.8] | +4.7 [-6.2, +17.2] | 7 | 2 | 17/19 | 63 |
| Step 7 | -1.6 [-7.8, +4.7] | +0.0 [-9.4, +9.4] | -4.7 [-17.2, +9.4] | 2 | 3 | 16/19 | 63 |
| Step 8 | -4.7 [-10.9, +1.6] | -3.1 [-12.5, +4.7] | -7.8 [-21.9, +6.2] | 1 | 4 | 15/19 | 63 |
| Step 9 | -3.1 [-14.1, +6.2] | -1.6 [-9.4, +6.2] | -6.2 [-18.8, +6.2] | 5 | 7 | 12/19 | 63 |
| Step 10 | -3.1 [-14.1, +6.2] | -1.6 [-12.5, +9.4] | -6.2 [-20.3, +6.2] | 5 | 7 | 12/19 | 64 |
| Step 11 | +0.0 [-12.5, +12.5] | +1.6 [-9.4, +12.5] | -3.1 [-18.8, +14.1] | 5 | 5 | 14/19 | 64 |
| Step 12 | -7.8 [-20.3, +3.1] | -6.2 [-18.8, +4.7] | -10.9 [-25.0, +3.1] | 2 | 7 | 12/19 | 63 |
| Step 13 | -1.6 [-10.9, +7.8] | +0.0 [-7.8, +7.8] | -4.7 [-17.2, +9.4] | 3 | 4 | 15/19 | 63 |
| Step 14 | +0.0 [-7.8, +9.4] | +1.6 [-7.8, +10.9] | -3.1 [-15.6, +9.4] | 4 | 4 | 15/19 | 64 |
| Step 15 | +1.6 [-7.8, +10.9] | +3.1 [-4.7, +10.9] | -1.6 [-14.1, +12.5] | 4 | 3 | 16/19 | 64 |
| Step 16 | +1.6 [-7.8, +9.4] | +3.1 [-7.8, +14.1] | -1.6 [-15.6, +12.5] | 6 | 5 | 14/19 | 64 |
| Step 17 | +0.0 [-7.8, +7.8] | +1.6 [-4.7, +7.8] | -3.1 [-12.5, +7.8] | 5 | 5 | 14/19 | 64 |
| Step 18 | +1.6 [-10.9, +14.1] | +3.1 [-6.2, +14.1] | -1.6 [-12.5, +10.9] | 7 | 6 | 13/19 | 64 |
| Step 19 | +0.0 [-6.2, +6.2] | +1.6 [-3.1, +6.2] | -3.1 [-14.1, +9.4] | 4 | 4 | 15/19 | 64 |
| Step 20 | +0.0 [-9.4, +7.8] | +1.6 [-7.8, +10.9] | -3.1 [-14.1, +9.4] | 4 | 4 | 15/19 | 64 |
| Step 21 | +0.0 [-9.4, +7.8] | +1.6 [-9.4, +10.9] | -3.1 [-17.2, +10.9] | 4 | 4 | 15/19 | 63 |
| Step 22 | +6.2 [-3.1, +17.2] | +7.8 [+0.0, +17.2] | +3.1 [-10.9, +17.2] | 8 | 4 | 15/19 | 63 |
| Step 23 | +3.1 [-6.3, +12.5] | +4.7 [-3.2, +14.1] | +0.0 [-12.5, +12.5] | 6 | 4 | 15/19 | 63 |
| Step 24 | -4.7 [-14.1, +4.7] | -3.1 [-9.4, +3.1] | -7.8 [-20.3, +6.2] | 3 | 6 | 13/19 | 63 |
| Step 25 | +3.1 [-4.7, +10.9] | +4.7 [-3.1, +14.1] | +0.0 [-10.9, +12.5] | 4 | 2 | 17/19 | 64 |
| Step 26 | -3.1 [-14.1, +6.2] | -1.6 [-9.4, +6.2] | -6.2 [-21.9, +9.4] | 3 | 5 | 14/19 | 64 |

### Staff Duel

| Checkpoint | From step 0 | From Pooled 18 | From v14 | Better | Worse | Retained wins | Changed commands |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Step 0 | — | -25.0 [-37.5, -12.5] | -23.4 [-37.5, -9.4] | — | — | — | — |
| Pooled 18 | +25.0 [+12.5, +37.5] | — | +1.6 [-15.6, +17.2] | 18 | 2 | 7/9 | 63 |
| Step 1 | +1.6 [-6.2, +9.4] | -23.4 [-34.4, -12.5] | -21.9 [-37.5, -6.2] | 4 | 3 | 6/9 | 38 |
| Step 2 | +9.4 [-1.6, +18.8] | -15.6 [-28.1, -3.1] | -14.1 [-31.2, +3.1] | 10 | 4 | 5/9 | 54 |
| Step 3 | +0.0 [-9.4, +9.4] | -25.0 [-39.1, -10.9] | -23.4 [-40.6, -7.8] | 5 | 5 | 4/9 | 57 |
| Step 4 | +18.8 [+6.2, +32.8] | -6.2 [-20.3, +7.8] | -4.7 [-20.3, +10.9] | 16 | 4 | 5/9 | 62 |
| Step 5 | +12.5 [+4.7, +21.9] | -12.5 [-26.6, +1.6] | -10.9 [-25.0, +3.1] | 10 | 2 | 7/9 | 63 |
| Step 6 | +6.2 [-4.7, +15.6] | -18.8 [-34.4, -3.1] | -17.2 [-32.8, -1.6] | 9 | 5 | 4/9 | 63 |
| Step 7 | +18.8 [+9.4, +29.7] | -6.2 [-20.3, +7.8] | -4.7 [-20.3, +10.9] | 14 | 2 | 7/9 | 63 |
| Step 8 | +18.8 [+7.8, +29.7] | -6.2 [-20.3, +6.2] | -4.7 [-18.8, +9.4] | 14 | 2 | 7/9 | 64 |
| Step 9 | +14.1 [+1.6, +26.6] | -10.9 [-26.6, +4.7] | -9.4 [-20.3, +3.1] | 15 | 6 | 3/9 | 64 |
| Step 10 | +14.1 [+3.1, +25.0] | -10.9 [-29.7, +7.8] | -9.4 [-25.0, +6.2] | 13 | 4 | 5/9 | 64 |
| Step 11 | +23.4 [+10.9, +35.9] | -1.6 [-18.8, +14.1] | +0.0 [-15.6, +15.6] | 19 | 4 | 5/9 | 64 |
| Step 12 | +21.9 [+9.4, +34.4] | -3.1 [-21.9, +15.6] | -1.6 [-18.8, +15.6] | 18 | 4 | 5/9 | 64 |
| Step 13 | +28.1 [+15.6, +40.6] | +3.1 [-10.9, +17.2] | +4.7 [-12.5, +21.9] | 22 | 4 | 5/9 | 64 |
| Step 14 | +23.4 [+10.9, +35.9] | -1.6 [-15.6, +12.5] | +0.0 [-17.2, +17.2] | 20 | 5 | 4/9 | 64 |
| Step 15 | +17.2 [+4.7, +29.7] | -7.8 [-26.6, +10.9] | -6.2 [-23.4, +12.5] | 16 | 5 | 4/9 | 64 |
| Step 16 | +25.0 [+12.5, +37.5] | +0.0 [-12.5, +12.5] | +1.6 [-15.6, +17.2] | 19 | 3 | 6/9 | 64 |
| Step 17 | +20.3 [+7.8, +32.8] | -4.7 [-18.8, +10.9] | -3.1 [-20.3, +14.1] | 16 | 3 | 6/9 | 64 |
| Step 18 | +32.8 [+17.2, +46.9] | +7.8 [-10.9, +26.6] | +9.4 [-10.9, +29.7] | 26 | 5 | 4/9 | 64 |
| Step 19 | +18.8 [+4.7, +32.8] | -6.2 [-25.0, +12.5] | -4.7 [-20.3, +10.9] | 19 | 7 | 2/9 | 64 |
| Step 20 | +20.3 [+4.7, +35.9] | -4.7 [-23.4, +15.6] | -3.1 [-20.3, +15.6] | 18 | 5 | 4/9 | 64 |
| Step 21 | +28.1 [+14.1, +40.6] | +3.1 [-12.5, +18.8] | +4.7 [-9.4, +18.8] | 22 | 4 | 5/9 | 64 |
| Step 22 | +26.6 [+14.1, +39.1] | +1.6 [-15.6, +18.8] | +3.1 [-10.9, +17.2] | 20 | 3 | 6/9 | 64 |
| Step 23 | +28.1 [+15.6, +40.6] | +3.1 [-12.5, +18.8] | +4.7 [-12.5, +21.9] | 23 | 5 | 4/9 | 64 |
| Step 24 | +39.1 [+23.4, +54.7] | +14.1 [-7.8, +35.9] | +15.6 [-7.8, +39.1] | 30 | 5 | 4/9 | 64 |
| Step 25 | +37.5 [+25.0, +50.0] | +12.5 [-4.7, +29.7] | +14.1 [-1.6, +29.7] | 25 | 1 | 8/9 | 64 |
| Step 26 | +17.2 [+6.2, +28.1] | -7.8 [-21.9, +6.2] | -6.2 [-21.9, +9.4] | 16 | 5 | 4/9 | 64 |

## Verification

The Referee checked all 26 updates against the final training manifest and reconstructed the schedule and terminal scores for 9,984 development starts. It checked the 320 evaluation seeds against earlier campaigns, including the previous depth probe, and against this study’s 48 transfer seeds, then reused these openings across checkpoints. Training decisions use development outcomes only. [Referee](v15_parallel_referee.py) · [Training ledger](v15-parallel/training.json) · [Previous probe](v15-horizon/depth.json) · [Transfer design](v15_parallel_depth.py) · [Transfer results](v15-parallel/depth.json)

The local run covered 18,560 starts and 4,007,433 recorded fight ticks at safety 50. Arena used native equipment. Browser trials used eight equipment strata and a separate matched staff fixture. [Starts](v15-parallel-referee/starts.json.gz) · [Loadouts](browser_qualifier.py) · [Scorecard](v15-parallel-referee/qualification.json)

From this directory, verify the saved results, run the tests and reproduce the simulation separately. [Referee](v15_parallel_referee.py) · [Tests](test_v15_parallel_referee.py)

```sh
python3 v15_parallel_referee.py
python3 -m unittest test_v15_parallel_referee
scratch=$(mktemp -d)
python3 v15_parallel_referee.py --run "$scratch/run" --output "$scratch/results" --jobs 2
```
