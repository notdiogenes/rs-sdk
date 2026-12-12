# Grip

## Interrupted clean attempts

Both attempts used [campaign 193](../evidence/diagnostics/grip1.json) and the [same clean seed 280468518914361](../evidence/diagnostics/grip2.json) on [dcf0a65](https://github.com/notdiogenes/rs-sdk/commit/dcf0a65d6321bfe019f678d99469b027dd5c7935). Phoenix started at the window at (2780, 3198, 0) with J4 and Black Arm at the cupboard at (2775, 3197, 0) with J11. The [first](../evidence/diagnostics/grip1.json) and [second](../evidence/diagnostics/grip2.json) summaries include SHA-256 digests of the original logs. Both were stopped manually, with no receipt, no verified reload and **zero fresh passes**. [Counting rules](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)

In the [first attempt](../evidence/diagnostics/grip1.json) and the [repeat](../evidence/diagnostics/grip2.json), Black Arm opened cupboard 2635 at tick 19 and chose the quick look at 23. A second request targeted cupboard 2636 at 31. The lure at 33 named 2636, with no intervening choice. The [tested verifier](https://github.com/notdiogenes/rs-sdk/blob/dcf0a65d6321bfe019f678d99469b027dd5c7935/control/bench/projects/heroes-quest/heroes_grip.py#L62-L73) required exactly one lure and a choice between its final matching request and the lure. Later dialogue could no longer satisfy that ordering.

| Source | Black Arm cupboard requests | Recorded lures | Phoenix casts | Air and mind runes left, each | Phoenix hit credits | Keyrings received |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [First attempt](../evidence/diagnostics/grip1.json) | 37 | 1 | 1 | 54 | 0 | 0 |
| [Second attempt](../evidence/diagnostics/grip2.json) | 7 | 6 | 20 | 35 | 0 | 0 |

On the [second attempt](../evidence/diagnostics/grip2.json), the Phoenix observer saw Grip index 4547 with 21 HP at (2776, 3198) on tick 66, 21 HP at (2775, 3197) on tick 68 and 19 HP at (2774, 3197) on tick 72. He had 6 HP at the last sample on tick 284. The client recorded 13 combat XP events and no credited hit or defeat. The [tested window check](https://github.com/notdiogenes/rs-sdk/blob/dcf0a65d6321bfe019f678d99469b027dd5c7935/control/bench/projects/heroes-quest/heroes_grip.py#L52-L53) accepted only row 3198.

## Replay checks

[Black Arm](../../../../tasks/quests/heroes-quest/black-arm-loot.ts) now waits up to 12 ticks after dialogue ends for Grip to arrive. The [verifier](../heroes_grip.py) checks each lure against a new request and choice for the same NPC on the same life. The [paired launcher](../heroes_partner.py) enables server combat audit messages.

[Phoenix](../../../../tasks/quests/heroes-quest/phoenix-grip.ts) must start on the original four target tiles. After rune expenditure, the [range check](../../../../tasks/quests/heroes-quest/grip-window.ts) permits follow-up casts on the same target across 12 tiles. The [map check](../check-grip-window.ts) rebuilds location collision from [m43_49](../../../../../server/content/maps/m43_49.jm2) and compares all 64 candidate tiles with the engine’s walkability and line-of-sight results from (2780, 3198, 0). The replay requires [defeat, Black Arm pickup and reload checks](../heroes_grip.py).

## Same-seed replay after the fix

[Grip3](../evidence/grip-grip3.json#L7) passed on [c30b2c4](https://github.com/notdiogenes/rs-sdk/commit/c30b2c49a2783842b1a965090f5ee5e331ea9085) with campaign 193 and fixture 280468518914361. Black Arm [lured index 4547 to (2777,3198)](../evidence/grip-grip3.json#L75). Phoenix [spent 30 rune pairs, landed the last hit at tick 227 and confirmed defeat at 229](../evidence/grip-grip3.json#L139) at (2774,3197). Black Arm [picked up keyring 1588 there](../evidence/grip-grip3.json#L1286).

[Both saves reloaded](../evidence/grip-grip3.json#L2616) with 55 points. Phoenix had J5, the miscellaneous key and 25 each of air and mind runes. Black Arm had J11 and one keyring. This [clean diagnostic](../test-reports/clean.md) contributes zero fresh passes.
