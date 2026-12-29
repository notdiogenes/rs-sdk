# Fleet Desk PvP Assistant

> This is the original qualification. See [survival and disengagement](SURVIVAL.md) for the current Escape policy, which can move a player with depleted supplies or an unrecognized weapon.

**Local safety checks passed.** The Referee verified 20,800 starts over 272 fresh seeds, 1,476,794 ticks, both seats, safety 50, Escape and Deathmatch at Wilderness levels 22 and 30. No defender attacked first, acquired a skull or issued a helper command after disarming. There were zero timeouts. [Qualification](assistant/qualification.json) · [Per-start results](assistant/starts.csv.gz)

The assistant won 738 of 3,840 starts against Reversal (19.22%) and 149 of 1,280 against the whip-only opponent (11.64%). On the whip loadout it won 56.25% against Reversal. The unarmed, skilling and exhausted staff setups each won zero against both opponents. Treat the helper as optional combat support. [Scores](assistant/scores.csv) · [How to use it](../../README.md#pvp-assistant-in-browser)

## How it works

1. **Observe** records proposed choices locally. A new damage update, including a zero, and a unique player facing us within two ticks open a support window. A nearby NPC facing us, competing players, a lost or conflicting identity, a modal or leaving the Wilderness interrupts support. The browser reads the actual facing mask. A damage splat does not prove attacker identity. [Client](../../../server/webclient/src/client/Client.ts) · [Attribution limits](../../../server/webclient/src/bot/StateCollector.ts#L449-L469)
2. **Defend** uses protection prayers and recognized food in the backpack. Each item slot is checked again before dispatch. The helper issues no player interaction, player-targeted spell, login or banking commands. [Browser adapter](../../fleet-pvp-assistant.ts)
3. **Retaliate** requires native Auto Retaliate already on. Only the server chooses whom to hit. The helper can add offensive prayers. The only supported active autocasts are Ice Blitz and Fire Wave with supplies. The helper never selects Barrage. A secondary victim of an area spell has an independent skull check. [Native queue](../../../server/content/scripts/skill_combat/scripts/player/auto_retaliate.rs2#L29-L55) · [Ancients](../../../server/content/scripts/skill_combat/scripts/pvp/spells/scripts/ancient_magicks.rs2#L41-L66)
4. **Adaptive selection** uses available equipment, HP-restoring capacity, prayer, runes, levels and active spell. The browser and engine use the same decision module. The selected plans leave movement, switches and spell selection to the player. Escape changes the score used in training. It offers no automatic route to safety. [Policy](../../../server/engine/tools/lockstep/assistant.ts) · [Selected parameters](assistant/policies.json)
5. **Qualification** included 320 interruption starts, with stops scheduled at ticks 0, 3, 8 and 15. Of these, 128 stopped a helper that had already issued commands. The local public draft and Stop button latch the helper off. Stopping leaves game settings, active prayers and already dispatched game actions intact. [Interruption ledger](assistant/qualification.json) · [Adapter tests](../../fleet-pvp-assistant.test.ts) · [Client input tests](../../../server/webclient/src/bot/PvpAssistant.test.ts)

## Matched comparisons

Each row pools both modes and levels, equally weighting ten defender setups. All arms start with game Auto Retaliate on. Native runs the observer with no orders. Defend uses the adaptive defensive choices. Pooled uses a single validated plan per mode. Assistant selects from six capability groups. All four face the same opening on matched seeds and seats. [Fixture](../../../server/engine/tools/lockstep/assistant-fixture.ts) · [Referee](assistant_referee.py) · [All metrics](assistant/scores.csv)

| Opponent | Arm | Wins / starts | Win % | Survive % | DPS out / in | Net HP reserve | Mean ticks |
|---|---|---:|---:|---:|---:|---:|---:|
| Reversal | Native | 2 / 3840 | 0.05 | 0.05 | 1.85 / 5.45 | -79.60 | 42.55 |
| Reversal | Defend | 575 / 3840 | 14.97 | 15.18 | 1.94 / 3.43 | -68.86 | 84.83 |
| Reversal | Pooled | 61 / 3840 | 1.59 | 1.59 | 1.55 / 4.36 | -96.07 | 69.14 |
| Reversal | Assistant | 738 / 3840 | 19.22 | 19.51 | 2.09 / 3.44 | -63.03 | 82.96 |
| Whip only | Native | 0 / 1280 | 0.00 | 0.00 | 1.78 / 5.21 | -79.29 | 44.53 |
| Whip only | Defend | 97 / 1280 | 7.58 | 7.58 | 1.79 / 3.46 | -76.03 | 86.46 |
| Whip only | Pooled | 165 / 1280 | 12.89 | 12.97 | 1.95 / 3.45 | -69.36 | 85.47 |
| Whip only | Assistant | 149 / 1280 | 11.64 | 11.64 | 1.94 / 3.49 | -70.65 | 84.56 |

Against Reversal the assistant gained 4.24 percentage points over Defend (95% paired interval +3.20 to +5.29) and 17.63 over Pooled (+16.02 to +19.22). Against Whip only it gained 4.06 over Defend (+2.42 to +5.70) and trailed Pooled by 1.25 (−3.59 to +1.09). The latter interval includes zero. [Paired estimates](assistant/paired.csv) · [All changes](assistant/changes.csv)

## Assistant by setting

Each Reversal cell contains 960 starts. Each Whip only cell contains 320. The response delay counts ticks from the first incoming attack roll to the first native reply roll. [Scores](assistant/scores.csv)

| Opponent | Setting | Win % | Survive % | DPS out / in | Net HP reserve | Meals | Prayer left | Reply ticks |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Reversal | Escape 22 | 18.75 | 19.17 | 2.11 / 3.49 | -63.61 | 1.36 | 35.44 | 5.42 |
| Reversal | Escape 30 | 18.96 | 19.69 | 2.10 / 3.46 | -63.16 | 1.35 | 35.46 | 4.97 |
| Reversal | Deathmatch 22 | 20.83 | 20.83 | 2.11 / 3.35 | -60.32 | 1.38 | 34.83 | 4.71 |
| Reversal | Deathmatch 30 | 18.33 | 18.33 | 2.05 / 3.48 | -65.04 | 1.37 | 36.01 | 4.94 |
| Whip only | Escape 22 | 9.38 | 9.38 | 1.94 / 3.44 | -70.03 | 1.39 | 34.68 | 4.06 |
| Whip only | Escape 30 | 14.38 | 14.38 | 2.01 / 3.38 | -65.48 | 1.36 | 34.81 | 3.73 |
| Whip only | Deathmatch 22 | 10.31 | 10.31 | 1.92 / 3.69 | -75.46 | 1.40 | 35.74 | 4.59 |
| Whip only | Deathmatch 30 | 12.50 | 12.50 | 1.89 / 3.46 | -71.60 | 1.39 | 34.89 | 4.56 |

## Current equipment and supplies

The table pools 384 Reversal starts and 128 Whip only starts per setup. Damage, food and prayer columns describe the Reversal fights. Whip with darts repeats the whip result because the selected policy left the darts in the pack. Both setups count in the equal-weight average. [Loadouts](assistant_referee.py) · [Scorecard](assistant/scores.csv)

| Starting setup | Win % vs Reversal | Win % vs Whip only | DPS out / in | Net reserve | HP healed | Prayer left |
|---|---:|---:|---:|---:|---:|---:|
| Whip | 56.25 | 41.41 | 2.86 / 2.76 | 4.58 | 37.86 | 22.83 |
| Rune scimitar | 14.32 | 6.25 | 1.88 / 2.82 | -45.61 | 39.84 | 17.41 |
| Rune darts | 42.19 | 14.84 | 2.58 / 2.80 | -9.60 | 37.71 | 53.80 |
| Whip with darts | 56.25 | 41.41 | 2.86 / 2.76 | 4.58 | 37.86 | 22.83 |
| Fire Wave | 3.91 | 1.56 | 1.76 / 3.71 | -73.15 | 40.00 | 56.60 |
| Ice Blitz | 18.49 | 10.16 | 2.29 / 3.49 | -45.88 | 39.38 | 55.88 |
| 64 HP, 6 prayer, one shark, three darts | 0.78 | 0.78 | 2.37 / 3.49 | -81.77 | 20.00 | 0.26 |
| Ancient staff, no runes, food or prayer | 0.00 | 0.00 | 1.29 / 5.87 | -117.30 | 0.00 | 0.00 |
| Bronze axe, one shark, no armour | 0.00 | 0.00 | 0.33 / 5.27 | -131.64 | 20.00 | 60.27 |
| 72 HP, unarmed, no food or armour | 0.00 | 0.00 | 0.32 / 5.08 | -134.51 | 0.00 | 64.47 |

The prior Goondelf target is 1,841 damage in 517.6 seconds, or 3.557 DPS. The assistant averaged 2.09 against Reversal and 1.94 against Whip only. No tested loadout and setting surpassed the target. The assistant waits for the opponent to open and uses native targeting. [Historical target](goondelf.py#L42) · [Per-cell DPS and distance from target](assistant/scores.csv)

## Measurement and limits

- Development used 12,560 starts on 112 separate seeds. The first stage compared seven policies. Validation included short southbound retreats in Escape. The final stage compared five candidates per capability group. Ranking minimized timeouts and then maximized the existing score plus 0.10 × outgoing DPS and 0.005 × net HP reserve. The score is win fraction plus 0.8 × survival fraction in Escape and win fraction in Deathmatch. [Selection](assistant/selection.csv) · [Development ledger](assistant/development.csv.gz) · [Ranking](sustained.py)
- The defender uses the actual worn weapon and observed pack. The local fixture varies those items before login and initial resources before the first decision. The attacker starts with the Goondelf loadout. Both seats rotate, but in every fight the opposing policy opens. The scheduled spell fixtures start with Fire Wave or Ice Blitz on autocast. Mixed supplies, missing runes, low prayer and partial HP are separate starts. [Fixture](../../../server/engine/tools/lockstep/assistant-fixture.ts) · [Design](assistant_referee.py)
- Wins exclude mutual deaths. Survival includes contact breaks. There were 11 draws from broken contact in the 3,840 primary assistant starts and no Wilderness exits. A contact break at 12 tiles does not establish that the defender reached safety. [Terminal rules](../../../server/engine/tools/lockstep/tactics.ts#L100-L104) · [Outcomes](assistant/scores.csv)
- DPS uses total landed damage divided by total 400 ms game time. Positive hits and successful accuracy rolls are counted separately. Reserve is ending HP plus 20 per remaining shark. Net reserve subtracts the opponent's reserve. Prayer, HP, meals, damage, hits and ticks are per-start means. Orders, spells, freezes, first attacks, skulls and post-stop inputs are counts. An empty ratio has no denominator. The changes table subtracts each comparison arm from the assistant. Intervals resample whole seeds 5,000 times within each cell, retaining both seats and every setup together. [All metrics](assistant/scores.csv) · [Differences](assistant/changes.csv) · [95% paired intervals](assistant/paired.csv)
- The Referee checks real server attack rolls and skull state in isolated two-player fights. Browser tests cover bystanders, ambiguous or changing targets, private chat, stale frames, missing supplies and a stop between actions. No live-server trial, multi-player field qualification, stair race, logout race or pursuit test is included. Native Auto Retaliate can keep attacking after the helper disarms. Neither the test results nor the local hit detector guarantee protection from every live encounter. [Referee](assistant_referee.py) · [Browser tests](../../fleet-pvp-assistant.test.ts) · [Game client tests](../../../server/webclient/src/bot/PvpAssistant.test.ts)

## Verification on this checkout

A one-worker replay matched every saved metric on 960 starts, covering the first seed of each opponent and setting in both seats and all 320 interruptions. The local checks passed 29 Fleet Desk tests, 74 client tests, 18 engine tests, 55 progression tests and eight Python tests. Chromium exercised Observe, Retaliate and Stop on the browser shell with simulated game frames at widths 830, 390 and 320. [Client checks](../../../server/webclient/src/bot/PvpAssistant.test.ts) · [Dashboard checks](../../fleet-pvp-assistant.test.ts) · [Receipt checks](test_assistant.py)

The root and web client type checks passed with a larger Node heap, as did an engine TypeScript project scoped to the lockstep entry point and its dependencies. The full engine type check retained two existing errors in the WebSocket compression benchmark at the generic server call and compression option. [Benchmark source](../../../server/engine/tools/bench/websocket-compression.ts#L20-L64)

## Reproduction

Run these checks from `control/bench/pvp` in a prepared checkout. The first two commands rebuild from the compressed receipts. The last command fits and replays all arms in local lockstep. Use a fresh scratch directory. [Runner](assistant_referee.py) · [Checks](test_assistant.py)

```sh
export OPENBLAS_NUM_THREADS=1
python3 assistant_referee.py verify
python3 -m unittest test_assistant test_reversal
(cd ../../.. && bun test control/fleet-pvp-assistant.test.ts control/dashboard-browser-runtime.test.ts)
(cd ../../../server/webclient && bun test src/bot/PvpAssistant.test.ts src/bot/ClientInteraction.test.ts src/bot/StateCollector.test.ts)
(cd ../../../server/engine && bun run build)
python3 assistant_referee.py run --raw "$(mktemp -d)" --jobs 5
```
