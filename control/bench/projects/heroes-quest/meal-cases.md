# Ice kit meal and coin fixtures

[The generator](meal_cases.py) keeps the case IDs, requested checks, scenarios and reload checks from the [Heroes’ Quest suite](suite.json). Run `python3 control/bench/projects/heroes-quest/meal_cases.py` for the counts, add `--case food-baker` for a full row or `--emit` for the complete set.

The generator covers 323 meal rows and 16 coin rows. It prepares 159 meal and 15 coin rows for execution. The other 165 return a reason in `fixture.unproven` and `meal_seed` refuses to start them. Each prepared row has two gang variants. The SDK [save generator](../../../../sdk/test/utils/save-generator.ts) serialized all 348 variants in a dry check. These counts describe fixture coverage only. [Case definitions and verifier](meal_cases.py)

## What the probes must establish

- [Hero seeds](heroes_seeds.py) provide the prerequisite quests. The [meal seed](meal_cases.py) adds stage 1, a protected lava eel and a usable bronze pick for meal cases. Held meals start with eight units. Acquisition starts with seven meals and a deficit of one. Coin cases start with eight meals and no pickaxe. Every case checks the real bank at entry, the correct held and equipped counts, the supply receipt, a same-life handoff and a reload. [Ice adapter](ice_bench.py)
- The [local engine preload](meal-stock.ts) records the first live bank, journal stage and flour bin. It can temporarily freeze a single specified shop row, including one player-sold raw fish at [Gerrant](../../../../server/content/scripts/areas/area_port_sarim/configs/port_sarim.inv). Flour and tin routes exhaust the earlier shop rows. The verifier requires the corresponding unavailable ingredient attempts. The two cooked rat and bear meat routes also fail one Cooking roll, consume the real raw input, withdraw a replacement and require a later successful cook. [Cooking resolver](../../../tasks/food-cooking.ts)
- Load [meal-probe.ts](meal-probe.ts) before [pickaxe-probe.ts](pickaxe-probe.ts) for coin cases. The local probes pass source exclusions to the shared [food](../../../tasks/food.ts) and [coin](../../../tasks/coin-supply.ts) providers. The verifier checks actual skip events, real inventory increases, observed prices and payment. Coin cases must fund a [Bob purchase](../../../tasks/mining-pickaxes.ts), leave the expected balance and bring the pickaxe to the slide.
- For an interrupted one-unit withdrawal, the probe closes the actual bank once. The SDK must return `bank_not_open`, the provider must report zero acquired, and a fresh attempt must dispatch the withdrawal and gain the item. A one-unit request has no positive partial fill. [SDK withdrawal](../../../../sdk/actions.ts) and [quest banking](../../../tasks/quests/shared.ts)
- The local probe filters ground scans to the exact requested tile and hides the first visible bucket for one scan. It hides eligible pocket targets for one tick before releasing them. The verifier requires the missed and released observations plus a real pickup or gain. Ingredient counts come from the live inventory before consumption. The [cake](../../../tasks/food-cake.ts) and [flour](../../../tasks/quests/flour.ts) routes must finish with the cooked output and recovered tin. [Verification](meal_cases.py)

## Bob’s coin reserve

Require a positive [live quote](../../../tasks/shop-supply.ts) before funding, then a fresh shop observation, the exact debit and the tool. Empty stock cannot trigger earnings. The following [fixtures](meal_cases.py) still require local gameplay runs.

- For Watchman 34, verify the [Agility 18 wall](../../../../server/content/scripts/quests/quest_itwatchtower/scripts/quest_itwatchtower.rs2), [first-floor target](../../../../server/content/maps/m39_48.jm2), [60 coins and bread](../../../../server/content/scripts/skill_thieving/configs/pickpocking/pickpocket.dbrow), and [descent](../../../tasks/bread-thieving.ts). The shared route also accepts an existing Watchtower quest for the guarded ladder.
- For the [Varrock piles](../../../../server/content/maps/m50_54.jm2), enter through the [manhole](../../../../server/content/scripts/general_use/scripts/manholes.rs2), cross the [sewer](../../../../server/content/maps/m50_154.jm2) to the [second ladder](../../../../server/content/scripts/ladders+stairs/scripts/ladders.rs2), and retrace both transitions. Verify four western gains of three coins or three eastern gains of four. Each pickup must have a separate dispatch and inventory delta. Static pickups use the [object respawn rate](../../../../server/engine/src/engine/script/handlers/ObjOps.ts), which [defaults to 100 ticks](../../../../server/engine/src/cache/config/ObjType.ts).
- For local coins, [hide the western pile once](meal-probe.ts) on the first named visit. Require a zero-gain visit and then verify that [ground-local](../../../tasks/coin-supply.ts) collects the real nearby coins, including a second pickup on the same tile. Reject gains from any named source.

## Local shops

[The shared shop registry](../../../tasks/food-merchants.ts) adds 34 raw stock rows and four cooked meals. [The unit tests](../../../tasks/food-merchants.test.ts) exercise merchant identity, access, price changes, payment, cooking, lost targets and failed returns. The fixtures start at the merchant and establish local availability only. The [shop helper](../../../tasks/shop-supply.ts) checks the requested NPC and floor again after travel. The [meal verifier](meal_cases.py) requires the actual trade, debit, inventory gain, any cooking output and the [ice handoff](ice_bench.py).

| Merchant and map | Stock and conditions |
| --- | --- |
| [Rufus 1038](../../../../server/content/maps/m54_54.jm2) | [Canifis](../../../../server/content/scripts/areas/area_canifis/configs/canifis.inv) stocks 2132, 2138, 2134, 2136, 331, 335 and 383. The seed requires [Priest in Peril](../../../../server/content/scripts/general/configs/quest.constant) completed. |
| [Harry 576](../../../../server/content/maps/m44_53.jm2) | [Catherby](../../../../server/content/scripts/areas/area_catherby/configs/catherby.inv) has surplus rows for 359, 371, 377 and 383. |
| [Roachey 592](../../../../server/content/maps/m40_53.jm2) | [Fishing Guild](../../../../server/content/scripts/skill_fishing/configs/fishing_guild/fishing_guild.inv) has surplus rows for 359, 371, 377, 361, 379 and 373. Verify [current Fishing 68](../../../../server/content/scripts/skill_fishing/scripts/fishing_guild.rs2). The guild range is at (2616, 3396). |
| [Fernahei 517](../../../../server/content/maps/m44_46.jm2) | [Shilo](../../../../server/content/scripts/areas/area_shilo/configs/shilo.inv) has surplus rows for 331 and 335. Verify [Shilo Village progress](../../../../server/content/scripts/areas/area_shilo/scripts/fernahei.rs2) and retain at least 40 coins to cover the [cart](../../../../server/content/scripts/areas/area_brimhaven/scripts/hajedy.rs2) and [return ship](../../../../sdk/navgrid/transports.json). Use a [Brimhaven range](../../../../server/content/maps/m43_49.jm2). |
| [Fish monger 1315](../../../../server/content/maps/m41_57.jm2) | [Rellekka](../../../../server/content/scripts/areas/area_vt/configs/viking.inv) has surplus rows for 331, 335, 359, 371, 377 and 383. Verify [Fremennik trade access](../../../../server/content/scripts/quests/quest_viking/scripts/viking_market.rs2). |
| [Fishmonger 1393](../../../../server/content/maps/m39_60.jm2) and [Fishmonger 1369](../../../../server/content/maps/m40_60.jm2) | [Miscellania and Etceteria](../../../../server/content/scripts/areas/area_miscellania/configs/miscellania.inv) have the same six surplus rows. Require the correct NPC and the [longship](../../../../server/content/scripts/areas/area_miscellania/scripts/misc_sailor.rs2) landing at [Rellekka](../../../../server/content/scripts/areas/area_miscellania/configs/miscellania.constant) with the fish still in inventory. |
| [Bolkoy 471](../../../../server/content/maps/m39_49.jm2) | [Tree Gnome Village](../../../../server/content/scripts/areas/area_gnome/configs/gnome.inv) stocks 2142 upstairs on plane 1. |

For the three cooked guild fish and Bolkoy’s cooked meat, the [local engine probe](meal-stock.ts) freezes only that stock row, waits for the first shop to close, then releases one unit. [Verification](meal_cases.py) requires the initial empty row, a failed zero-gain attempt, release, a second trade, full price and receipt. Raw surplus cases start with a single unit in the vendor’s stock. Rufus uses native stock. No route receives a pass without the complete supply chain and [saved checkpoint](ice_bench.py).

## Grand Tree ingredients

[Hudo 600 and Heckel Funch 603](../../../../server/content/scripts/areas/area_gnome/configs/gnome.npc) trade on [plane 1](../../../../server/content/maps/m38_54.jm2). Both [grocery inventories](../../../../server/content/scripts/areas/area_gnome/configs/gnome.inv) stock five buckets of milk. Hudo also stocks five pots of flour. The [item IDs](../../../../server/content/pack/obj.pack) are 1927 and 1933.

The [cake resolver](../../../tasks/food-cake.ts) applies the requested exclusions to earlier ingredient sources, including the ingredient bank visit. The [probe](meal-stock.ts) reads native stock without changing it. For `1927-heck`, `1927-hudo` and `1933-hudo`, [verification](meal_cases.py) requires the named shopkeeper’s trade, the exact payment and ingredient gain on plane 1, the [mix and empty containers](../../../../server/content/scripts/skill_cooking/scripts/cooking_inv/scripts/cakes/cakes.rs2), an upstairs [range](../../../tasks/food-cooking.ts), a cooked cake and the returned tin before the ice handoff. [Tests](../../../tasks/food-cake.test.ts) also cover the wrong merchant, wrong floor, missing payment, insufficient funds and zero stock.

## Remaining work by case

The list groups pending cases by the missing provider or stimulus. The exact requested fault for each ID remains in `fixture.stimulus`. The runner must preserve each route’s source order and demonstrate acquisition, any conversion, the slide approach and persistence. Island starts and recovered shops still require actual world runs. [Suite](suite.json) and [verifier](meal_cases.py)

### No matching direct meal provider in food.ts.

- `1891-drop-viking-guard`, `2142-drop-barbarian`, `2142-drop-imp`, `361-drop-greater-demon`, `379-drop-black-demon`, `379-drop-fire-giant`
- `2140-spawn-2975-3381`, `1895-spawn-2691-3203`, `1895-spawn-2691-3218`

### Retained cake needs an observed bite and replan.

- `1893-retained`, `1895-retained`

### Raw stock provider missing from food-cooking.ts. Require a genuine input gain and conversion.

- `2132-drop-werewolf`, `2138-drop-imp`, `2138-drop-werewolf`, `2134-drop-giant-rat`, `2136-drop-bear`, `2136-drop-werewolf`
- `331-fish`, `331-stall-viking`, `331-stall-misc`, `331-stall-etc`, `335-fish`, `359-fish`
- `359-stall-viking`, `359-stall-misc`, `359-stall-etc`, `371-fish`, `377-fish`, `377-stall-viking`
- `377-stall-misc`, `377-stall-etc`, `383-fish`, `383-castle`

### No fishing route in cookingSources. Require the tool, a real catch and a verified cooked output.

- `309-held`, `309-bank`, `309-gerrant`, `309-shilo`, `309-rellekka`, `309-misc`
- `309-etc`, `314-held`, `314-bank`, `314-gerrant`, `314-shilo`, `314-shantay`
- `314-guild`, `314-drop-chicken`, `314-rellekka`, `314-misc`, `314-etc`, `311-held`
- `311-bank`, `311-gerrant`, `311-catherby`, `311-rellekka`, `311-misc`, `311-etc`
- `311-spawn-2605-3396`, `301-held`, `301-bank`, `301-gerrant`, `301-catherby`, `301-rellekka`
- `301-misc`, `301-etc`, `301-spawn-2608-3397`

### Guild tin checks a worn chef’s hat. No acquisition or equip route for this hat.

- `1949-held`, `1949-bank`, `1949-varrock`, `1949-drop-goblin`, `1949-drop-imp`, `1949-drop-pirate`

### No matching ingredient provider in food-cake.ts. Require an isolated route and downstream bake.

- `1944-spawn-2851-3372`, `1944-spawn-2852-3369`, `1944-spawn-2853-3370`, `1944-spawn-3016-3295`, `1944-spawn-3017-3295`, `1944-spawn-3221-9596`
- `1944-rellekka`, `1944-drop-imp`, `1927-spawn-2685-3683`
- `1933-razmire`, `1933-drop-imp`, `1933-drop-white-knight`, `1933-drop-black-knight`, `1933-drop-tribesman`, `meal-eel-1925-spawn-m36-153-0-5-9`
- `meal-eel-1925-spawn-m37-48-0-3-55`, `meal-eel-1925-spawn-m37-48-0-3-56`, `meal-eel-1925-spawn-m37-48-0-60-7`, `meal-eel-1925-spawn-m37-48-0-60-8`, `meal-eel-1925-spawn-m40-50-0-56-55`, `meal-eel-1925-spawn-m41-154-0-9-52`
- `meal-eel-1925-spawn-m43-53-0-14-49`, `meal-eel-1925-spawn-m44-56-0-42-2`, `meal-eel-1925-spawn-m44-56-0-48-1`, `meal-eel-1925-spawn-m46-54-0-14-54`, `meal-eel-1925-spawn-m47-51-0-12-27`, `meal-eel-1925-spawn-m47-51-0-18-25`
- `meal-eel-1925-spawn-m48-52-0-49-31`, `meal-eel-1925-spawn-m49-149-0-29-45`, `meal-eel-1925-spawn-m50-150-0-16-25`, `meal-eel-1925-spawn-m50-54-1-21-41`, `meal-eel-1925-spawn-m50-54-1-22-35`, `meal-eel-1925-spawn-m51-49-0-43-59`
- `meal-eel-1925-spawn-m52-152-0-27-32`, `meal-eel-1925-spawn-m52-152-0-28-27`, `meal-eel-1925-spawn-m52-152-0-30-29`, `meal-eel-1925-spawn-m52-153-0-27-32`, `meal-eel-1925-spawn-m52-153-0-28-27`, `meal-eel-1925-spawn-m52-153-0-30-29`
- `meal-eel-1925-shop-arheinstore`, `meal-eel-1925-shop-death-generalshop`, `meal-eel-1925-shop-generaldwarf`, `meal-eel-1925-shop-generalshop1`, `meal-eel-1925-shop-generalshop2`, `meal-eel-1925-shop-generalshop3`
- `meal-eel-1925-shop-generalshop4`, `meal-eel-1925-shop-generalshop5`, `meal-eel-1925-shop-generalshop6`, `meal-eel-1925-shop-generalshop7`, `meal-eel-1925-shop-generalshop8`, `meal-eel-1925-shop-generalshopogre`
- `meal-eel-1925-shop-gnomeshop`, `meal-eel-1925-shop-khazardshop`, `meal-eel-1925-shop-lighthouseshop`, `meal-eel-1925-shop-mm-general-shop`, `meal-eel-1925-shop-razmiregeneralstore`, `meal-eel-1925-shop-upassgeneralshop`
- `meal-eel-1925-shop-viking-general-store`, `meal-eel-1925-shop-werewolfgeneralstore`, `meal-eel-1925-drop-canafis-citizen`, `meal-eel-1925-drop-imp`, `meal-eel-1925-drop-viking-citizen`, `meal-eel-1925-empty`

### collectFlour only picks up a nearby Lumbridge pot. No provider for this pot source.

- `1931-spawn-3148-3211`, `1931-spawn-3232-3399`, `1931-spawn-3074-3431`, `1931-spawn-3144-3449`, `1931-spawn-2199-3257`, `1931-khazard`
- `1931-arhein`, `1931-lumbridge`, `1931-falador`, `1931-varrock`, `1931-edgeville`, `1931-rimmington`
- `1931-burthorpe`, `1931-alkharid`, `1931-dwarven-mine`, `1931-karamja`, `1931-gnome`, `1931-rellekka`
- `1931-canifis`, `1931-west-ardougne`, `1931-razmire`, `1931-gutanoth`, `1931-frenita`, `1931-jiminua`
- `1931-shilo`, `1931-lighthouse`, `1931-regicide-general-1`, `1931-regicide-general-2`, `1931-drop-imp`

### Rogue availability

- `i995-rogue` remains unavailable from Bob. [Rogue 187](../../../../server/content/pack/npc.pack) spawns in [m48_61](../../../../server/content/maps/m48_61.jm2) and [m51_61](../../../../server/content/maps/m51_61.jm2). The [coin resolver](../../../tasks/coin-supply.ts) allows an existing nearby Rogue and avoids Wilderness travel.

## How to add the pending faults

- For unimplemented providers, first add the real acquisition path to the appropriate shared resolver. Exercise it in a local world with a deficit, earlier routes unavailable and only documented prerequisites. Prove the actual source and conversion from the [source outcomes](../../../tasks/supply-sources.ts) and [activity audit](../../../../sdk/audit-trace.ts).
- For a delayed spawn or drop, record the missing first attempt and the later exact tile, item and count. A scan filter may delay visibility of an existing candidate. It must never inject a candidate or a successful response. For a drop also record the NPC encounter and attribution. [Local probe](meal-probe.ts)
- For partial cakes, record a real bite changing the ID followed by the actual meal recount. For unavailable funding, retain the 12-coin target. Require a reachable target from Bob or a genuine repeat of the same exhausted pile and an observed 12-coin balance before payment. [Coin supply](../../../tasks/coin-supply.ts) and [pickaxe funding](../../../tasks/mining-pickaxes.ts)
