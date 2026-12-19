# Falador supply evidence

Branch revision [4d10e78](https://github.com/notdiogenes/rs-sdk/commit/4d10e78c6b1835c273a09eab07c905deb0ce945a). These screens and individual game actions establish candidate routes and item effects. No normal controller handoff or I02 pass is inferred from them.

## Navigation screen

Use the bank tile (3012, 3355, 0) with no teleport or special transport. Record exact pickup coordinates for ground items. For mining and trade, use adjacent walkable tiles. Reproduce [the screen](source-screen.json) from the repository root with Bun 1.3.14 and Python 3.

```sh
python3 control/bench/script-project/main.py screen-sources control/bench/projects/falador-steel-cannonballs/source-queries.json
```

| Item | Source and requirements | Offline screen |
| --- | --- | --- |
| Iron ore 440 × 1 | Mining 15 and usable pickaxe, stand (2904, 3355) beside rock 2093 at (2904, 3354) | Route found |
| Coal 453 × 2 | Mining 30 and usable pickaxe, stand (2910, 3363) beside rock 2097 at (2909, 3363) | Route found |
| Bronze pickaxe 1265 × 1 | Lumbridge Castle landing (3229, 3223, 2) | Route found via two ladders |
| Bronze pickaxe 1265 × 1 | Surface candidates (3009, 3342), (2963, 3216), (3081, 3429) | All three exact pickup tiles blocked. A nearby approach would not establish pickup. |
| Bronze pickaxe 1265 × 1 | Second castle spawn (3229, 3215, 2) and six additional non-surface-region candidates | Approach not reached for the castle spawn. No current graph route for six others. |
| Bronze pickaxe 1265 × 1 | Bob's shop (3232, 3202), requires coins and stock | Route found. Shared resolver reserves 12 coins before shopping. |
| Bronze pickaxe 1265 × 1 | Dwarf drop near (2999, 3449), 13 rolls in 128, shared combat prerequisites apply | Route found. Still needs both a controlled miss and a kill with pickup. |
| Ammo mould 4 × 1 | Nulodion near (3012, 3453), quest journal 7356 complete, shop stock and live coin price | Route found |
| Ammo mould 4 × 1 | Same approach, Nulodion's notes 3 × 1 at Dwarf Cannon delivery stage 10 | Route found. Without notes, the first conversation replaces the notes. |
| Steel 2353 × 1 | Falador furnace 2781 from (2974, 3368), Smithing 30, one iron and two coal | Route found |

[Mine map](../../../../server/content/maps/m45_52.jm2) · [Skill requirements](../../../mining-routes.ts) · [Castle map](../../../../server/content/maps/m50_50.jm2) · [Exact pickup rule](../../../../server/webclient/src/bot/reach.ts) · [Bob stock](../../../../server/content/scripts/areas/area_lumbridge/configs/lumbridge.inv) · [Dwarf loot](../../../../server/content/scripts/drop%20tables/scripts/dwarf.rs2) · [Nulodion dialogue](../../../../server/content/scripts/quests/quest_mcannon/scripts/npcs/nulodion.rs2) · [Mould stock](../../../../server/content/scripts/areas/area_falador/configs/dwarven_workshop.inv) · [Shared resolver](../../../tasks/supply-requirements.ts)

## Isolated game actions

See [the sanitized observations](source-observations.json) for the exact seeds, starting and final item counts, ticks, planes, and SHA-256 hashes of the saved checkpoints. Each action starts in a new disposable members world on the packed local engine. Logout persists the result, then a new Lite session reads it back without repeating the action.

| Probe | Observed effect | Reload |
| --- | --- | --- |
| Lumbridge Castle | Pickaxe 1265 dispatched at tick 29. Empty inventory became one pickaxe by tick 33 on level 2. | One pickaxe |
| Nulodion shop | Completion varp 0 set to 11. Paid one of 20 coins and gained one ammo mould by tick 18. | 19 coins and one mould |
| Falador west, first attempt | Client state stopped advancing during iron mining. The SDK's wait for ticks expired before a verified ore gain. | No credit |
| Falador west, fresh replay | Mining 30 and one bronze pickaxe. Gathered one iron and two coal by tick 79, retaining the pickaxe. | One pickaxe, one iron, two coal |

The mining replay used the shared ore helper for iron with nearby coal, followed by coal. The shop probe called the shared shop helper with the Nulodion NPC and item 4. The pickup probe scanned for item 1265 on the exact castle landing and used the SDK pickup action. The account started at the source in each case. The journey from the bank, post-death replacement, quest dialogue and controller restart still need their own evidence.

## Replacement and return routes

Reproduce the [additional screen](supply-screen.json) with the same offline graph command and [supply-queries.json](supply-queries.json) as input. It found 15 of 19 directed legs. The [shared coin resolver](../../../tasks/coin-supply.ts) tries eligible pickpocket targets before local and mapped piles. The [citizen table](../../../../server/content/scripts/skill_thieving/configs/pickpocking/pickpocket.dbrow) grants three coins per success at Thieving 1. The unfunded load fixture requires the earned coins, repeat trade, receipt for one mould and saved change.

| Directed legs | Offline finding |
| --- | --- |
| Bank → citizen → Nulodion | Both legs found via (3017, 3238), (3237, 3398) and (3278, 3187). The exact tile (3217, 3226) was blocked on both queries. |
| Bank → Varrock coin piles → Nulodion | Neither outbound approach reached the exact pile. Both return paths were found. |
| Bank → Nulodion → bank | Both directions found. The [delivery journal](../../../../server/content/scripts/quests/quest_mcannon/scripts/mcannon_journal.rs2) and [lost item dialogue](../../../../server/content/scripts/quests/quest_mcannon/scripts/npcs/nulodion.rs2) govern the notes and mould. |
| Castle → mine, castle → Bob, Bob → mine | All three legs found. Both descents use ladders 1746 and 1748. |
| Iron → bank, coal → bank | Both return legs found. |

The screen tests individual approach tiles. A complete supply run also needs the controller's bank choice, live target, transaction and saved handoff. The [dwarf fixture](dwarf-engine.ts) exhausts only Bob’s bronze pickaxe row on a disposable world. After the rival claims the castle spawn and the controller observes no shop stock, the test selects native rolls 120 and 0 on two credited kills. The [drop table](../../../../server/content/scripts/drop%20tables/scripts/dwarf.rs2) awards a pickaxe only on the latter. The [receipt checks](contention.py) require the controller to take the exact drop from the successful kill tile, mine and save the kit.

| Shared helper | Use | Checks |
| --- | --- | --- |
| [Ranked supply requirements](../../../tasks/supply-requirements.ts) | Extended with inventory and equipment eligibility, castle pickup and Smithing shortages. Mining levels 1, 1, 6, 21, 31 and 41 allow bronze 1265, iron 1267, steel 1269, mithril 1273, adamant 1271 and rune 1275 respectively. | [Smithing](../../../tasks/falador-supplies.test.ts), [general resolver](../../../tasks/supply-requirements.test.ts) |
| [Coin sources](../../../tasks/coin-supply.ts) | Reused the bank, pickpocket and ground-item resolver. Bob's funding threshold is twelve coins. Nulodion’s shop probe spent one. | [Coin and access cases](../../../tasks/quests/quest-coins.test.ts) |
| [Shop purchases](../../../tasks/shop-supply.ts) | Reused price and stock checks, funding and transaction receipts. | [Shop tests](../../../tasks/shop-supply.test.ts) |
| [Quest actions](../../../tasks/quests/shared.ts) | Reused journal reading, bank loadout, guarded dialogue and NPC loot. | [Replacement checks](dialogue.py), [guarded client tests](../../../../server/webclient/src/bot/ClientInteraction.test.ts) |
