# Ice lair

## Main route · post-MVP

The [clean 400 ms replay](../evidence/ice-lair-mvp.json) on [47828f8](https://github.com/notdiogenes/rs-sdk/commit/47828f8f3ad1a3ccc12c1363bd8f389f32add91b) passed all five ladder checks. At tick 221 the player reached (2866, 9954, 0) with protection active, 68 HP and 15 Prayer. After world restart the player reloaded there at J1 with 55 QP, 14 Prayer, eight meals and pickaxe 1265. Protection was off on reload. One verified replay, zero fresh passes. Next stage is [ice gloves](ice-gloves.md).

From the repository root with a packed engine, repeat the [same fixture](../evidence/ice-lair-mvp.json).

```sh
out=$(mktemp -d ../heroes-stage.XXXXXXXX)
python3 -B control/bench/script-project/main.py run control/bench/projects/heroes-quest/suite.json ice-lair "$out/check" --engine . --jobs 1 --seed 193 --fixture-seed 61623132357633
```

## Earlier runs

**Fresh gate 0/10.** Starting east of the rockslide at J1, confirm each ladder landing, then reach (2866,9954) on plane 0 with Protect from Melee active. Reload at that tile with the same journal, 55 quest points, a usable pickaxe, eight meals, a free slot, positive Prayer and more than 70% health. The [three diagnostic passes](../test-reports/README.md#ice-lair--campaign-seed-193) on [4991e13](https://github.com/notdiogenes/rs-sdk/commit/4991e132291a8cfba242a7b1976eed24afb1d2c1) earn zero fresh credit. [Stage definition](../suite.json) · [Verification](../ice_lair.py) · [Counting rule](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)

## [Clean traversal](../test-reports/clean.md#ice-lair)

The [Phoenix fixture](../ice_lair_cases.py) starts at (2840,3516) with a bronze pickaxe, eight lobsters, a lava eel and ID papers. The [server ladder script](../../../../../server/content/scripts/ladders+stairs/scripts/ladders.rs2#L87-L102) changes the player’s Z coordinate by 6,400. The [controller](../../../../tasks/quests/heroes-quest/ice-lair.ts) approaches from the east and checks the player’s landing before choosing the next ladder. The [verifier](../ice_lair.py#L122-L178) matches each option 1 dispatch to its approach and landing on the same life.

The first [clean attempt](../evidence/ice-lair-lair01.json) failed during startup. Bun could not load `rsmod-pathfinder` and the entry point exited 1. The [same fixture on the same revision](../evidence/ice-lair-lair02.json) then completed all five crossings.

Both [lair02](../evidence/ice-lair-lair02.json) and [lair03](../evidence/ice-lair-lair03.json) reached the cavern with all 11 items and exited the controller successfully. The logout helper was still observing combat when its 30-second process limit expired. Both logout processes exited 143 without a verified reload. The [helper](../../../script-project/logout.ts) waits for combat to end, and the [server](../../../../../server/content/scripts/login_logout/logout.rs2#L27-L31) locks logout for 16 ticks after combat.

For successful lair handoffs, the [updated bench](../world.py#L59-L78) requests a clean shutdown of the disposable world after the controller finishes. The engine runs the [logout trigger and save](../../../../../server/engine/src/engine/World.ts#L847-L931). The bench requires a fresh [CRC-checked checkpoint](../../../script-project/local_game.py#L28-L44), restarts the same engine revision without reapplying fault injection, and attaches a new client. Other checkpoints and expected refusals keep ordinary logout. [Regression tests](../test_world.py)

[lair04](../evidence/ice-lair-lair04.json) repeated the clean fixture and passed. The player reached the cavern on tick 250 with 9 Prayer. After the restart the player still held the complete kit at the same tile, with 70/70 HP, 8 Prayer, J1 and 55 quest points. The table shows each observed arrival on the clean and interrupted approaches.

| Ladder | Direction | Landing, plane 0 | [Clean tick](../evidence/ice-lair-lair04.json) | [Recovery tick](../evidence/ice-lair-lair06.json) |
| --- | --- | --- | ---: | ---: |
| 1759 at (2848,3513) | Down | (2849,9913) | 42 | 41 |
| 1755 at (2824,9907) | Up | (2825,3507) | 74 | 75 |
| 1759 at (2827,3510) | Down | (2828,9910) | 82 | 83 |
| 1755 at (2857,9917) | Up | (2858,3517) | 219 | 214 |
| 1759 at (2859,3519) | Down | (2860,9919) | 224 | 219 |

## [Resume from the final ladder](../test-reports/N01.md#ice-lair) · [Journal check](../test-reports/Q01.md#ice-lair)

A saved player at (2860,9919) has already descended into the Queen’s tunnel. The controller must walk to the cavern without repeating a crossing. [lair05](../evidence/ice-lair-lair05.json) recorded zero ladder actions and a protected arrival at tick 55. The restarted client showed J1, 55 quest points, 38 Prayer, 69/70 HP and the same 11 items at (2866,9954) on plane 0. Protect from Melee was inactive after reload. [Reload checks](../ice_lair.py#L450-L463)

## [Walk acknowledged without moving](../test-reports/N02.md#ice-lair)

The [movement fault](../lair-faults.ts) returned success for the first walk toward (2849,3513) while keeping the player at (2840,3516). The controller had to check the tile and repeat the approach before using the ladder. The [verifier](../ice_lair.py#L266-L285) compares the two destination coordinates, rejects intervening actions and checks the unchanged origin. The controller’s extra waypoint surface is covered by a [regression test](../test_ice_lair.py#L91-L119).

In [lair06](../evidence/ice-lair-lair06.json), the first walk was suppressed at tick 25. The player reached the correct approach, used the first ladder at tick 39, landed at tick 41 and reached the cavern at tick 247. Reload confirmed 70/70 HP, 8 Prayer, J1, 55 quest points and the complete kit. [N01 route proof](../test-reports/N01.md#ice-lair)

## Remaining coverage

The [standalone plan](../ice_lair_cases.py) also covers earlier landings and wrong tunnels, hidden and stale ladders, delayed or ineffective interactions, inventory pressure, tool recovery, prerequisite refusals, restart during a climb and death with or without replacements. Those cases remain pending in this set. The [rockslide pair](../suite.json) requires matching individual gates first. [Gate requirements](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)
