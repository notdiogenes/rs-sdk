# Mode selection, pursuit and stair reacquisition

**Keep immediate stair attacks and the pursuit change for qualification. Recheck the mode switch.** Relative to the prior Reserve + Split policy the full candidate gained 98 runner wins in Escape and 235 in Deathmatch. It lost ten direct Escape wins and tied in direct Deathmatch. [Scorecards](mode-intercept/scores.csv) · [Matched differences](mode-intercept/differences.csv)

## Direct fights against Adaptive

Wins are out of 96 per level. Percentages, damage per second and mean ending HP plus food advantage pool levels. Each unused shark counts as 20 HP. [All metrics](mode-intercept/scores.csv) · [Resource accounting](refinements.py)

| Mode | Policy | Wins 22 | Wins 30 | Win % | Survival % | DPS out | DPS in | Net DPS | Meals | Rival meals | Net HP + food |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Escape | Adaptive | 48 | 48 | 50.00 | 50.00 | 3.01 | 3.01 | 0.00 | 1.67 | 1.67 | 0.00 |
| Escape | Reserve + Split | 59 | 49 | 56.25 | 56.25 | 3.15 | 3.04 | 0.11 | 1.70 | 1.76 | 4.12 |
| Escape | By mode | 54 | 44 | 51.04 | 51.04 | 3.09 | 2.95 | 0.14 | 1.67 | 1.74 | 5.49 |
| Escape | Intercept | 54 | 44 | 51.04 | 51.04 | 3.09 | 2.95 | 0.14 | 1.67 | 1.74 | 5.49 |
| Escape | Complete | 54 | 44 | 51.04 | 51.04 | 3.09 | 2.95 | 0.14 | 1.67 | 1.74 | 5.49 |
| Deathmatch | Adaptive | 48 | 48 | 50.00 | 50.00 | 3.00 | 3.00 | 0.00 | 1.71 | 1.71 | 0.00 |
| Deathmatch | Reserve + Split | 49 | 50 | 51.56 | 51.56 | 3.06 | 2.94 | 0.12 | 1.66 | 1.77 | 4.53 |
| Deathmatch | By mode | 49 | 50 | 51.56 | 51.56 | 3.06 | 2.94 | 0.12 | 1.66 | 1.77 | 4.53 |
| Deathmatch | Intercept | 49 | 50 | 51.56 | 51.56 | 3.06 | 2.94 | 0.12 | 1.66 | 1.77 | 4.53 |
| Deathmatch | Complete | 49 | 50 | 51.56 | 51.56 | 3.06 | 2.94 | 0.12 | 1.66 | 1.77 | 4.53 |

## Six retreat profiles

Wins are out of 576 per level. Percentages, damage per second and mean ending HP plus food advantage pool levels. Each unused shark counts as 20 HP. [All metrics](mode-intercept/scores.csv) · [Resource accounting](refinements.py)

| Mode | Policy | Wins 22 | Wins 30 | Win % | Survival % | DPS out | DPS in | Net DPS | Meals | Rival meals | Net HP + food |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Escape | Adaptive | 412 | 396 | 70.14 | 83.51 | 3.02 | 1.78 | 1.24 | 0.82 | 1.26 | 45.53 |
| Escape | Reserve + Split | 407 | 393 | 69.44 | 82.99 | 3.02 | 1.80 | 1.22 | 0.83 | 1.26 | 45.02 |
| Escape | By mode | 410 | 400 | 70.31 | 83.68 | 3.04 | 1.79 | 1.25 | 0.82 | 1.26 | 45.90 |
| Escape | Intercept | 409 | 406 | 70.75 | 83.85 | 3.07 | 1.79 | 1.28 | 0.82 | 1.26 | 46.54 |
| Escape | Complete | 453 | 445 | 77.95 | 83.77 | 3.12 | 1.77 | 1.35 | 0.83 | 1.26 | 50.44 |
| Deathmatch | Adaptive | 282 | 357 | 55.47 | 85.24 | 2.89 | 1.88 | 1.01 | 0.79 | 1.12 | 34.09 |
| Deathmatch | Reserve + Split | 288 | 371 | 57.20 | 86.46 | 2.91 | 1.86 | 1.05 | 0.78 | 1.13 | 35.37 |
| Deathmatch | By mode | 288 | 371 | 57.20 | 86.46 | 2.91 | 1.86 | 1.05 | 0.78 | 1.13 | 35.37 |
| Deathmatch | Intercept | 365 | 441 | 69.97 | 86.02 | 3.08 | 1.85 | 1.23 | 0.78 | 1.17 | 42.06 |
| Deathmatch | Complete | 410 | 484 | 77.60 | 86.02 | 3.15 | 1.86 | 1.29 | 0.80 | 1.17 | 45.46 |

## What changed on identical starts

Each line compares with the preceding policy, except the final comparisons with Adaptive and Reserve + Split. Changes in wins are percentage points with pointwise 95% intervals. The Referee resamples whole seeds within mode and level 5,000 times, retaining both seats and all relevant rivals. [Intervals](mode-intercept/paired.csv) · [Method](ice_duel_referee.py)

| Mode | Panel | Policy | Reference | Win Δ | Low | High | Added wins | Lost wins | Net reserve Δ |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Escape | Adaptive | By mode | Reserve + Split | -5.21 | -12.50 | 2.08 | 24 | 34 | 1.37 |
| Escape | Adaptive | Intercept | By mode | 0.00 | 0.00 | 0.00 | 0 | 0 | 0.00 |
| Escape | Adaptive | Complete | Intercept | 0.00 | 0.00 | 0.00 | 0 | 0 | 0.00 |
| Escape | Adaptive | Complete | Adaptive | 1.04 | -4.69 | 6.77 | 20 | 18 | 5.49 |
| Escape | Adaptive | Complete | Reserve + Split | -5.21 | -12.50 | 2.08 | 24 | 34 | 1.37 |
| Escape | Runners | By mode | Reserve + Split | 0.87 | -0.61 | 2.34 | 41 | 31 | 0.88 |
| Escape | Runners | Intercept | By mode | 0.43 | -0.78 | 1.74 | 26 | 21 | 0.64 |
| Escape | Runners | Complete | Intercept | 7.20 | 6.34 | 8.07 | 95 | 12 | 3.90 |
| Escape | Runners | Complete | Adaptive | 7.81 | 5.99 | 9.64 | 135 | 45 | 4.91 |
| Escape | Runners | Complete | Reserve + Split | 8.51 | 6.51 | 10.51 | 157 | 59 | 5.42 |
| Deathmatch | Adaptive | By mode | Reserve + Split | 0.00 | 0.00 | 0.00 | 0 | 0 | 0.00 |
| Deathmatch | Adaptive | Intercept | By mode | 0.00 | 0.00 | 0.00 | 0 | 0 | 0.00 |
| Deathmatch | Adaptive | Complete | Intercept | 0.00 | 0.00 | 0.00 | 0 | 0 | 0.00 |
| Deathmatch | Adaptive | Complete | Adaptive | 1.56 | -4.17 | 7.29 | 32 | 29 | 4.53 |
| Deathmatch | Adaptive | Complete | Reserve + Split | 0.00 | 0.00 | 0.00 | 0 | 0 | 0.00 |
| Deathmatch | Runners | By mode | Reserve + Split | 0.00 | 0.00 | 0.00 | 0 | 0 | 0.00 |
| Deathmatch | Runners | Intercept | By mode | 12.76 | 10.59 | 14.84 | 172 | 25 | 6.69 |
| Deathmatch | Runners | Complete | Intercept | 7.64 | 6.94 | 8.16 | 94 | 6 | 3.40 |
| Deathmatch | Runners | Complete | Adaptive | 22.14 | 19.79 | 24.48 | 298 | 43 | 11.37 |
| Deathmatch | Runners | Complete | Reserve + Split | 20.40 | 18.23 | 22.57 | 266 | 31 | 10.09 |

## Retreat outcomes

Counts show Reserve + Split / Complete out of 192 starts per profile. Moved requires two tiles south after the scheduled departure or an actual floor crossing. Separation, a boundary exit and an accepted logout are distinct outcomes. Ticks 16 and 24 are additional checks outside the six-profile average. [Scoring](mode_intercept_referee.py) · [Scores](mode-intercept/scores.csv)

| Mode | Runner | Wins | Moved | Won after moving | Exits | Lost contact | Logouts |
|---|---:|---:|---:|---:|---:|---:|---:|
| Escape | immediate | 185 / 188 | 192 / 192 | 185 / 188 | 6 / 4 | 1 / 0 | 0 / 0 |
| Escape | late | 162 / 164 | 174 / 176 | 145 / 149 | 2 / 2 | 27 / 25 | 0 / 0 |
| Escape | turn | 84 / 85 | 95 / 95 | 32 / 33 | 0 / 0 | 3 / 3 | 0 / 0 |
| Escape | double | 102 / 111 | 174 / 169 | 89 / 92 | 0 / 0 | 0 / 0 | 0 / 0 |
| Escape | stairs | 96 / 182 | 192 / 192 | 96 / 182 | 0 / 0 | 0 / 0 | 96 / 9 |
| Escape | stairsLate | 171 / 168 | 100 / 100 | 79 / 76 | 0 / 0 | 0 / 0 | 21 / 24 |
| Escape | stairs16 | 192 / 185 | 192 / 192 | 192 / 185 | 0 / 0 | 0 / 0 | 0 / 7 |
| Escape | stairs24 | 190 / 192 | 188 / 188 | 186 / 188 | 0 / 0 | 0 / 0 | 0 / 0 |
| Escape | runners | 800 / 898 | 927 / 924 | 626 / 720 | 8 / 6 | 31 / 28 | 117 / 33 |
| Deathmatch | immediate | 52 / 118 | 192 / 192 | 52 / 118 | 0 / 4 | 140 / 70 | 0 / 0 |
| Deathmatch | late | 100 / 186 | 172 / 172 | 80 / 166 | 92 / 6 | 0 / 0 | 0 / 0 |
| Deathmatch | turn | 98 / 98 | 96 / 96 | 41 / 41 | 0 / 0 | 0 / 0 | 0 / 0 |
| Deathmatch | double | 130 / 125 | 174 / 174 | 119 / 114 | 0 / 0 | 0 / 0 | 0 / 0 |
| Deathmatch | stairs | 96 / 186 | 192 / 192 | 96 / 186 | 0 / 0 | 0 / 0 | 96 / 6 |
| Deathmatch | stairsLate | 183 / 181 | 56 / 56 | 47 / 45 | 0 / 0 | 0 / 0 | 9 / 11 |
| Deathmatch | stairs16 | 192 / 191 | 192 / 192 | 192 / 191 | 0 / 0 | 0 / 0 | 0 / 1 |
| Deathmatch | stairs24 | 192 / 191 | 189 / 189 | 189 / 188 | 0 / 0 | 0 / 0 | 0 / 1 |
| Deathmatch | runners | 659 / 894 | 882 / 882 | 435 / 670 | 92 / 10 | 140 / 70 | 105 / 17 |

- **Late runs.** Against the tick 48 runner, interception reduced Deathmatch boundary exits from 92 to six. Escape stayed at two exits and 25 separation losses. In 23 of those 25 losses the hunter was frozen at departure. The trigger can also fire after a hit during an immediate run. [Scorecards](mode-intercept/scores.csv)
- **Starting side.** With a tick 12 departure the original response allowed zero logouts on side 0 and 192 on side 1. Complete allowed six and nine respectively. At tick 16, the original response allowed zero logouts and Complete allowed eight. [Per-side outcomes](mode-intercept/scores.csv)

## Independent stair test

A follow-up across eight departure ticks used 64 separate seeds and 3,072 starts. Immediate attack won 1,003 of 1,024, up 10.94 points over Intercept (95% interval +9.86 to +11.91). The narrower rule waits for at least one reacquisition to last two visible ticks or less before allowing the attack on subsequent returns. It lost 31 wins versus immediate attack. [Fresh schedule](rapid_stairs.py) · [All scores](mode-intercept/rapid/scores.csv) · [Changes](mode-intercept/rapid/differences.csv) · [Paired intervals](mode-intercept/rapid/paired.csv)

| Departure tick | Starts per policy | Original logouts | Immediate logouts | Narrower logouts |
|---|---:|---:|---:|---:|
| 8 | 128 | 64 | 3 | 20 |
| 10 | 128 | 0 | 3 | 3 |
| 12 | 128 | 64 | 4 | 12 |
| 14 | 128 | 0 | 3 | 11 |
| 16 | 128 | 0 | 2 | 0 |
| 20 | 128 | 0 | 0 | 0 |
| 24 | 128 | 0 | 0 | 0 |
| 56 | 128 | 4 | 5 | 4 |
| all | 1024 | 132 | 20 | 50 |

## Design

Each policy faces unmodified Adaptive Counterplay plus the [six previous retreat profiles](RESERVE-SPLIT.md#design). The Referee also tests two additional stair timings separately. Each opponent gets 96 starts at each mode and level, using both seats on 48 seeds at safety 50 with the Goondelf kit, 99 HP and two sharks. The four mode and level combinations have disjoint seeds. No weights were retrained. [Schedule](mode_intercept.py) · [Policies](mode-intercept/policies.json) · [Isolation tests](test_mode_intercept.py)

| Policy | Decision |
|---|---|
| Adaptive | Frozen Adaptive Counterplay, also the direct opponent. |
| Reserve + Split | Prior combined candidate in both modes. |
| By mode | Reserve in Escape, Reserve + Split in Deathmatch. |
| Intercept | By mode plus a response to a southbound dash after observed combat. |
| Complete | Intercept plus an immediate attack on same-tile stair reacquisition. |

[Controls](reserve-split/policies.json) · [Selection](mode_intercept.py) · [Combat](../../../server/engine/tools/lockstep/saradomin.ts) · [Stairs](../../../server/engine/tools/lockstep/stair-chase.ts)

### What the fighter observes

- **Intercept** becomes eligible after a visible damage event to either fighter. A two-tile move south in one tick must take the opponent south of the hunter with a gap greater than one. The response lasts five more ticks unless the opponent reverses, closes or disappears. During cooldown or beyond casting range the hunter tries a walkable lead of up to two tiles. It holds position if already there. The same rule works when ordinary Deathmatch pursuit is off. [Trigger](../../../server/engine/tools/lockstep/retreat.ts) · [Movement and spell decisions](../../../server/engine/tools/lockstep/saradomin.ts) · [Tests](../../../server/engine/test/retreat.test.ts)
- **Stairs** preserves the existing decision about whether to follow. On the first visible tick after losing contact, if both fighters occupy the same tile and the planned action is a walk, it queues an attack. It leaves healing and other actions alone. The policy receives no opponent departure schedule or hidden coordinates. [Controller](../../../server/engine/tools/lockstep/stair-chase.ts) · [Follow rule](../../../server/engine/tools/lockstep/successor.ts)

### Referee and reproduction

The main run verified 17,280 starts and 1,479,269 ticks. The independent stair test verified another 3,072 starts and 198,039 ticks. Neither had a timeout. The Referee compares both policies up to the first eligible intervention. It excludes early freeze resets from natural thaws only when a stair crossing and preceding separation above 11 tiles confirm the interruption. It still checks the five-tick immunity window on normal expiries. [Main records](mode-intercept/starts.csv.gz) · [Independent records](mode-intercept/rapid/starts.csv.gz) · [Engine](../../../server/content/scripts/skill_combat/scripts/pvp/pvp_magic.rs2) · [Validation](encounter_report.py)

From this directory with dependencies installed, verify the saved results or run both [main](mode_intercept_referee.py) and [stair](rapid_stairs.py) schedules in a fresh scratch directory.

~~~sh
export OPENBLAS_NUM_THREADS=1
python3 -m unittest test_mode_intercept test_rapid_stairs test_reserve_split test_counter_trials test_adaptive_counter
(cd ../../../server/engine && bun run build)
raw="$(mktemp -d)"
python3 mode_intercept_referee.py run --raw "$raw/main" --jobs 5
python3 rapid_stairs.py run --raw "$raw/stairs" --jobs 4
~~~
