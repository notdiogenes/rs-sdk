# Blue with Ice Barrage and Ice Blitz

**Keep Barrage for pursuit research and Combined as the general benchmark.** Barrage recorded 424 wins, seven clean exits and one draw against 432 southbound runners. Standard Blue recorded 345 wins, 86 clean exits and one draw. Against the broader field Barrage trailed Combined by 3.94 percentage points in Escape and 10.79 in Deathmatch. [Outcomes](ancient-ice/freezes.csv) · [Paired comparisons](ancient-ice/summary-paired.csv)

## First training round

This is local, one-on-one policy selection. Both fighters use Goondelf equipment and two sharks at safety 50. Only the ice candidate gets the Ancient spellbook, quest state and matching supplies of 800 death, 400 blood and 1,200 water runes. Each policy sticks with one spellbook. The Referee checks rune spending, spell identities, damage rolls and real hold starts. Blue uses visible effects and movement to estimate when to refreeze. [Fixture](../../../server/engine/tools/lockstep/pvp.ts) · [Combat audit](../../../server/engine/tools/lockstep/combat-audit.ts) · [Decisions](../../../server/engine/tools/lockstep/ice.ts) · [Tests](test_ancient_study.py)

Starting with [freeze-optimized Blue](BLUE-FREEZE.md), the search compared six variants per spell in Escape and five in Deathmatch over 2,528 starts. The best two per spell and mode played 2,688 more validation starts. Ranking prioritizes fewer timeouts, then four parts mean fight return and one part weakest opponent return, then terminal reserve. This fits policy settings without changing neural weights. [Search](ancient_study.py) · [Ranking](team_study.py) · [Training](ancient-ice/fit.csv.gz) · [Validation](ancient-ice/validate.csv.gz)

Both spells selected **pressure** in Escape, opening with ice, walking under when possible, casting at range and switching after three consecutive observations of melee protection. Neither reserved the next cast during pursuit. In Deathmatch both selected **whip**, dropping the forced ice opener and raising the melee protection threshold to five. Both still cast at range. [Settings](ancient-ice/policies.json) · [Validation scores](ancient-ice/selection.csv) · [Action rules](../../../server/engine/tools/lockstep/ice.ts)

## Independent local Referee

The held-out run used 288 fresh seeds across 10,368 starts with both starting sides and Wilderness levels 22 and 30. Each policy played 984 Escape starts and 552 Deathmatch starts in the original groups, plus 192 separately scored fights against Combined. Mode results weight each opponent family and level equally. Southbound runners only appear in Escape. [Design](ancient_referee.py) · [Weighting](team_referee.py) · [Starts](ancient-ice/starts.csv.gz) · [Levels](ancient-ice/levels.csv) · [Modes](ancient-ice/summary.csv)

| Mode | Policy | Win 22 | Win 30 | Win overall | Survival | Score | DPS out | DPS in | Net DPS | Ticks | Meals used | Rival used | Net reserve |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Escape | Interceptor | 64.79% | 68.31% | 66.55% | 71.37% | 1.236 | 3.180 | 2.186 | 0.994 | 106.99 | 1.16 | 1.88 | 37.26 |
| Escape | Combined | 75.20% | 76.41% | 75.81% | 80.43% | 1.402 | 3.465 | 2.162 | 1.304 | 100.28 | 1.07 | 1.93 | 48.16 |
| Escape | Prior Blue | 72.58% | 76.66% | 74.62% | 78.79% | 1.376 | 3.457 | 2.163 | 1.294 | 100.26 | 1.05 | 1.92 | 47.82 |
| Escape | Blue | 72.25% | 76.51% | 74.38% | 78.05% | 1.368 | 3.453 | 2.164 | 1.289 | 99.89 | 1.05 | 1.93 | 47.48 |
| Escape | Blitz | 58.55% | 63.64% | 61.09% | 63.10% | 1.116 | 2.919 | 2.302 | 0.617 | 107.77 | 1.37 | 1.87 | 26.92 |
| Escape | Barrage | 68.15% | 75.58% | 71.87% | 73.09% | 1.303 | 3.290 | 2.295 | 0.995 | 98.56 | 1.21 | 1.88 | 39.21 |
| Deathmatch | Interceptor | 77.71% | 71.88% | 74.79% | 74.79% | 0.748 | 3.980 | 2.658 | 1.322 | 85.18 | 1.19 | 1.90 | 36.75 |
| Deathmatch | Combined | 77.71% | 71.88% | 74.79% | 74.79% | 0.748 | 3.980 | 2.658 | 1.322 | 85.18 | 1.19 | 1.90 | 36.75 |
| Deathmatch | Prior Blue | 77.71% | 71.88% | 74.79% | 74.79% | 0.748 | 3.980 | 2.658 | 1.322 | 85.18 | 1.19 | 1.90 | 36.75 |
| Deathmatch | Blue | 77.71% | 71.88% | 74.79% | 74.79% | 0.748 | 3.980 | 2.658 | 1.322 | 85.18 | 1.19 | 1.90 | 36.75 |
| Deathmatch | Blitz | 53.33% | 56.11% | 54.72% | 54.72% | 0.547 | 2.944 | 2.741 | 0.203 | 101.80 | 1.56 | 1.80 | 7.16 |
| Deathmatch | Barrage | 63.47% | 64.54% | 64.00% | 64.00% | 0.640 | 3.229 | 2.755 | 0.473 | 96.29 | 1.48 | 1.83 | 17.28 |

Barrage led Blitz by 10.77 percentage points in Escape (paired 95% interval +6.20 to +15.41) and 9.28 in Deathmatch (+4.68 to +13.98). Against Combined the differences were −3.94 (−7.22 to −0.52) and −10.79 (−15.98 to −5.61). In the separate head-to-head panel, Barrage won 42/96 Escape fights and 49/96 Deathmatches against Combined, Blitz won 38 and 34, and Blue won 48 in each. [Paired estimates](ancient-ice/summary-paired.csv) · [Direct counts](ancient-ice/freezes.csv)

## Southbound runners

Each policy played 216 starts per level. Exits count clean opponent escapes. The first hold window covers up to 20 ticks, ending at thaw or termination. Swing measures change in HP plus remaining food advantage per start. Follow-up damage and enemy meals are totals during those windows. [Counts](ancient-ice/freezes.csv) · [Window](refinements.py) · [Seats](ancient-ice/seats.csv)

| Policy | Wins 22 | Exits 22 | Wins 30 | Exits 30 | First hold swing | Follow-up damage | Enemy meals |
|---|---:|---:|---:|---:|---:|---:|---:|
| Combined | 141 | 75 | 189 | 24 | 15.53 | 6,993 | 158 |
| Blue | 150 | 66 | 195 | 20 | 15.56 | 7,116 | 161 |
| Blitz | 180 | 36 | 214 | 2 | 27.40 | 10,997 | 208 |
| Barrage | 209 | 7 | 215 | 0 | 30.44 | 11,555 | 235 |

The Barrage advantage over Blitz was 13.43 points at level 22 (paired 95% interval +6.02 to +23.61) and 0.46 points at level 30 (−0.93 to +1.85). Barrage won 210/216 and 214/216 from the two starting sides. [Paired estimates](ancient-ice/paired.csv) · [Starting sides](ancient-ice/seats.csv)

The Referee counted 2,707 accurate Barrage strikes and 1,151 new holds against runners. Blitz recorded 3,017 and 1,489. With magic protection visible at hold start, the initial durations averaged 32 ticks for Barrage, 24 for Blitz and 12.25 for Blue. Repeated damage during a hold or immunity does not earn a new freeze. [Timers](ancient-ice/freezes.csv) · [Checks](encounter_report.py)

**Observation limit.** Across all panels, 35 accurate Barrage strikes and 49 accurate Blitz strikes lacked the expected visible effect, including 11 and 25 new holds respectively. The Referee retained those fights and scored the actual timers. Neither spell had missing effects against the southbound runners. These are single-target tests. [Diagnostics](ancient-ice/freezes.csv) · [Audit](ancient_referee.py)

**Next experiment.** Test a melee-first Ancient policy that waits for sustained retreat before committing to repeated casts. Keep the spellbook fixed and compare early damage, terminal reserve and clean exits on new seeds. Deathmatch net DPS was 0.473 for Barrage and 1.322 for Combined. [DPS and reserves](ancient-ice/summary.csv) · [Per-setting metrics](ancient-ice/scores.csv) · [Differences](ancient-ice/deltas.csv)

## Reproduce

From this directory, verify the saved results and run the regression tests with the [Referee](ancient_referee.py) and [study tests](test_ancient_study.py).

~~~sh
export OPENBLAS_NUM_THREADS=1
python3 ancient_referee.py verify
python3 -m unittest test_ancient_study test_freeze_study test_blue_retrain
~~~

To regenerate the training, validation and independent evaluation data in a clean checkout with dependencies installed, use the [local runner](ancient_referee.py).

~~~sh
export OPENBLAS_NUM_THREADS=1
(cd ../../../server/engine && bun run build)
raw="$(mktemp -d)"
python3 ancient_referee.py train --raw "$raw/train" --jobs 5
python3 ancient_referee.py test --raw "$raw/test" --jobs 5
~~~
