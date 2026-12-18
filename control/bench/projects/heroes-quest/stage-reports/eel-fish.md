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
