# Raw lava eel fishing

## Issue #201 source replays

Campaign `2014518` ran targeted replays at 400 ms with Bun 1.3.14 and Python 3.12.16. The unchanged candidate was [`bf8a341`](https://github.com/notdiogenes/rs-sdk/commit/bf8a34198dfeca707396c990854bd961883d1204). The replays earn zero fresh qualification passes.

| Fixture | Seed | Observed result |
| --- | --- | --- |
| Taverley Bait | `233504674792435` | The confirmed Bait cast on NPC 800 was sent at tick 86, one eel gained at 90, cooking handoff at 94. Reload at (2889, 9767, 0) with one eel, the oily rod, zero bait, J1 and 55 QP. [Receipt](../evidence/eel-fish-201-2014518-taverley.json) |
| Lava Maze replacement | `52361924838608` | Catches at ticks 171 and 340 on life one, with loss of the first eel between them. The controller returned west of the web, walked to (3015, 3825, 0), observed ticks 427–443 free of combat, and reloaded there with one eel, the knife, oily rod, zero bait, J1 and 55 QP. [Receipt](../evidence/eel-fish-201-2014518-lava-maze.json) |
| Held eel | `65750521246165` | Cooking handoff at tick 55 with one eel and zero bait spent. Repeated identical journal confirmations caused a verifier assertion before reload. [Receipt](../evidence/eel-fish-201-2014518-held-before-fix.json) |
| Banked eel | `152867953864432` | First withdrawal had no effect. Second withdrawal at tick 355 supplied the eel, followed by the cooking handoff at 361. Repeated identical journal confirmations caused a verifier assertion before reload. [Receipt](../evidence/eel-fish-201-2014518-bank-before-fix.json) |

The verifier now uses the position of the final journal record in the trace. The regression uses two identical complete journal records and also checks that the final click requires a matching confirmation. [Verifier](../heroes_eel_finish.py) · [Test](../test_eel_finish.py)

### Replays after the verifier correction

The same campaign seed ran on local candidate `fd247bb`, with the verifier files published in [`3ebedbf`](https://github.com/notdiogenes/rs-sdk/commit/3ebedbf31dbd01d7da48b5be00943e3f7bd68e4d). Each exact replay earns zero fresh qualification passes.

| Fixture | Seed | Observed result |
| --- | --- | --- |
| Held eel | `65750521246165` | Handoff at tick 43 and reload at (2889, 9767, 0) with one eel, one bait and the oily rod. [Receipt](../evidence/eel-fish-201-2014518-held.json) |
| Banked eel | `152867953864432` | Withdrawal retry at tick 374, gain at 376 and handoff at 382. Reload at (2807, 3441, 0) with one eel, one bait and the oily rod. [Receipt](../evidence/eel-fish-201-2014518-bank.json) |
| Held knife | `75741226199830` | Interrupted web cut retried at tick 28, catch at 157, returned at 207, verified 16 quiet ticks before handoff at 249. Reload at (3015, 3825, 0) with the knife, oily rod and one eel. [Receipt](../evidence/eel-fish-201-2014518-held-knife.json) |
| Taverley replacement | `261436706626960` | First catch at tick 51, observed loss, and same-life replacement at 439. At tick 443 the cooking handoff still showed an open dialog, and the verifier stopped before reload. [Receipt](../evidence/eel-fish-201-2014518-refish-first.json) |

### Underground Bait interaction probes

Two disposable Revision 289 worlds at 400 ms used the Eel Fish stats and one bait. Each started on a walkable diagonal. The normal Bait interaction consumed the bait and granted one eel without moving or changing life, even though the client scan marked both targets unreachable. Access from the dungeon entrance, return, and controller handoff are pending. [Probe observations](../evidence/eel-fish-201-underground-bait-probe.json) · [Source review](../eel-sources.md#location-2630)

### Final bait, combat save and action recovery

The controller now waits for a fresh frame after clearing a late dialog between journal confirmation and the cooking handoff. With an empty bait stack in the full-pack case, the reload retained the raw eel, oily rod, J1 and 55 QP. The replacement run closed dialogs while keeping the second catch, then remained in combat through the original logout wait. [Last-bait receipt](../evidence/eel-fish-201-2014518-last-bait.json) · [Replacement and logout receipt](../evidence/eel-fish-201-2014518-refish-logout-failed.json)

The bench uses the isolated world's native shutdown and save when an underground fishing handoff is in combat. The movement retry used that path. The cast retry used the ordinary logout path. Both reloaded at (2889, 9767, 0) on J1 with 55 QP, the oily rod and one eel. [Bench save path](../heroes_eel_finish.py)

| Fixture | Seed | Observed result |
| --- | --- | --- |
| Last bait, full pack | `264766415008403` | Handoff at tick 133. Reload held one eel and zero bait. [Receipt](../evidence/eel-fish-201-2014518-last-bait.json) |
| Stationary approach retry | `195979036142276` | Stationary at 42, reached the fishing tile at 76, and handed off to cooking at 95. Native world save and reload passed. [Receipt](../evidence/eel-fish-201-2014518-walk.json) |
| Zero-effect cast retry | `136307127367982` | Retry at tick 43 with the bait still available, one catch and handoff at 54. Reload retained the eel. [Receipt](../evidence/eel-fish-201-2014518-zero.json) |
| Taverley replacement and combat save | `261436706626960` | First catch and forced loss at tick 56, replacement at 438 on the same life, handoff at 443. Native save and reload retained one eel, the rod and zero bait at (2889, 9767, 0), J1 and 55 QP. [Receipt](../evidence/eel-fish-201-2014518-refish.json) |

### Seeded rehearsal 20120345

The source policy selects six behaviors for the current controller and keeps the optional underground source and upstream knife candidates in the archived inventory. Four disposable worlds exercised the 20-case plan at 400 ms on local candidate `0dc59b0`. The runner treats a supplied `--seed` as a replay. The rehearsal records saved fixture outcomes and earns zero fresh qualification passes. [Source policy](../suite.sources.json) · [Rehearsal checkpoint](../evidence/eel-fish-201-20120345-checkpoint-1.json)

The rehearsal stopped after eight saved cases and one failure. The held-eel handoff appeared idle at tick 47, then combat prevented ordinary logout. The bench now uses native world saves for underground fishing handoffs. Seed `50893365016438` passed through native shutdown and reload at (2889, 9767, 0) with one eel, one bait, and the oily rod. [Interrupted rehearsal](../evidence/eel-fish-201-20120345-rehearsal-stop.json) · [Passing replay](../evidence/eel-fish-201-20120345-held-native-save.json)

### Fresh Eel Fish and Eel Gate campaigns

Both campaigns started from local candidate `4ea4df4` with pinned server tree `4e74c8fd`, at 400 ms. The runner generated Eel Fish seed `174054814828613` for 20 cases and Eel Gate seed `61108854122678` for 17 cases. Gate → Fish requires both current parent receipts. [Eel Fish source policy](../suite.sources.json) · [Eel Gate report](eel-gate.md)

The full-pack case, seed `247442790230682`, verified that the controller responded to a full pack by exiting through the gate, prison door and ladder before returning to fish. Its saved pack held 28 occupied slots, one raw eel and one bait with the oily rod, J1 and 55 quest points at `(2889,9767,0)`. [Full-pack receipt](../evidence/eel-fish-201-174054814828613-full-stack.json)

#### Observed food recovery after empty-bank deaths

Both fixtures forced native death during the NPC 800 Bait attempt at the fishing tile. Each resumed on life two in the same controller invocation, acquired a bronze pickaxe, met its funding target and bought cake. These observations establish the recovery units up to the first food purchase. The cooking handoff and saved reload remain the qualification boundary. [Native stock and death observations](../evidence/eel-fish-201-174054814828613-empty-bank-food-observations.json)

| Fixture seed | Native loss and initial recovery | First food purchase |
| --- | --- | --- |
| `169989546371293` · total loss | Zero HP at engine tick 73, empty respawn at 80, pickaxe at 628, 441 coins at 2842. | Cake at engine tick 3109. |
| `234769929981556` · partial loss | Zero HP at engine tick 53, three retained lobsters at respawn 60, pickaxe at 618, 276 coins at 1899. | Cake at engine tick 2268. |

#### Two-bait qualification failure and replay

Seed `85897129977778` reached the cooking handoff with one raw eel and one remaining bait. The native inventory recorded a second catch after handoff, at engine tick 113, and the checkpoint reloaded with two eels and zero bait. The qualification case failed its reload assertion. [Failure receipt and native balances](../evidence/eel-fish-201-174054814828613-bait-stack-failed.json)

The controller now stops Bait with a walk command to the current tile and checks the inventory on an advancing frame. The exact fixture replay on local candidate `37e8187` reloaded with one raw eel, one bait, the oily rod, J1 and 55 QP. The replay earns zero fresh qualification passes. [Controller](../../../../tasks/quests/heroes-quest/eel-fish.ts) · [Passing replay](../evidence/eel-fish-201-174054814828613-bait-stack-cancel.json)

#### Catherby dock approach after the empty-bank rebuild

The total empty-bank case acquired Ice Gloves before its first dock approach stopped at `(2828,3438,0)`. The Entrana route now uses the observed passage at `(2833,3435,0)` from that part of Catherby. A targeted probe on local candidate `e01e045` started at the stalled tile with the Entrana kit, used the normal monk, voyage and plank interactions, and reloaded on Entrana at `(2834,3335,0)` with the same kit, J1 and 55 quest points. This probe earns zero fresh qualification passes. [Failure receipt](../evidence/eel-fish-201-174054814828613-catherby-stall.json) · [Route](../../../../tasks/quests/heroes-quest/entrana.ts) · [Native probe](../evidence/entrana-201-catherby-passage.json)

The offline graph also found paths from the original Catherby bank tile to the waypoint and from the waypoint to Port Sarim. It returned a path for the direct walk that stalled live. [Offline route screen](../evidence/entrana-201-catherby-route-screen.json)

## Lava Maze recovery and checkpoint logout

**[Maze1 failed](../evidence/eel-fish-maze1.json#L1-L5).** The controller returned with one raw eel and handed off to cooking. Checkpoint logout timed out during combat. The [receipt](../evidence/eel-fish-maze1.json#L370-L373) has no reloaded frame. This diagnostic earned zero fresh passes and leaves the [I02 source](../test-reports/I02.md) unverified on reload.

[Campaign 193](../evidence/eel-fish-maze1.json#L1) ran on [cea7495d](https://github.com/notdiogenes/rs-sdk/commit/cea7495d8c9d946b9b40d667688979291b66f3cf) with Bun 1.3.14 and 400 ms ticks. [Fixture 195666435318308](../evidence/eel-fish-maze1.json#L6-L10), `eel-2148-lava-maze`, tested whether the controller could replace an eel lost before journal confirmation. The [starting stock](../evidence/eel-fish-maze1.json#L49-L60) at (3029,3852,0) included an oily rod, two bait, a knife, a Fire feather, eight lobsters and an equipped Dragonfire shield. The bank was empty, the journal was J1 and the player had 55 points.

### Fishing and replacement

The [maze check](https://github.com/notdiogenes/rs-sdk/blob/cea7495d8c9d946b9b40d667688979291b66f3cf/control/bench/projects/heroes-quest/heroes_eel_finish.py#L100-L139) required a scouting round trip through the web and a second trip for each catch. The [loss probe](https://github.com/notdiogenes/rs-sdk/blob/cea7495d8c9d946b9b40d667688979291b66f3cf/control/bench/projects/heroes-quest/eel-finish-faults.ts#L90-L103) dropped the first eel and checked the ground item.

| Client ticks | Observation |
| --- | --- |
| [33–110](../evidence/eel-fish-maze1.json#L97-L101) | Two cut attempts preceded entry at tick 43. The player crossed back at 108 and entered again at 110. |
| [139–146](../evidence/eel-fish-maze1.json#L509-L512) | Bait at location 2630, (3070,3839), produced one raw lava eel, item 2148. [Bait decreased from two to one](../evidence/eel-fish-maze1.json#L97-L98). |
| [179–185](../evidence/eel-fish-maze1.json#L541-L547) | Back west of the web, the probe removed the eel. [The ground item](../evidence/eel-fish-maze1.json#L146-L179) appeared at (3029,3852). The controller detected the loss and restarted fishing. |
| [191–342](../evidence/eel-fish-maze1.json#L102-L106) | The second scouting trip ended at 250. The controller re-entered at 252, cast at 306, caught the replacement at 309, spent the final bait and returned at 342. |
| [344](../evidence/eel-fish-maze1.json#L695-L696) | The controller selected `eel-cook` with one raw eel, the same rod, 55 points and 70 HP. Combat was active. |

[Independent engine snapshots](../evidence/eel-fish-maze1.json#L61-L97) show one eel at engine tick 159, none at 194 and one at 322. The first catch and the replacement occurred on the same life.

### Missing saved checkpoint

[Controller exit 0 and logout exit 143](../evidence/eel-fish-maze1.json#L370-L373) are separate results. The [logout trace](../evidence/eel-fish-maze1.json#L696-L720) shows combat at ticks 349 and 399, hits against NPC 179 and a SIGTERM at 419 with combat still active. It records no logout click.

The [logout helper](https://github.com/notdiogenes/rs-sdk/blob/cea7495d8c9d946b9b40d667688979291b66f3cf/control/bench/script-project/logout.ts#L6-L17) waits for combat to end and any recorded last damage to be at least 16 ticks old before clicking. The [runner](https://github.com/notdiogenes/rs-sdk/blob/cea7495d8c9d946b9b40d667688979291b66f3cf/control/bench/script-project/local_game.py#L213-L222) waited 30 seconds for logout. A replay still needs a successful logout, a newly written checkpoint and a reload confirming J1, unchanged quest points and the recovered eel.
