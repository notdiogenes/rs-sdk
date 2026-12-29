# Fleet Desk PvP Assistant · survival and disengagement

> The [follow-up benchmark](EVASION.md) tests the current routes and verifies logout on the local server. This earlier study stopped at the first 12-tile gap. [Original scoring](survival_referee.py)

**Retaliate + Escape improved survival on the local benchmarks. Actual exits remained rare.** Across the four vulnerable kits, the updated helper finished 29 of 1,792 Escape starts alive. Six crossed the Wilderness boundary and 23 reached the 12-tile contact threshold. The previous helper finished one start alive by winning the fight. The new helper lost 1,763 of those starts. [Scores](survival/scores.csv) · [Reversal receipts](survival/reversal.csv.gz) · [Whip-only receipts](survival/whipOnly.csv.gz)

- **Reversal** went from 0 to 23 surviving starts in 1,024, a gain of 2.25 percentage points (paired 95% interval +1.27 to +3.32). All 23 were level-30 contact breaks, averaging 24.70 HP at separation. The Referee stops at 12 tiles, so these fights establish neither a sustained escape nor a logout. [Intervals](survival/paired.csv) · [Terminal rules](../../../server/engine/tools/lockstep/tactics.ts#L100-L104)
- **Whip only** went from one survival to six in 768 starts, +0.65 points (0.00 to +1.30). The previous helper won once at level 30. All six new survivors had the depleted whip and crossed to z 3519 at level 22. They had 2, 8, 8, 56, 2 and 5 HP remaining in seed order. The change in exit rate alone was +0.78 points (+0.26 to +1.43). The opponent label comes from the existing roster. It can still bind a runner. [Receipts](survival/whipOnly.csv.gz) · [Intervals](survival/paired.csv) · [Opponent definition](sustained.py)
- **Deathmatch and stocked controls** matched the previous helper on every recorded metric. Neither version moved in those starts. The unarmed setup had zero surviving Escape starts against either opponent. [Differences](survival/changes.csv) · [Control receipts](survival/stocked.csv.gz) · [Comparison checks](test_survival.py)

## Matched results at safety 50

Each arrow runs from previous to updated. A single value applies to both. Alive includes wins, draws at 12 tiles and exits. Net reserve is our final HP plus remaining food healing, less the corresponding total for the opponent. DPS uses positive landed damage divided by elapsed game seconds, at 400 ms per tick. [All 146 metrics](survival/scores.csv) · [All differences](survival/changes.csv) · [Calculations](assistant_referee.py)


| Opponent and setting | Starts per arm | Wins | Breaks | Exits | Alive % | Ticks | DPS out | DPS in | Net reserve |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Reversal · Escape 22 | 512 | 0 | 0 | 0 | 0.00 → 0.00 | 49.26 → 53.95 | 1.18 → 0.72 | 4.75 → 4.34 | -115.86 → -123.53 |
| Reversal · Escape 30 | 512 | 0 | 0 → 23 | 0 | 0.00 → 4.49 | 49.95 → 52.31 | 1.16 → 0.76 | 4.68 → 4.42 | -115.78 → -122.10 |
| Reversal · Deathmatch 22 | 512 | 0 | 0 | 0 | 0.00 | 50.19 | 1.11 | 4.66 | -116.79 |
| Reversal · Deathmatch 30 | 512 | 1 | 0 | 0 | 0.20 | 48.03 | 1.20 | 4.87 | -115.92 |
| Whip only · Escape 22 | 384 | 0 | 0 | 0 → 6 | 0.00 → 1.56 | 50.73 → 73.41 | 1.05 → 0.43 | 4.61 → 3.19 | -117.80 → -126.35 |
| Whip only · Escape 30 | 384 | 1 → 0 | 0 | 0 | 0.26 → 0.00 | 52.01 → 81.51 | 1.09 → 0.42 | 4.50 → 2.88 | -116.39 → -125.54 |
| Whip only · Deathmatch 22 | 384 | 0 | 0 | 0 | 0.00 | 51.60 | 1.11 | 4.53 | -116.09 |
| Whip only · Deathmatch 30 | 384 | 0 | 0 | 0 | 0.00 | 51.34 | 1.08 | 4.56 | -116.79 |

## Health, supplies and movement

Each row pools the two Escape levels for the updated helper. South is mean net progress in tiles. Peak gap is the mean of each fight's greatest separation. HP healed uses the Referee's meal events. Reserve left includes food even if the fighter died. The depleted whip starts at 64 HP, six prayer, one shark and three spare darts. The Ancient staff starts without runes, prayer or food. The bronze axe starts with one shark and no armour. The unarmed player starts at 72 HP with no food or armour. [Kits](assistant_referee.py) · [All loadout comparisons](survival/changes.csv)


| Opponent and kit | Starts | Breaks | Exits | South | Peak gap | Frozen ticks | Damage out / in | Food HP used | Prayer left | Reserve left |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Reversal · Depleted whip | 256 | 13 | 0 | 27.73 | 6.27 | 39.49 | 36.60 / 82.58 | 20.00 | 0.09 | 1.57 |
| Reversal · Empty staff | 256 | 7 | 0 | 13.89 | 4.71 | 31.20 | 15.64 / 98.66 | 0.00 | 0.00 | 0.38 |
| Reversal · Bronze axe | 256 | 3 | 0 | 11.90 | 4.08 | 48.18 | 7.08 / 118.79 | 20.00 | 58.97 | 0.27 |
| Reversal · Unarmed | 256 | 0 | 0 | 3.99 | 3.29 | 28.94 | 3.44 / 72.00 | 0.00 | 64.16 | 0.00 |
| Whip only · Depleted whip | 192 | 0 | 6 | 57.57 | 7.34 | 41.44 | 29.24 / 84.02 | 20.00 | 0.01 | 0.43 |
| Whip only · Empty staff | 192 | 0 | 0 | 28.56 | 5.89 | 38.52 | 15.36 / 99.23 | 0.00 | 0.00 | 0.00 |
| Whip only · Bronze axe | 192 | 0 | 0 | 42.05 | 5.76 | 52.28 | 5.48 / 119.54 | 20.00 | 52.26 | 0.01 |
| Whip only · Unarmed | 192 | 0 | 0 | 24.96 | 5.23 | 29.34 | 2.67 / 72.06 | 0.00 | 59.51 | 0.02 |

**Retreat buys time at a cost.** Against Reversal, mean duration increased by 3.52 ticks (95% interval +2.28 to +4.85). Incoming DPS fell by 0.34 and outgoing DPS by 0.43. Mean net reserve fell 7.00 HP. Against Whip only, duration increased by 26.09 ticks (+23.16 to +28.88), incoming DPS dropped from 4.55 to 3.02 and outgoing DPS from 1.07 to 0.43. Mean net reserve fell 8.85 HP. The interval for net DPS change includes zero against Reversal (−0.21 to +0.03) and excludes zero against Whip only (+0.71 to +1.06). [Paired estimates](survival/paired.csv) · [Differences](survival/changes.csv)

## What runs in Fleet Desk

- **Retaliate + Escape** uses the opening kit to determine whether to run. The trigger is fewer than eight prayer points, no recognized food healing, or no recognized combat setup. It still requires a fresh hit and one nearby player facing the defender now or in the preceding two ticks. Proximity alone cannot begin a retreat. The game remains responsible for Auto Retaliate and targeting. Observe previews choices, Defend only uses defensive support, and Deathmatch keeps its previous policy. [Controls](../../fleet-pvp-assistant.ts) · [Decision rules](../../../server/engine/tools/lockstep/assistant.ts) · [Parameters](survival/policies.json)
- **Movement** uses the mapped surface corridor at x 3089–3110 and z 3520–3759. It can eat and move on the same tick, prefers protection prayers and requests another waypoint at most every three ticks. The same visible rival within 11 tiles can sustain movement for up to 180 ticks after a qualifying hit, even while standing on the same tile. A conflicting identity, ambiguity, a targeting NPC, an open modal or losing the player pauses the helper. The Stop button or an unsent public draft of **stop** prevents further helper requests. Already queued movement, prayers and native combat remain game-controlled. [Route](../../../server/engine/tools/lockstep/arena-map.ts) · [Client](../../../server/webclient/src/client/Client.ts) · [Stop tests](../../fleet-pvp-assistant.test.ts)
- **Freeze handling** estimates when to resume walking from visible Ice Blitz, Ice Barrage and Entangle effects. It accounts for Protect from Magic on Entangle. The assistant cannot see the Referee's private timers. Final Escape runs still recorded 791 requests while frozen against Reversal and 1,687 against Whip only. Local tests cover the two-player fixture and simulated client frames. There is no live-server, multiplayer, stair or logout qualification here. [Effects](../../../server/engine/tools/lockstep/ice-effects.ts) · [Fixture](../../../server/engine/tools/lockstep/assistant-fixture.ts) · [Counts](survival/scores.csv) · [Client checks](../../../server/webclient/src/bot/PvpAssistant.test.ts)


## Referee protocol and checks

The Referee ran **8,064 held-out starts on 496 fresh seeds**, 470,435 game ticks, safety 50 and both seats. Each cell used 64 seeds against Reversal, 48 against Whip only, eight with the six stocked controls against Reversal and four for interruptions. The two policies faced the same opening on the same seed, seat and kit. The opponent opened each fight. The runner checked the recorded opening through first contact, resources, skulls, first attacks, command types and order counts. [Design](survival_referee.py) · [Shared checks](assistant_referee.py) · [Qualification](survival/qualification.json)

There were **zero** defender first attacks, skulls, equipment changes, outgoing Barrages, timeouts or helper requests after a stop. The 128 interruption starts scheduled stops at ticks 0, 3, 8 and 15. In 41 starts the helper had already issued commands, including three with movement. The aggregate qualification counts include both arms and the stocked and interruption panels. The vulnerable-kit results above exclude controls, interruptions and development. Confidence intervals use 5,000 resamples of complete seeds within each cell, keeping both seats and all kits together. [Stop ledger](survival/stop.csv.gz) · [Paired intervals](survival/paired.csv) · [Checks](test_survival.py)

Development covered 14,144 starts on 584 separate seeds. The archived trials include the failed candidates. The final runner rebuilds the trial tables from these receipts and plays only the selected policy and its predecessor. [Trial table](survival/selection.csv) · [Development ledger](survival/development.csv.gz)

| Trial | Finding and decision |
| --- | --- |
| search | Three-tick retries with close-range protection and no Steel Skin produced nine breaks in 160 Escape starts. The every-tick close variant produced zero. Deathmatch kept the incumbent. |
| reversal, whipOnly, stocked, stop | The first attempt lost track of stacked players, recorded 140 whip-opponent timeouts and reduced stocked Escape wins from 44 to 31. Timeouts get no survival credit. These results were rejected. |
| fixreversal, fixwhipOnly | Continuing movement for the confirmed visible rival eliminated timeouts in these trials. Waiting for ice effects to expire cut frozen requests against Reversal from 1,934 to 133. |
| routereversal, routewhipOnly | A level-22 detour reduced mean southward progress from 20.89 to 11.01 tiles against Reversal and 43.59 to 29.48 against Whip only. Keep the original lane. |
| bind | Estimating Entangle duration preserved two level-22 exits and reduced frozen requests from 2,682 to 415 across both levels against Whip only. Keep the three-tick retry. |

A one-worker replay matched all 352 sampled starts, covering each panel's first seed per cell in both seats and all interruption starts. Local tests passed 37 Fleet Desk checks, 76 client checks, 18 engine checks, 55 progression tests and 12 Python tests. Chromium exercised the browser controls with simulated frames at widths 320, 390 and 830. [Browser tests](../../fleet-pvp-assistant.test.ts) · [Client tests](../../../server/webclient/src/bot/PvpAssistant.test.ts) · [Receipt tests](test_survival.py)

## Reproduction

Run from `control/bench/pvp` in a prepared checkout. Verification rebuilds the tables from the committed receipts. The last command reruns the held-out lockstep simulation and writes fresh receipts. [Runner](survival_referee.py)

```sh
export OPENBLAS_NUM_THREADS=1
python3 survival_referee.py verify
python3 -m unittest test_survival test_assistant test_reversal
(cd ../../.. && bun test control/fleet-pvp-assistant.test.ts control/dashboard-browser-runtime.test.ts)
(cd ../../../server/webclient && bun test src/bot/PvpAssistant.test.ts src/bot/ClientInteraction.test.ts src/bot/StateCollector.test.ts)
(cd ../../../server/engine && bun run build)
python3 survival_referee.py run --raw "$(mktemp -d)" --jobs 3
```
