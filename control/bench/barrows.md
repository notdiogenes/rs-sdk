# Barrows local verification

See [script project #238](https://github.com/notdiogenes/rs-sdk/issues/238) and the [checkpoint fixtures](projects/barrows/README.md) for focused replays.

Run [the activity](../tasks/barrows.ts) through the usual local game,
gateway, Lite client and SDK. From the repository root, use a prepared
[local engine](../../docs/agents/lockstep.md) and an unused output directory.

```sh
python3 -B control/bench/barrows.py ../barrows-first --runs 2
python3 -B control/bench/barrows.py ../barrows-supplies --runs 2 --missing-spade --partial-potions
python3 -B control/bench/barrows.py ../barrows-min --runs 1 --minimum-skills --partial-potions
```

The [runner](barrows.py) defaults to a fresh lockstep seed. Pass
`--seed 245001` to revisit the conditions of the original combat regression.
The [lockstep guide](../../docs/agents/lockstep.md#read-the-result) explains
why scheduling and rolls can vary between replays. Use `--realtime` for a
local 400 ms diagnostic. These runs do not confer a verification label.
Keep the generated credentials, character saves and full logs private.

The account starts at Varrock East Bank after Priest in Peril with 99 Attack,
Strength, Defence, Hitpoints, Prayer and Magic. It wears a whip, rune helmet,
platebody, platelegs and kiteshield plus an amulet of strength. Its only
backpack item is a knife. The bank holds supplies for multiple trips.
With `--minimum-skills`, Prayer is 43 and Magic is 25. With
`--partial-potions`, all banked Prayer potions have three doses.
With `--missing-spade`, the test requires a ground pickup and an
observed spade in the loadout. Eight slots must remain free at departure,
including one for [Wolfbane](../../server/content/scripts/areas/area_mausoleum/scripts/drezel.rs2).
[The controller](../tasks/barrows.ts) reads the [transmitted layout and
kill flags](../../server/content/scripts/minigames/game_barrows/configs/barrows.varp).
It identifies the [puzzle](../tasks/barrows/tunnels.ts) by visible models.
The server keeps the answer private.

Each requested cycle starts the catalog entry on the same character and
world. The test checks six individual brother credits, a solved puzzle,
the 1,000 level cap plus 12 brother points, an inventory gain and one
verified bank transfer per reward ID. After the last trip the runner logs
out, reconnects and [reopens the bank](barrows-check.ts) to check the saved
quantities, the original knife and the retained spade. Inspect `result.json` for the per-cycle
records. The [Managed cycle tests](../dashboard-plan-runtime.test.ts) separately
exercise the plan manager, including an old receipt from a previous run.

## Local test history

The [simulation records](barrows-results.json) use the seed, personal
progress, chest and bank events from each local attempt. Each record
identifies a separate world. The tick counts measure controller time in that
world. `prayerDoses` counts successful drinks. The bank includes the 2,500
starting coins when coins appear among the drops. The six-bit kill mask is
63 when all six brothers are dead.

| Attempt | Seed | Observed outcome |
| --- | --- | --- |
| 1 | 245001 | Failed after a false combat stall against Ahrim and an unsafe bank checkpoint. |
| 2 | 245001 | Passed after two resupply trips. Combat now tracks damage and XP and waits for the combat flag to clear at the bank. |
| 3 | 746697441 | Passed twice on one character across Guthan and Verac tunnel assignments. The bank after reload included a Guthans warspear (4726). |
| 4 | 1327286101 | Passed with a missing spade. Repeated attempts in Falador led to switching the first pickup to Draynor. |
| 5 | 1543827896 | Drezel returned Wolfbane and reduced chest space to six slots. The character banked it and returned with all six credits and the puzzle intact. State updates then stopped for 84,763 ms. Failed before looting. |
| 6 | 2017016949 | Prepared nine full potions with 43 Prayer and 25 Magic. Lost state updates for 84,834 ms and stopped during the crypts. |
| 7 | 118505515 | Passed two cycles in isolation. Picked up a spade on one attempt, decanted potions, carried Wolfbane with seven reward slots free, verified both chests after reload. |
| 8 | 2017016949 | Passed in isolation at 43 Prayer and 25 Magic with three-dose starting stock. Used 30 doses and verified the five reward IDs after reload. |

Attempts 1–6 are development history. Attempts 7 and 8 used the current
eight-slot reserve, the one-click puzzle guard and the capped-level door
strategy. Both ran in isolation. Together these two tests banked three full
chests without a mid-trip restock. The two earlier simultaneous timeouts
are separate failures. A successful retry cannot establish their cause.

## Coverage

The [navigation tests](../tasks/barrows/tunnels.test.ts) cover all 64 door
layouts and the four sequence families in each of six answer orders.
The [combat tests](../tasks/barrows/combat.test.ts) cover all six protection
choices, missing personal credit, stall handling and changed lives.
[Preparation tests](../tasks/barrows/preparation.test.ts) exercise the
prerequisite and supply handoffs with simulated observations.
The successful worlds began with Priest in Peril complete and a melee kit.
They did not exercise training from below the thresholds, quest completion,
brewing from raw ingredients, a full bank, shared-world competition or
the live service. This is local lockstep evidence. The [activity qualification
rules](../../docs/agents/lockstep.md#choose-the-clock) require a separate
400 ms campaign before changing the catalog verification label.
