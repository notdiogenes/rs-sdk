# Empty containers for cake ingredients

The [item pack](../../../../server/content/pack/obj.pack) identifies an empty bucket as 1925 and an empty pot as 1931. The [cake planner](../../../tasks/food-cake.ts) first checks for prepared cake, ingredients and carried containers, then for available bank items. The [shared helper](../../../tasks/food-vessels.ts) uses the [ordered register](../../../tasks/food-vessels.json) and the [supply resolver](../../../tasks/supply-sources.ts) for an outstanding shortage. Local entries require the matching plane within 15 tiles. The [unit tests](../../../tasks/food-cake.test.ts) exercise the recipes, source isolation, failures and retry logic with simulated actions. No gameplay passes are reported here.

## Fixed supplies

The [local probe](meal-probe.ts) filters the exact item and coordinates. Bucket tests hide the first real candidate for one scan. The [verifier](meal_cases.py) requires the later release, pickup dispatch, inventory gain and matching plane. The Chefs’ Guild pot uses a worn chef’s hat. The farmhouse bucket uses the approach at (3225, 3293). [Helper](../../../tasks/food-vessels.ts) and [map register](../../../tasks/food-vessels.json)

| Map object records | Item | Plane | Coordinates |
| --- | --- | --- | --- |
| [m34_50](../../../../server/content/maps/m34_50.jm2) | 1931 | 0 | (2199, 3257) |
| [m36_153](../../../../server/content/maps/m36_153.jm2) | 1925 | 0 | (2309, 9801) |
| [m37_48](../../../../server/content/maps/m37_48.jm2) | 1925 | 0 | (2371, 3127), (2371, 3128), (2428, 3079), (2428, 3080) |
| [m40_50](../../../../server/content/maps/m40_50.jm2) | 1925 | 0 | (2616, 3255) |
| [m41_154](../../../../server/content/maps/m41_154.jm2) | 1925 | 0 | (2633, 9908) |
| [m43_53](../../../../server/content/maps/m43_53.jm2) | 1925 | 0 | (2766, 3441) |
| [m44_56](../../../../server/content/maps/m44_56.jm2) | 1925 | 0 | (2858, 3586), (2864, 3585) |
| [m46_54](../../../../server/content/maps/m46_54.jm2) | 1925 | 0 | (2958, 3510) |
| [m47_51](../../../../server/content/maps/m47_51.jm2) | 1925 | 0 | (3020, 3291), (3026, 3289) |
| [m48_52](../../../../server/content/maps/m48_52.jm2) | 1925 | 0 | (3121, 3359) |
| [m48_53](../../../../server/content/maps/m48_53.jm2) | 1931 | 0 | (3074, 3431) |
| [m49_149](../../../../server/content/maps/m49_149.jm2) | 1925 | 0 | (3165, 9581) |
| [m49_50](../../../../server/content/maps/m49_50.jm2) | 1931 | 0 | (3148, 3211) |
| [m49_53](../../../../server/content/maps/m49_53.jm2) | 1931 | 2 | (3144, 3449) |
| [m50_150](../../../../server/content/maps/m50_150.jm2) | 1925 | 0 | (3216, 9625) |
| [m50_50](../../../../server/content/maps/m50_50.jm2) | 1931 | 0 | (3210, 3212) |
| [m50_51](../../../../server/content/maps/m50_51.jm2) | 1925 | 0 | (3225, 3294) |
| [m50_53](../../../../server/content/maps/m50_53.jm2) | 1931 | 0 | (3232, 3399) |
| [m50_54](../../../../server/content/maps/m50_54.jm2) | 1925 | 1 | (3221, 3497), (3222, 3491) |
| [m51_49](../../../../server/content/maps/m51_49.jm2) | 1925 | 0 | (3307, 3195) |
| [m52_152](../../../../server/content/maps/m52_152.jm2) | 1925 | 0 | (3355, 9760), (3356, 9755), (3358, 9757) |
| [m52_153](../../../../server/content/maps/m52_153.jm2) | 1925 | 0 | (3355, 9824), (3356, 9819), (3358, 9821) |

## Merchant stock

The [shop helper](../../../tasks/shop-supply.ts) matches the NPC ID, name, Trade action and floor. The [isolated engine probe](meal-stock.ts) checks the configured native count and live inventory before exhausting one slot. Only after a genuine shop open and close does the probe restore one unit. It then observes the sale, empty slot, acquired container and debit. The [verifier](meal_cases.py) also demands two real trade dispatches, the empty quote, the subsequent price, a single purchase at that slot and the exact payment. NPC IDs come from the [NPC pack](../../../../server/content/pack/npc.pack).

| Native store inventory | NPC and map | Plane | Bucket stock | Pot stock |
| --- | --- | --- | --- | --- |
| [arheinstore](../../../../server/content/scripts/areas/area_catherby/configs/catherby.inv) | [Arhein 563](../../../../server/content/maps/m43_53.jm2) | 0 | 10 | 2 |
| [cookeryshop](../../../../server/content/scripts/areas/area_yanille/configs/yanille.inv) | [Frenita 593](../../../../server/content/maps/m40_48.jm2) | 0 | — | 8 |
| [death_generalshop](../../../../server/content/scripts/areas/area_burthorpe/configs/burthorpe.inv) | [Wistan 1083](../../../../server/content/maps/m45_55.jm2) | 0 | 2 | 3 |
| [generaldwarf](../../../../server/content/scripts/areas/area_falador/configs/dwarven_mine.inv) | [Dwarf 582](../../../../server/content/maps/m46_153.jm2) | 0 | 2 | 3 |
| [generalshop1](../../../../server/content/scripts/areas/area_lumbridge/configs/lumbridge.inv) | [Shop keeper 520](../../../../server/content/maps/m50_50.jm2) | 0 | 2 | 3 |
| [generalshop2](../../../../server/content/scripts/areas/area_varrock/configs/varrock.inv) | [Shop keeper 522](../../../../server/content/maps/m50_53.jm2) | 0 | 2 | 3 |
| [generalshop3](../../../../server/content/scripts/areas/area_alkharid/configs/alkharid.inv) | [Shop keeper 524](../../../../server/content/maps/m51_49.jm2) | 0 | 2 | 3 |
| [generalshop4](../../../../server/content/scripts/areas/area_falador/configs/falador.inv) | [Shop keeper 526](../../../../server/content/maps/m46_52.jm2) | 0 | 2 | 3 |
| [generalshop5](../../../../server/content/scripts/areas/area_edgeville/configs/edgeville.inv) | [Shop keeper 528](../../../../server/content/maps/m48_54.jm2) | 0 | 2 | 3 |
| [generalshop6](../../../../server/content/scripts/areas/area_rimmington/configs/rimmington.inv) | [Shop keeper 530](../../../../server/content/maps/m46_50.jm2) | 0 | 2 | 3 |
| [generalshop8](../../../../server/content/scripts/areas/area_lostcity/configs/lostcity.inv) | [Fairy shop keeper 534](../../../../server/content/maps/m49_149.jm2) | 0 | 2 | — |
| [generalshopogre](../../../../server/content/scripts/areas/area_yanille/configs/gutanoth.inv) | [Ogre trader 873](../../../../server/content/maps/m39_47.jm2) | 0 | 2 | 3 |
| [gnomeshop](../../../../server/content/scripts/areas/area_gnome/configs/gnome.inv) | [Bolkoy 471](../../../../server/content/maps/m39_49.jm2) | 1 | 2 | 3 |
| [khazardshop](../../../../server/content/scripts/areas/area_ardougne_east/configs/port_khazard/port_khazard.inv) | [Shop keeper 555](../../../../server/content/maps/m41_49.jm2) | 0 | 2 | 3 |
| [lighthouseshop](../../../../server/content/scripts/areas/area_vt/configs/viking.inv) | [Jossik 1334](../../../../server/content/maps/m39_56.jm2) | 1 | 5 | 10 |
| [upassgeneralshop](../../../../server/content/scripts/areas/area_ardougne_west/configs/ardougne_west.inv) | [Chadwell 971](../../../../server/content/maps/m38_51.jm2) | 0 | 2 | 3 |
| [viking_general_store](../../../../server/content/scripts/areas/area_vt/configs/viking.inv) | [Sigmund The Merchant 1282](../../../../server/content/maps/m41_57.jm2) | 0 | 10 | 3 |
| [werewolfgeneralstore](../../../../server/content/scripts/areas/area_canifis/configs/canifis.inv) | [Fidelio 1040](../../../../server/content/maps/m54_54.jm2) | 0 | 2 | 3 |

A dash means this pair has no route here. The [quest journal](../../../../server/content/pack/interface.pack), [login recount](../../../../server/content/scripts/general/scripts/quests.rs2) and [quest constants](../../../../server/content/scripts/general/configs/quest.constant) supply the access checks used by the [fixtures](meal_cases.py). [Sigmund](../../../../server/content/scripts/quests/quest_viking/scripts/viking_sigmund.rs2) requires Fremennik completion. The [ogre trader](../../../../server/content/scripts/areas/area_yanille/scripts/ogre_trader.rs2) must be NPC 873.

## Conversion and handoff

- The spare-water route uses one bucket of water and one empty jug. Verify the [interaction](../../../../server/content/scripts/general_use/scripts/water_sources.rs2) and [container stages](../../../../server/content/scripts/general_use/configs/water_sources.obj) as 1929 and 1935 becoming 1925 and 1937. Preserve protected supplies. [Provider](../../../tasks/food-vessels.ts)
- For 17 isolated starts the [fixture](meal_cases.py) includes exactly one [Lumbridge teleport](../../../../server/content/scripts/skill_magic/configs/magic_spells.dbrow). The [travel executor](../../../../sdk/navgrid/travel-executor.ts) must dispatch [component 1167](../../../../sdk/navgrid/teleports.ts). Require the actual rune debit, [landing](meal-stock.ts) within two tiles of (3221, 3218) on plane 0 with the empty container, and verified onward arrival. An offline [reachability check](../../../../sdk/navgrid/reach.ts) alone cannot establish a successful return.
- Confirm conversion of the empty vessel to 1927 or 1933. A pot case requires an empty [mill bin](../../../tasks/quests/flour.ts) and observed grain processing. Prove [mixing](../../../../server/content/scripts/skill_cooking/scripts/cooking_inv/scripts/cakes/cakes.rs2), successful [baking](../../../tasks/food-cooking.ts), the returned tin and both empty containers, seven meals becoming eight, then the [rockslide checkpoint and reload](ice_bench.py). [Verifier](meal_cases.py)

## Pending cases

The [remaining list](meal-cases.md) retains 13 unimplemented sources. The [cake planner](../../../tasks/food-cake.ts) excludes [Karamja starts](../../../tasks/bread-merchants.ts). The [Quartermaster](../../../../server/content/scripts/quests/quest_regicide/scripts/regicidegeneralshopkeeper.rs2) has a dialogue and two store outcomes. Access and payment at the [Monkey Madness shop](../../../../server/content/scripts/quests/quest_mm/configs/quest_mm.inv) and [Razmire’s shop](../../../../server/content/scripts/_unpack/274/all.inv) remain unverified. Credited encounter, vessel drop, pickup and downstream conversion still need proof for the four [loot cases](suite.json). The [generator](meal_cases.py) refuses these starts.
