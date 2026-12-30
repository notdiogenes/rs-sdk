# v14 Cross-Kit · independent local benchmark

**Cross-Kit did not qualify.** Its native Arena scores trailed Ice Pursuit in both objectives. All eight adjusted score intervals on randomized loadouts included zero. The largest observed deficit was browser Escape, where v14 won 26 fewer starts than Ice Pursuit and 27 fewer than Reversal. [Decision](v14/referee/study.json) · [Paired comparisons](v14/referee/paired.csv) · [Counts](v14/referee/scores.csv)

All 4,608 fights ended in knockouts, including 25 mutual knockouts. No fighter exited, so every survival counted here was also a win. The Escape results provide no evidence of successful disengagement. [Run totals](v14/referee/study.json) · [Outcomes](v14/referee/starts.jsonl.gz)

There were zero timeouts, targeting errors, premature browser commands or browser skulls. Browser Escape seed 3870002141 in seat 0 recorded no contact and no defender orders against either rival for all three measured policies. All six losses count. [Run totals](v14/referee/study.json) · [Outcomes](v14/referee/starts.jsonl.gz)

## Direct matchups

Each entry counts v14 sole wins against the named opponent in 128 fights, split evenly between the two seats and levels. [Scores by rival](v14/referee/scores.csv)

| Panel | Escape vs v13 | Escape vs Reversal | Deathmatch vs v13 | Deathmatch vs Reversal |
|---|---:|---:|---:|---:|
| Native | 56 | 87 | 66 | 81 |
| Arena | 59 | 59 | 64 | 65 |
| Browser | 53 | 51 | 56 | 55 |

## Paired results

Each row covers 256 starts per policy over both opponents. Brackets report adjusted intervals for the v14 score change. Win and survival counts are out of 256. [All starts](v14/referee/starts.jsonl.gz) · [Scores](v14/referee/scores.csv) · [Intervals](v14/referee/paired.csv)

| Panel | Objective | v14 wins | v13 wins | Reversal wins | v14 survived | Δ vs v13 | Δ vs Reversal |
|---|---|---:|---:|---:|---:|---:|---:|
| Native | Escape | 143 | 157 | 96 | 143 | -0.098 [-0.260, +0.056] | +0.330 [+0.098, +0.548] |
| Native | Deathmatch | 147 | 153 | 101 | 147 | -0.023 [-0.098, +0.051] | +0.180 [+0.070, +0.285] |
| Arena | Escape | 118 | 118 | 118 | 118 | +0.000 [-0.155, +0.155] | +0.000 [-0.155, +0.155] |
| Arena | Deathmatch | 129 | 133 | 131 | 129 | -0.016 [-0.109, +0.070] | -0.008 [-0.102, +0.078] |
| Browser | Escape | 104 | 130 | 131 | 104 | -0.183 [-0.408, +0.034] | -0.190 [-0.415, +0.021] |
| Browser | Deathmatch | 111 | 108 | 114 | 111 | +0.012 [-0.094, +0.113] | -0.012 [-0.125, +0.094] |

## Randomized loadouts by spellbook

The breakdown below is descriptive. Changes are v14 minus the named baseline in **win percentage points** on identical starts. The primary decision uses the above score contrasts. A spellbook split also changes the sampled equipment mix. [Kits](v14/referee/kits.json.gz) · [Scores by book, kit match, seat, level and opponent](v14/referee/scores.csv)

| Panel | Objective | Book | v14 wins | Δ vs v13 | Δ vs Reversal | Entangle | Ice Blitz | Ice Barrage |
|---|---|---|---:|---:|---:|---:|---:|---:|
| Arena | Escape | Standard | 52/120 | +1.67 | +1.67 | 574 | 0 | 0 |
| Arena | Escape | Ancient | 66/136 | -1.47 | -1.47 | 0 | 0 | 1600 |
| Arena | Deathmatch | Standard | 58/140 | -2.86 | -2.86 | 942 | 0 | 0 |
| Arena | Deathmatch | Ancient | 71/116 | +0.00 | +1.72 | 0 | 0 | 1288 |
| Browser | Escape | Standard | 59/152 | -10.53 | -10.53 | 267 | 0 | 0 |
| Browser | Escape | Ancient | 45/104 | -9.62 | -10.58 | 0 | 772 | 0 |
| Browser | Deathmatch | Standard | 40/116 | -8.62 | -8.62 | 390 | 0 | 0 |
| Browser | Deathmatch | Ancient | 71/140 | +9.29 | +5.00 | 0 | 1303 | 0 |

## Evaluation design

The [Referee](v14_referee.py) evaluates one frozen [validation winner](v14/model.json). It checks the weights against [selection](v14/validation.json), the [v13 Ice Pursuit file](ice-pursuit-v13-model.json) against the qualified fighters and the [Reversal export](../../../server/engine/tools/lockstep/reversal-model.ts) against its original source. The same 59 coefficients are used for every kit, seat, level and objective. [Shared policy](../../../server/engine/tools/lockstep/cross-kit.ts) · [Session controls](../../../server/engine/tools/lockstep/combat-session.ts)

The three panels each contain 32 seeds × two levels (22 and 30) × two objectives × two seats × two opponents × three measured policies. This gives 1,536 fights per panel and 4,608 overall. The 384 seeds are disjoint across levels, objectives and panels. The [seed audit](v14_referee.py) checks the development range and ledgers, earlier Project Zero studies, previous release evaluations and the original combat studies. No test result selects weights. [Panel definitions and checksums](v14/referee/study.json)

| Panel | Opening | Equipment |
|---|---|---|
| Native Arena | Both fighters can act immediately | Matched Ancient Goondelf loadout with each release's own spare staff. Ice Pursuit and Cross-Kit use 4675. Reversal uses 2415. |
| Random Arena | Both fighters can act immediately | Random equipment and spellbooks. Area spells permitted. |
| Browser session | Measured fighter waits for combat contact | Random equipment and spellbooks. Native retaliation enabled on the defender. Area spells disabled. |

The [randomized fixtures](v14_study.py) pair each measured policy against both v13 and Reversal with identical conditions on each paired start. Even seeds give both sides the same kit. Odd seeds sample the opponent separately. Fresh seeds can repeat a previously seen item or kit. Both random panels use the existing [loadout adapter](../../../server/engine/tools/lockstep/full-combat.ts) for all three policies. Their v13 results describe a translated benchmark, outside its [original Arena qualification](ICE-PURSUIT-V13.md). Browser results cover local Wilderness combat sessions. Live browser dispatch, Duel Arena rules and arbitrary gear are outside these measurements. [Engine fixture](../../../server/engine/tools/lockstep/mixed-fixture.ts)

The [kit overlap check](test_v14_referee.py) counts both players’ equipment during training and selection. Among 128 random Arena seeds, 126 distinct measured kits appeared and only six seeds reused a known kit. Among 128 browser seeds, there were 125 distinct kits and 11 seeds reused a known kit. The check compares the complete starting outfit, prayer, spellbook and quantities. Individual items recur. [Kit generator](v14_study.py) · [Held-out kit dictionary](v14/referee/kits.json.gz)

## Decision rule

Escape score is a sole win plus 0.8 for survival. Deathmatch score is a sole win. Both objectives retain draws, mutual knockouts, no-contact starts and timeouts in the denominator. Damage per second uses delivered damage over all fight ticks, at 0.4 seconds per tick. Spell counts use engine rolls. The Referee flags Entangle by the bind roll with maximum damage five. [Scoring](full_referee.py) · [Combat audit](../../../server/engine/tools/lockstep/combat-audit.ts)

The primary comparison pairs each challenger with the **same two-opponent field** on each seed. It resamples whole seeds within level, keeping both seats and opponents together. The [12 score contrasts](v14/referee/paired.csv) use 50,000 bootstrap draws and Bonferroni-adjusted percentile intervals targeting 95% family coverage. Candidate qualification requires a positive adjusted lower bound against both references in both objectives on both randomized panels, no negative point difference on the native panel, zero timeouts, zero wrong targets and no pre-contact orders or skulls in browser sessions. The native point check alone does not establish equivalence. [Referee implementation](v14_referee.py)

## Reproduce

The initial four-worker run stalled during the first panel and returned no complete cell. The final run kept the frozen checkpoint, fixtures and seeds, processing a single cell of 384 fights at a time with two workers. No partial results were merged. This benchmark did not deploy anything to a live service. [Run settings](v14_referee.py) · [Recorded panels](v14/referee/study.json)

Run from this directory with the [local engine setup](README.md). The first command verifies the saved fixture identities, outcome ledger, checksums, score tables and paired intervals offline. The last command resimulates all starts into a fresh scratch directory and regenerates the stored results. [Tests](test_v14_referee.py)

```sh
python3 v14_referee.py
python3 -m unittest test_v14_referee
python3 v14_referee.py --run "$(mktemp -d)" --jobs 2
```
