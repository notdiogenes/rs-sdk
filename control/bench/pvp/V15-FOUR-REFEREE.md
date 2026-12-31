# Independent Referee · Four unified v16 experiments

**Retain v14 · Break Contact as Frontier.** Curriculum disengaged 207 times in Arena, all by verified logout. The v14 control disengaged 200 times through 120 exits and 80 logouts. The paired score difference of +2.4 percentage points had a 95% interval from −2.1 to +6.9. Curriculum’s browser Escape score was 71.9 points behind v14. [Scorecard](v15-four-referee/qualification.json) · [Frontier](UNIFIED-BROWSER.md)

Sampling at temperature 0.15 improved on greedy Sequence by 10.1 points in Arena Deathmatch, 13.2 in randomized browser Duel and 18.8 in the matched water-staff Duel. It disengaged only four times in 576 Escape starts. Contrast and Diversity recorded no disengagements. [Scorecard](v15-four-referee/qualification.json) · [Training ledger](v15-four/training.json)

## Results against the same three opponents

Each column is the measured fighter. All seven faced the same mix of v14 · Break Contact, v16 · Independent Combat (Original) and v16 · Sequence Combat (Sequence). The two Escape rows give half credit for survival and half for crossing the boundary yourself or completing a verified logout. Deathmatch and Duel count sole knockout wins. Timeouts score zero. [Scorecard](v15-four-referee/qualification.json) · [Scoring](tide_referee.py) · [Duel scoring](browser_qualifier.py)

| Scenario | Starts each | v14 | Original | Sequence | Sampling | Contrast | Curriculum | Diversity |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Arena Escape | 288 | 69.4% | 28.6% | 29.3% | 30.4% | 28.6% | 71.9% | 29.0% |
| Browser Escape | 288 | 89.1% | 16.7% | 16.8% | 20.3% | 16.0% | 17.2% | 16.1% |
| Arena Deathmatch | 288 | 58.3% | 41.7% | 44.8% | 54.9% | 42.4% | 23.3% | 44.1% |
| Browser Deathmatch | 288 | 45.1% | 37.2% | 39.6% | 41.3% | 37.2% | 15.6% | 37.5% |
| Browser Duel | 144 | 45.1% | 18.8% | 16.7% | 29.9% | 19.4% | 4.2% | 29.9% |
| Water-staff Duel | 144 | 56.2% | 16.7% | 18.1% | 36.8% | 16.7% | 0.0% | 18.1% |

## Direct results by opponent

Each cell combines 24 seeds and both seats per level against one opponent. Wilderness rows pool levels 22 and 30, giving 96 starts per fighter. Each Duel row has 48. See the scorecard for the splits by level. [Scorecard](v15-four-referee/qualification.json) · [Starts](v15-four-referee/starts.json.gz)

| Scenario | Opponent | Sampling | Contrast | Curriculum | Diversity |
| --- | ---: | ---: | ---: | ---: | ---: |
| Arena Escape | v14 | 17.2% | 19.3% | 38.5% | 20.3% |
| Arena Escape | Original | 37.0% | 33.3% | 88.5% | 33.3% |
| Arena Escape | Sequence | 37.0% | 33.3% | 88.5% | 33.3% |
| Browser Escape | v14 | 15.6% | 12.5% | 8.3% | 13.0% |
| Browser Escape | Original | 24.5% | 18.8% | 22.9% | 19.3% |
| Browser Escape | Sequence | 20.8% | 16.7% | 20.3% | 16.1% |
| Arena Deathmatch | v14 | 33.3% | 33.3% | 4.2% | 38.5% |
| Arena Deathmatch | Original | 65.6% | 46.9% | 33.3% | 46.9% |
| Arena Deathmatch | Sequence | 65.6% | 46.9% | 32.3% | 46.9% |
| Browser Deathmatch | v14 | 34.4% | 34.4% | 7.3% | 33.3% |
| Browser Deathmatch | Original | 44.8% | 39.6% | 19.8% | 40.6% |
| Browser Deathmatch | Sequence | 44.8% | 37.5% | 19.8% | 38.5% |
| Browser Duel | v14 | 29.2% | 14.6% | 6.2% | 25.0% |
| Browser Duel | Original | 31.2% | 27.1% | 2.1% | 35.4% |
| Browser Duel | Sequence | 29.2% | 16.7% | 4.2% | 29.2% |
| Water-staff Duel | v14 | 27.1% | 8.3% | 0.0% | 12.5% |
| Water-staff Duel | Original | 41.7% | 20.8% | 0.0% | 20.8% |
| Water-staff Duel | Sequence | 41.7% | 20.8% | 0.0% | 20.8% |

The pooled Arena Escape result conceals an opponent split. Curriculum scored 38.5% when v14 pursued it and 88.5% against each v16 pursuer. [Opponent results](v15-four-referee/qualification.json)

## Survival and disengagement

Each row covers 288 starts in each venue. Survival excludes timeouts and includes sole knockout wins. A logout requires a server-accepted request for the measured seat after combat and an eleven-tick clear gap. The live browser user performs the logout manually. [Scorecard](v15-four-referee/qualification.json) · [Verification](aligned_arena_referee.py) · [Browser release](UNIFIED-BROWSER.md)

| Fighter | Arena survived | Exited | Logged out | Timed out | Browser survived | Exited | Logged out | Timed out |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 200 | 120 | 80 | 0 | 262 | 0 | 251 | 7 |
| Original | 165 | 0 | 0 | 0 | 93 | 0 | 3 | 6 |
| Sequence | 169 | 0 | 0 | 0 | 97 | 0 | 0 | 7 |
| Sampling | 175 | 0 | 0 | 0 | 113 | 0 | 4 | 12 |
| Contrast | 165 | 0 | 0 | 0 | 92 | 0 | 0 | 7 |
| Curriculum | 207 | 0 | 207 | 9 | 70 | 0 | 29 | 90 |
| Diversity | 167 | 0 | 0 | 0 | 93 | 0 | 0 | 6 |

## Water staff at melee distance

Both sides received the same standard spellbook, water staff, whip, runes and food in all 144 starts per measured fighter. Only v16 reports the eligible choices, so v14 has no selection denominator. The dispatch probe counts Snare orders sent to the game, irrespective of whether they landed. [Kit](v15_duel.py) · [Choices](../../../server/engine/tools/lockstep/v15.ts) · [Duel simulator](../../../server/engine/test/sim/browser-qualification.sim.ts) · [Scorecard](v15-four-referee/qualification.json)

| Fighter | Wins | Eligible starts | Selected / eligible adjacent decisions | Adjacent requests | All Snare requests | Starts requesting Snare |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 81 | — | — | 0 | 24 | 24 |
| Original | 24 | 144 | 0/8,620 | 0 | 0 | 0 |
| Sequence | 26 | 144 | 0/8,588 | 0 | 0 | 0 |
| Sampling | 53 | 142 | 40/9,750 | 40 | 42 | 36 |
| Contrast | 24 | 144 | 0/8,620 | 0 | 0 | 0 |
| Curriculum | 0 | 122 | 116/140 | 116 | 144 | 144 |
| Diversity | 26 | 144 | 0/8,672 | 0 | 0 | 0 |

Curriculum requested Snare once in each staff fight. Its primary decisions were 144 casts and 9,991 walks. It never selected an attack or a meal and lost all 144 fights. Sampling selected 10,090 attacks, 264 meals, 97 walks, 42 casts and 33 waits, winning 53 fights. The two policies reached different numbers of adjacent decisions. These results do not isolate the effect of Snare on winning. [Scorecard](v15-four-referee/qualification.json) · [Starts](v15-four-referee/starts.json.gz)

## Timeouts across all starts

Every timed-out start remains in the denominator. Browser Deathmatch and Duel use the normal browser authorization checks. [Referee](v15_four_referee.py) · [Scorecard](v15-four-referee/qualification.json)

| Fighter | Arena Escape | Browser Escape | Arena Deathmatch | Browser Deathmatch | Browser Duel | Water-staff Duel |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 0 | 7 | 0 | 7 | 5 | 0 |
| Original | 0 | 6 | 0 | 10 | 7 | 0 |
| Sequence | 0 | 7 | 0 | 17 | 7 | 0 |
| Sampling | 0 | 12 | 0 | 21 | 5 | 0 |
| Contrast | 0 | 7 | 0 | 6 | 7 | 0 |
| Curriculum | 9 | 90 | 0 | 77 | 6 | 0 |
| Diversity | 0 | 6 | 0 | 6 | 6 | 0 |

## Paired differences in percentage points

These compare each workstream with the three controls in the measured seat against the same opponents. Each interval is a pointwise 95% bootstrap interval, with 10,000 resamples of whole seeds within each level. Seats and opponents stay together. With 72 comparisons and no multiplicity adjustment, treat isolated differences as exploratory. [Scorecard](v15-four-referee/qualification.json) · [Paired estimator](v15_sequence_referee.py) · [Referee](v15_four_referee.py)

| Scenario | Study | vs v14 | vs Original | vs Sequence |
| --- | ---: | ---: | ---: | ---: |
| Arena Escape | Sampling | -39.1 [-42.5, -35.8] | +1.7 [-2.1, +5.6] | +1.0 [-2.4, +4.5] |
| Arena Escape | Contrast | -40.8 [-44.4, -37.2] | +0.0 [-0.7, +0.7] | -0.7 [-1.6, +0.0] |
| Arena Escape | Curriculum | +2.4 [-2.1, +6.9] | +43.2 [+37.3, +49.0] | +42.5 [+36.8, +48.3] |
| Arena Escape | Diversity | -40.5 [-44.1, -36.6] | +0.3 [-0.9, +1.6] | -0.3 [-1.2, +0.5] |
| Browser Escape | Sampling | -68.8 [-74.5, -62.8] | +3.6 [+0.5, +6.9] | +3.5 [+0.5, +6.6] |
| Browser Escape | Contrast | -73.1 [-79.0, -67.0] | -0.7 [-1.9, +0.0] | -0.9 [-2.1, +0.2] |
| Browser Escape | Curriculum | -71.9 [-79.0, -64.4] | +0.5 [-5.6, +6.6] | +0.3 [-6.2, +6.8] |
| Browser Escape | Diversity | -72.9 [-78.8, -66.7] | -0.5 [-1.6, +0.3] | -0.7 [-2.1, +0.3] |
| Arena Deathmatch | Sampling | -3.5 [-13.2, +6.2] | +13.2 [+6.9, +19.8] | +10.1 [+3.5, +17.0] |
| Arena Deathmatch | Contrast | -16.0 [-24.3, -7.6] | +0.7 [-0.7, +2.1] | -2.4 [-5.2, +0.3] |
| Arena Deathmatch | Curriculum | -35.1 [-43.4, -26.0] | -18.4 [-26.0, -10.8] | -21.5 [-29.2, -14.2] |
| Arena Deathmatch | Diversity | -14.2 [-21.9, -6.6] | +2.4 [-0.3, +5.2] | -0.7 [-4.2, +2.8] |
| Browser Deathmatch | Sampling | -3.8 [-11.1, +3.5] | +4.2 [-2.4, +11.1] | +1.7 [-4.9, +8.3] |
| Browser Deathmatch | Contrast | -8.0 [-16.0, -0.7] | +0.0 [+0.0, +0.0] | -2.4 [-6.2, +0.7] |
| Browser Deathmatch | Curriculum | -29.5 [-39.2, -20.1] | -21.5 [-33.3, -9.4] | -24.0 [-35.8, -12.5] |
| Browser Deathmatch | Diversity | -7.6 [-15.3, -0.3] | +0.3 [-1.0, +2.1] | -2.1 [-5.6, +1.0] |
| Browser Duel | Sampling | -15.3 [-28.5, -4.1] | +11.1 [+3.5, +20.1] | +13.2 [+4.2, +23.6] |
| Browser Duel | Contrast | -25.7 [-37.5, -15.3] | +0.7 [+0.0, +2.1] | +2.8 [+0.0, +6.2] |
| Browser Duel | Curriculum | -41.0 [-54.9, -27.1] | -14.6 [-27.8, -2.8] | -12.5 [-25.7, -1.4] |
| Browser Duel | Diversity | -15.3 [-27.8, -4.2] | +11.1 [+4.2, +18.8] | +13.2 [+4.9, +22.9] |
| Water-staff Duel | Sampling | -19.4 [-33.3, -5.6] | +20.1 [+7.6, +33.3] | +18.8 [+5.6, +32.6] |
| Water-staff Duel | Contrast | -39.6 [-50.7, -28.5] | +0.0 [+0.0, +0.0] | -1.4 [-4.2, +0.0] |
| Water-staff Duel | Curriculum | -56.2 [-66.7, -45.8] | -16.7 [-26.4, -8.3] | -18.1 [-28.5, -9.0] |
| Water-staff Duel | Diversity | -38.2 [-49.3, -27.1] | +1.4 [+0.0, +3.5] | +0.0 [-3.5, +2.8] |

## Run design and verification

The local lockstep runs used 240 fresh seeds, 10,080 starts and 1,920,193 recorded fight ticks. Each combination of venue, mode and level received 24 seeds. Both starting seats were tested at safety 50. Arena used native equipment. Browser starts included eight equipment strata and a separate staff fixture. Each opponent pursued in Deathmatch mode during Escape. [Scorecard](v15-four-referee/qualification.json) · [Referee](v15_four_referee.py) · [Equipment](browser_qualifier.py)

Before scoring, the Referee reconstructed validation fitness over 336 common starts per candidate and verified the four selected checkpoints. Sampling used frozen Sequence weights with temperature 0.15, chosen among positive temperatures. Sequence is the greedy control. Each sampled opening and seat used a fixed policy stream separate from game randomness, shared across opponents. All other arms acted greedily. [Training ledger](v15-four/training.json) · [Referee](v15_four_referee.py) · [Policy](../../../server/engine/tools/lockstep/v15-sequence.ts)

The simulator stopped issuing commands at the first knockout and observed both health and server loss status during the existing Duel settlement window. It recorded 16 delayed mutual knockouts. These scored zero for both fighters. The saved records include the delayed outcome for seed 4294930055, seat 0, Sequence against v14. [Duel simulator](../../../server/engine/test/sim/browser-qualification.sim.ts) · [Starts](v15-four-referee/starts.json.gz) · [Regression test](test_v15_four_referee.py)

From this directory, the first command verifies the saved qualification. The second runs the tests. The final command replays the benchmark into a temporary directory. [Referee](v15_four_referee.py) · [Tests](test_v15_four_referee.py)

```sh
python3 v15_four_referee.py
python3 -m unittest test_v15_sequence_referee test_v15_four_referee
scratch=$(mktemp -d)
python3 v15_four_referee.py --run "$scratch/run" --output "$scratch/results"
```
