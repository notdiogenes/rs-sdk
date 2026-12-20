# Clean level checks

On 2026-12-20 the [planned worker](../../../../tasks/train-skill.ts) ran in a separate local world for each fixture, using 100 ms ticks. Each started at 99 Attack, Strength, Defence and Hitpoints with 99 HP. The target was one base level above the starting level. The worker exited in the original life and the saved levels below were read after reload.

| Fixture and report | Target | Reloaded state | Action and inventory |
| --- | ---: | --- | --- |
| [Herblore](../stage-reports/herblore.md) | 4 | Level 3 → 8, XP 167 → 792 | Mix an attack potion. The saved inventory contained item 121. |
| [Firemaking](../stage-reports/firemaking.md) | 2 | Level 1 → 10, XP 0 → 1000 | Light one log. The tinderbox and two logs remained. |
| [Prayer](../stage-reports/prayer.md) | 2 | Level 1 → 5, XP 0 → 375 | Withdraw and bury a big bone. One remained in inventory. |
| [Magic](../stage-reports/magic.md) | 2 | Level 1 → 2, XP 0 → 137 | Cast Wind Strike on a chicken. The saved inventory had 19 runes of each type. |
| [Slayer](../stage-reports/slayer.md) | 2 | Level 1 → 7, XP 0 → 660 | Use the existing assignment controller to reach the level goal before the assignment ends. The gem remained in the saved inventory. |

The [observations](../evidence/level-checks.json) retain the level, XP and inventory snapshots for the [implementation](https://github.com/notdiogenes/rs-sdk/commit/6bdd864aa9e7c84773c32a0222ee932571e2dcd3). See the [fixture seeds](../adapter.py) and [replay](../README.md#replay). The initial Magic targeting failure and interrupted reload are recorded in [the Magic report](../stage-reports/magic.md). These runs do not qualify fallback scenarios or adjacent pairs.
