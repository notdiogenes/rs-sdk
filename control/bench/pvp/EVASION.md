# Fleet Desk PvP Assistant · escape routes and logout timing

> [The latest Assistant comparison](BREAKOUT.md) uses this version as its baseline and tests delayed logout on both sides.

**The new routes created 820 confirmed logout windows in 1,792 vulnerable Escape starts.** The previous assistant had five boundary exits and zero confirmed logout windows on the same starts. The new routes had zero boundary exits and zero kills. These are opportunities for a manual logout. Fleet Desk never sends one. [Scores](evasion/scores.csv) · [Fleet Desk dispatch](../../fleet-pvp-assistant.ts) · [Referee](../../../server/engine/tools/lockstep/pvp.ts)

## Time available to act

In a second replay of every confirmed window the local Referee waited eight more game ticks (3.2 seconds) before pressing logout. Both fighters kept acting. The server still accepted 562 of 820 clicks. At level 22 it accepted all 446. At level 30 it accepted 116 of 374. All 374 level-30 windows lost continuous 12-tile separation during that delay. A pursuer leaving view gives no guarantee about the server timer. [Timing results](evasion/timing.csv) · [Replay checks](evasion_referee.py)

| Opponent | Level | Paired starts | Previous exits | New windows | Accepted 3.2 s later | Change in survival, points (paired 95% interval) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Reversal | 22 | 512 | 3 | 165 | 165 | +31.64 (+24.22 to +39.45) |
| Reversal | 30 | 512 | 0 | 157 | 77 | +30.66 (+24.02 to +37.89) |
| Whip only | 22 | 384 | 1 | 281 | 281 | +72.92 (+64.84 to +80.47) |
| Whip only | 30 | 384 | 1 | 217 | 39 | +56.25 (+52.60 to +60.42) |

Survival in the primary comparison counts a living fighter at the accepted click, a boundary exit or a win. The delayed column tests only starts that qualified on the first pass. It does not estimate how often a human will notice or act in time. [Paired intervals](evasion/paired.csv) · [Outcomes](evasion/scores.csv) · [Delayed clicks](evasion/timing.csv)

## Which loadouts benefited

| Opening kit | Confirmed vs Reversal | Confirmed vs Whip only |
| --- | ---: | ---: |
| Depleted whip | 153 / 256 | 134 / 192 |
| Dry staff | 84 / 256 | 134 / 192 |
| Skilling axe | 58 / 256 | 115 / 192 |
| Unarmed | 27 / 256 | 115 / 192 |

Unarmed against Reversal remains the weakest matchup. At level 30 only 13 of 128 unarmed starts produced a confirmed window and four still worked after the delay. [Kit definitions](assistant_referee.py) · [Results by kit](evasion/timing.csv)

## Damage and resources

These are per-start averages across both Escape levels, previous → updated. DPS uses total damage divided by total time. End reserve is remaining HP plus 20 HP per remaining shark. The local episode ends at the initial logout opportunity, so the two policies have different exposure times. [Scoring](assistant_referee.py) · [Means](evasion/scores.csv) · [All 158 metric differences](evasion/changes.csv)

| Metric | Reversal | Whip only |
| --- | ---: | ---: |
| Deaths | 1,021 → 702 | 766 → 270 |
| Ticks | 54.55 → 47.79 | 77.11 → 50.28 |
| Damage dealt | 15.94 → 12.27 | 13.33 → 5.31 |
| Damage taken | 93.50 → 75.56 | 93.80 → 47.74 |
| Outgoing DPS | 0.73 → 0.64 | 0.43 → 0.26 |
| Incoming DPS | 4.29 → 3.95 | 3.04 → 2.37 |
| Sharks eaten | 0.50 → 0.49 | 0.50 → 0.39 |
| Prayer spent | 5.72 → 5.41 | 8.54 → 6.85 |
| End reserve | 0.07 → 17.98 | 0.03 → 45.89 |
| Reserve minus enemy reserve | −123.06 → −108.79 | −125.90 → −87.88 |
| Maximum gap, tiles | 4.49 → 10.83 | 5.96 → 20.61 |
| Net tiles south | 15.13 → −1.92 | 36.59 → −1.45 |

## What changed in Fleet Desk

Only the low-supply and noncombat Escape plans take detours. The level-22 start heads east to x 3109, then north ten tiles into level 23 to cross the wall. This took 204 of 512 Reversal starts and all 384 Whip-only starts into a deeper band. The level-30 start runs west. Both routes can reconnect with the southbound corridor. Fleet Desk retries every three ticks while the same player remains visible within 15 tiles on a detour. It leaves movement to the user in Deathmatch, Defend and Duel Arena. [Waypoints](../../../server/engine/tools/lockstep/arena-map.ts) · [Controller](../../../server/engine/tools/lockstep/assistant.ts) · [Scores](evasion/scores.csv)

The local trials compared retry intervals of two, three and four ticks. Three matched the initial windows from two with fewer clicks. At level 22 the chosen turn (18) beat the later x 3112 turn (19) against Reversal. Staying below level 23 (25) produced only two windows in 32 Whip-only starts. A subsequent experiment turning southwest at five different x coordinates failed to beat the straight west route on delayed clicks against Reversal. The Whip-only southwest trial left the verified map bounds and was excluded. [Completed trial counts](evasion/route-trials.csv) · [Map guard](../../../server/engine/tools/lockstep/pvp.ts)

## What the Referee checked

The paired comparison used safety 50, both seats and 496 fresh seeds for 8,064 starts. Each of four cells used 64 seeds against Reversal and 48 against Whip only, with eight more for six stocked kits and four for stop tests. The bootstrap uses 5,000 resamples of whole seeds within each cell, keeping both seats and loadouts together. [Schedule](evasion_referee.py) · [Paired calculation](assistant_referee.py) · [Qualification record](evasion/qualification.json)

Both policies received the same routefinding and scoring rules. The local engine supplied path turns for each primary game click to avoid testing a pursuer stuck behind terrain. Fleet Desk uses its browser client's pathfinder. The simulation tests two fighters on the mapped surface lanes. It does not measure live client latency, crowds, routefinding differences or fights elsewhere. [Memory client path](../../../server/engine/tools/lockstep/assistant-fixture.ts) · [Browser path](../../../server/webclient/src/client/Client.ts)

The Referee kept playing after the first 12-tile gap. All 380 such starts against Reversal and all 762 against Whip only still had a combat lock at the first gap. To qualify, a fighter had to reach at least 12 tiles of separation for three consecutive observed frames with the lock clear after combat. The Referee then pressed the logout button on the isolated memory client and required the server to remove that fighter. The delayed replay matched the original observations, actions and attack rolls through the initial window, then made its one request eight ticks later, regardless of separation. Neither the combat lock nor the logout command enters the Fleet Desk policy. [Engine check](../../../server/engine/tools/lockstep/pvp.ts) · [Server handling](../../../server/engine/src/engine/World.ts) · [Replay validation](evasion_referee.py) · [Scores](evasion/scores.csv)

All paired Deathmatch and stocked receipts matched. The vulnerable Deathmatch starts had one win per opponent per level under each policy. Across all primary panels there were zero defender first attacks, skulls, equipment changes, outgoing Barrages, timeouts or post-stop inputs. All 128 scheduled stops fired, including 49 after commands had begun. [Qualification record](evasion/qualification.json) · [Controls](evasion_referee.py) · [Scores](evasion/scores.csv)

## Reproduce locally

From a prepared `control/bench/pvp` checkout, rebuild the tables from the committed per-start receipts with the first command. The last command plays the schedule again and replaces the local tables. The raw directory must be new. [Runner](evasion_referee.py) · [Tests](test_evasion.py)

```sh
export OPENBLAS_NUM_THREADS=1
python3 evasion_referee.py verify
python3 -m unittest test_evasion test_survival test_assistant test_reversal
(cd ../../.. && bun test control/fleet-pvp-assistant.test.ts control/dashboard-browser-runtime.test.ts)
(cd ../../../server/webclient && bun test src/bot/PvpAssistant.test.ts src/bot/ClientInteraction.test.ts src/bot/StateCollector.test.ts)
(cd ../../../server/engine && bun run build)
python3 evasion_referee.py run --raw "$(mktemp -d)/evasion" --jobs 3
```
