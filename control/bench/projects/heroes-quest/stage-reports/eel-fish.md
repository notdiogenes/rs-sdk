# Raw lava eel fishing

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
