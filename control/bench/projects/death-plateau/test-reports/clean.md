# Death Plateau controls

## Completed preflight

Start a separate account carrying the original reward, with a closed journal and no interfaces. Require one completed marker and zero gameplay actions. [Adapter](../adapter.py) · [Guard checks](../../../dt_terminal.py)

Fresh 400 ms pass, fixture `clean`, seed `115087991273171`, 24125 ms including setup and reload. Initial, final and reload ticks were 3 → 16 → 3. Quest points were 1 → 1 → 1. The reload retained the handoff and closed interfaces. [Receipt](../evidence/completed/53265918895289/001-clean.json) · [Inputs](../evidence/completed/53265918895289/summary.json) · [Candidate](../evidence/completed/53265918895289/revision.json)

## Denulth turn-in

Scouting complete and equipment room unlocked. The test carries one map (3104) and one combination (3102) at (2896,3528,0). The two documents left the pack. One set of steel claws (3097) arrived and Attack experience rose by 75000 in the client snapshot. [Adapter](../adapter.py)

Targeted 400 ms replay with zero fresh passes, fixture `clean`, seed `58462488193316`, 47555 ms including setup and reload. Initial, final and reload ticks were 4 → 60 → 4. Quest points were 0 → 1 → 1. The reload retained the handoff and closed interfaces. [Receipt](../evidence/report/216/001-clean.json) · [Inputs](../evidence/report/216/summary.json) · [Candidate](../evidence/report/216/revision.json)

## Requalification after the exchange repair

Fresh 400 ms pass, fixture seed `128386555597599`, 31618 ms including setup and reload. The unchanged completed-journal check observed ticks 3 → 16 → 4, one quest point, no gameplay dispatch and an unchanged reward, bank and experience. [Receipt](../evidence/completed/248408580070003/002-clean.json) · [Current inputs](../evidence/completed/248408580070003/summary.json)

## Checkpoint controls

These targeted lockstep fixtures used campaign seed 228, case `clean`, fixture seed 212652075522765. [The observer](../boundary.mjs) exits at the first audit event after the requested stage. The [checker](../stages.py) verifies the carried documents, journal and reloaded position. The final report runs to normal completion. The order of inventory and journal changes is the effect under test. The separate [stone retry](A01.md) addresses timeout behavior.

| Cohort and inputs | Handoff ticks | Result and reload |
| --- | --- | --- |
| [Path](../evidence/path/228-clean/summary.json) | Scout 24 | [24717 ms](../evidence/path/228-clean/001-clean.json), two documents, no point, reload tick 7 |
| [Equipment](../evidence/equipment/228-clean/summary.json) | Door 136 | [31663 ms](../evidence/equipment/228-clean/001-clean.json), two documents, no point, reload tick 7 |
| [Path to equipment](../evidence/path--equipment/228-clean/summary.json) | Scout 24, door 305 | [58224 ms](../evidence/path--equipment/228-clean/001-clean.json), two documents, no point, reload tick 9 |
| [Equipment to report](../evidence/equipment--report/228-clean/summary.json) | Door 137, reward 197 | [36863 ms](../evidence/equipment--report/228-clean/001-clean.json), steel claws and one point, reload tick 6 |

## Fresh lockstep completed guard

The [campaign after the placement repair](../evidence/completed/236253420880634/summary.json) passed both cases. The [clean login](../evidence/completed/236253420880634/002-clean.json) used fixture seed 235549587006797 and took 19102 ms. Ticks 4 → 5 → 8 retained one point and one reward with no gameplay action. [Timing and scope](../stage-reports/completed.md)

## Earliest stocked entries

Each targeted lockstep case uses `stocked-start` with campaign seed 228 and fixture seed 212652075522765. The [entry checks](../chain.py) require actual journal changes and exact debits. These fixtures isolate the quest chain from acquiring the supplies. The [native report replay](#denulth-turn-in) checks routine dialogue timing. The [stone replay](A01.md) addresses the placement timer.

- [Equipment](../evidence/equipment/228-stocked-start/summary.json) started outside the castle with only the map, 3450 coins, Asgarnian ale and the premade special. The [receipt](../evidence/equipment/228-stocked-start/001-stocked-start.json) shows Eohric, Harold, Eohric again and Harold through journal stages 1–7. One bet of 101 produced an IOU with no net change to the purse. After the puzzle at tick 538 only the two documents and 3450 coins remained. Passed in 140491 ms, reload tick 5. The [saved variables](../evidence/equipment/228-stocked-start/quest-state.json) show a zero starting purse for Harold. This is a historical diagnostic only.
- [Supplies checker before correction](../evidence/supplies/228-start-before/summary.json) failed after 52084 ms with no verified reload. The [controller trace](../evidence/supplies/228-start-before/controller.jsonl) recorded `not-started` at preflight, `in-progress` on the first journal read, then the complete kit at tick 61. The [failed checker](../evidence/supplies/228-start-before/001-stocked-start.json) expected a journal read before acceptance. [Preflight](../../../../tasks/quests/toolkit-quest.ts) skips that read on unopened journals.
- [Path](../evidence/path/228-stocked-start/summary.json) began after acceptance at Denulth, with the full kit and no path milestone or documents. [The receipt](../evidence/path/228-stocked-start/001-stocked-start.json) records Saba, Tenzing, Dunstan, Denulth, the smith again and Tenzing. The spiked boots appeared at tick 480. By tick 695 the trade had consumed the food and boots, leaving one map, both drinks and 3450 coins. Passed in 200792 ms, reload tick 5.
- [Supplies with corrected preflight](../evidence/supplies/228-stocked-start/summary.json) observed Denulth, an unopened journal changing to in progress and all 24 stocked inventory slots intact at tick 61. The [scoped replay](../evidence/supplies/228-stocked-start/001-stocked-start.json) passed in 62692 ms, reload tick 5. The [scope](../evidence/supplies/228-stocked-start/dependencies.json) records the controller and the active helpers.

## Correcting the staged wager

The [accepted save](../evidence/supplies/228-stocked-start/quest-state.json) retained 10/0/51200 across equipment, map and flag variables. The [standalone route](../evidence/path/228-stocked-start/quest-state.json) started 10/0/0 and ended 10/8/0. The [standalone guard fixture](../evidence/equipment/228-stocked-start/quest-state.json) inherited that missing purse. Its zero payout is inadequate for the normal wager. Both earlier results are retained as diagnostics.

[The corrected seed test](../../../test_death_plateau_chain.py) compares actual acceptance tile, inventory, gear, bank and saved variables with the early path entry. [The checker](../chain.py) now requires the full 100-coin payout, one IOU and the settled flag state. It validates the save checksum through the [inventory reader](../../falador-steel-cannonballs/support.py), then decodes the three permanent variables using [the save format](../../../../../server/engine/src/engine/entity/PlayerLoading.ts) and [variable integer encoding](../../../../../server/engine/src/io/Packet.ts). [Wager and interrupted-roll cases](../stage-reports/applicability.md#wager-applicability)

## Stocked route to equipment with the corrected purse

The [paired lockstep replay](../evidence/path--equipment/228-stocked-start/summary.json) used campaign seed 228 and fixture `stocked-start`, seed 212652075522765, on [ebe6280a](../evidence/path--equipment/228-stocked-start/revision.json). The [scope](../evidence/path--equipment/228-stocked-start/dependencies.json) includes both stages. Elapsed time was 261852 ms. This targeted case earned zero fresh passes.

The [receipt](../evidence/path--equipment/228-stocked-start/001-stocked-start.json) starts at (2895,3528,0) with varps 314/315/316 at 10/0/51200. Dunstan produced one pair of spiked boots at tick 480. Tenzing's trade consumed the boots and both foods. Scouting at 694 left the map, both drinks and 3450 coins. In the same invocation Eohric, Harold, both drinks, a stake of 101, 100 coins received and one IOU preceded the combination. The controller placed the five stones at ticks 1303, 1321, 1336, 1357 and 1376. Door confirmation came at 1382. The final snapshot at 1383 and reload at 4 retained one map, one combination, 3550 coins, zero points and (2896,3564,0), with an empty bank. Saved fields were 70/8/50332055. [Ordered events](../evidence/path--equipment/228-stocked-start/ordered-events.json)

The [ordered trace](../evidence/path--equipment/228-stocked-start/ordered-events.json) also shows an unnecessary return to Tenzing's east door. Interaction at 206 reached the outside by 212, followed by another approach to (2822,3555) and interactions at 215 and 218. The route continued at 222. Include this sequence in [N02](../stage-reports/applicability.md#path) checks before changing [the shared crossing](../../../../tasks/quests/burthorpe-quest.ts). The [map recovery replay](I02.md#missing-map) separately observed this behavior.

The updated case checks a deterministic purse, exchange and save. Suppressing the roll or interrupting the wager is a separate [test of the dice queue](../stage-reports/applicability.md#wager-applicability). No additional full native run was used for this pair.

## Fresh lockstep completed login on 7b2c4141

The [unfiltered campaign](../evidence/completed/93650067511970/summary.json) used seed 93650067511970. Fixture [`clean`](../evidence/completed/93650067511970/002-clean.json) used seed 210957635049506 and passed in 24429 ms. At entry, exit and reload the client ticks were 4 → 6 → 5. The journal stayed complete with 1 quest point. The controller exited with zero gameplay actions. Position, inventory, equipment, experience and bank stock were unchanged through reload. [Run times](../evidence/completed/93650067511970/timing.json) · [Clock decision](../stage-reports/completed.md#fresh-lockstep-guard)

## North door

The [seed 228 control](../navigation/evidence/228-clean/summary.json) completed the closed north door, stile, map and scout route in 39126 ms including setup and reload. [Native observations](../navigation/evidence/228-clean/001-clean.json) recorded the accepted door interaction at tick 11, landing 14, an extra recross into the hut at 20 and re-exit 23, stile 33 and scout 80. The SDK observed the handoff at tick 89 and reload at tick 6. The [accepted miss](N02.md) independently reproduced the extra movement. Both targeted diagnostics earned zero fresh campaign passes.

## Corrected north door

The [corrected control](../navigation/evidence/228-final-clean/001-clean.json) recorded the native door at 10, north landing at 13, stile at 22 and scouting at 69. SDK interactions were limited to one door at tick 9 and one stile at 17. The handoff at 78 and reload at 4 showed the same position, inventory and zero points. The [targeted campaign](../navigation/evidence/228-final-clean/summary.json) used seed 228 with zero fresh campaign passes. See [N02](N02.md#diagnosis-and-replays) for the missed-action replay.
