# Independent Referee · v15 · Steady Combat

**Keep v14 · Break Contact as Frontier.** Step 4 trailed the v14 control in all six pooled tests. Across 1,280 Escape starts, the frozen v15 baseline and four updates never crossed the boundary or logged out. Every point they earned came from knockout wins. [Scorecard](v15-retention-referee/qualification.json) · [Starts](v15-retention-referee/starts.json.gz)

**The four updates changed which fights the policy won.** Step 4 retained 44 of the baseline’s 55 Arena Deathmatch wins and added seven. In browser Deathmatch it kept 26 of 32 and added nine. All 16 paired Wilderness intervals comparing updates with the baseline include zero. These results leave room for both improvement and regression. [Scorecard](v15-retention-referee/qualification.json)

**The two Duel tests diverged.** Step 4 won 13 randomized Duels, down from 17, and 13 matched staff Duels, up from seven. Step 1 also won 13 staff Duels and kept all seven baseline wins. Step 4 kept only three. Its 54 adjacent Snare requests compare with 23 at baseline. [Scorecard](v15-retention-referee/qualification.json) · [Starts](v15-retention-referee/starts.json.gz)

## Direct results against v14 · Break Contact

Every row fought v14, including the v14 control. The opponent pursued in Deathmatch mode during Escape. The measured fighter used one vector in every scenario. Each Wilderness column covers 128 starts per fighter, split evenly between levels 22 and 30. Each Duel column covers 64. [Referee](v15_retention_referee.py) · [Scorecard](v15-retention-referee/qualification.json)

Escape awards half credit for surviving and half for a verified disengagement by the measured player. Deathmatch and Duel count sole knockouts. Timeouts earn zero. The Referee kept both seats for each seed, including the 8 delayed double knockouts in Duel. [Escape scoring](aligned_arena_referee.py) · [Duel settlement](../../../server/engine/test/sim/browser-qualification.sim.ts) · [Scorecard](v15-retention-referee/qualification.json)

| Measured fighter | Arena Escape | Browser Escape | Arena Deathmatch | Browser Deathmatch | Browser Duel | Matched staff Duel |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 57.0% | 72.7% | 49.2% | 41.4% | 37.5% | 39.1% |
| Sequence 0.15 | 22.3% | 16.4% | 43.0% | 25.0% | 26.6% | 10.9% |
| Step 1 | 22.3% | 16.4% | 41.4% | 22.7% | 29.7% | 20.3% |
| Step 2 | 22.7% | 14.8% | 43.8% | 24.2% | 28.1% | 17.2% |
| Step 3 | 21.9% | 16.4% | 38.3% | 26.6% | 21.9% | 17.2% |
| Step 4 | 22.7% | 14.8% | 39.8% | 27.3% | 20.3% | 20.3% |

## Paired changes

Values are percentage points with pointwise 95% bootstrap intervals. Each of 10,000 draws resamples whole seeds within each level and keeps both seats together. The v14 column compares with v14 in the measured seat on the same openings. Intervals have no adjustment for multiple comparisons. An interval spanning zero leaves the direction unresolved. [Estimator](v15_sequence_referee.py) · [Scorecard](v15-retention-referee/qualification.json)

| Scenario | Fighter | Change from Sequence 0.15 | Change from v14 |
| --- | ---: | ---: | ---: |
| Arena Escape | Sequence 0.15 | — | -34.8 [-41.0, -28.9] |
| Arena Escape | Step 1 | +0.0 [-2.0, +2.3] | -34.8 [-40.6, -28.9] |
| Arena Escape | Step 2 | +0.4 [-1.6, +2.3] | -34.4 [-39.8, -28.9] |
| Arena Escape | Step 3 | -0.4 [-3.1, +2.3] | -35.2 [-40.6, -29.7] |
| Arena Escape | Step 4 | +0.4 [-2.3, +3.1] | -34.4 [-39.8, -29.3] |
| Browser Escape | Sequence 0.15 | — | -56.2 [-64.5, -48.0] |
| Browser Escape | Step 1 | +0.0 [-2.7, +2.7] | -56.2 [-64.5, -48.0] |
| Browser Escape | Step 2 | -1.6 [-3.9, +0.8] | -57.8 [-66.0, -49.6] |
| Browser Escape | Step 3 | +0.0 [-3.1, +3.1] | -56.2 [-65.2, -47.7] |
| Browser Escape | Step 4 | -1.6 [-4.7, +1.6] | -57.8 [-66.4, -49.2] |
| Arena Deathmatch | Sequence 0.15 | — | -6.2 [-14.1, +1.6] |
| Arena Deathmatch | Step 1 | -1.6 [-5.5, +2.3] | -7.8 [-15.6, +0.0] |
| Arena Deathmatch | Step 2 | +0.8 [-2.3, +3.9] | -5.5 [-13.3, +2.3] |
| Arena Deathmatch | Step 3 | -4.7 [-9.4, +0.0] | -10.9 [-18.8, -3.1] |
| Arena Deathmatch | Step 4 | -3.1 [-9.4, +3.1] | -9.4 [-17.2, -0.8] |
| Browser Deathmatch | Sequence 0.15 | — | -16.4 [-26.6, -7.0] |
| Browser Deathmatch | Step 1 | -2.3 [-6.2, +1.6] | -18.8 [-28.9, -8.6] |
| Browser Deathmatch | Step 2 | -0.8 [-7.0, +5.5] | -17.2 [-27.3, -7.0] |
| Browser Deathmatch | Step 3 | +1.6 [-3.9, +7.0] | -14.8 [-25.8, -3.9] |
| Browser Deathmatch | Step 4 | +2.3 [-2.3, +7.0] | -14.1 [-24.2, -3.9] |
| Browser Duel | Sequence 0.15 | — | -10.9 [-25.0, +3.1] |
| Browser Duel | Step 1 | +3.1 [-4.7, +12.5] | -7.8 [-23.4, +7.8] |
| Browser Duel | Step 2 | +1.6 [-7.8, +12.5] | -9.4 [-23.4, +3.1] |
| Browser Duel | Step 3 | -4.7 [-10.9, +1.6] | -15.6 [-29.7, -3.1] |
| Browser Duel | Step 4 | -6.2 [-12.5, -1.6] | -17.2 [-29.7, -6.2] |
| Matched staff Duel | Sequence 0.15 | — | -28.1 [-42.2, -12.5] |
| Matched staff Duel | Step 1 | +9.4 [+3.1, +17.2] | -18.8 [-34.4, -4.7] |
| Matched staff Duel | Step 2 | +6.2 [+0.0, +14.1] | -21.9 [-35.9, -7.8] |
| Matched staff Duel | Step 3 | +6.2 [-3.1, +15.6] | -21.9 [-37.5, -6.2] |
| Matched staff Duel | Step 4 | +9.4 [-1.6, +20.3] | -18.8 [-34.4, -4.7] |

## Which outcomes persisted?

Each comparison uses Sequence 0.15 on the same seed and seat. Better and worse count changes in terminal score. Retained wins count baseline knockouts won again. The final column counts starts with a different command digest. [Referee](v15_retention_referee.py) · [Scorecard](v15-retention-referee/qualification.json)

| Scenario | Update | Better | Same | Worse | Retained wins | Different commands |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Arena Escape | Step 1 | 4 | 120 | 4 | 53/57 | 105 |
| Arena Escape | Step 2 | 4 | 121 | 3 | 54/57 | 111 |
| Arena Escape | Step 3 | 6 | 115 | 7 | 50/57 | 124 |
| Arena Escape | Step 4 | 7 | 115 | 6 | 51/57 | 123 |
| Browser Escape | Step 1 | 6 | 116 | 6 | 36/42 | 107 |
| Browser Escape | Step 2 | 4 | 116 | 8 | 34/42 | 115 |
| Browser Escape | Step 3 | 8 | 112 | 8 | 34/42 | 119 |
| Browser Escape | Step 4 | 7 | 110 | 11 | 31/42 | 122 |
| Arena Deathmatch | Step 1 | 2 | 122 | 4 | 51/55 | 126 |
| Arena Deathmatch | Step 2 | 4 | 121 | 3 | 52/55 | 121 |
| Arena Deathmatch | Step 3 | 2 | 118 | 8 | 47/55 | 127 |
| Arena Deathmatch | Step 4 | 7 | 110 | 11 | 44/55 | 126 |
| Browser Deathmatch | Step 1 | 2 | 121 | 5 | 27/32 | 119 |
| Browser Deathmatch | Step 2 | 6 | 115 | 7 | 25/32 | 119 |
| Browser Deathmatch | Step 3 | 7 | 116 | 5 | 27/32 | 125 |
| Browser Deathmatch | Step 4 | 9 | 113 | 6 | 26/32 | 125 |
| Browser Duel | Step 1 | 4 | 58 | 2 | 15/17 | 57 |
| Browser Duel | Step 2 | 5 | 55 | 4 | 13/17 | 55 |
| Browser Duel | Step 3 | 3 | 55 | 6 | 11/17 | 59 |
| Browser Duel | Step 4 | 2 | 56 | 6 | 11/17 | 60 |
| Matched staff Duel | Step 1 | 6 | 58 | 0 | 7/7 | 46 |
| Matched staff Duel | Step 2 | 5 | 58 | 1 | 6/7 | 53 |
| Matched staff Duel | Step 3 | 7 | 54 | 3 | 4/7 | 62 |
| Matched staff Duel | Step 4 | 10 | 50 | 4 | 3/7 | 64 |

## Wilderness by level

Each cell contains 32 fresh seeds in both seats. The scorecard includes both paired contrasts per level. [Scorecard](v15-retention-referee/qualification.json)

| Scenario | Level | v14 | Sequence 0.15 | Step 1 | Step 2 | Step 3 | Step 4 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Arena Escape | 22 | 100.0% | 25.0% | 23.4% | 25.0% | 23.4% | 22.7% |
| Arena Escape | 30 | 14.1% | 19.5% | 21.1% | 20.3% | 20.3% | 22.7% |
| Browser Escape | 22 | 53.1% | 15.6% | 14.1% | 12.5% | 13.3% | 11.7% |
| Browser Escape | 30 | 92.2% | 17.2% | 18.8% | 17.2% | 19.5% | 18.0% |
| Arena Deathmatch | 22 | 48.4% | 37.5% | 35.9% | 35.9% | 29.7% | 34.4% |
| Arena Deathmatch | 30 | 50.0% | 48.4% | 46.9% | 51.6% | 46.9% | 45.3% |
| Browser Deathmatch | 22 | 42.2% | 28.1% | 23.4% | 25.0% | 29.7% | 28.1% |
| Browser Deathmatch | 30 | 40.6% | 21.9% | 21.9% | 23.4% | 23.4% | 26.6% |

## Escape outcomes

Survival excludes timeouts. A logout requires a verified clear gap. The browser assistant leaves live logout to the player. [Scoring](aligned_arena_referee.py) · [Browser release](UNIFIED-BROWSER.md) · [Scorecard](v15-retention-referee/qualification.json)

| Venue | Fighter | Survived | Knockouts won | Own exits | Logouts | Timeouts |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Arena Escape | v14 | 73 | 0 | 32 | 41 | 0 |
| Arena Escape | Sequence 0.15 | 57 | 57 | 0 | 0 | 0 |
| Arena Escape | Step 1 | 57 | 57 | 0 | 0 | 0 |
| Arena Escape | Step 2 | 58 | 58 | 0 | 0 | 0 |
| Arena Escape | Step 3 | 56 | 56 | 0 | 0 | 0 |
| Arena Escape | Step 4 | 58 | 58 | 0 | 0 | 0 |
| Browser Escape | v14 | 95 | 4 | 0 | 91 | 0 |
| Browser Escape | Sequence 0.15 | 42 | 42 | 0 | 0 | 1 |
| Browser Escape | Step 1 | 42 | 42 | 0 | 0 | 3 |
| Browser Escape | Step 2 | 38 | 38 | 0 | 0 | 0 |
| Browser Escape | Step 3 | 42 | 42 | 0 | 0 | 3 |
| Browser Escape | Step 4 | 38 | 38 | 0 | 0 | 2 |

## Water staff at melee distance

Both players had the same standard spellbook, water staff, whip, food and runes. Eligible decisions count opportunities to select Snare one tile away. Requests measure dispatch, which does not establish a successful freeze. [Fixture](v15_duel.py) · [Decisions](../../../server/engine/tools/lockstep/v15.ts) · [Scorecard](v15-retention-referee/qualification.json)

| Fighter | Wins / 64 | Adjacent choices / eligible | Adjacent requests | All requests | Starts requesting Snare |
| --- | ---: | ---: | ---: | ---: | ---: |
| v14 | 25 | — | 0 | 34 | 34 |
| Sequence 0.15 | 7 | 23/4,485 | 23 | 23 | 18 |
| Step 1 | 13 | 24/4,566 | 24 | 24 | 21 |
| Step 2 | 11 | 32/4,079 | 32 | 36 | 31 |
| Step 3 | 11 | 40/3,895 | 40 | 45 | 35 |
| Step 4 | 13 | 54/3,708 | 54 | 59 | 45 |

## Timeouts

All timeouts count in the denominator. The second number in each browser column counts the subset that timed out before first contact. Arena does not report the same contact field. [Scorecard](v15-retention-referee/qualification.json) · [Referee](v15_retention_referee.py)

| Fighter | Arena Escape | Browser Escape | Arena Deathmatch | Browser Deathmatch | Browser Duel | Matched staff Duel |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 0 | 0 / 0 | 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Sequence 0.15 | 0 | 1 / 0 | 0 | 10 / 0 | 0 / 0 | 0 / 0 |
| Step 1 | 0 | 3 / 0 | 0 | 17 / 0 | 0 / 0 | 0 / 0 |
| Step 2 | 0 | 0 / 0 | 0 | 10 / 0 | 0 / 0 | 0 / 0 |
| Step 3 | 0 | 3 / 0 | 0 | 11 / 0 | 0 / 0 | 0 / 0 |
| Step 4 | 0 | 2 / 0 | 0 | 10 / 0 | 0 / 0 | 0 / 0 |

## Verification

The Referee checked the five model vectors against the training manifest, reconstructed all 1,536 development starts and their terminal rewards, and checked the 320 evaluation seeds for prior use. It compared all four updates at temperature 0.15 with the same frozen Sequence 0.15 baseline. The holdout did not select a checkpoint. [Referee](v15_retention_referee.py) · [Training ledger](v15-retention/training.json) · [Baseline](v15-four/model.json)

The local run covered 3,840 starts and 619,135 recorded fight ticks at safety 50. Arena used native equipment. Browser trials used eight equipment strata and a separate matched staff fixture. [Starts](v15-retention-referee/starts.json.gz) · [Loadouts](browser_qualifier.py) · [Scorecard](v15-retention-referee/qualification.json)

Run these commands from this directory to verify the saved results, test the evaluation and reproduce the simulation separately. [Referee](v15_retention_referee.py) · [Tests](test_v15_retention_referee.py)

```sh
python3 v15_retention_referee.py
python3 -m unittest test_v15_retention_referee
scratch=$(mktemp -d)
python3 v15_retention_referee.py --run "$scratch/run" --output "$scratch/results" --jobs 2 --pools 2
```
