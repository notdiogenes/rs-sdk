# Fleet Desk PvP Assistant · deeper escapes and Barrage protection

**After 3.2 more seconds of pursuit, the local server accepted logout in 1,100 of 1,792 vulnerable Escape starts (61.4%), up from 539 (30.1%)** with the [previous policy](EVASION.md). The updated controller produced 1,109 initial opportunities and retained 1,100. The previous controller produced 801 and retained 539. These are matched replays of both policies, using the same fresh starts. [Timing by kit](breakout/timing.csv) · [Run totals](breakout/qualification.json)

**Logout remains manual in Fleet Desk.** Only the isolated Referee pressed the button. Neither policy recorded a boundary crossing or a kill in the vulnerable Escape panel. The test measures whether the server will accept a logout if the player acts. It does not measure survival if the player stays logged in. [Browser actions](../../fleet-pvp-assistant.ts) · [Server check](../../../server/engine/tools/lockstep/pvp.ts) · [Scores](breakout/scores.csv)

## Results by opponent

Each pair shows previous → updated. The last two columns use all original starts per policy, including those where no window opened. Intervals are paired by seed. [Initial and delayed counts](breakout/timing.csv) · [Paired 95% intervals](breakout/paired.csv)

| Opponent | Level | Starts | Initial windows | Accepted after delay | Delayed rate | Change in points (95% interval) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Reversal | 22 | 512 | 148 → 182 | 148 → 182 | 28.9% → 35.5% | +6.64 (+3.12 to +10.35) |
| Reversal | 30 | 512 | 130 → 246 | 68 → 237 | 13.3% → 46.3% | +33.01 (+28.12 to +37.89) |
| Whip only | 22 | 384 | 297 → 297 | 297 → 297 | 77.3% → 77.3% | 0.00 (0.00 to 0.00) |
| Whip only | 30 | 384 | 226 → 384 | 26 → 384 | 6.8% → 100% | +93.23 (+89.84 to +96.35) |

At level 30, **621 of 630** updated windows remained open after the delay versus 94 of 356 previously. All 621 also kept the gap at 12 tiles or more with the combat lock clear throughout the extra eight ticks. The nine missed windows were against Reversal, seven with the axe and two with a depleted whip. [Timing breakdown](breakout/timing.csv)

## Results by loadout

The table counts accepted delayed logouts across both levels. Each kit had 256 starts per policy against Reversal and 192 against Whip only. [Timing breakdown](breakout/timing.csv) · [Opening equipment](assistant_referee.py)

| Starting kit | Reversal | Whip only |
| --- | ---: | ---: |
| Depleted whip | 106 → 155 | 94 → 175 |
| Dry staff | 68 → 93 | 87 → 174 |
| Skilling axe | 30 → 102 | 71 → 166 |
| Unarmed | 12 → 69 | 71 → 166 |

Unarmed against Reversal at level 30 improved from **2 to 40 accepted delayed logouts in 128 starts**. The other 88 updated starts ended in a KO. Across both levels, the unarmed player spent 7.04 prayer points per start, up from 5.84, and took 66.12 damage, down from 69.29. [Timing](breakout/timing.csv) · [Combat scores](breakout/scores.csv)

## Damage and supplies

These figures use the original Escape runs at both levels, ending at the first confirmed logout or KO. Counts are totals, DPS uses total damage and elapsed time, and other values are means per start. Reserve counts HP plus 20 per remaining shark. The reserve gap subtracts the opponent’s reserve. [Definitions](assistant_referee.py) · [Scores](breakout/scores.csv) · [All metric changes](breakout/changes.csv)

| Metric | Reversal (1,024 per policy) | Whip only (768 per policy) |
| --- | ---: | ---: |
| Deaths | 746 → 596 | 245 → 87 |
| Ticks | 47.48 → 48.35 | 47.83 → 39.90 |
| Damage dealt | 12.20 → 11.69 | 4.82 → 1.80 |
| Damage taken | 79.09 → 75.14 | 44.57 → 30.17 |
| Outgoing DPS | 0.64 → 0.60 | 0.25 → 0.11 |
| Incoming DPS | 4.16 → 3.89 | 2.33 → 1.89 |
| End reserve | 14.45 → 18.38 | 49.05 → 63.41 |
| Reserve gap | −112.39 → −108.95 | −85.19 → −73.82 |
| Meals | 0.49 → 0.49 | 0.37 → 0.33 |
| Prayer spent | 5.41 → 5.71 | 6.47 → 5.40 |

Against both opponents the Assistant dealt less damage and finished with more HP and food in reserve. Against Reversal it also spent more prayer. The [full comparison](breakout/changes.csv) covers hit rates, protection by style, freezes, movement, detection, response time, opening and late pressure, resource use and outcomes by level and loadout.

## What runs in Fleet Desk

- In Retaliate + Escape, the level 30 detour at z 3753 extends from x 3073 to x 3060. With continued contact it turns south five tiles, then east to the existing southbound route. The level 22 detour still goes through level 23. The same attacker must remain visible within 15 tiles on the detours. [Waypoints](../../../server/engine/tools/lockstep/arena-map.ts) · [Contact rules](../../../server/engine/tools/lockstep/assistant.ts)
- During a retreat after visible Ice Barrage, the unarmed plan requests Protect from Magic at offsets 12 and 25. The tool plan requests it at 12, 21 and 30 and waits the full 32 ticks before walking. Ordinary protection applies between those ticks. A splash alone cannot activate support. [Settings](breakout/policies.json) · [Controller tests](../../fleet-pvp-assistant.test.ts)
- A lost-contact reminder cannot verify the server timer. The browser never requests logout. A player who wants to log out must do so manually. [Browser controller](../../fleet-pvp-assistant.ts) · [Referee check](../../../server/engine/tools/lockstep/pvp.ts)

The [development trials](breakout/trials.csv) covered 7,296 starts, excluded from qualification. In the west route trial, x 3060 and x 3056 each gave 31 delayed logouts in 80 starts against Reversal and 80 in 80 against Whip only. We chose the shorter of those two routes. In the unarmed trial the timed prayer plan opened 30 windows in 96 starts versus 10 previously. The tool plan opened 51 in 96 versus 25 previously. We rejected moving on a splash, which produced 89 windows versus 132 in 256 starts in the `miss` trial.

## Qualification and reproduction

The local Referee ran 8,064 starts on 496 fresh seeds at safety 50 across Escape and Deathmatch at levels 22 and 30, swapping seats. Each cell used 64 seeds against Reversal and 48 against Whip only on four vulnerable kits, plus eight seeds on six stocked kits and four stop timings. Both policies used the same terrain in each pair. The extra western collision square is enabled only for the extended qualification map. [Schedule](breakout_referee.py) · [Map setup](../../../server/engine/tools/lockstep/pvp.ts) · [Totals](breakout/qualification.json)

The Referee required an observed combat lock followed by three consecutive observations with that lock clear and at least 12 tiles of separation. It tested the logout button on a local client and verified that the correct player left the server. For every confirmed opening it replayed the start, checked the matching observations, commands and rolls up to the decision, and let pursuit continue for eight more ticks before testing once. These 1,910 replays are separate from the 8,064 starts. Intervals use 5,000 paired bootstrap samples of whole seeds within each cell, keeping seats and kits together. [Replay checks](evasion_referee.py) · [Estimates](assistant_referee.py) · [Timing](breakout/qualification.json)

Every paired Deathmatch and stocked result matched on every recorded field except the policy label. Across 432,686 primary ticks there were no first attacks by the Assistant, skulls, equipment changes, timeouts or inputs after Stop. Of 128 stop checks, 45 interrupted active responses. [Control assertions](evasion_referee.py) · [Totals](breakout/qualification.json)

From `control/bench/pvp` in a prepared checkout, verify the saved receipts and run the regression tests. The final command reruns the matches and regenerates the scorecards. [Runner](breakout_referee.py) · [Tests](test_breakout.py)

```sh
export OPENBLAS_NUM_THREADS=1
python3 breakout_referee.py verify
python3 -m unittest test_breakout test_evasion test_survival test_assistant test_reversal
python3 breakout_referee.py run --raw "$(mktemp -d)/breakout" --jobs 3
```
