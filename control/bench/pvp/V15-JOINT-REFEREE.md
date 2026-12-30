# Independent Referee · Unified v15 follow-up

**Keep v14 · Break Contact as Frontier.** The strongest of the four candidates in browser Escape, Full Distance, scored 21.9% against v14’s 87.2% on the same openings and opponents. It won none of its 192 Arena Deathmatches. All four candidates trailed v14 in both Deathmatch tests and both Duel tests. [Scorecard](v15-joint-referee/qualification.json) · [Release](UNIFIED-BROWSER.md)

**The pursuer matters.** Sampled Starts scored 71.9% in Arena Escape overall. It scored 98.4% against each v15 pursuer and 18.8% against v14. Its pooled lead over v14 was 2.1 percentage points, with a paired 95% interval from −2.6 to +6.3. [Scorecard](v15-joint-referee/qualification.json)

**The new policies can choose Snare at melee distance.** Paired Paths chose Snare on 74 of 81 eligible adjacent decisions and won zero of 96 matched staff Duels. Sampled Starts chose it on 64 of 108 and won nine. The earlier Sequence model at temperature 0.15 won 33. [Scorecard](v15-joint-referee/qualification.json) · [Starts](v15-joint-referee/starts.json.gz)

## Same opponents and openings

Each row covers 960 starts against the same three opponents in equal proportions. The opponents were v14 · Break Contact, v15 · Independent Combat (Original) and v15 · Sequence Combat (Sequence). The other two controls were the previous Temperature Sampling checkpoint (Sequence 0.15) and Expanding Starts (Curriculum). Each new policy used the same vector across all scenarios. The four new candidates are v15 · Sampled Starts, v15 · Full Distance, v15 · Balanced Updates and v15 · Paired Paths. The matched gradient control is v15 · Mean Update. [Referee](v15_joint_referee.py) · [Scorecard](v15-joint-referee/qualification.json) · [Previous models](V15-FOUR.md)

Each Wilderness score includes 192 starts, evenly split between levels 22 and 30. Each Duel score includes 96 starts. Escape gives half credit for survival and half for a verified logout or crossing the boundary yourself. Deathmatch and Duel count sole knockouts. A timeout earns zero. [Scorecard](v15-joint-referee/qualification.json) · [Scoring](tide_referee.py) · [Duel scoring](browser_qualifier.py)

| Measured fighter | Arena Escape | Browser Escape | Arena Deathmatch | Browser Deathmatch | Browser Duel | Water-staff Duel |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 69.8% | 87.2% | 55.2% | 38.5% | 47.9% | 60.4% |
| Original | 26.8% | 14.3% | 43.8% | 27.6% | 33.3% | 9.4% |
| Sequence | 26.3% | 15.4% | 45.8% | 27.6% | 30.2% | 9.4% |
| Sequence 0.15 | 32.6% | 16.1% | 59.4% | 36.5% | 30.2% | 34.4% |
| Curriculum | 76.0% | 12.2% | 30.2% | 16.1% | 1.0% | 0.0% |
| Sampled Starts | 71.9% | 11.2% | 26.6% | 18.2% | 8.3% | 9.4% |
| Full Distance | 59.9% | 21.9% | 0.0% | 7.8% | 0.0% | 0.0% |
| Balanced Updates | 63.8% | 9.6% | 15.6% | 15.1% | 2.1% | 0.0% |
| Paired Paths | 71.1% | 12.2% | 17.7% | 18.8% | 1.0% | 0.0% |
| Mean Update | 61.5% | 23.7% | 0.0% | 7.8% | 0.0% | 0.0% |

## Changing only the temperature

These four arms share all learned coefficients with Expanding Starts. Each positive temperature uses the same fixed random stream for an opening and seat, independent of the combat random stream. The validation winner among positive temperatures was 0.4. The remaining temperatures are diagnostic controls. The Referee did not use these results to select any checkpoint. [Referee](v15_joint_referee.py) · [Training ledger](v15-joint/training.json) · [Sampler](../../../server/engine/tools/lockstep/v15-sequence.ts)

| Temperature | Mean validation score | Arena Escape | Browser Escape | Arena Deathmatch | Browser Deathmatch | Browser Duel | Water-staff Duel |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 24.9% | 76.0% | 12.2% | 30.2% | 16.1% | 1.0% | 0.0% |
| 0.15 | 21.4% | 67.4% | 15.4% | 19.8% | 18.8% | 3.1% | 0.0% |
| 0.4 | 27.1% | 71.9% | 11.2% | 26.6% | 18.2% | 8.3% | 9.4% |
| 0.75 | 24.3% | 62.0% | 11.5% | 24.0% | 21.4% | 18.8% | 8.3% |

## Do opposing gradients matter?

Balanced Updates and Mean Update use the same update number (4), shared starting point, seeds, loadouts and evaluation temperature of 0.15. Mean Update averages both objectives directly. Balanced Updates removes opposing gradient components before averaging. Each policy generates its own later trajectories. The last column gives the paired change in percentage points. [Training ledger](v15-joint/training.json) · [Training](v15_joint.py) · [Scorecard](v15-joint-referee/qualification.json)

| Scenario | Balanced Updates | Mean Update | Balanced − Mean [95% interval] |
| --- | ---: | ---: | ---: |
| Arena Escape | 63.8% | 61.5% | +2.3 [-8.9, +13.5] |
| Browser Escape | 9.6% | 23.7% | -14.1 [-19.5, -8.6] |
| Arena Deathmatch | 15.6% | 0.0% | +15.6 [+9.9, +21.9] |
| Browser Deathmatch | 15.1% | 7.8% | +7.3 [+1.0, +15.1] |
| Browser Duel | 2.1% | 0.0% | +2.1 [+0.0, +5.2] |
| Water-staff Duel | 0.0% | 0.0% | +0.0 [+0.0, +0.0] |

## Direct scores by opponent

Each Wilderness comparison uses 64 starts and each Duel comparison uses 32. Opponents always pursue in Deathmatch mode during Escape. See the scorecard for per-level and per-seat counts. [Scorecard](v15-joint-referee/qualification.json) · [Referee](v15_joint_referee.py)

| Scenario | Opponent | Sampled Starts | Full Distance | Balanced Updates | Paired Paths | Mean Update |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Arena Escape | v14 | 18.8% | 1.6% | 23.4% | 40.6% | 9.4% |
| Arena Escape | Original | 98.4% | 89.1% | 83.6% | 86.7% | 87.5% |
| Arena Escape | Sequence | 98.4% | 89.1% | 84.4% | 85.9% | 87.5% |
| Browser Escape | v14 | 14.1% | 15.6% | 10.2% | 17.2% | 17.2% |
| Browser Escape | Original | 9.4% | 23.4% | 8.6% | 8.6% | 27.3% |
| Browser Escape | Sequence | 10.2% | 26.6% | 10.2% | 10.9% | 26.6% |
| Arena Deathmatch | v14 | 3.1% | 0.0% | 6.2% | 3.1% | 0.0% |
| Arena Deathmatch | Original | 39.1% | 0.0% | 23.4% | 25.0% | 0.0% |
| Arena Deathmatch | Sequence | 37.5% | 0.0% | 17.2% | 25.0% | 0.0% |
| Browser Deathmatch | v14 | 12.5% | 7.8% | 6.2% | 12.5% | 9.4% |
| Browser Deathmatch | Original | 21.9% | 6.2% | 18.8% | 21.9% | 7.8% |
| Browser Deathmatch | Sequence | 20.3% | 9.4% | 20.3% | 21.9% | 6.2% |
| Browser Duel | v14 | 3.1% | 0.0% | 0.0% | 0.0% | 0.0% |
| Browser Duel | Original | 9.4% | 0.0% | 3.1% | 0.0% | 0.0% |
| Browser Duel | Sequence | 12.5% | 0.0% | 3.1% | 3.1% | 0.0% |
| Water-staff Duel | v14 | 12.5% | 0.0% | 0.0% | 0.0% | 0.0% |
| Water-staff Duel | Original | 12.5% | 0.0% | 0.0% | 0.0% | 0.0% |
| Water-staff Duel | Sequence | 3.1% | 0.0% | 0.0% | 0.0% | 0.0% |

## Survival and disengagement

Each row covers 192 Escape starts per venue. Survival counts knockout wins and successful disengagements. A logout requires a server-accepted request for the measured seat after combat and an eleven-tick clear gap. A live browser player performs the logout manually. [Scorecard](v15-joint-referee/qualification.json) · [Verification](aligned_arena_referee.py) · [Browser release](UNIFIED-BROWSER.md)

| Fighter | Arena survived | Exited | Logged out | Timed out | Browser survived | Exited | Logged out | Timed out |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 134 | 80 | 54 | 0 | 170 | 0 | 165 | 8 |
| Original | 103 | 0 | 0 | 0 | 55 | 0 | 0 | 8 |
| Sequence | 101 | 0 | 0 | 0 | 59 | 0 | 0 | 9 |
| Sequence 0.15 | 125 | 0 | 0 | 0 | 62 | 0 | 0 | 11 |
| Curriculum | 146 | 0 | 146 | 4 | 34 | 0 | 13 | 69 |
| Sampled Starts | 138 | 16 | 122 | 0 | 36 | 1 | 6 | 58 |
| Full Distance | 115 | 24 | 91 | 4 | 49 | 0 | 35 | 79 |
| Balanced Updates | 123 | 16 | 106 | 2 | 29 | 1 | 7 | 54 |
| Paired Paths | 139 | 22 | 112 | 0 | 35 | 1 | 11 | 51 |
| Mean Update | 118 | 22 | 96 | 7 | 51 | 0 | 40 | 87 |
| Curriculum 0.15 | 131 | 8 | 120 | 14 | 44 | 0 | 15 | 53 |
| Curriculum 0.75 | 123 | 12 | 103 | 0 | 38 | 1 | 5 | 41 |

## Water staff at melee distance

Both players started with the standard spellbook and identical staff, whip, runes and food. Each fighter had 96 starts. The v15 action audit counts decisions when Snare was available at one tile. The shared probe counts dispatched Snare requests. A dispatch alone cannot establish whether the spell landed or affected the outcome. [Kit](v15_duel.py) · [Choices](../../../server/engine/tools/lockstep/v15.ts) · [Duel simulator](../../../server/engine/test/sim/browser-qualification.sim.ts) · [Scorecard](v15-joint-referee/qualification.json)

| Fighter | Wins | Eligible starts | Selected / eligible at one tile | Adjacent requests | Total requests | Starts with requests |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 58 | — | — | 0 | 18 | 18 |
| Original | 9 | 96 | 0/5,555 | 0 | 0 | 0 |
| Sequence | 9 | 96 | 0/5,555 | 0 | 0 | 0 |
| Sequence 0.15 | 33 | 95 | 35/5,729 | 35 | 36 | 34 |
| Curriculum | 0 | 78 | 74/91 | 74 | 96 | 96 |
| Sampled Starts | 9 | 80 | 64/108 | 64 | 96 | 96 |
| Full Distance | 0 | 96 | 16/3,244 | 16 | 44 | 44 |
| Balanced Updates | 0 | 79 | 67/106 | 67 | 96 | 96 |
| Paired Paths | 0 | 78 | 74/81 | 74 | 96 | 96 |
| Mean Update | 0 | 95 | 45/747 | 45 | 96 | 96 |
| Curriculum 0.15 | 0 | 79 | 71/104 | 71 | 96 | 96 |
| Curriculum 0.75 | 8 | 81 | 82/191 | 82 | 118 | 96 |

## Which decisions changed?

The following counts are primary choices by v15 before game execution. The attack group counts melee and ranged requests. Spell choices have a separate cast column. Movement decisions do not establish that the player moved, and repeated attack or cast requests do not establish hits. [Audit](../../../server/engine/tools/lockstep/v15.ts) · [Scorecard](v15-joint-referee/qualification.json)

| Scenario | Fighter | Attack | Cast | Eat | Walk | Wait |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Arena Deathmatch | Curriculum | 17 | 19,630 | 0 | 5,616 | 0 |
| Arena Deathmatch | Sampled Starts | 1,367 | 14,150 | 255 | 11,143 | 248 |
| Arena Deathmatch | Full Distance | 254 | 203 | 1 | 19,519 | 0 |
| Arena Deathmatch | Balanced Updates | 210 | 11,260 | 0 | 11,874 | 1 |
| Arena Deathmatch | Paired Paths | 75 | 19,250 | 6 | 3,121 | 49 |
| Arena Deathmatch | Mean Update | 60 | 2,281 | 0 | 19,242 | 1 |
| Browser Deathmatch | Curriculum | 284 | 6,055 | 0 | 3,467 | 28 |
| Browser Deathmatch | Sampled Starts | 1,627 | 3,649 | 83 | 5,856 | 313 |
| Browser Deathmatch | Full Distance | 244 | 156 | 3 | 6,236 | 29 |
| Browser Deathmatch | Balanced Updates | 819 | 3,076 | 3 | 5,708 | 30 |
| Browser Deathmatch | Paired Paths | 774 | 7,082 | 6 | 3,526 | 210 |
| Browser Deathmatch | Mean Update | 100 | 633 | 1 | 5,820 | 34 |
| Water-staff Duel | Curriculum | 0 | 96 | 0 | 6,295 | 0 |
| Water-staff Duel | Sampled Starts | 1,418 | 96 | 161 | 7,275 | 152 |
| Water-staff Duel | Full Distance | 1 | 44 | 0 | 6,107 | 0 |
| Water-staff Duel | Balanced Updates | 57 | 96 | 1 | 7,043 | 2 |
| Water-staff Duel | Paired Paths | 430 | 96 | 11 | 6,980 | 91 |
| Water-staff Duel | Mean Update | 0 | 96 | 0 | 6,519 | 0 |

## Timeouts and contact

All timeouts remain in each denominator. A browser timeout before contact means the browser session never marked combat contact. Arena does not emit the same browser contact field. [Scorecard](v15-joint-referee/qualification.json) · [Contact](../../../server/engine/tools/lockstep/combat-session.ts) · [Referee](v15_joint_referee.py)

| Fighter | Arena Escape | Arena DM | Browser Escape | Before contact | Browser DM | Before contact | Duel | Staff |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| v14 | 0 | 0 | 8 | 7 | 8 | 5 | 10 | 0 |
| Original | 0 | 0 | 8 | 7 | 8 | 5 | 10 | 0 |
| Sequence | 0 | 0 | 9 | 7 | 12 | 5 | 11 | 0 |
| Sequence 0.15 | 0 | 0 | 11 | 7 | 15 | 5 | 11 | 0 |
| Curriculum | 4 | 0 | 69 | 7 | 58 | 5 | 10 | 0 |
| Sampled Starts | 0 | 0 | 58 | 7 | 32 | 5 | 10 | 0 |
| Full Distance | 4 | 0 | 79 | 7 | 109 | 5 | 11 | 0 |
| Balanced Updates | 2 | 0 | 54 | 7 | 34 | 5 | 10 | 0 |
| Paired Paths | 0 | 0 | 51 | 7 | 39 | 5 | 10 | 0 |
| Mean Update | 7 | 0 | 87 | 7 | 103 | 5 | 11 | 0 |
| Curriculum 0.15 | 14 | 0 | 53 | 7 | 42 | 5 | 10 | 0 |
| Curriculum 0.75 | 0 | 0 | 41 | 7 | 24 | 5 | 10 | 0 |

## Browser Escape by equipment

Each stratum covers 24 starts per measured fighter. The matched condition uses identical equipment on both players. Minus means the measured player has the weaker kit. Each stratum comes from four distinct opening seeds, so these comparisons are descriptive. [Kit generator](browser_qualifier.py) · [Scorecard](v15-joint-referee/qualification.json)

| Stratum | v14 | Curriculum | Sampled Starts | Full Distance | Balanced Updates | Paired Paths |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| depleted | 87.5% | 25.0% | 8.3% | 16.7% | 10.4% | 8.3% |
| different | 91.7% | 8.3% | 4.2% | 8.3% | 6.2% | 4.2% |
| matched | 91.7% | 16.7% | 27.1% | 22.9% | 12.5% | 29.2% |
| mild+ | 95.8% | 8.3% | 8.3% | 27.1% | 16.7% | 12.5% |
| mild- | 75.0% | 0.0% | 4.2% | 29.2% | 4.2% | 16.7% |
| strong+ | 93.8% | 22.9% | 29.2% | 37.5% | 18.8% | 27.1% |
| strong- | 79.2% | 0.0% | 4.2% | 12.5% | 0.0% | 0.0% |
| unarmed | 83.3% | 16.7% | 4.2% | 20.8% | 8.3% | 0.0% |

## Paired score differences

Each cell gives a candidate’s score difference in percentage points against the named control in the measured seat. Brackets are pointwise 95% bootstrap intervals using 10,000 whole-seed draws within each level. Each draw retains both seats and all three opponents. There is no multiplicity correction. Treat individual differences as exploratory. [Scorecard](v15-joint-referee/qualification.json) · [Paired estimator](v15_sequence_referee.py)

| Scenario | Study | v14 | Original | Sequence | Sequence 0.15 | Curriculum |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Arena Escape | Sampled Starts | +2.1 [-2.6, +6.3] | +45.1 [+39.8, +50.3] | +45.6 [+40.6, +50.5] | +39.3 [+33.9, +44.8] | -4.2 [-10.9, +2.6] |
| Arena Escape | Full Distance | -9.9 [-14.1, -5.7] | +33.1 [+27.1, +38.8] | +33.6 [+27.6, +39.3] | +27.3 [+21.9, +32.8] | -16.1 [-22.9, -9.9] |
| Arena Escape | Balanced Updates | -6.0 [-14.3, +1.6] | +37.0 [+29.4, +44.0] | +37.5 [+30.2, +44.3] | +31.2 [+22.7, +39.6] | -12.2 [-22.4, -2.6] |
| Arena Escape | Paired Paths | +1.3 [-5.7, +8.3] | +44.3 [+37.0, +51.3] | +44.8 [+37.2, +51.8] | +38.5 [+30.7, +46.4] | -4.9 [-13.5, +3.6] |
| Browser Escape | Sampled Starts | -76.0 [-83.1, -68.0] | -3.1 [-8.6, +2.9] | -4.2 [-9.4, +1.6] | -4.9 [-10.4, +0.5] | -1.0 [-6.0, +3.9] |
| Browser Escape | Full Distance | -65.4 [-73.4, -56.8] | +7.6 [+1.3, +13.5] | +6.5 [+0.3, +12.5] | +5.7 [-0.8, +12.0] | +9.6 [+1.8, +16.7] |
| Browser Escape | Balanced Updates | -77.6 [-85.2, -69.3] | -4.7 [-10.4, +1.3] | -5.7 [-10.9, -0.3] | -6.5 [-12.8, -0.5] | -2.6 [-8.3, +3.1] |
| Browser Escape | Paired Paths | -75.0 [-82.3, -66.9] | -2.1 [-8.6, +4.9] | -3.1 [-9.1, +3.1] | -3.9 [-9.9, +2.3] | +0.0 [-6.0, +6.0] |
| Arena Deathmatch | Sampled Starts | -28.6 [-38.5, -18.2] | -17.2 [-25.5, -8.9] | -19.3 [-27.6, -11.5] | -32.8 [-42.7, -22.9] | -3.6 [-12.5, +5.7] |
| Arena Deathmatch | Full Distance | -55.2 [-62.0, -47.9] | -43.8 [-48.4, -39.1] | -45.8 [-50.0, -41.7] | -59.4 [-66.7, -52.1] | -30.2 [-38.5, -21.9] |
| Arena Deathmatch | Balanced Updates | -39.6 [-48.4, -30.7] | -28.1 [-36.5, -19.3] | -30.2 [-38.0, -22.4] | -43.8 [-53.6, -33.3] | -14.6 [-25.0, -4.7] |
| Arena Deathmatch | Paired Paths | -37.5 [-45.8, -28.6] | -26.0 [-34.9, -16.7] | -28.1 [-37.0, -19.3] | -41.7 [-51.0, -31.8] | -12.5 [-22.9, -2.1] |
| Browser Deathmatch | Sampled Starts | -20.3 [-31.2, -10.4] | -9.4 [-20.3, +1.6] | -9.4 [-19.3, +0.0] | -18.2 [-27.6, -9.4] | +2.1 [-0.5, +5.2] |
| Browser Deathmatch | Full Distance | -30.7 [-43.2, -19.3] | -19.8 [-29.2, -10.9] | -19.8 [-29.2, -11.5] | -28.6 [-39.1, -18.2] | -8.3 [-16.1, -1.0] |
| Browser Deathmatch | Balanced Updates | -23.4 [-34.4, -13.0] | -12.5 [-21.9, -4.2] | -12.5 [-20.8, -4.7] | -21.4 [-30.2, -12.5] | -1.0 [-6.8, +4.2] |
| Browser Deathmatch | Paired Paths | -19.8 [-29.7, -10.4] | -8.9 [-19.8, +1.6] | -8.9 [-18.8, +0.5] | -17.7 [-27.6, -7.8] | +2.6 [-1.6, +7.3] |
| Browser Duel | Sampled Starts | -39.6 [-58.3, -21.9] | -25.0 [-39.6, -11.5] | -21.9 [-38.5, -6.2] | -21.9 [-39.6, -6.2] | +7.3 [+2.1, +14.6] |
| Browser Duel | Full Distance | -47.9 [-69.8, -26.0] | -33.3 [-53.1, -15.6] | -30.2 [-50.0, -12.5] | -30.2 [-50.0, -11.5] | -1.0 [-3.1, +0.0] |
| Browser Duel | Balanced Updates | -45.8 [-66.7, -25.0] | -31.2 [-50.0, -14.6] | -28.1 [-46.9, -11.5] | -28.1 [-47.9, -10.4] | +1.0 [+0.0, +3.1] |
| Browser Duel | Paired Paths | -46.9 [-68.8, -26.0] | -32.3 [-51.0, -15.6] | -29.2 [-49.0, -11.5] | -29.2 [-49.0, -11.5] | +0.0 [+0.0, +0.0] |
| Water-staff Duel | Sampled Starts | -51.0 [-68.8, -31.2] | +0.0 [-13.5, +11.5] | +0.0 [-13.5, +11.5] | -25.0 [-41.7, -9.4] | +9.4 [+3.1, +17.7] |
| Water-staff Duel | Full Distance | -60.4 [-74.0, -46.9] | -9.4 [-21.9, -1.0] | -9.4 [-21.9, -1.0] | -34.4 [-50.0, -19.8] | +0.0 [+0.0, +0.0] |
| Water-staff Duel | Balanced Updates | -60.4 [-74.0, -46.9] | -9.4 [-21.9, -1.0] | -9.4 [-21.9, -1.0] | -34.4 [-50.0, -19.8] | +0.0 [+0.0, +0.0] |
| Water-staff Duel | Paired Paths | -60.4 [-74.0, -46.9] | -9.4 [-21.9, -1.0] | -9.4 [-21.9, -1.0] | -34.4 [-50.0, -19.8] | +0.0 [+0.0, +0.0] |

## Verification

The Referee independently reconstructed checkpoint selection over 336 common validation starts per candidate. It checked 160 fresh seeds for historical and development overlap, then verified 11,520 local starts covering 4,591,628 recorded fight ticks. Each venue, scenario and level used 16 seeds and both seats at safety 50. Arena used native equipment. Browser used eight equipment strata and a separate matched staff fixture. [Referee](v15_joint_referee.py) · [Scorecard](v15-joint-referee/qualification.json) · [Training ledger](v15-joint/training.json) · [Loadouts](browser_qualifier.py)

The Duel simulator stopped commands on the first knockout and observed both players through settlement. The 5 delayed double knockouts scored zero for both fighters. [Duel simulator](../../../server/engine/test/sim/browser-qualification.sim.ts) · [Starts](v15-joint-referee/starts.json.gz) · [Checks](test_v15_joint_referee.py)

Run these commands from this directory to verify the saved qualification, run the tests, then regenerate the local benchmark into temporary storage. [Referee](v15_joint_referee.py) · [Tests](test_v15_joint_referee.py)

```sh
python3 v15_joint_referee.py
python3 -m unittest test_v15_joint_referee
scratch=$(mktemp -d)
python3 v15_joint_referee.py --run "$scratch/run" --output "$scratch/results" --jobs 2 --pools 3
```
