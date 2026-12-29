# Reserve + Split against Adaptive Counterplay and retreating opponents

**Keep Reserve + Split experimental.** It won ten more direct Deathmatches than Adaptive and two fewer direct Escape fights. All ten extra Deathmatch wins were at level 30. None of the four pooled win-rate comparisons against Adaptive excluded zero. [Paired intervals](reserve-split/paired.csv) · [Full scorecard](reserve-split/scores.csv)

## Against Adaptive Counterplay

Wins are out of 96 per level. The other columns pool levels. Net reserve is the mean ending HP plus 20 per uneaten shark, less the opposing reserve. [Scores](reserve-split/scores.csv) · [Resource accounting](refinements.py)

| Mode | Policy | Wins 22 | Wins 30 | Win % | Survival % | DPS out | DPS in | Net DPS | Meals | Rival meals | Net reserve |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Escape | Adaptive | 48 | 48 | 50.00 | 50.00 | 2.95 | 2.95 | 0.00 | 1.72 | 1.72 | 0.00 |
| Escape | Reserve | 51 | 51 | 53.12 | 53.12 | 2.98 | 2.96 | 0.02 | 1.69 | 1.70 | 0.72 |
| Escape | Split | 42 | 48 | 46.88 | 46.88 | 2.88 | 2.89 | -0.02 | 1.71 | 1.72 | -0.75 |
| Escape | Reserve + Split | 46 | 48 | 48.96 | 48.96 | 2.97 | 3.01 | -0.04 | 1.71 | 1.72 | -1.70 |
| Deathmatch | Adaptive | 48 | 47 | 49.48 | 49.48 | 3.11 | 3.11 | 0.00 | 1.80 | 1.80 | 0.00 |
| Deathmatch | Reserve | 53 | 48 | 52.60 | 52.60 | 3.11 | 2.98 | 0.13 | 1.81 | 1.84 | 5.18 |
| Deathmatch | Split | 49 | 43 | 47.92 | 47.92 | 2.93 | 2.96 | -0.03 | 1.79 | 1.74 | -1.22 |
| Deathmatch | Reserve + Split | 48 | 57 | 54.69 | 54.69 | 2.99 | 2.85 | 0.13 | 1.78 | 1.84 | 5.56 |

## Six retreat profiles

Wins are out of 576 per level. The other columns pool levels. Net reserve is the mean ending HP plus 20 per uneaten shark, less the opposing reserve. [Scores](reserve-split/scores.csv) · [Resource accounting](refinements.py)

| Mode | Policy | Wins 22 | Wins 30 | Win % | Survival % | DPS out | DPS in | Net DPS | Meals | Rival meals | Net reserve |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Escape | Adaptive | 404 | 402 | 69.97 | 83.68 | 2.92 | 1.74 | 1.19 | 0.78 | 1.25 | 44.51 |
| Escape | Reserve | 413 | 400 | 70.57 | 84.55 | 2.92 | 1.73 | 1.19 | 0.79 | 1.26 | 44.86 |
| Escape | Split | 411 | 403 | 70.66 | 84.64 | 2.91 | 1.72 | 1.19 | 0.78 | 1.24 | 44.56 |
| Escape | Reserve + Split | 412 | 405 | 70.92 | 85.16 | 2.93 | 1.72 | 1.21 | 0.78 | 1.25 | 45.15 |
| Deathmatch | Adaptive | 288 | 355 | 55.82 | 86.11 | 2.92 | 1.81 | 1.11 | 0.78 | 1.17 | 38.31 |
| Deathmatch | Reserve | 287 | 362 | 56.34 | 86.20 | 2.95 | 1.80 | 1.15 | 0.76 | 1.17 | 39.31 |
| Deathmatch | Split | 285 | 354 | 55.47 | 85.07 | 2.93 | 1.80 | 1.13 | 0.75 | 1.16 | 38.76 |
| Deathmatch | Reserve + Split | 285 | 356 | 55.64 | 85.16 | 2.95 | 1.79 | 1.16 | 0.74 | 1.17 | 39.66 |

## Paired changes

Each change compares Reserve + Split with the named reference on exactly matched starts. Intervals are pointwise 95% intervals from 5,000 bootstrap samples within level, keeping both seats and the relevant opponents together per seed. No adjustment for multiple comparisons. [All intervals](reserve-split/paired.csv) · [Method](ice_duel_referee.py)

| Mode | Opponent | Reference | Win Δ (pp) | 95% low | 95% high | Gained | Lost | Net reserve Δ | First hold Δ |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Escape | Adaptive | Adaptive | -1.04 | -7.29 | 5.21 | 33 | 35 | -1.70 | 1.70 |
| Escape | Adaptive | Reserve | -4.17 | -11.46 | 2.60 | 25 | 33 | -2.42 | 1.93 |
| Escape | Adaptive | Split | 2.08 | -4.17 | 8.85 | 22 | 18 | -0.95 | -0.07 |
| Escape | Runners | Adaptive | 0.95 | -0.61 | 2.43 | 56 | 45 | 0.64 | 0.46 |
| Escape | Runners | Reserve | 0.35 | -1.13 | 1.82 | 41 | 37 | 0.30 | 0.35 |
| Escape | Runners | Split | 0.26 | -0.69 | 1.22 | 20 | 17 | 0.60 | -0.03 |
| Deathmatch | Adaptive | Adaptive | 5.21 | -1.56 | 11.46 | 45 | 35 | 5.56 | 2.97 |
| Deathmatch | Adaptive | Reserve | 2.08 | -5.73 | 9.38 | 33 | 29 | 0.38 | 1.08 |
| Deathmatch | Adaptive | Split | 6.77 | -0.52 | 14.06 | 33 | 20 | 6.78 | 0.09 |
| Deathmatch | Runners | Adaptive | -0.17 | -2.00 | 1.65 | 51 | 53 | 1.35 | 0.58 |
| Deathmatch | Runners | Reserve | -0.69 | -2.34 | 0.95 | 38 | 46 | 0.35 | 0.19 |
| Deathmatch | Runners | Split | 0.17 | -0.78 | 1.13 | 17 | 15 | 0.90 | 0.02 |

## Did the opponent escape?

Each row covers 192 starts per policy. A and RS denote Adaptive and Reserve + Split. Moved counts two tiles south of the departure position or a confirmed stair crossing. Wins after movement use only those starts. Lost means separation ended the fight. A logout requires engine acceptance. [Measurements](reserve_split_referee.py) · [End conditions](encounter_report.py)

| Mode | Runner | Wins A / RS | Moved A / RS | Wins after move A / RS | Exits A / RS | Lost A / RS | Logouts A / RS |
|---|---|---:|---:|---:|---:|---:|---:|
| Escape | double | 103 / 118 | 169 / 175 | 84 / 105 | 0 / 0 | 0 / 0 | 0 / 0 |
| Escape | turn | 95 / 95 | 80 / 80 | 31 / 31 | 0 / 0 | 2 / 2 | 0 / 0 |
| Escape | immediate | 188 / 188 | 192 / 192 | 188 / 188 | 3 / 3 | 1 / 1 | 0 / 0 |
| Escape | late | 154 / 150 | 177 / 174 | 139 / 132 | 3 / 3 | 33 / 39 | 0 / 0 |
| Escape | stairs | 95 / 95 | 192 / 192 | 95 / 95 | 0 / 0 | 0 / 0 | 96 / 96 |
| Escape | stairsLate | 171 / 171 | 101 / 101 | 80 / 80 | 0 / 0 | 0 / 0 | 20 / 20 |
| Escape | runners | 806 / 817 | 911 / 914 | 617 / 631 | 6 / 6 | 36 / 42 | 116 / 116 |
| Deathmatch | double | 119 / 108 | 177 / 173 | 108 / 97 | 0 / 0 | 0 / 0 | 0 / 0 |
| Deathmatch | turn | 106 / 106 | 78 / 78 | 40 / 40 | 0 / 0 | 0 / 0 | 0 / 0 |
| Deathmatch | immediate | 50 / 50 | 192 / 192 | 50 / 50 | 0 / 0 | 142 / 142 | 0 / 0 |
| Deathmatch | late | 84 / 93 | 174 / 177 | 67 / 79 | 107 / 98 | 0 / 0 | 0 / 0 |
| Deathmatch | stairs | 96 / 96 | 192 / 192 | 96 / 96 | 0 / 0 | 0 / 0 | 96 / 96 |
| Deathmatch | stairsLate | 188 / 188 | 43 / 43 | 39 / 39 | 0 / 0 | 0 / 0 | 4 / 4 |
| Deathmatch | runners | 643 / 641 | 856 / 855 | 400 / 401 | 107 / 98 | 142 / 142 | 100 / 100 |

- **Escape** gained 15 wins on double retreats and lost four on late southbound runs. Boundary crossings and logouts were unchanged in aggregate. Lost contact rose from 36 to 42. [Changes](reserve-split/differences.csv)
- **Deathmatch** gained nine late-run wins with nine fewer boundary crossings, but lost 11 wins on double retreats. The direct level 30 win change was +10.42 points (+1.04 to +19.79). Level 22 was unchanged. [Paired results](reserve-split/paired.csv)
- **Stairs** produced no counterplay cues for either policy. In the tick 12 fixture, every side 1 start ended in logout, and every side 0 start ended in a knockout. The later fixture had 20 accepted logouts per policy in Escape and four in Deathmatch. [Starts](reserve-split/starts.csv.gz) · [Triggers](reserve-split/scores.csv)

## Damage, freezes and decisions

First hold measures the change in HP plus food lead during up to 20 ticks of the first hold, with zero for a fight without one. Paused counts fights with at least one suspension. [Full results](reserve-split/scores.csv) · [First hold](refinements.py)

| Mode | Opponent | Policy | Net damage | First hold | DPS out held | DPS in held | Refreeze % | Spells protected against % | Detected | Paused |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Escape | Adaptive | Adaptive | 0.00 | 7.17 | 3.97 | 2.92 | 6.21 | 33.68 | 192 | 0 |
| Escape | Adaptive | Reserve | 0.73 | 6.94 | 3.98 | 2.90 | 4.23 | 26.90 | 192 | 128 |
| Escape | Adaptive | Split | -0.75 | 8.93 | 3.87 | 2.95 | 6.61 | 45.10 | 192 | 0 |
| Escape | Adaptive | Reserve + Split | -1.70 | 8.86 | 3.95 | 3.03 | 6.39 | 33.52 | 192 | 128 |
| Escape | Runners | Adaptive | 44.58 | 17.88 | 4.11 | 1.72 | 4.61 | 45.04 | 358 | 0 |
| Escape | Runners | Reserve | 44.93 | 17.99 | 4.09 | 1.70 | 4.59 | 39.13 | 358 | 198 |
| Escape | Runners | Split | 44.63 | 18.37 | 4.09 | 1.70 | 4.43 | 52.17 | 358 | 0 |
| Escape | Runners | Reserve + Split | 45.22 | 18.34 | 4.10 | 1.69 | 4.51 | 45.39 | 358 | 191 |
| Deathmatch | Adaptive | Adaptive | 0.00 | 8.43 | 4.05 | 3.05 | 5.37 | 33.53 | 192 | 0 |
| Deathmatch | Adaptive | Reserve | 5.18 | 10.33 | 4.06 | 2.83 | 3.62 | 24.66 | 192 | 127 |
| Deathmatch | Adaptive | Split | -1.21 | 11.32 | 3.97 | 2.97 | 4.21 | 48.94 | 192 | 0 |
| Deathmatch | Adaptive | Reserve + Split | 5.57 | 11.41 | 3.94 | 2.79 | 4.43 | 34.25 | 192 | 128 |
| Deathmatch | Runners | Adaptive | 38.35 | 14.79 | 4.15 | 1.92 | 3.13 | 44.51 | 370 | 0 |
| Deathmatch | Runners | Reserve | 39.34 | 15.17 | 4.15 | 1.88 | 2.97 | 38.28 | 370 | 191 |
| Deathmatch | Runners | Split | 38.79 | 15.34 | 4.13 | 1.90 | 3.58 | 53.55 | 370 | 0 |
| Deathmatch | Runners | Reserve + Split | 39.69 | 15.37 | 4.13 | 1.88 | 3.17 | 45.35 | 370 | 174 |

The Referee verified 10,752 starts, 192 unique seeds, 982,276 ticks and zero timeouts. The [scores](reserve-split/scores.csv) and [all changes against three references](reserve-split/differences.csv) include damage, meals, prayer, spells, melee, freeze timing, movement, logout requests, re-engagement, decisions and both starting seats. Undefined rates are blank. [Verification](test_reserve_split.py)

## Design

The candidate uses Split’s independent triggers, with seven ticks for offensive casting and eight for the timed defensive switch. Reserve suspends both when active evidence coincides with an estimated deficit of at least 10 HP for five consecutive decisions. Both become available again at parity. The fighter estimates the opponent’s resources. Only the Referee sees true remaining HP and food for both sides. No timing or network training used these fights. [Policies](reserve-split/policies.json) · [Decision rules](../../../server/engine/tools/lockstep/ice-counter.ts) · [Tests](test_reserve_split.py)

Each policy faces seven opponents at safety 50 in Escape and Deathmatch, levels 22 and 30. Each mode and level has 48 new seeds, each played from both sides with the Goondelf kit, 99 HP and two sharks. The six retreat profiles have equal weight in the runner comparison. The Deathmatch runner tests force the opponent to move away even when the hunter is configured for a knockout. [Schedule](reserve_split.py) · [Raw counts](reserve-split/scores.csv)

| Opponent | Script |
|---|---|
| Adaptive | Unmodified [Adaptive Counterplay](counter-trials/policies.json). |
| Double | Adaptive with a [six-tile retreat](../../../server/engine/tools/lockstep/red-feint.ts) starting at tick 10, a turn back and a second attempt after 24 ticks. |
| Turn | [Melee opponent](../../../server/engine/tools/lockstep/turn-fighter.ts) starting a retreat at tick 15, then reversing and fighting. |
| Immediate | [Reactive protection and a run south](../../../server/engine/tools/lockstep/breakaway.ts) from tick 1. |
| Late | Adaptive until tick 48, then a [forced run to the boundary](../../../server/engine/tools/lockstep/pvp.ts). |
| Stairs / Stairs late | Melee until tick 12 or 56, then [floor changes and logout attempts](../../../server/engine/tools/lockstep/stair-chase.ts). |

The first double-retreat fixture stepped east out of bounds on seed 2040000033. Steering back toward the opening column kept play inside the arena but left two seeds with repeated overlap (2040000046 and 2040003004). Only the mirrored fixture now tries a perpendicular step on persistent overlap. The delayed Deathmatch runner also uses the mapped southbound lane. All affected starts were rerun with unchanged seeds. [Fixture](../../../server/engine/tools/lockstep/red-feint.ts) · [Regression test](../../../server/engine/test/blue-tactics.test.ts) · [Schedule](reserve_split.py)

## Reproduction

Run from this directory with the engine dependencies installed. The [Referee](reserve_split_referee.py) can verify the saved [starts](reserve-split/starts.csv.gz) without the full traces.

~~~sh
export OPENBLAS_NUM_THREADS=1
python3 reserve_split_referee.py verify
python3 -m unittest test_reserve_split test_counter_trials test_adaptive_counter
~~~

To regenerate every local fight, use a fresh scratch directory for the [engine schedule](reserve_split.py).

~~~sh
(cd ../../../server/engine && bun run build)
python3 reserve_split_referee.py run --raw "$(mktemp -d)" --jobs 5
~~~
