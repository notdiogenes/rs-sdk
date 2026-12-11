## Agent handoff — start here

**Baseline** [main](https://github.com/notdiogenes/rs-sdk/tree/main) at [3e71c9c502148211f63162df9d198a967b346b02](https://github.com/notdiogenes/rs-sdk/commit/3e71c9c502148211f63162df9d198a967b346b02). [Quest guide](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c502148211f63162df9d198a967b346b02/docs/agents/quest-development.md).

**Working branch** Local `codex/heroes-quest` from that baseline. Use the branch tip with tested candidate `8a9561bae710c6bb936b149bef8c78ab20db45e1`. No merge or deployment.

**Last verified** The [local campaign](./evidence/preflight.json) on `8a9561bae710c6bb936b149bef8c78ab20db45e1` achieved 10/10 on both gang profiles combined, five expected blocks and no failures. [Preflight report](./stage-reports/preflight.md). No acceptance action or live run. [Additional checks and limitations](./checks.md).

**Next assignment** Implement and test `accept` after preflight in the [entry point](../../../../control/tasks/quests/heroes-quest.ts), [adapter](./adapter.py) and [suite](./suite.json). Stop the probe at the observed transition. Recheck preflight on any new checksum.

**Acceptance criteria** Start P0 (2904,3510), 55 QP, journal 0, either completed gang. Apply to Achietties 796. Match the application and exit-hints choices by text, verify journal 1 and all three objectives, closed dialogue and unchanged QP after reload. Require 10/10 independent fresh passes, all applicable adversarial cases and separate blocks. No pair until both stages pass on identical checksums.

**Remaining work** First verify admission and return paths. Then [gloves, food and feather](./combat-sources.md), [eel supplies](./eel-sources.md), [both roles and partner exchanges](./README.md#route-and-recovery), and [lost items](./item-fallbacks.md). Keep survival and replacement probes separate from fresh passes. Finish individual groups before eligible pairs. Verify reward, rerun and finally the user-started VPS run.

**Local replay** At the repository root on this branch with Python 3.9+ and Bun 1.3.14, inspect 101 groups and a 15-fixture preflight plan. Use [local setup](./README.md#local-replay) through content packing for gameplay. The acceptance fixture and later groups still need wiring.

```sh
suite=control/bench/projects/heroes-quest/suite.json
python3 control/bench/script-project/main.py list "$suite"
python3 control/bench/script-project/main.py plan "$suite" preflight --seed 123
bun test control/tasks/quests/heroes-quest.test.ts
```

**Required checks** Use structured audit logs and no scheduled timeout. Prove repeated death and catastrophic loss recovery without relaunch, with stocked and empty banks. Isolate every I02 case with higher-priority sources unavailable. Require the next effect and reload. Follow the [stage, pair and release gates](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c502148211f63162df9d198a967b346b02/docs/agents/quest-development.md).

**Update rule** Refresh this handoff after every assignment and merge, including interruptions. Verify branch and revision, preserve all earlier evidence below and validate the complete body with `check-handoff`.


## Script goal

Complete Heroes’ Quest from either gang with a named opposite-gang partner. Verify the three-item exchange, J15, +1 QP, closed UI, clean exit and a safe rerun.

The [entry point](../../../../control/tasks/quests/heroes-quest.ts) stops after admission checks. J refers to the saved heroquest stage, P to the plane. The client uses journal colour and text. [Controller and route notes](./README.md) · [Seed definitions](./heroes_seeds.py) · [Quest tracker](../../../../docs/agents/quest-progress.md)

## Context and sources

- [Entry, rewards](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c502148211f63162df9d198a967b346b02/server/content/scripts/quests/quest_hero/scripts/quest_hero.rs2)
- [Journal](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c502148211f63162df9d198a967b346b02/server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2)
- [Achietties](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c502148211f63162df9d198a967b346b02/server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2)
- [Stage constants](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c502148211f63162df9d198a967b346b02/server/content/scripts/quests/quest_hero/configs/quest_hero.constant)
- [Points](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c502148211f63162df9d198a967b346b02/server/content/scripts/general/configs/quest.constant)
- [Login recount](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c502148211f63162df9d198a967b346b02/server/content/scripts/general/scripts/quests.rs2)
- [Quest list](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c502148211f63162df9d198a967b346b02/server/content/pack/interface.pack)
- [Item IDs](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c502148211f63162df9d198a967b346b02/server/content/pack/obj.pack)
- [Catalog](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c502148211f63162df9d198a967b346b02/control/dashboard-task-catalog.ts)
- [Plan](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c502148211f63162df9d198a967b346b02/control/dashboard-plan.ts)
- [Actions](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c502148211f63162df9d198a967b346b02/sdk/API.md)
- [Development gates](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c502148211f63162df9d198a967b346b02/docs/agents/quest-development.md)
- [Handoff](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c502148211f63162df9d198a967b346b02/docs/agents/script-project.md)
- [Scenarios](https://github.com/notdiogenes/rs-sdk/blob/3e71c9c502148211f63162df9d198a967b346b02/docs/agents/fleet-desk-bench-suite.md)

## Item fallback specifications

Each linked stage opens its **ordered source table** with eligibility, exact quantity, resolver, forced outage, case ID and required handoff. All 1,149 proposed cases are pending review and gameplay proof. Some are conditional, including incidental drops, resale stock and restricted areas. Verify eligibility before use. Document exclusions and implement missing reusable sources globally. Use the [planner](../../../../control/requirements.ts), [resolver](../../../../control/tasks/supply-requirements.ts) and [regressions](../../../../control/tasks/supply-requirements.test.ts). Keep [coins](../../../../control/tasks/coin-supply.ts) tied to a live price and reserve the return fare. Test one pickaxe tier, one recipe or eight mixed meals as applicable. Reserve 1583, 2149 and 1579.

| Stage | Item | ID × count | Sources in priority order | Result |
| --- | --- | --- | --- | --- |
| [ice-kit](./item-fallbacks.md#ice-kit-1265) | Bronze pickaxe | 1265 × 1 | 31 routes from pack through spawn-2801-4513 | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-1267) | Iron pickaxe | 1267 × 1 | 16 routes from pack through possessed | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-1269) | Steel pickaxe | 1269 × 1 | 9 routes from pack through trail-reward | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-1273) | Mithril pickaxe | 1273 × 1 | pack, worn, bank, reattach, repair, nurmof, possessed | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-1271) | Adamant pickaxe | 1271 × 1 | 8 routes from pack through trail-reward | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-1275) | Rune pickaxe | 1275 × 1 | 8 routes from pack through trail-reward | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-466) | Pickaxe handle | 466 × 1 | pack, worn, bank | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-480) | Bronze pickaxe head | 480 × 1 | pack, bank, lost-head | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-468) | Broken bronze pickaxe | 468 × 1 | pack, worn, bank | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-482) | Iron pickaxe head | 482 × 1 | pack, bank, lost-head | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-470) | Broken iron pickaxe | 470 × 1 | pack, worn, bank | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-484) | Steel pickaxe head | 484 × 1 | pack, bank, lost-head | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-472) | Broken steel pickaxe | 472 × 1 | pack, worn, bank | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-486) | Mithril pickaxe head | 486 × 1 | pack, bank, lost-head | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-474) | Broken mithril pickaxe | 474 × 1 | pack, worn, bank | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-488) | Adamant pickaxe head | 488 × 1 | pack, bank, lost-head | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-476) | Broken adamant pickaxe | 476 × 1 | pack, worn, bank | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-490) | Rune pickaxe head | 490 × 1 | pack, bank, lost-head | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-478) | Broken rune pickaxe | 478 × 1 | pack, worn, bank | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-1580) | Ice gloves | 1580 × 1 | worn, pack, bank | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-1891) | Cake | 1891 × 1 | held, bank, baker, bakery-stall, cake-oven, cake-mix, drop-viking-guard | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-2142) | Cooked meat | 2142 × 1 | 18 routes from held through cook-2136 | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-361) | Tuna | 361 × 1 | held, bank, brimhaven-361, cook-359, gerrant-359, guild, drop-greater-demon | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-379) | Lobster | 379 × 1 | 8 routes from held through drop-fire-giant | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-373) | Swordfish | 373 × 1 | held, bank, brimhaven-373, cook-371, gerrant-371, guild | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-2140) | Cooked chicken | 2140 × 1 | held, bank, cook-2138, wydin-2138, chicken, spawn-2975-3381 | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-329) | Salmon | 329 × 1 | held, bank, cook-331, gerrant-331, west-ardougne | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-333) | Trout | 333 × 1 | held, bank, cook-335, gerrant-335 | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-385) | Shark | 385 × 1 | held, bank, cook-383 | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-1893) | 2/3 cake | 1893 × 1 | held, bank, retained | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-1895) | Slice of cake | 1895 × 1 | held, bank, spawn-2691-3203, spawn-2691-3218, retained | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-2132) | Raw beef | 2132 × 1 | held, bank, wydin, canifis, drop-cow, drop-werewolf | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-2138) | Raw chicken | 2138 × 1 | held, bank, wydin, canifis, drop-chicken, drop-imp, drop-werewolf | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-2134) | Raw rat meat | 2134 × 1 | held, bank, canifis, drop-giant-rat | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-2136) | Raw bear meat | 2136 × 1 | held, bank, canifis, drop-bear, drop-werewolf | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-331) | Raw salmon | 331 × 1 | 12 routes from held through stall-etc | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-335) | Raw trout | 335 × 1 | 9 routes from held through fish | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-359) | Raw tuna | 359 × 1 | 12 routes from held through stall-etc | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-371) | Raw swordfish | 371 × 1 | 9 routes from held through fish | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-377) | Raw lobster | 377 × 1 | 12 routes from held through stall-etc | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-383) | Raw shark | 383 × 1 | 9 routes from held through castle | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-309) | Fly fishing rod | 309 × 1 | held, bank, gerrant, shilo, rellekka, misc, etc | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-314) | Feather | 314 × 1 | 10 routes from held through etc | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-311) | Harpoon | 311 × 1 | 8 routes from held through spawn-2605-3396 | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-301) | Lobster pot | 301 × 1 | 8 routes from held through spawn-2608-3397 | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-1889) | Uncooked cake | 1889 × 1 | held, bank, mix | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-1887) | Cake tin | 1887 × 1 | held, bank, arhein, frenita, guild | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-1949) | Chef’s hat | 1949 × 1 | held, worn, bank, varrock, drop-goblin, drop-imp, drop-pirate | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-1944) | Egg | 1944 × 1 | 12 routes from held through drop-imp | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-1927) | Bucket of milk | 1927 × 1 | held, bank, milk, heck, hudo, spawn-2685-3683 | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-1933) | Pot of flour | 1933 × 1 | 13 routes from held through drop-tribesman | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-1947) | Grain | 1947 × 1 | held, bank, pick | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-1925) | Bucket | 1925 × 1 | 52 routes from held through empty | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-1931) | Pot | 1931 × 1 | 32 routes from held through drop-imp | 🟡 Pending |
| [ice-kit](./item-fallbacks.md#ice-kit-995) | Coins | 995 × 12 | 16 routes from inventory through ground-varrock-east | 🟡 Pending |
| [ice-gloves](./item-fallbacks.md#ice-gloves-1580) | Ice gloves | 1580 × 1 | queen, queen-again | 🟡 Pending |
| [fire-feather](./item-fallbacks.md#fire-feather-1583) | Fire feather | 1583 × 1 | fire-bird, replace-feather | 🟡 Pending |
| [eel-kit](./item-fallbacks.md#eel-kit-1581) | Blamish snail slime | 1581 × 1 | held, bank, gerrant, gerrant-reissue | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-1582) | Blamish oil | 1582 × 1 | held, bank, brew, canifis | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-2952) | Wolfbane | 2952 × 1 | held, worn, bank, drezel-reissue | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-97) | Unfinished potion (Harralander) | 97 × 1 | held, bank, mix | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-255) | Harralander | 255 × 1 | held, bank, identify, kingdom | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-205) | Unidentified herb (Harralander) | 205 × 1 | 59 routes from held through sanfew | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-3261) | Goutweed | 3261 × 1 | held, bank, storeroom | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-993) | Sinister key | 993 × 1 | held, bank, salarin | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-227) | Vial of water | 227 × 1 | 16 routes from held through afflicted-cure | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-229) | Vial | 229 × 1 | 23 routes from held through glass | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-1785) | Glassblowing pipe | 1785 × 1 | held, bank, spawn-m41-53-0-28-62, spawn-m44-52-0-6-27 | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-1775) | Molten glass | 1775 × 1 | held, bank, furnace, professor | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-1783) | Bucket of sand | 1783 × 1 | held, bank, sand-pit, shilo | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-1925) | Bucket | 1925 × 1 | 52 routes from held through empty | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-1781) | Soda ash | 1781 × 1 | held, bank, range, fire | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-401) | Seaweed | 401 × 1 | 62 routes from held through trawler | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-305) | Big fishing net | 305 × 1 | held, bank, spawn-m40-53-0-45-3, shop-fishingshop2, shop-etc-fishmonger, shop-misc-fishmonger, shop-viking-fishmonger | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-256) | Harralander note | 256 × 1 | held, bank, kingdom | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-556) | Air rune | 556 × 8 | 24 routes from held through drop-death-archer | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-558) | Mind rune | 558 × 8 | 24 routes from held through drop-afflicted | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-1436) | Rune essence | 1436 × 1 | held, bank, aubury, sedridor, cromperty, brimstail, distentor | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-1438) | Air talisman | 1438 × 1 | held, bank, drop-goblin, duke | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-1448) | Mind talisman | 1448 × 1 | held, bank, drop-wizard, drop-imp, drop-yanille-soldier-tower-guard | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-3408) | Serum 207 (4) | 3408 × 1 | held, bank | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-3410) | Serum 207 (3) | 3410 × 1 | held, bank | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-3412) | Serum 207 (2) | 3412 × 1 | held, bank | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-3414) | Serum 207 (1) | 3414 × 1 | held, bank | 🟡 Pending |
| [eel-oil](./item-fallbacks.md#eel-oil-995) | Coins | 995 × 1 | 16 routes from inventory through ground-varrock-east | 🟡 Pending |
| [eel-rod](./item-fallbacks.md#eel-rod-307) | Fishing rod | 307 × 1 | 9 routes from held through shop-viking-fishmonger | 🟡 Pending |
| [eel-rod](./item-fallbacks.md#eel-rod-313) | Fishing bait | 313 × 1 | 22 routes from held through drop-horror-rockcrab | 🟡 Pending |
| [eel-rod](./item-fallbacks.md#eel-rod-1585) | Oily fishing rod | 1585 × 1 | held, bank, coat, recoat | 🟡 Pending |
| [eel-rod](./item-fallbacks.md#eel-rod-995) | Coins | 995 × 1 | 16 routes from inventory through ground-varrock-east | 🟡 Pending |
| [eel-entry](./item-fallbacks.md#eel-entry-1540) | Dragonfire shield | 1540 × 1 | held, worn, bank, duke-reissue | 🟡 Pending |
| [eel-jail](./item-fallbacks.md#eel-jail-1591) | Jail key | 1591 × 1 | held, bank, jailer, jailer-reissue | 🟡 Pending |
| [eel-key](./item-fallbacks.md#eel-key-1590) | Dusty key | 1590 × 1 | held, bank, velrak, velrak-reissue, spawn-m45-152-0-20-38 | 🟡 Pending |
| [eel-fish](./item-fallbacks.md#eel-fish-2148) | Raw lava eel | 2148 × 1 | held, bank, taverley, lava-maze, underground, refish | 🟡 Pending |
| [eel-fish](./item-fallbacks.md#eel-fish-946) | Knife | 946 × 1 | 25 routes from held through drop-macro-event-dryad | 🟡 Pending |
| [eel-cook](./item-fallbacks.md#eel-cook-2149) | Lava eel | 2149 × 1 | held, bank, range, fire, recook | 🟡 Pending |
| [phoenix](./item-fallbacks.md#phoenix-556) | Air rune | 556 × 55 | 24 routes from held through drop-death-archer | 🟡 Pending |
| [phoenix](./item-fallbacks.md#phoenix-558) | Mind rune | 558 × 55 | 24 routes from held through drop-afflicted | 🟡 Pending |
| [phoenix](./item-fallbacks.md#phoenix-1436) | Rune essence | 1436 × 1 | held, bank, aubury, sedridor, cromperty, brimstail, distentor | 🟡 Pending |
| [phoenix](./item-fallbacks.md#phoenix-1438) | Air talisman | 1438 × 1 | held, bank, drop-goblin, duke | 🟡 Pending |
| [phoenix](./item-fallbacks.md#phoenix-1448) | Mind talisman | 1448 × 1 | held, bank, drop-wizard, drop-imp, drop-yanille-soldier-tower-guard | 🟡 Pending |
| [phoenix](./item-fallbacks.md#phoenix-995) | Coins | 995 × 1 | 16 routes from inventory through ground-varrock-east | 🟡 Pending |
| [phoenix-outbound](./item-fallbacks.md#phoenix-outbound-995) | Coins | 995 × 60 | 16 routes from inventory through ground-varrock-east | 🟡 Pending |
| [side-key](./item-fallbacks.md#side-key-1586) | Miscellaneous key | 1586 × 1 | held, bank, partner, retrade, resale | 🟡 Pending |
| [receive-candle](./item-fallbacks.md#receive-candle-1577) | Pete's candlestick | 1577 × 1 | held, bank, partner, retrade, resale | 🟡 Pending |
| [phoenix-return](./item-fallbacks.md#phoenix-return-995) | Coins | 995 × 30 | 14 routes from inventory through ground-local | 🟡 Pending |
| [straven](./item-fallbacks.md#straven-1579) | Thieves' armband | 1579 × 1 | held, bank, exchange, spare | 🟡 Pending |
| [disguise](./item-fallbacks.md#disguise-1165) | Black full helm | 1165 × 1 | held, worn, bank, valaine, resale, easy-clue, restock | 🟡 Pending |
| [disguise](./item-fallbacks.md#disguise-1125) | Black platebody | 1125 × 1 | 8 routes from held through restock | 🟡 Pending |
| [disguise](./item-fallbacks.md#disguise-1077) | Black platelegs | 1077 × 1 | 8 routes from held through restock | 🟡 Pending |
| [disguise](./item-fallbacks.md#disguise-995) | Coins | 995 × 1372 | 16 routes from inventory through ground-varrock-east | 🟡 Pending |
| [black-arm-outbound](./item-fallbacks.md#black-arm-outbound-995) | Coins | 995 × 60 | 16 routes from inventory through ground-varrock-east | 🟡 Pending |
| [papers](./item-fallbacks.md#papers-1584) | Id papers | 1584 × 1 | held, bank, trobert, spare | 🟡 Pending |
| [misc-key](./item-fallbacks.md#misc-key-1586) | Miscellaneous key | 1586 × 1 | held, bank, grip, reissue | 🟡 Pending |
| [keyring](./item-fallbacks.md#keyring-1588) | Grips' keyring | 1588 × 1 | held, bank, drop, retry | 🟡 Pending |
| [chest](./item-fallbacks.md#chest-1577) | Pete's candlestick | 1577 × 2 | held, bank, search, repeat | 🟡 Pending |
| [black-arm-return](./item-fallbacks.md#black-arm-return-995) | Coins | 995 × 30 | 19 routes from inventory through ground-brimhaven-5 | 🟡 Pending |
| [katrine](./item-fallbacks.md#katrine-1577) | Pete's candlestick | 1577 × 1 | held, bank, retained, repeat, partner, resale | 🟡 Pending |
| [katrine](./item-fallbacks.md#katrine-1579) | Thieves' armband | 1579 × 1 | held, bank, exchange, spare | 🟡 Pending |
| [reward](./item-fallbacks.md#reward-1583) | Fire feather | 1583 × 1 | held, bank, fire-feather | 🟡 Pending |
| [reward](./item-fallbacks.md#reward-2149) | Lava eel | 2149 × 1 | held, bank, eel-cook | 🟡 Pending |
| [reward](./item-fallbacks.md#reward-1579) | Thieves’ armband | 1579 × 1 | held, bank, straven, katrine | 🟡 Pending |

## Readiness

| Gate | Status | Evidence |
| --- | --- | --- |
| Local verification | 🟡 Preflight only | [report](./stage-reports/preflight.md) |
| VPS and production | 🔴 No-go pending local gates and user verification | — |

**Status** · 🟢 Passed the applicable gate · 🟡 Pending, ready, running, or waiting · 🔴 Failed, reset, or blocked

### Preparation and supply checkpoints

| Cohort | Status | Kind | Seeded entry | Required observations in order | Fresh passes | Expected blocks | Failures | Evidence | Stage report |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `preflight` | 🟢 Passed | prep | P0 (2904,3510), J0, either gang, 55 QP. Empty or full pack. | Confirm Shield, Lost City, Merlin and Dragon complete. Preserve QP, J0, tile and kit. | 10/10 | 5 | 0 | [run summary](./evidence/preflight.json) | [report](./stage-reports/preflight.md) |
| `ice-kit` | 🟡 Pending | prep | Heroes active at guild, 1583 absent. Check pack, worn and bank for 1580. | With 1580 go to Entrana. Otherwise Mining 50, one usable pick, 8 meals, prayer and free space at (2837,3517) P0. | 0/10 | 0 | 0 | — | — |
| `eel-kit` | 🟡 Pending | prep | Active J1, feather secured. At Port Sarim, check bank, worn and carried for eel or intermediates. | Gerrant 558 (3013,3225) gives 1581, select Canifis drop route or confirm 1581, 1582, 1585, 2148 or 2149 already owned. | 0/10 | 0 | 0 | — | — |
| `disguise` | 🟡 Pending | prep | J7, mainland bank, Defence ≥10 | Wear plain 1165, 1125 and 1077 together. Reserve both fares. | 0/10 | 0 | 0 | — | — |

### Journal and scene stages

| Cohort | Status | Kind | Seeded entry | Required observations in order | Fresh passes | Expected blocks | Failures | Evidence | Stage report |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `accept` | 🟡 Pending | journal | Eligible J0, P0 (2904,3510), 55 QP. | Apply to Achietties 796. Confirm J1, exit hints, read the three objectives, QP unchanged. | 0/10 | 0 | 0 | — | — |
| `rockslide` | 🟡 Pending | scene | West of 2634 at 2838,3517 P0, Mining 50 and pickaxe. | Mine (op2) and confirm forced move east of slide with pickaxe retained. | 0/10 | 0 | 0 | — | — |
| `ice-lair` | 🟡 Pending | scene | East of slide P0, fight kit, no gloves. | Verify each ladder landing (1759 down +6400 Z, 1755 up −6400). Down 2848,3513, up 2824,9907, down 2827,3510, up 2857,9917, down 2859,3519 to Queen cavern. | 0/10 | 0 | 0 | — | — |
| `ice-gloves` | 🟡 Pending | scene | Queen cavern near 2866,9956 P0, no 1580, one free slot, trained melee, food and prayer. | Observe Queen 795 defeat, drop and pickup of 1580 ×1. Retrace ladder sequence and cross slide west with gloves. | 0/10 | 0 | 0 | — | — |
| `entrana` | 🟡 Pending | scene | Mainland with 1580, no feather. Remove all monk-restricted carried and equipped items including pickaxe. | Monk 657 at Port Sarim, then 2834,3331 P1 and plank 2415 to P0. Confirm 1580 worn and room for 1583. | 0/10 | 0 | 0 | — | — |
| `fire-feather` | 🟡 Pending | scene | Active quest, Entrana P0 near 2847,3386, 1580 worn, free slot. | Credit kill of Fire Bird 139, take 1583 ×1 wearing 1580 and verify journal possession line. | 0/10 | 0 | 0 | — | — |
| `sarim-return` | 🟡 Pending | scene | Entrana shore, 1583 in inventory. | Monk 658 near 2835,3336, then 3048,3231 P1 and plank 2413 to Port Sarim P0 with 1583 retained. | 0/10 | 0 | 0 | — | — |
| `eel-oil` | 🟡 Pending | scene | 1581 and 97 or their inputs, or the eligible Canifis route, no 1582. | At Herblore 22 verify 227 + 255 → 97, then at 25 verify 97 + 1581 → 1582. Or confirm direct oil pickup. | 0/10 | 0 | 0 | — | — |
| `eel-rod` | 🟡 Pending | scene | 1585 or its inputs. Secure bait 313. Rebuild only deficits. | 307 + 1582 → 1585 + 229 exactly once. Carry 1585 and ≥1 bait 313. | 0/10 | 0 | 0 | — | — |
| `eel-entry` | 🟡 Pending | scene | Adjacent to (2884,3397) P0 with 1585, 313 and dungeon kit. | Descend 1759, verify approach Z + 6400 near (2884,9797). Verify prison doors 2143/2144 crossed past the armour. | 0/10 | 0 | 0 | — | — |
| `eel-jail` | 🟡 Pending | scene | Near 2933,9693 p0 without 1590. | Jailer 201 drops 1591. Verify pickup and use on 2631 at (2931,9690), cross south to (2931,9689) and reach Velrak. | 0/10 | 0 | 0 | — | — |
| `eel-key` | 🟡 Pending | scene | In cell with Velrak 798 and room, no 1590 carried. | Choose where to explore then Yes please! Verify 1590 gained and exit cell. | 0/10 | 0 | 0 | — | — |
| `eel-gate` | 🟡 Pending | scene | Near 2924,9803 p0 with 1590 and dungeon kit. | Use 1590 on 2623. Verify crossing west to (2923,9803) with key, rod and bait retained. | 0/10 | 0 | 0 | — | — |
| `eel-fish` | 🟡 Pending | scene | Fishing 53, 1585 + 313 near NPC 800 at 2889–2891,9766 or loc 2630. Include a banked raw eel. | Bait until +1 raw 2148, −1 bait and 1585 retained. For existing stock verify retrieval with no bait spent. Check journal. | 0/10 | 0 | 0 | — | — |
| `eel-cook` | 🟡 Pending | journal | 2148 carried, Cooking 53. Include return from dungeon and interrupted cooking. | Verify return and 2148 → 2149, cooked eel journal line and safe retention. | 0/10 | 0 | 0 | — | — |
| `phoenix` | 🟡 Pending | journal | J1, Phoenix 10, Varrock, named Black Arm partner | Wind Strike kit ready (556 + 558 ×55 each). Straven 644 at (3246,9780) gives password, J2. | 0/10 | 0 | 0 | — | — |
| `phoenix-outbound` | 🟡 Pending | scene | J2, mainland, 995 ×60 for both fares | Pay 30 once. Land at Brimhaven (2775,3234,1) or Karamja (2956,3143,1), disembark and reach Alfonse (2793,3188,0). | 0/10 | 0 | 0 | — | — |
| `alfonse` | 🟡 Pending | journal | J2, Shrimp and Parrot | Ask Alfonse 793 about Gherkins, J3. | 0/10 | 0 | 0 | — | — |
| `charlie` | 🟡 Pending | journal | J3, kitchen door 2628 (2788,3189) | Cross door, ask Charlie 794 about candlesticks via either Phoenix greeting, J4. | 0/10 | 0 | 0 | — | — |
| `side-key` | 🟡 Pending | scene | J4, kitchen. Black Arm has 1586. | Meet outside, accept exactly 1586 ×1 from named partner. Confirm both balances. | 0/10 | 0 | 0 | — | — |
| `side-room` | 🟡 Pending | scene | J4, restaurant, 1586 ×1 | Cross 2628 as needed, push wall 2629 (2787,3190), use 1586 on 2622 (2781,3197). Prove side room and retained key. | 0/10 | 0 | 0 | — | — |
| `grip` | 🟡 Pending | journal | J4, side room, 556 + 558 ×55 each, Black Arm at cupboard | Confirm Grip 792 in sight near (2777,3198), hits, defeat and Phoenix credit J5. Record public drop 1588. | 0/10 | 0 | 0 | — | — |
| `receive-candle` | 🟡 Pending | scene | J5, partner has looted chest | Exit side room, meet named Black Arm, receive 1577 ×1. Check both inventories. | 0/10 | 0 | 0 | — | — |
| `phoenix-return` | 🟡 Pending | scene | J5, Brimhaven, 1577 ×1 and 995 ×30 | Pay Customs 380 once. Land at Ardougne (2683,3268,1) or Sarim (3032,3217,1), disembark and reach Straven with 1577. | 0/10 | 0 | 0 | — | — |
| `straven` | 🟡 Pending | journal | J5, Straven, 1577 ×1 | Straven takes one 1577, gives 1579 ×1, J6. | 0/10 | 0 | 0 | — | — |
| `black-arm` | 🟡 Pending | journal | J1, Black Arm 4, Varrock, named Phoenix partner | Ask Katrine 642 at (3186,3385) about master thief rank, J7. | 0/10 | 0 | 0 | — | — |
| `black-arm-outbound` | 🟡 Pending | scene | J7, mainland, 995 ×60 for both fares | Pay 30 once. Land at Brimhaven (2775,3234,1) or Karamja (2956,3143,1), disembark and reach Grubor’s door (2811,3170,0). | 0/10 | 0 | 0 | — | — |
| `grubor` | 🟡 Pending | journal | J7, HQ door 2626, Grubor 789 nearby | Choose “Four leaved clover.”, J8. Open again and cross into HQ. | 0/10 | 0 | 0 | — | — |
| `papers` | 🟡 Pending | journal | J8, HQ, one free slot | Volunteer to Trobert 790 at (2806,3174), gain 1584 ×1 and J9. | 0/10 | 0 | 0 | — | — |
| `garv` | 🟡 Pending | journal | J9, mansion, 1584 ×1, plain 1165/1125/1077 worn | Speak to Garv 788 or try door 2627 (2774,3187), J10 with papers retained. Open door and enter. | 0/10 | 0 | 0 | — | — |
| `present-papers` | 🟡 Pending | journal | J10, inside mansion, 1584 ×1 | Grip 792 at (2774,3192) takes one 1584, J11. | 0/10 | 0 | 0 | — | — |
| `misc-key` | 🟡 Pending | scene | J11, Grip, free slot | Ask about duties then work now. Receive 1586 ×1. | 0/10 | 0 | 0 | — | — |
| `give-key` | 🟡 Pending | scene | J11, 1586 ×1, Phoenix J4 | Exit mansion. Deliver exactly one 1586 to named Phoenix and confirm both balances. | 0/10 | 0 | 0 | — | — |
| `cupboard` | 🟡 Pending | scene | J11, mansion, Phoenix ready in side room | Open 2635 or search 2636 (2775,3196). Choose quick look. Verify Grip moves near (2777,3198). | 0/10 | 0 | 0 | — | — |
| `keyring` | 🟡 Pending | scene | J11, cupboard lure and Phoenix attack underway | Observe Grip defeat. Collect public 1588 ×1 before another player. Verify inventory. | 0/10 | 0 | 0 | — | — |
| `treasure` | 🟡 Pending | scene | J11, mansion, 1588 ×1 | Use 1588 on 2621 (2764,3197), verify crossing and key retained. | 0/10 | 0 | 0 | — | — |
| `chest` | 🟡 Pending | journal | J11, treasure room, no 1577 anywhere, two free slots | Open 2632 then search 2633 (2766,3199), gain 1577 ×2 and J12. | 0/10 | 0 | 0 | — | — |
| `share-candle` | 🟡 Pending | scene | J12, treasure room, 1577 ×2 | Exit treasure room and mansion. Give one 1577 to named Phoenix, verify one each. | 0/10 | 0 | 0 | — | — |
| `black-arm-return` | 🟡 Pending | scene | J12, Brimhaven, 1577 ×1 and 995 ×30 | Pay Customs 380 once. Land at Ardougne (2683,3268,1) or Sarim (3032,3217,1), disembark and reach Katrine with 1577. | 0/10 | 0 | 0 | — | — |
| `katrine` | 🟡 Pending | journal | J12, Katrine, 1577 ×1 | Katrine takes one 1577, gives 1579 ×1, J13. | 0/10 | 0 | 0 | — | — |

### Overlapping checkpoint pairs

| Cohort | Status | Kind | Seeded entry | Required observations in order | Fresh passes | Expected blocks | Failures | Evidence | Stage report |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `preflight--accept` | 🟡 Pending | pair | P0 (2904,3510), J0, either gang, 55 QP. Empty or full pack. | Confirm Shield, Lost City, Merlin and Dragon complete. Preserve QP, J0, tile and kit. → Apply to Achietties 796. Confirm J1, exit hints, read the three objectives, QP unchanged. | 0/10 | 0 | 0 | — | — |
| `accept--ice-kit` | 🟡 Pending | pair | Eligible J0, P0 (2904,3510), 55 QP. | Apply to Achietties 796. Confirm J1, exit hints, read the three objectives, QP unchanged. → With 1580 go to Entrana. Otherwise Mining 50, one usable pick, 8 meals, prayer and free space at (2837,3517) P0. | 0/10 | 0 | 0 | — | — |
| `accept--eel-kit` | 🟡 Pending | pair | Eligible J0, P0 (2904,3510), 55 QP. | Apply to Achietties 796. Confirm J1, exit hints, read the three objectives, QP unchanged. → Gerrant 558 (3013,3225) gives 1581, select Canifis drop route or confirm 1581, 1582, 1585, 2148 or 2149 already owned. | 0/10 | 0 | 0 | — | — |
| `ice-kit--rockslide` | 🟡 Pending | pair | Heroes active at guild, 1583 absent. Check pack, worn and bank for 1580. | With 1580 go to Entrana. Otherwise Mining 50, one usable pick, 8 meals, prayer and free space at (2837,3517) P0. → Mine (op2) and confirm forced move east of slide with pickaxe retained. | 0/10 | 0 | 0 | — | — |
| `ice-kit--entrana` | 🟡 Pending | pair | Heroes active at guild, 1583 absent. Check pack, worn and bank for 1580. | With 1580 go to Entrana. Otherwise Mining 50, one usable pick, 8 meals, prayer and free space at (2837,3517) P0. → Monk 657 at Port Sarim, then 2834,3331 P1 and plank 2415 to P0. Confirm 1580 worn and room for 1583. | 0/10 | 0 | 0 | — | — |
| `rockslide--ice-lair` | 🟡 Pending | pair | West of 2634 at 2838,3517 P0, Mining 50 and pickaxe. | Mine (op2) and confirm forced move east of slide with pickaxe retained. → Verify each ladder landing (1759 down +6400 Z, 1755 up −6400). Down 2848,3513, up 2824,9907, down 2827,3510, up 2857,9917, down 2859,3519 to Queen cavern. | 0/10 | 0 | 0 | — | — |
| `ice-lair--ice-gloves` | 🟡 Pending | pair | East of slide P0, fight kit, no gloves. | Verify each ladder landing (1759 down +6400 Z, 1755 up −6400). Down 2848,3513, up 2824,9907, down 2827,3510, up 2857,9917, down 2859,3519 to Queen cavern. → Observe Queen 795 defeat, drop and pickup of 1580 ×1. Retrace ladder sequence and cross slide west with gloves. | 0/10 | 0 | 0 | — | — |
| `ice-gloves--entrana` | 🟡 Pending | pair | Queen cavern near 2866,9956 P0, no 1580, one free slot, trained melee, food and prayer. | Observe Queen 795 defeat, drop and pickup of 1580 ×1. Retrace ladder sequence and cross slide west with gloves. → Monk 657 at Port Sarim, then 2834,3331 P1 and plank 2415 to P0. Confirm 1580 worn and room for 1583. | 0/10 | 0 | 0 | — | — |
| `entrana--fire-feather` | 🟡 Pending | pair | Mainland with 1580, no feather. Remove all monk-restricted carried and equipped items including pickaxe. | Monk 657 at Port Sarim, then 2834,3331 P1 and plank 2415 to P0. Confirm 1580 worn and room for 1583. → Credit kill of Fire Bird 139, take 1583 ×1 wearing 1580 and verify journal possession line. | 0/10 | 0 | 0 | — | — |
| `fire-feather--sarim-return` | 🟡 Pending | pair | Active quest, Entrana P0 near 2847,3386, 1580 worn, free slot. | Credit kill of Fire Bird 139, take 1583 ×1 wearing 1580 and verify journal possession line. → Monk 658 near 2835,3336, then 3048,3231 P1 and plank 2413 to Port Sarim P0 with 1583 retained. | 0/10 | 0 | 0 | — | — |
| `sarim-return--eel-kit` | 🟡 Pending | pair | Entrana shore, 1583 in inventory. | Monk 658 near 2835,3336, then 3048,3231 P1 and plank 2413 to Port Sarim P0 with 1583 retained. → Gerrant 558 (3013,3225) gives 1581, select Canifis drop route or confirm 1581, 1582, 1585, 2148 or 2149 already owned. | 0/10 | 0 | 0 | — | — |
| `eel-kit--eel-oil` | 🟡 Pending | pair | Active J1, feather secured. At Port Sarim, check bank, worn and carried for eel or intermediates. | Gerrant 558 (3013,3225) gives 1581, select Canifis drop route or confirm 1581, 1582, 1585, 2148 or 2149 already owned. → At Herblore 22 verify 227 + 255 → 97, then at 25 verify 97 + 1581 → 1582. Or confirm direct oil pickup. | 0/10 | 0 | 0 | — | — |
| `eel-kit--eel-rod` | 🟡 Pending | pair | Active J1, feather secured. At Port Sarim, check bank, worn and carried for eel or intermediates. | Gerrant 558 (3013,3225) gives 1581, select Canifis drop route or confirm 1581, 1582, 1585, 2148 or 2149 already owned. → 307 + 1582 → 1585 + 229 exactly once. Carry 1585 and ≥1 bait 313. | 0/10 | 0 | 0 | — | — |
| `eel-kit--eel-entry` | 🟡 Pending | pair | Active J1, feather secured. At Port Sarim, check bank, worn and carried for eel or intermediates. | Gerrant 558 (3013,3225) gives 1581, select Canifis drop route or confirm 1581, 1582, 1585, 2148 or 2149 already owned. → Descend 1759, verify approach Z + 6400 near (2884,9797). Verify prison doors 2143/2144 crossed past the armour. | 0/10 | 0 | 0 | — | — |
| `eel-kit--eel-cook` | 🟡 Pending | pair | Active J1, feather secured. At Port Sarim, check bank, worn and carried for eel or intermediates. | Gerrant 558 (3013,3225) gives 1581, select Canifis drop route or confirm 1581, 1582, 1585, 2148 or 2149 already owned. → Verify return and 2148 → 2149, cooked eel journal line and safe retention. | 0/10 | 0 | 0 | — | — |
| `eel-kit--phoenix` | 🟡 Pending | pair | Active J1, feather secured. At Port Sarim, check bank, worn and carried for eel or intermediates. | Gerrant 558 (3013,3225) gives 1581, select Canifis drop route or confirm 1581, 1582, 1585, 2148 or 2149 already owned. → Wind Strike kit ready (556 + 558 ×55 each). Straven 644 at (3246,9780) gives password, J2. | 0/10 | 0 | 0 | — | — |
| `eel-kit--black-arm` | 🟡 Pending | pair | Active J1, feather secured. At Port Sarim, check bank, worn and carried for eel or intermediates. | Gerrant 558 (3013,3225) gives 1581, select Canifis drop route or confirm 1581, 1582, 1585, 2148 or 2149 already owned. → Ask Katrine 642 at (3186,3385) about master thief rank, J7. | 0/10 | 0 | 0 | — | — |
| `eel-oil--eel-rod` | 🟡 Pending | pair | 1581 and 97 or their inputs, or the eligible Canifis route, no 1582. | At Herblore 22 verify 227 + 255 → 97, then at 25 verify 97 + 1581 → 1582. Or confirm direct oil pickup. → 307 + 1582 → 1585 + 229 exactly once. Carry 1585 and ≥1 bait 313. | 0/10 | 0 | 0 | — | — |
| `eel-rod--eel-entry` | 🟡 Pending | pair | 1585 or its inputs. Secure bait 313. Rebuild only deficits. | 307 + 1582 → 1585 + 229 exactly once. Carry 1585 and ≥1 bait 313. → Descend 1759, verify approach Z + 6400 near (2884,9797). Verify prison doors 2143/2144 crossed past the armour. | 0/10 | 0 | 0 | — | — |
| `eel-rod--eel-fish` | 🟡 Pending | pair | 1585 or its inputs. Secure bait 313. Rebuild only deficits. | 307 + 1582 → 1585 + 229 exactly once. Carry 1585 and ≥1 bait 313. → Bait until +1 raw 2148, −1 bait and 1585 retained. For existing stock verify retrieval with no bait spent. Check journal. | 0/10 | 0 | 0 | — | — |
| `eel-entry--eel-jail` | 🟡 Pending | pair | Adjacent to (2884,3397) P0 with 1585, 313 and dungeon kit. | Descend 1759, verify approach Z + 6400 near (2884,9797). Verify prison doors 2143/2144 crossed past the armour. → Jailer 201 drops 1591. Verify pickup and use on 2631 at (2931,9690), cross south to (2931,9689) and reach Velrak. | 0/10 | 0 | 0 | — | — |
| `eel-entry--eel-gate` | 🟡 Pending | pair | Adjacent to (2884,3397) P0 with 1585, 313 and dungeon kit. | Descend 1759, verify approach Z + 6400 near (2884,9797). Verify prison doors 2143/2144 crossed past the armour. → Use 1590 on 2623. Verify crossing west to (2923,9803) with key, rod and bait retained. | 0/10 | 0 | 0 | — | — |
| `eel-jail--eel-key` | 🟡 Pending | pair | Near 2933,9693 p0 without 1590. | Jailer 201 drops 1591. Verify pickup and use on 2631 at (2931,9690), cross south to (2931,9689) and reach Velrak. → Choose where to explore then Yes please! Verify 1590 gained and exit cell. | 0/10 | 0 | 0 | — | — |
| `eel-key--eel-gate` | 🟡 Pending | pair | In cell with Velrak 798 and room, no 1590 carried. | Choose where to explore then Yes please! Verify 1590 gained and exit cell. → Use 1590 on 2623. Verify crossing west to (2923,9803) with key, rod and bait retained. | 0/10 | 0 | 0 | — | — |
| `eel-gate--eel-fish` | 🟡 Pending | pair | Near 2924,9803 p0 with 1590 and dungeon kit. | Use 1590 on 2623. Verify crossing west to (2923,9803) with key, rod and bait retained. → Bait until +1 raw 2148, −1 bait and 1585 retained. For existing stock verify retrieval with no bait spent. Check journal. | 0/10 | 0 | 0 | — | — |
| `eel-fish--eel-cook` | 🟡 Pending | pair | Fishing 53, 1585 + 313 near NPC 800 at 2889–2891,9766 or loc 2630. Include a banked raw eel. | Bait until +1 raw 2148, −1 bait and 1585 retained. For existing stock verify retrieval with no bait spent. Check journal. → Verify return and 2148 → 2149, cooked eel journal line and safe retention. | 0/10 | 0 | 0 | — | — |
| `eel-cook--phoenix` | 🟡 Pending | pair | 2148 carried, Cooking 53. Include return from dungeon and interrupted cooking. | Verify return and 2148 → 2149, cooked eel journal line and safe retention. → Wind Strike kit ready (556 + 558 ×55 each). Straven 644 at (3246,9780) gives password, J2. | 0/10 | 0 | 0 | — | — |
| `eel-cook--black-arm` | 🟡 Pending | pair | 2148 carried, Cooking 53. Include return from dungeon and interrupted cooking. | Verify return and 2148 → 2149, cooked eel journal line and safe retention. → Ask Katrine 642 at (3186,3385) about master thief rank, J7. | 0/10 | 0 | 0 | — | — |
| `phoenix--phoenix-outbound` | 🟡 Pending | pair | J1, Phoenix 10, Varrock, named Black Arm partner | Wind Strike kit ready (556 + 558 ×55 each). Straven 644 at (3246,9780) gives password, J2. → Pay 30 once. Land at Brimhaven (2775,3234,1) or Karamja (2956,3143,1), disembark and reach Alfonse (2793,3188,0). | 0/10 | 0 | 0 | — | — |
| `phoenix-outbound--alfonse` | 🟡 Pending | pair | J2, mainland, 995 ×60 for both fares | Pay 30 once. Land at Brimhaven (2775,3234,1) or Karamja (2956,3143,1), disembark and reach Alfonse (2793,3188,0). → Ask Alfonse 793 about Gherkins, J3. | 0/10 | 0 | 0 | — | — |
| `alfonse--charlie` | 🟡 Pending | pair | J2, Shrimp and Parrot | Ask Alfonse 793 about Gherkins, J3. → Cross door, ask Charlie 794 about candlesticks via either Phoenix greeting, J4. | 0/10 | 0 | 0 | — | — |
| `charlie--side-key` | 🟡 Pending | pair | J3, kitchen door 2628 (2788,3189) | Cross door, ask Charlie 794 about candlesticks via either Phoenix greeting, J4. → Meet outside, accept exactly 1586 ×1 from named partner. Confirm both balances. | 0/10 | 0 | 0 | — | — |
| `side-key--side-room` | 🟡 Pending | pair | J4, kitchen. Black Arm has 1586. | Meet outside, accept exactly 1586 ×1 from named partner. Confirm both balances. → Cross 2628 as needed, push wall 2629 (2787,3190), use 1586 on 2622 (2781,3197). Prove side room and retained key. | 0/10 | 0 | 0 | — | — |
| `side-room--grip` | 🟡 Pending | pair | J4, restaurant, 1586 ×1 | Cross 2628 as needed, push wall 2629 (2787,3190), use 1586 on 2622 (2781,3197). Prove side room and retained key. → Confirm Grip 792 in sight near (2777,3198), hits, defeat and Phoenix credit J5. Record public drop 1588. | 0/10 | 0 | 0 | — | — |
| `grip--receive-candle` | 🟡 Pending | pair | J4, side room, 556 + 558 ×55 each, Black Arm at cupboard | Confirm Grip 792 in sight near (2777,3198), hits, defeat and Phoenix credit J5. Record public drop 1588. → Exit side room, meet named Black Arm, receive 1577 ×1. Check both inventories. | 0/10 | 0 | 0 | — | — |
| `receive-candle--phoenix-return` | 🟡 Pending | pair | J5, partner has looted chest | Exit side room, meet named Black Arm, receive 1577 ×1. Check both inventories. → Pay Customs 380 once. Land at Ardougne (2683,3268,1) or Sarim (3032,3217,1), disembark and reach Straven with 1577. | 0/10 | 0 | 0 | — | — |
| `phoenix-return--straven` | 🟡 Pending | pair | J5, Brimhaven, 1577 ×1 and 995 ×30 | Pay Customs 380 once. Land at Ardougne (2683,3268,1) or Sarim (3032,3217,1), disembark and reach Straven with 1577. → Straven takes one 1577, gives 1579 ×1, J6. | 0/10 | 0 | 0 | — | — |
| `straven--reward` | 🟡 Pending | pair | J5, Straven, 1577 ×1 | Straven takes one 1577, gives 1579 ×1, J6. → Remove one each, J15, +1 QP. Close scroll and dialogue. Verify reload and clean exit. | 0/10 | 0 | 0 | — | — |
| `black-arm--disguise` | 🟡 Pending | pair | J1, Black Arm 4, Varrock, named Phoenix partner | Ask Katrine 642 at (3186,3385) about master thief rank, J7. → Wear plain 1165, 1125 and 1077 together. Reserve both fares. | 0/10 | 0 | 0 | — | — |
| `disguise--black-arm-outbound` | 🟡 Pending | pair | J7, mainland bank, Defence ≥10 | Wear plain 1165, 1125 and 1077 together. Reserve both fares. → Pay 30 once. Land at Brimhaven (2775,3234,1) or Karamja (2956,3143,1), disembark and reach Grubor’s door (2811,3170,0). | 0/10 | 0 | 0 | — | — |
| `black-arm-outbound--grubor` | 🟡 Pending | pair | J7, mainland, 995 ×60 for both fares | Pay 30 once. Land at Brimhaven (2775,3234,1) or Karamja (2956,3143,1), disembark and reach Grubor’s door (2811,3170,0). → Choose “Four leaved clover.”, J8. Open again and cross into HQ. | 0/10 | 0 | 0 | — | — |
| `grubor--papers` | 🟡 Pending | pair | J7, HQ door 2626, Grubor 789 nearby | Choose “Four leaved clover.”, J8. Open again and cross into HQ. → Volunteer to Trobert 790 at (2806,3174), gain 1584 ×1 and J9. | 0/10 | 0 | 0 | — | — |
| `papers--garv` | 🟡 Pending | pair | J8, HQ, one free slot | Volunteer to Trobert 790 at (2806,3174), gain 1584 ×1 and J9. → Speak to Garv 788 or try door 2627 (2774,3187), J10 with papers retained. Open door and enter. | 0/10 | 0 | 0 | — | — |
| `garv--present-papers` | 🟡 Pending | pair | J9, mansion, 1584 ×1, plain 1165/1125/1077 worn | Speak to Garv 788 or try door 2627 (2774,3187), J10 with papers retained. Open door and enter. → Grip 792 at (2774,3192) takes one 1584, J11. | 0/10 | 0 | 0 | — | — |
| `present-papers--misc-key` | 🟡 Pending | pair | J10, inside mansion, 1584 ×1 | Grip 792 at (2774,3192) takes one 1584, J11. → Ask about duties then work now. Receive 1586 ×1. | 0/10 | 0 | 0 | — | — |
| `misc-key--give-key` | 🟡 Pending | pair | J11, Grip, free slot | Ask about duties then work now. Receive 1586 ×1. → Exit mansion. Deliver exactly one 1586 to named Phoenix and confirm both balances. | 0/10 | 0 | 0 | — | — |
| `give-key--cupboard` | 🟡 Pending | pair | J11, 1586 ×1, Phoenix J4 | Exit mansion. Deliver exactly one 1586 to named Phoenix and confirm both balances. → Open 2635 or search 2636 (2775,3196). Choose quick look. Verify Grip moves near (2777,3198). | 0/10 | 0 | 0 | — | — |
| `cupboard--keyring` | 🟡 Pending | pair | J11, mansion, Phoenix ready in side room | Open 2635 or search 2636 (2775,3196). Choose quick look. Verify Grip moves near (2777,3198). → Observe Grip defeat. Collect public 1588 ×1 before another player. Verify inventory. | 0/10 | 0 | 0 | — | — |
| `keyring--treasure` | 🟡 Pending | pair | J11, cupboard lure and Phoenix attack underway | Observe Grip defeat. Collect public 1588 ×1 before another player. Verify inventory. → Use 1588 on 2621 (2764,3197), verify crossing and key retained. | 0/10 | 0 | 0 | — | — |
| `treasure--chest` | 🟡 Pending | pair | J11, mansion, 1588 ×1 | Use 1588 on 2621 (2764,3197), verify crossing and key retained. → Open 2632 then search 2633 (2766,3199), gain 1577 ×2 and J12. | 0/10 | 0 | 0 | — | — |
| `chest--share-candle` | 🟡 Pending | pair | J11, treasure room, no 1577 anywhere, two free slots | Open 2632 then search 2633 (2766,3199), gain 1577 ×2 and J12. → Exit treasure room and mansion. Give one 1577 to named Phoenix, verify one each. | 0/10 | 0 | 0 | — | — |
| `share-candle--black-arm-return` | 🟡 Pending | pair | J12, treasure room, 1577 ×2 | Exit treasure room and mansion. Give one 1577 to named Phoenix, verify one each. → Pay Customs 380 once. Land at Ardougne (2683,3268,1) or Sarim (3032,3217,1), disembark and reach Katrine with 1577. | 0/10 | 0 | 0 | — | — |
| `black-arm-return--katrine` | 🟡 Pending | pair | J12, Brimhaven, 1577 ×1 and 995 ×30 | Pay Customs 380 once. Land at Ardougne (2683,3268,1) or Sarim (3032,3217,1), disembark and reach Katrine with 1577. → Katrine takes one 1577, gives 1579 ×1, J13. | 0/10 | 0 | 0 | — | — |
| `katrine--reward` | 🟡 Pending | pair | J12, Katrine, 1577 ×1 | Katrine takes one 1577, gives 1579 ×1, J13. → Remove one each, J15, +1 QP. Close scroll and dialogue. Verify reload and clean exit. | 0/10 | 0 | 0 | — | — |

### Completion and rerun

| Cohort | Status | Kind | Seeded entry | Required observations in order | Fresh passes | Expected blocks | Failures | Evidence | Stage report |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `reward` | 🟡 Pending | finish | J6 or J13, Achietties 796, P0 (2904,3510). One each of 1583, 2149, 1579. | Remove one each, J15, +1 QP. Close scroll and dialogue. Verify reload and clean exit. | 0/10 | 0 | 0 | — | — |
| `rerun` | 🟡 Pending | finish | J15 on reload with QP and XP recorded. | Exit cleanly with unchanged QP, XP and items, no open UI or duplicate reward. | 0/10 | 0 | 0 | — | — |
| `end-to-end` | 🟡 Pending | lifecycle | P0 (2904,3510), J0, either gang, 55 QP. Empty or full pack. | Complete Heroes’ Quest from either gang with a named opposite-gang partner. Verify the three-item exchange, J15, +1 QP, closed UI, clean exit and a safe rerun. | — | 0 | 0 | — | — |

## Coverage and replay

[Scenario matrix](./suite.json) · [Setup and replay command](./README.md#local-replay). Wire each subsequent fixture and fault before planning that group. Run adjacent pairs in one invocation with both handoffs, then both partner roles and an independent completed-account rerun. Keep failures and interrupted probes even when the counter resets. No live incident supplied.

## Test reports

[Stage report](./stage-reports/preflight.md) · [clean](./test-reports/clean.md) · [Q01](./test-reports/Q01.md) · [I01](./test-reports/I01.md) · [R02](./test-reports/R02.md)

I02 and C01 gameplay evidence pending. Record results in the item matrix and per-test reports.

## Evidence and readiness

- [x] Validate the updated handoff with `check-handoff` and verify its local commands on the named checkout.
- [ ] Verify structured audit logs from entry through recovery, handoffs and terminal outcomes.
- [ ] Specify every feasible source and its dependencies per item. Reuse shared requirements, add missing sources globally with regression tests and link the changes here.
- [ ] Pass an `I02` case per source with earlier routes unavailable. Force depleted, missing and short stock, contention and single-source restock where applicable. Verify the exact remaining quantity and the next handoff in the same run. Link receipts for each row.
- [ ] Prove any no-source block separately. A temporary shortage, a stocked success or an expected block cannot satisfy a fallback case.
- [ ] Verify death and catastrophic loss recovery in one invocation, including repeated deaths, replacement supplies and the next handoff. Exiting on death fails this check.
- [ ] Verify there is no scheduled timeout in the script or gameplay harness. Confirm a delayed effect still advances the run.
- [ ] Record the candidate commit, script and helper checksums, engine revision, and receipt links. Update the stage report and the reports for the tests that ran.
- [ ] Verify all required individual cohorts and adjacent pairs with ten fresh accounts on one candidate. Record expected blocks separately.
- [ ] Run the local `end-to-end` cohort and verify completion, clean stop or next work cycle, and safe rerun.
- [ ] Record local readiness and the user-directed Fleet Desk or production verification separately.
