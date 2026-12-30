# Independent Referee for v15 · Independent Combat

**Keep v14 as Frontier.** The Referee reproduced the v15 weight updates from fight outcomes and confirmed the weights control the model’s requests. v15 trailed v14 in all five Deathmatch comparisons and never completed its own disengagement in Escape. [Training evidence](v15/training.json) · [Referee results](v15-referee/qualification.json)

## Results

The [scorecard](v15-referee/qualification.json) covers 1,664 paired benchmark starts, 416 weight controls and 249,349 simulated ticks. There were also 64 separate water-staff starts. [Per-start records](v15-referee/starts.json.gz) · [Water-staff records](v15-referee/staff.json.gz)

### Against v14 in the same mode

In each row the measured player has 64 starts. Each pair of numbers lists v15 followed by v14. Change is the v15 score minus the v14 control score, in percentage points. [Paired comparisons](v15-referee/qualification.json)

| Scenario | Scores | Change and 95% interval | KO wins | Survivors | Timeouts |
|---|---:|---:|---:|---:|---:|
| Arena Escape 30 | 50.00% / 75.00% | -25.00 [-25.00, -25.00] | 32 / 0 | 64 / 64 | 0 / 0 |
| Arena Deathmatch 30 | 39.06% / 50.00% | -10.94 [-21.88, +0.00] | 25 / 32 | 25 / 32 | 0 / 0 |
| Arena Escape 22 | 50.00% / 75.00% | -25.00 [-25.00, -25.00] | 0 / 0 | 64 / 64 | 0 / 0 |
| Arena Deathmatch 22 | 31.25% / 48.44% | -17.19 [-26.56, -6.25] | 20 / 31 | 20 / 31 | 0 / 0 |
| Browser Escape 30 | 50.00% / 50.00% | +0.00 [+0.00, +0.00] | 0 / 0 | 64 / 64 | 0 / 0 |
| Browser Deathmatch 30 | 20.31% / 26.56% | -6.25 [-20.31, +9.38] | 13 / 17 | 13 / 17 | 0 / 0 |
| Browser Escape 22 | 50.00% / 50.00% | +0.00 [+0.00, +0.00] | 0 / 0 | 64 / 64 | 0 / 0 |
| Browser Deathmatch 22 | 25.00% / 34.38% | -9.38 [-23.44, +4.69] | 16 / 22 | 16 / 22 | 0 / 0 |
| Browser Duel Arena | 15.62% / 29.69% | -14.06 [-26.60, -1.56] | 10 / 19 | 10 / 19 | 0 / 0 |

**The browser Escape tie contains no combat.** In all 128 same-mode browser Escape starts per model, the opponent exited before contact and the measured assistant issued no commands. Each measured player received half credit for survival. In same-mode Arena Escape, v15 scored 32 KOs and the rival left in the other 96 starts. In the v14 mirror, each side left in 64 starts. [Level and contact counts](v15-referee/qualification.json)

### Escape against v14 in Deathmatch mode

In each row the measured player has 64 starts. Each pair of numbers lists v15 followed by v14. Change is the v15 score minus the v14 control score, in percentage points. [Paired comparisons](v15-referee/qualification.json)

| Scenario | Scores | Change and 95% interval | KO wins | Survivors | Timeouts |
|---|---:|---:|---:|---:|---:|
| Arena Escape 30 | 17.19% / 20.31% | -3.12 [-11.74, +5.47] | 22 / 0 | 22 / 13 | 0 / 0 |
| Arena Escape 22 | 22.66% / 100.00% | -77.34 [-82.81, -71.88] | 29 / 0 | 29 / 64 | 0 / 0 |
| Browser Escape 30 | 13.28% / 93.75% | -80.47 [-89.06, -71.88] | 17 / 0 | 17 / 60 | 0 / 0 |
| Browser Escape 22 | 18.75% / 67.19% | -48.44 [-61.72, -34.38] | 24 / 8 | 24 / 47 | 0 / 0 |

Each seat had 32 starts per row. All 92 v15 survivors against the pursuer won by KO. v14 survived 184 starts with 143 verified logouts, 33 exits and eight KOs. At Arena level 30, v15 survived more often than v14, but every v14 survivor also disengaged. At Arena level 22, 32 of the v14 starts ended without an attack roll. [Survival by seat](v15-referee/qualification.json)

| Against the pursuer | v15 seat 0 | v15 seat 1 | v14 seat 0 | v14 seat 1 |
|---|---:|---:|---:|---:|
| Arena Escape 30 | 12 | 10 | 12 | 1 |
| Arena Escape 22 | 15 | 14 | 32 | 32 |
| Browser Escape 30 | 8 | 9 | 28 | 32 |
| Browser Escape 22 | 14 | 10 | 27 | 20 |

## Weight controls

The [training replay](v15_referee.py) independently regenerates the search population and reconstructs every weight update from terminal rewards. The first validation winner was identical to random initialization g0p9. The next phase used paired positive and negative perturbations. The initial vector remained a control and the best of the three updated vectors became the candidate. [Ledger](v15/training.json) · [Refinement](v15_refine.py)

The [controller](../../../server/engine/tools/lockstep/full-combat.ts) sends v15 directly to its [action scorer](../../../server/engine/tools/lockstep/v15.ts). The first eight seeds in each comparison repeat the same starts with zero weights and with the pre-refinement weights. Activity requires the scorer to receive an observation. A command change compares the hash of the full sequence of requested actions. [Controls](v15-referee/qualification.json)

| Control | Paired starts | Both active | Commands changed when both active | Utility changed | v15 score | Control score |
|---|---:|---:|---:|---:|---:|---:|
| Zero weights | 208 | 176 | 173 | 31 | 27.40% | 19.71% |
| Pre-refinement | 208 | 176 | 160 | 16 | 27.40% | 29.81% |

The frozen e3p1 changed all 290 weights from e3p0. Development fitness rose from 0.16042 to 0.19896. On the paired holdout subset, the updated model scored 2.40 percentage points below the initial vector. The controls establish that the update changed behavior. They provide no evidence of a gain on this subset. [Development population](v15/training.json) · [Weight controls](v15-referee/qualification.json)

Across the 832 v15 benchmark starts, the scorer was active in 702. Its 73,933 primary decisions comprised 62,592 attacks, 5,450 waits, 5,186 moves, 701 meals and four casts. It never selected Snare in 10,299 eligible adjacent ticks. Requests can repeat on consecutive ticks. Zeroing all weights produced zero orders. Both models recorded zero timeouts, targeting errors, unconfirmed attacks, blocked commands and empty-path events across the benchmark. [Decision counts and controls](v15-referee/qualification.json)

## Separate water-staff probe

The [Duel diagnostic](v15_duel.py) uses 16 additional seeds and both seats, with matched water staffs, an abyssal whip, three nature runes, four earth runes and two sharks per player. Cast requests count attempted commands. The receipt does not establish a successful freeze. [Probe receipts](v15-referee/staff.json.gz) · [Counters](../../../server/engine/test/sim/browser-qualification.sim.ts)

* v14 requested Snare 14 times, including 0 at one tile, and won 17 of 32. [Summary](v15-referee/qualification.json)
* v15 requested Snare 0 times, including 0 at one tile, and won 0 of 32. At one tile it had 1,958 ticks with Snare available across 32 starts, selecting it 0 times. [Summary](v15-referee/qualification.json)

## Protocol

The Referee freezes [v15](v15/model.json) and [v14 · Break Contact](unified/model.json) before simulation. It reconstructs the initialized population, subsequent proposals, scoring, elite selection and final validation winner from the [development ledger](v15/training.json) and [individual rewards](v15/training.jsonl.gz). The [Referee](v15_referee.py) checks the reserved seeds against development and prior evaluations. No test outcomes enter selection. [Schedule and checkpoint hashes](v15-referee/qualification.json)

Each primary cell pairs 32 fresh seeds and both seats. v15 and the v14 control face an identical v14 opponent at safety 50. The primary schedule uses 288 distinct seeds across nine cells. Four additional Escape comparisons reuse the same openings with v14 in Deathmatch mode as the pursuer. These rows answer a separate question because two Escape policies can separate without fighting. The paired intervals below resample both seats together within each cell, with 10,000 bootstrap draws. They are pointwise 95% intervals. [Protocol](v15_referee.py) · [Records](v15-referee/starts.json.gz)

* **Fleet Desk PvP Arena** uses the matched Ancient kit, simultaneous decisions and area spells. [Arena configuration](unified_arena_referee.py)
* **Browser** uses randomized gear across eight groups and both spellbooks, with the measured player using the Fleet controller and its contact checks. The opposing v14 initiates. Duel Arena uses the actual no-stakes duel scripts and browser controller. These are local simulations. [Browser fixtures](browser_qualifier.py) · [Combat adapter](../../../server/engine/tools/lockstep/mixed-fixture.ts) · [Duel adapter](../../../server/engine/test/sim/browser-qualification.sim.ts)
* **Escape** gives half credit for survival and half for the measured player's verified disengagement. The Referee requires an engine-accepted logout after combat and 11 clear ticks, or the player's own boundary exit. **Deathmatch** gives credit only for a sole knockout win. Timeouts at 3,000 ticks earn zero. [Scorer](tide_referee.py) · [Receipt checks](aligned_arena_referee.py) · [Engine](../../../server/engine/tools/lockstep/pvp.ts)

## Reproduction

From `control/bench/pvp`, verify the committed evidence with the first two commands. The third runs the frozen comparison in a fresh scratch directory. [Referee](v15_referee.py) · [Tests](test_v15_referee.py)

```sh
python3 -m unittest test_v15_referee
python3 v15_referee.py
python3 v15_referee.py --run "$(mktemp -d)" --jobs 2
```
