# Item acquisition and replacement

The [manifest](suite.json) is the executable specification. These are proposed tests, pending source review and gameplay proof. The [quest code](../../../tasks/quests/heroes-quest.ts) checks admission, accepts the quest and prepares the ice kit. [Tool cases](pickaxe-cases.md) and [food and funding cases](meal-cases.md) document pending routes. Reuse the [planner](../../../requirements.ts), [supplies](../../../tasks/supply-requirements.ts) and [coin routes](../../../tasks/coin-supply.ts). Extend shared sources with [regressions](../../../tasks/supply-requirements.test.ts) before enabling each consumer. Keep journal-specific interactions in the quest. See [combat](combat-sources.md), [eel](eel-sources.md) and [route notes](README.md#route-and-recovery).

Read each group in priority order. Require each earlier candidate to be unavailable in the source test. Alternate meal choices, tools and routes are substitutes. Check carried, worn and banked counts first. Verify a real deficit, including the remaining live price for purchases. Test empty, short, missing, contested, lost and replenished supplies. Record the exact source tick, observed count before consumption, next effect and saved state. A map or shop entry still needs eligibility and reachability checks. Apply [I02](../../../../docs/agents/script-project.md#specify-and-test-item-fallbacks) to every eligible case. Record exclusions with evidence.

## Reading and updating the results

The links record individual runs on their original revisions. See [fixture coverage](fixture-coverage.md) for setup availability and [qualification checks](checks.md) for live gates. Record each new result in its source row. Keep previous evidence alongside it. Run `python3 -B control/bench/projects/heroes-quest/item_fallbacks.py` from the repository root to check for drift. Use `--write` to regenerate the ranked entries from the manifest.

### accept--ice-kit 1583

The [J0 pickup rule](../../../../server/content/scripts/quests/quest_hero/scripts/objs/fire_feather.rs2) prevents collecting the feather before acceptance. The previous admission table pointed to these five **single-stage J1** probes. Their [first](evidence/ice-kit-ice-t1.json), [second](evidence/ice-kit-ice-t2.json) and [fourth](evidence/ice-kit-ice-t4.json) indexes all record `ice-kit`. Paired admission and the [J1 feather sources](#ice-kit-1583) require independent I02 evidence.

| Historical case | Source | Recorded result |
| --- | --- | --- |
| gloves-carried | pack | [Probe pass · 271781713771082](evidence/ice-kit-ice-t1/001.json) |
| gloves-worn | worn | [Probe pass · 131832684206333](evidence/ice-kit-ice-t1/001.json) |
| gloves-banked | bank | [Probe pass · 214376610260276](evidence/ice-kit-ice-t4/001.json) |
| feather-carried | pack | [Probe pass · 180757821862221](evidence/ice-kit-ice-t1/001.json) |
| feather-banked | bank | [Probe pass · 264857023025929](evidence/ice-kit-ice-t2/001.json) |

<!-- item-fallbacks:start -->

## Source index

The [suite](suite.json) declares 197 item rows for 99 distinct IDs across 70 stages and pairs. Its 1,637 ranked source cases include 1,167 individual checks and 470 paired checks.

| Stage or pair | Item ID × quantity | Sources |
| --- | --- | ---: |
| ice-kit | [1265 × 1](#ice-kit-1265) · [1267 × 1](#ice-kit-1267) · [1269 × 1](#ice-kit-1269) · [1273 × 1](#ice-kit-1273) · [1271 × 1](#ice-kit-1271) · [1275 × 1](#ice-kit-1275) · [466 × 1](#ice-kit-466) · [480 × 1](#ice-kit-480) · [468 × 1](#ice-kit-468) · [482 × 1](#ice-kit-482) · [470 × 1](#ice-kit-470) · [484 × 1](#ice-kit-484) · [472 × 1](#ice-kit-472) · [486 × 1](#ice-kit-486) · [474 × 1](#ice-kit-474) · [488 × 1](#ice-kit-488) · [476 × 1](#ice-kit-476) · [490 × 1](#ice-kit-490) · [478 × 1](#ice-kit-478) · [1580 × 1](#ice-kit-1580) · [1891 × 1](#ice-kit-1891) · [2142 × 1](#ice-kit-2142) · [361 × 1](#ice-kit-361) · [379 × 1](#ice-kit-379) · [373 × 1](#ice-kit-373) · [2140 × 1](#ice-kit-2140) · [329 × 1](#ice-kit-329) · [333 × 1](#ice-kit-333) · [385 × 1](#ice-kit-385) · [1893 × 1](#ice-kit-1893) · [1895 × 1](#ice-kit-1895) · [2132 × 1](#ice-kit-2132) · [2138 × 1](#ice-kit-2138) · [2134 × 1](#ice-kit-2134) · [2136 × 1](#ice-kit-2136) · [331 × 1](#ice-kit-331) · [335 × 1](#ice-kit-335) · [359 × 1](#ice-kit-359) · [371 × 1](#ice-kit-371) · [377 × 1](#ice-kit-377) · [383 × 1](#ice-kit-383) · [309 × 1](#ice-kit-309) · [314 × 1](#ice-kit-314) · [311 × 1](#ice-kit-311) · [301 × 1](#ice-kit-301) · [1889 × 1](#ice-kit-1889) · [1887 × 1](#ice-kit-1887) · [1949 × 1](#ice-kit-1949) · [1944 × 1](#ice-kit-1944) · [1927 × 1](#ice-kit-1927) · [1933 × 1](#ice-kit-1933) · [1947 × 1](#ice-kit-1947) · [1925 × 1](#ice-kit-1925) · [1931 × 1](#ice-kit-1931) · [995 × 12](#ice-kit-995) · [1583 × 1](#ice-kit-1583) | 462 |
| ice-gloves | [1580 × 1](#ice-gloves-1580) | 2 |
| ice-lair--ice-gloves | [1580 × 1](#ice-lair--ice-gloves-1580) | 2 |
| entrana | [1580 × 1](#entrana-1580) | 4 |
| ice-gloves--entrana | [1580 × 1](#ice-gloves--entrana-1580) | 1 |
| ice-kit--entrana | [1580 × 1](#ice-kit--entrana-1580) | 3 |
| fire-feather | [1583 × 1](#fire-feather-1583) | 2 |
| sarim-return | [1583 × 1](#sarim-return-1583) | 3 |
| entrana--fire-feather | [1583 × 1](#entrana--fire-feather-1583) | 2 |
| fire-feather--sarim-return | [1583 × 1](#fire-feather--sarim-return-1583) | 2 |
| eel-kit | [1581 × 1](#eel-kit-1581) | 4 |
| sarim-return--eel-kit | [1581 × 1](#sarim-return--eel-kit-1581) | 4 |
| eel-oil | [1582 × 1](#eel-oil-1582) · [2952 × 1](#eel-oil-2952) · [97 × 1](#eel-oil-97) · [255 × 1](#eel-oil-255) · [205 × 1](#eel-oil-205) · [3261 × 1](#eel-oil-3261) · [993 × 1](#eel-oil-993) · [227 × 1](#eel-oil-227) · [229 × 1](#eel-oil-229) · [1785 × 1](#eel-oil-1785) · [1775 × 1](#eel-oil-1775) · [1783 × 1](#eel-oil-1783) · [1925 × 1](#eel-oil-1925) · [1781 × 1](#eel-oil-1781) · [401 × 1](#eel-oil-401) · [305 × 1](#eel-oil-305) · [256 × 1](#eel-oil-256) · [556 × 8](#eel-oil-556) · [558 × 8](#eel-oil-558) · [1436 × 1](#eel-oil-1436) · [1438 × 1](#eel-oil-1438) · [1448 × 1](#eel-oil-1448) · [3408 × 1](#eel-oil-3408) · [3410 × 1](#eel-oil-3410) · [3412 × 1](#eel-oil-3412) · [3414 × 1](#eel-oil-3414) · [995 × 1](#eel-oil-995) | 347 |
| eel-kit--eel-oil | [1582 × 1](#eel-kit--eel-oil-1582) | 1 |
| eel-rod | [307 × 1](#eel-rod-307) · [313 × 1](#eel-rod-313) · [1585 × 1](#eel-rod-1585) · [995 × 1](#eel-rod-995) | 51 |
| eel-oil--eel-rod | [307 × 1](#eel-oil--eel-rod-307) · [1585 × 1](#eel-oil--eel-rod-1585) | 2 |
| eel-kit--eel-rod | [307 × 1](#eel-kit--eel-rod-307) · [1585 × 1](#eel-kit--eel-rod-1585) | 2 |
| eel-entry | [1540 × 1](#eel-entry-1540) | 4 |
| eel-kit--eel-entry | [1540 × 1](#eel-kit--eel-entry-1540) | 4 |
| eel-rod--eel-entry | [1540 × 1](#eel-rod--eel-entry-1540) | 4 |
| eel-jail | [1591 × 1](#eel-jail-1591) | 4 |
| eel-entry--eel-jail | [1591 × 1](#eel-entry--eel-jail-1591) | 4 |
| eel-key | [1590 × 1](#eel-key-1590) | 5 |
| eel-jail--eel-key | [1590 × 1](#eel-jail--eel-key-1590) | 2 |
| eel-gate | [1590 × 1](#eel-gate-1590) | 1 |
| eel-entry--eel-gate | [1590 × 1](#eel-entry--eel-gate-1590) | 2 |
| eel-key--eel-gate | [1590 × 1](#eel-key--eel-gate-1590) | 1 |
| eel-fish | [2148 × 1](#eel-fish-2148) · [946 × 1](#eel-fish-946) | 31 |
| eel-gate--eel-fish | [2148 × 1](#eel-gate--eel-fish-2148) | 1 |
| eel-cook | [2149 × 1](#eel-cook-2149) | 5 |
| eel-fish--eel-cook | [2149 × 1](#eel-fish--eel-cook-2149) | 1 |
| eel-kit--eel-cook | [2149 × 1](#eel-kit--eel-cook-2149) | 1 |
| phoenix | [556 × 55](#phoenix-556) · [558 × 55](#phoenix-558) · [1436 × 1](#phoenix-1436) · [1438 × 1](#phoenix-1438) · [1448 × 1](#phoenix-1448) · [995 × 1](#phoenix-995) | 80 |
| phoenix-outbound | [995 × 60](#phoenix-outbound-995) | 16 |
| side-key | [1586 × 1](#side-key-1586) | 5 |
| receive-candle | [1577 × 1](#receive-candle-1577) | 5 |
| phoenix-return | [995 × 30](#phoenix-return-995) | 14 |
| straven | [1579 × 1](#straven-1579) | 4 |
| disguise | [1165 × 1](#disguise-1165) · [1125 × 1](#disguise-1125) · [1077 × 1](#disguise-1077) · [995 × 1372](#disguise-995) | 39 |
| black-arm-outbound | [995 × 60](#black-arm-outbound-995) | 16 |
| papers | [1584 × 1](#papers-1584) | 4 |
| misc-key | [1586 × 1](#misc-key-1586) | 4 |
| keyring | [1588 × 1](#keyring-1588) | 4 |
| chest | [1577 × 2](#chest-1577) | 4 |
| black-arm-return | [995 × 30](#black-arm-return-995) | 19 |
| katrine | [1577 × 1](#katrine-1577) · [1579 × 1](#katrine-1579) | 10 |
| reward | [1583 × 1](#reward-1583) · [2149 × 1](#reward-2149) · [1579 × 1](#reward-1579) | 10 |
| accept--ice-kit | [1580 × 1](#accept--ice-kit-1580) · [1265 × 1](#accept--ice-kit-1265) · [1267 × 1](#accept--ice-kit-1267) · [1269 × 1](#accept--ice-kit-1269) · [1273 × 1](#accept--ice-kit-1273) · [1271 × 1](#accept--ice-kit-1271) · [1275 × 1](#accept--ice-kit-1275) | 21 |
| phoenix--phoenix-outbound | [556 × 55](#phoenix--phoenix-outbound-556) · [558 × 55](#phoenix--phoenix-outbound-558) · [1436 × 1](#phoenix--phoenix-outbound-1436) · [1438 × 1](#phoenix--phoenix-outbound-1438) · [1448 × 1](#phoenix--phoenix-outbound-1448) · [995 × 60](#phoenix--phoenix-outbound-995) | 80 |
| phoenix-outbound--alfonse | [995 × 60](#phoenix-outbound--alfonse-995) | 16 |
| phoenix-return--straven | [995 × 30](#phoenix-return--straven-995) · [1579 × 1](#phoenix-return--straven-1579) | 15 |
| black-arm--disguise | [1165 × 1](#black-arm--disguise-1165) · [1125 × 1](#black-arm--disguise-1125) · [1077 × 1](#black-arm--disguise-1077) · [995 × 1372](#black-arm--disguise-995) | 39 |
| disguise--black-arm-outbound | [995 × 60](#disguise--black-arm-outbound-995) | 16 |
| grubor--papers | [1584 × 1](#grubor--papers-1584) | 4 |
| present-papers--misc-key | [1586 × 1](#present-papers--misc-key-1586) | 4 |
| treasure--chest | [1577 × 2](#treasure--chest-1577) | 4 |
| black-arm-return--katrine | [1577 × 1](#black-arm-return--katrine-1577) · [1579 × 1](#black-arm-return--katrine-1579) | 10 |
| charlie--side-key | [1586 × 1](#charlie--side-key-1586) | 5 |
| grip--receive-candle | [1577 × 1](#grip--receive-candle-1577) | 5 |
| receive-candle--phoenix-return | [995 × 30](#receive-candle--phoenix-return-995) | 14 |
| share-candle--black-arm-return | [995 × 30](#share-candle--black-arm-return-995) | 19 |
| eel-kit--phoenix | [2149 × 1](#eel-kit--phoenix-2149) · [556 × 55](#eel-kit--phoenix-556) · [558 × 55](#eel-kit--phoenix-558) · [1436 × 1](#eel-kit--phoenix-1436) · [1438 × 1](#eel-kit--phoenix-1438) · [1448 × 1](#eel-kit--phoenix-1448) · [995 × 1](#eel-kit--phoenix-995) | 82 |
| eel-kit--black-arm | [2149 × 1](#eel-kit--black-arm-2149) | 2 |
| eel-cook--phoenix | [2149 × 1](#eel-cook--phoenix-2149) · [556 × 55](#eel-cook--phoenix-556) · [558 × 55](#eel-cook--phoenix-558) · [1436 × 1](#eel-cook--phoenix-1436) · [1438 × 1](#eel-cook--phoenix-1438) · [1448 × 1](#eel-cook--phoenix-1448) · [995 × 1](#eel-cook--phoenix-995) | 83 |
| eel-cook--black-arm | [2149 × 1](#eel-cook--black-arm-2149) | 3 |
| eel-rod--eel-fish | [1585 × 1](#eel-rod--eel-fish-1585) · [2148 × 1](#eel-rod--eel-fish-2148) | 3 |
| ice-lair | [1275 × 1](#ice-lair-1275) | 5 |
| rockslide--ice-lair | [1275 × 1](#rockslide--ice-lair-1275) | 3 |
| rockslide | [1275 × 1](#rockslide-1275) | 3 |
| ice-kit--rockslide | [1275 × 1](#ice-kit--rockslide-1275) | 3 |

## ice-kit 1265

**Bronze pickaxe × 1** · Any ONE tier, if 1580 missing. Retain for exit.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify exact tool at 2634, then test crossing in pair.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Usable in inventory | No equipped pick | i1265-pack | [Probe pass · 61867884499457](evidence/ice-kit-ice-t3/001.json) |
| 2 | worn | Right hand, required Attack | Empty backpack | i1265-worn | [Probe pass · 81063583524448](evidence/ice-kit-ice-t3/001.json) |
| 3 | bank | Exact ID in bank | No usable pick on person | i1265-bank | [Probe pass · 229431870771517](evidence/ice-kit-ice-t3/001.json) |
| 4 | reattach | 466 + 480 in inventory | No intact pick, detached head | i1265-reattach | [Probe pass · 215982377582173](evidence/ice-kit-ice-t7/001.json) |
| 5 | repair | Use 468 on Nurmof, 0 coins | Only broken tool | i1265-repair | [Probe pass · 2933461498974](evidence/ice-kit-ice-t7/001.json) |
| 6 | spawn-2963-3216 | 2963,3216 P0 | Earlier routes unavailable, contest then release | i1265-spawn-2963-3216 | [Probe pass · 75028121751286](evidence/ice-kit-ice-t12b/001.json) |
| 7 | spawn-3081-3429 | 3081,3429 P0 | Earlier routes unavailable, contest then release | i1265-spawn-3081-3429 | Pending |
| 8 | spawn-3009-3342 | 3009,3342 P0 | Earlier routes unavailable, contest then release | i1265-spawn-3009-3342 | Pending |
| 9 | spawn-3229-3215 | 3229,3215 P2 | Earlier routes unavailable, contest then release | i1265-spawn-3229-3215 | Pending |
| 10 | spawn-3229-3223 | 3229,3223 P2 | Earlier routes unavailable, contest then release | i1265-spawn-3229-3223 | Pending |
| 11 | bob | 995 at quoted price, Lumbridge, resolver budgets 12 | Earlier routes unavailable, force stock recovery | i1265-bob | Pending |
| 12 | dwarf | Combat-ready, Dwarf drop | No stock, force miss then drop | i1265-dwarf | Pending |
| 13 | arhein | 995 at quoted price, Catherby | Earlier routes unavailable, force stock recovery | i1265-arhein | [Probe pass · 211880827611318](evidence/ice-kit-ice-t8/001.json) |
| 14 | drogo | 995 at quoted price, Dwarven Mine | Earlier routes unavailable, force stock recovery | i1265-drogo | Pending |
| 15 | aemad | 995 at quoted price, East Ardougne | Earlier routes unavailable, force stock recovery | i1265-aemad | Pending |
| 16 | kortan | 995 at quoted price, Aemad absent, shared stock available | Earlier routes unavailable, force stock recovery | i1265-kortan | Pending |
| 17 | khazard | 995 at quoted price, Port Khazard | Earlier routes unavailable, force stock recovery | i1265-khazard | Pending |
| 18 | bolkoy | 995 at quoted price, Gnome Village | Earlier routes unavailable, force stock recovery | i1265-bolkoy | Pending |
| 19 | chadwell | 995 at quoted price, West Ardougne access | Earlier routes unavailable, force stock recovery | i1265-chadwell | Pending |
| 20 | jiminua | 995 at quoted price, Karamja access | Earlier routes unavailable, force stock recovery | i1265-jiminua | Pending |
| 21 | obli | 995 at quoted price, Shilo access | Earlier routes unavailable, force stock recovery | i1265-obli | Pending |
| 22 | taxfree | 995 at quoted price, Bandit camp access and safe route | Earlier routes unavailable, force stock recovery | i1265-taxfree | Pending |
| 23 | nurmof | 995 at quoted price, Dwarven Mine, base 1 | Earlier routes unavailable, force stock recovery | i1265-nurmof | [Probe pass · 278304209836770](evidence/ice-kit-ice-t8/001.json) |
| 24 | rock-crab | Eligible rock crab kill | No earlier source, contested drop | i1265-rock-crab | Pending |
| 25 | spawn-3288-9431 | 3288,9431 Desert mining camp access | Earlier routes unavailable, contest then release | i1265-spawn-3288-9431 | Pending |
| 26 | spawn-3288-9442 | 3288,9442 Desert mining camp access | Earlier routes unavailable, contest then release | i1265-spawn-3288-9442 | Pending |
| 27 | castle-wars | Active match and table, verify retained on exit | Other sources unavailable | i1265-castle-wars | [Probe fail · 156701043948200](evidence/ice-kit-ice-t17a/001.json) · [Replay pass · 156701043948200](evidence/ice-kit-ice-t18a/001.json) |
| 28 | spawn-2795-4579 | 2795,4579 Haunted Mine access | Earlier routes unavailable, contest then release | i1265-spawn-2795-4579 | Pending |
| 29 | spawn-2811-4572 | 2811,4572 Haunted Mine access | Earlier routes unavailable, contest then release | i1265-spawn-2811-4572 | Pending |
| 30 | spawn-2801-4493 | 2801,4493 Haunted Mine access | Earlier routes unavailable, contest then release | i1265-spawn-2801-4493 | Pending |
| 31 | spawn-2801-4513 | 2801,4513 Haunted Mine access | Earlier routes unavailable, contest then release | i1265-spawn-2801-4513 | Pending |

## ice-kit 1267

**Iron pickaxe × 1** · Any ONE tier, if 1580 missing. Retain for exit.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify exact tool at 2634, then test crossing in pair.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Usable in inventory | No equipped pick | i1267-pack | Pending |
| 2 | worn | Right hand, required Attack | Empty backpack | i1267-worn | Pending |
| 3 | bank | Exact ID in bank | No usable pick on person | i1267-bank | Pending |
| 4 | reattach | 466 + 482 in inventory | No intact pick, detached head | i1267-reattach | Pending |
| 5 | repair | Use 470 on Nurmof, 0 coins | Only broken tool | i1267-repair | Pending |
| 6 | spawn-2672-3728 | 2672,3728 P0 if reachable | Earlier routes unavailable, contest then release | i1267-spawn-2672-3728 | Pending |
| 7 | spawn-3348-9754 | 3348,9754 P0 if reachable | Earlier routes unavailable, contest then release | i1267-spawn-3348-9754 | Pending |
| 8 | spawn-3349-9753 | 3349,9753 P0 if reachable | Earlier routes unavailable, contest then release | i1267-spawn-3349-9753 | Pending |
| 9 | spawn-3351-9752 | 3351,9752 P0 if reachable | Earlier routes unavailable, contest then release | i1267-spawn-3351-9752 | Pending |
| 10 | spawn-3348-9818 | 3348,9818 P0 if reachable | Earlier routes unavailable, contest then release | i1267-spawn-3348-9818 | Pending |
| 11 | spawn-3349-9817 | 3349,9817 P0 if reachable | Earlier routes unavailable, contest then release | i1267-spawn-3349-9817 | Pending |
| 12 | spawn-3350-9816 | 3350,9816 P0 if reachable | Earlier routes unavailable, contest then release | i1267-spawn-3350-9816 | Pending |
| 13 | nurmof | 995 at quoted price, Dwarven Mine, base 140 | Earlier routes unavailable, force stock recovery | i1267-nurmof | Pending |
| 14 | rock-crab | Eligible rock crab kill | No earlier source, contested drop | i1267-rock-crab | Pending |
| 15 | spawn-2770-4515 | 2770,4515 Haunted Mine access | Earlier routes unavailable, contest then release | i1267-spawn-2770-4515 | Pending |
| 16 | possessed | Haunted Mine, Possessed pickaxe drop | All earlier sources unavailable. Contest or lose the first guaranteed iron drop, then verify another credited gain. | i1267-possessed | [Interrupted after pickup](evidence/ice-kit-interrupted-iron.json) · [Interrupted · 56543276241764](evidence/ice-kit-interrupted-mine.json) |

## ice-kit 1269

**Steel pickaxe × 1** · Any ONE tier, if 1580 missing. Retain for exit.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify exact tool at 2634, then test crossing in pair.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Usable in inventory | No equipped pick | i1269-pack | Pending |
| 2 | worn | Right hand, required Attack | Empty backpack | i1269-worn | Pending |
| 3 | bank | Exact ID in bank | No usable pick on person | i1269-bank | Pending |
| 4 | reattach | 466 + 484 in inventory | No intact pick, detached head | i1269-reattach | Pending |
| 5 | repair | Use 472 on Nurmof, 17 coins | Only broken tool | i1269-repair | Pending |
| 6 | nurmof | 995 at quoted price, Dwarven Mine, base 500 | Earlier routes unavailable, force stock recovery | i1269-nurmof | Pending |
| 7 | spawn-2812-4571 | 2812,4571 Haunted Mine access | Earlier routes unavailable, contest then release | i1269-spawn-2812-4571 | Pending |
| 8 | possessed | Haunted Mine, Possessed pickaxe drop | Other routes unavailable, wrong tier first | i1269-possessed | Pending |
| 9 | trail-reward | Easy eligible reward roll | Other sources unavailable, verify actual award | i1269-trail-reward | [Probe pass · 226701366773230](evidence/ice-kit-ice-t14a/001.json) |

## ice-kit 1273

**Mithril pickaxe × 1** · Any ONE tier, if 1580 missing. Retain for exit.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify exact tool at 2634, then test crossing in pair.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Usable in inventory | No equipped pick | i1273-pack | Pending |
| 2 | worn | Right hand, required Attack | Empty backpack | i1273-worn | Pending |
| 3 | bank | Exact ID in bank | No usable pick on person | i1273-bank | Pending |
| 4 | reattach | 466 + 486 in inventory | No intact pick, detached head | i1273-reattach | Pending |
| 5 | repair | Use 474 on Nurmof, 43 coins | Only broken tool | i1273-repair | Pending |
| 6 | nurmof | 995 at quoted price, Dwarven Mine, base 1300 | Earlier routes unavailable, force stock recovery | i1273-nurmof | Pending |
| 7 | possessed | Haunted Mine, Possessed pickaxe drop | Other routes unavailable, wrong tier first | i1273-possessed | Pending |

## ice-kit 1271

**Adamant pickaxe × 1** · Any ONE tier, if 1580 missing. Retain for exit.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify exact tool at 2634, then test crossing in pair.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Usable in inventory | No equipped pick | i1271-pack | Pending |
| 2 | worn | Right hand, required Attack | Empty backpack | i1271-worn | Pending |
| 3 | bank | Exact ID in bank | No usable pick on person | i1271-bank | Pending |
| 4 | reattach | 466 + 488 in inventory | No intact pick, detached head | i1271-reattach | Pending |
| 5 | repair | Use 476 on Nurmof, 107 coins | Only broken tool | i1271-repair | Pending |
| 6 | nurmof | 995 at quoted price, Dwarven Mine, base 3200 | Earlier routes unavailable, force stock recovery | i1271-nurmof | Pending |
| 7 | possessed | Haunted Mine, Possessed pickaxe drop | Other routes unavailable, wrong tier first | i1271-possessed | Pending |
| 8 | trail-reward | Medium eligible reward roll | Other sources unavailable, verify actual award | i1271-trail-reward | Pending |

## ice-kit 1275

**Rune pickaxe × 1** · Any ONE tier, if 1580 missing. Retain for exit.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify exact tool at 2634, then test crossing in pair.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Usable in inventory | No equipped pick | i1275-pack | Pending |
| 2 | worn | Right hand, required Attack | Empty backpack | i1275-worn | Pending |
| 3 | bank | Exact ID in bank | No usable pick on person | i1275-bank | Pending |
| 4 | reattach | 466 + 490 in inventory | No intact pick, detached head | i1275-reattach | Pending |
| 5 | repair | Use 478 on Nurmof, 1100 coins | Only broken tool | i1275-repair | Pending |
| 6 | nurmof | 995 at quoted price, Dwarven Mine, base 32000 | Earlier routes unavailable, force stock recovery | i1275-nurmof | Pending |
| 7 | possessed | Haunted Mine, Possessed pickaxe drop | Other routes unavailable, wrong tier first | i1275-possessed | Pending |
| 8 | trail-reward | Hard eligible reward roll | Other sources unavailable, verify actual award | i1275-trail-reward | Pending |

## ice-kit 466

**Pickaxe handle × 1** · Optional reassembly only.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Combine with matching head, verify resulting pick.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Handle in bag | No intact pick | i466-pack | Pending |
| 2 | worn | Unequip retained handle | No loose handle | i466-worn | Pending |
| 3 | bank | Stored handle | None on person | i466-bank | Pending |

## ice-kit 480

**Bronze pickaxe head × 1** · Conditional on handle 466.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify reassembled tool.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Retained head | No fixed pick | i480-pack | [Probe pass · 150686889557290](evidence/ice-kit-ice-t7/001.json) |
| 2 | bank | Stored head | No carried head | i480-bank | Pending |
| 3 | lost-head | Recover loose head after mining event | Head on ground, empty bank | i480-lost-head | [Probe pass · 31017803318726](evidence/ice-kit-ice-t12a/001.json) |

## ice-kit 468

**Broken bronze pickaxe × 1** · Repair only, reuse retained stock.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify restored tool and exact cost.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | In bag | No usable pick | i468-pack | Pending |
| 2 | worn | Unequip broken tool | None in pack | i468-worn | Pending |
| 3 | bank | Stored tool | None on person | i468-bank | Pending |

## ice-kit 482

**Iron pickaxe head × 1** · Conditional on handle 466.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify reassembled tool.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Retained head | No fixed pick | i482-pack | Pending |
| 2 | bank | Stored head | No carried head | i482-bank | Pending |
| 3 | lost-head | Recover loose head after mining event | Head on ground, empty bank | i482-lost-head | Pending |

## ice-kit 470

**Broken iron pickaxe × 1** · Repair only, reuse retained stock.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify restored tool and exact cost.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | In bag | No usable pick | i470-pack | Pending |
| 2 | worn | Unequip broken tool | None in pack | i470-worn | Pending |
| 3 | bank | Stored tool | None on person | i470-bank | Pending |

## ice-kit 484

**Steel pickaxe head × 1** · Conditional on handle 466.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify reassembled tool.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Retained head | No fixed pick | i484-pack | Pending |
| 2 | bank | Stored head | No carried head | i484-bank | Pending |
| 3 | lost-head | Recover loose head after mining event | Head on ground, empty bank | i484-lost-head | Pending |

## ice-kit 472

**Broken steel pickaxe × 1** · Repair only, reuse retained stock.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify restored tool and exact cost.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | In bag | No usable pick | i472-pack | Pending |
| 2 | worn | Unequip broken tool | None in pack | i472-worn | Pending |
| 3 | bank | Stored tool | None on person | i472-bank | Pending |

## ice-kit 486

**Mithril pickaxe head × 1** · Conditional on handle 466.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify reassembled tool.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Retained head | No fixed pick | i486-pack | Pending |
| 2 | bank | Stored head | No carried head | i486-bank | Pending |
| 3 | lost-head | Recover loose head after mining event | Head on ground, empty bank | i486-lost-head | Pending |

## ice-kit 474

**Broken mithril pickaxe × 1** · Repair only, reuse retained stock.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify restored tool and exact cost.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | In bag | No usable pick | i474-pack | Pending |
| 2 | worn | Unequip broken tool | None in pack | i474-worn | Pending |
| 3 | bank | Stored tool | None on person | i474-bank | Pending |

## ice-kit 488

**Adamant pickaxe head × 1** · Conditional on handle 466.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify reassembled tool.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Retained head | No fixed pick | i488-pack | Pending |
| 2 | bank | Stored head | No carried head | i488-bank | Pending |
| 3 | lost-head | Recover loose head after mining event | Head on ground, empty bank | i488-lost-head | Pending |

## ice-kit 476

**Broken adamant pickaxe × 1** · Repair only, reuse retained stock.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify restored tool and exact cost.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | In bag | No usable pick | i476-pack | Pending |
| 2 | worn | Unequip broken tool | None in pack | i476-worn | Pending |
| 3 | bank | Stored tool | None on person | i476-bank | Pending |

## ice-kit 490

**Rune pickaxe head × 1** · Conditional on handle 466.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify reassembled tool.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Retained head | No fixed pick | i490-pack | Pending |
| 2 | bank | Stored head | No carried head | i490-bank | Pending |
| 3 | lost-head | Recover loose head after mining event | Head on ground, empty bank | i490-lost-head | Pending |

## ice-kit 478

**Broken rune pickaxe × 1** · Repair only, reuse retained stock.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify restored tool and exact cost.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | In bag | No usable pick | i478-pack | Pending |
| 2 | worn | Unequip broken tool | None in pack | i478-worn | Pending |
| 3 | bank | Stored tool | None on person | i478-bank | Pending |

## ice-kit 1580

**Ice gloves × 1** · Skip mining if held.

Resolver — New [control/tasks/quests/heroes-quest.ts](../../../tasks/quests/heroes-quest.ts)

Verify — Ready for monk inspection.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | worn | Hands | Empty inventory | i1580-worn | [Probe pass · 85971439077145](evidence/ice-kit-ice-t2/001.json) |
| 2 | pack | Carry gloves | Bare hands | i1580-pack | [Probe pass · 113545289334009](evidence/ice-kit-ice-t2/001.json) |
| 3 | bank | Withdraw one | No pair on person | i1580-bank | [Probe pass · 223865161699442](evidence/ice-kit-ice-t2/001.json) |

## ice-kit 1891

**Cake × 1** · One missing unit in a 7/8 kit. Protect 2149. Follow shared meal order.

Resolver — reuse [control/tasks/quest-meals.ts#ensureQuestMeals](../../../tasks/quest-meals.ts) → [control/tasks/food.ts#ensureFood](../../../tasks/food.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1891-held | Pending |
| 2 | bank | Banked cake and a free slot | One banked meal, seven carried. | food-bank | Pending |
| 3 | baker | Reachable East Ardougne Baker with a cake for sale | Disable all meal sources through bank. | food-baker | Pending |
| 4 | bakery-stall | Thieving 5, free space and sufficient health | Disable all meal sources through baker. | food-bakery-stall | Pending |
| 5 | cake-oven | Cooking 40, uncooked cake and room for the tin | Disable all meal sources through chicken. | food-cake-oven | Pending |
| 6 | cake-mix | Cooking 40, flour, cake tin, egg and milk | Disable all meal sources through cake-oven. | food-cake-mix | Pending |
| 7 | drop-viking-guard | Accessible viking guard, safe HP, own drop, spare slot. | Disable through cake-mix. Force a miss and verify recovery. | 1891-drop-viking-guard | Pending |

## ice-kit 2142

**Cooked meat × 1** · One missing unit in a 7/8 kit. Protect 2149. Follow shared meal order.

Resolver — reuse [control/tasks/quest-meals.ts#ensureQuestMeals](../../../tasks/quest-meals.ts) → [control/tasks/food.ts#ensureFood](../../../tasks/food.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 2142-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 2142-bank | Pending |
| 3 | aemad | Reachable Aemad with cooked meat in stock | Disable all meal sources through bakery-stall. | food-aemad | Pending |
| 4 | kortan | Reachable Kortan with cooked meat in stock | Disable all meal sources through aemad. | food-kortan | Pending |
| 5 | ground-meat | Unclaimed meat at 3077,3441 | Disable all meal sources through kortan. | food-ground-meat | Pending |
| 6 | ground-meat-east | Unclaimed meat at 3080,3443 | Disable all meal sources through ground-meat. | food-ground-meat-east | Pending |
| 7 | cook-2132 | Raw 2132, a range and Cooking 1 | Disable all meal sources through brimhaven-373. | food-cook-2132 | Pending |
| 8 | cook-2134 | Cooking 1, range, 2134. Force burn then reacquire. | Disable all meal sources through cook-383. | 2142-cook-2134 | Pending |
| 9 | cook-2136 | Cooking 1, range, 2136. Force burn then reacquire. | Disable all meal sources through cook-2134. | 2142-cook-2136 | Pending |
| 10 | wydin-2132 | Port Sarim stock, coins and Cooking 1 | Disable all meal sources through cook-2136. | food-wydin-2132 | Pending |
| 11 | cow | Trained profile at the cow pen with Cooking 1 | Disable all meal sources through gerrant-371. | food-cow | Pending |
| 12 | west-ardougne-2142 | West access. Verify access, stock, 995 and price. | Disable all meal sources through cake-mix. | 2142-west-ardougne | Pending |
| 13 | jiminua | Karamja. Verify access, stock, 995 and price. | Disable all meal sources through west-ardougne-329. | 2142-jiminua | Pending |
| 14 | shilo | Village access. Verify access, stock, 995 and price. | Disable all meal sources through jiminua. | 2142-shilo | Pending |
| 15 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable all meal sources through shilo. | 2142-rellekka | Pending |
| 16 | gnomeshop | Verify access, stock, 995 and price. | Disable through rellekka. Force a miss and verify recovery. | 2142-gnomeshop | Pending |
| 17 | drop-barbarian | Accessible barbarian, safe HP, own drop, spare slot. | Disable through gnomeshop. Force a miss and verify recovery. | 2142-drop-barbarian | Pending |
| 18 | drop-imp | Accessible imp, safe HP, own drop, spare slot. | Disable through drop-barbarian. Force a miss and verify recovery. | 2142-drop-imp | Pending |

## ice-kit 361

**Tuna × 1** · One missing unit in a 7/8 kit. Protect 2149. Follow shared meal order.

Resolver — reuse [control/tasks/quest-meals.ts#ensureQuestMeals](../../../tasks/quest-meals.ts) → [control/tasks/food.ts#ensureFood](../../../tasks/food.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 361-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 361-bank | Pending |
| 3 | brimhaven-361 | On Karamja with coins and tuna in stock | Disable all meal sources through ground-meat-east. | food-brimhaven-361 | Pending |
| 4 | cook-359 | Raw 359, a range and Cooking 30 | Disable all meal sources through cook-335. | food-cook-359 | Pending |
| 5 | gerrant-359 | At Gerrant with one surplus raw fish and Cooking 30 | Disable all meal sources through gerrant-331. | food-gerrant-359 | Pending |
| 6 | guild | Fishing 68, surplus row only. Verify access, stock, 995 and price. | Disable through gerrant-359. Force a miss and verify recovery. | 361-guild | Pending |
| 7 | drop-greater-demon | Accessible greater demon, safe HP, own drop, spare slot. | Disable through guild. Force a miss and verify recovery. | 361-drop-greater-demon | Pending |

## ice-kit 379

**Lobster × 1** · One missing unit in a 7/8 kit. Protect 2149. Follow shared meal order.

Resolver — reuse [control/tasks/quest-meals.ts#ensureQuestMeals](../../../tasks/quest-meals.ts) → [control/tasks/food.ts#ensureFood](../../../tasks/food.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 379-held | [Probe pass · 254942792610900](evidence/ice-kit-ice-t3/001.json) |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 379-bank | [Probe pass · 177550016140732](evidence/ice-kit-ice-t3/001.json) |
| 3 | brimhaven-379 | On Karamja with coins and lobster in stock | Disable all meal sources through brimhaven-361. | food-brimhaven-379 | Pending |
| 4 | cook-377 | Raw 377, a range and Cooking 40 | Disable all meal sources through cook-371. | food-cook-377 | Pending |
| 5 | gerrant-377 | At Gerrant with one surplus raw fish and Cooking 40 | Disable all meal sources through gerrant-359. | food-gerrant-377 | Pending |
| 6 | guild | Fishing 68, surplus row only. Verify access, stock, 995 and price. | Disable through gerrant-377. Force a miss and verify recovery. | 379-guild | Pending |
| 7 | drop-black-demon | Accessible black demon, safe HP, own drop, spare slot. | Disable through guild. Force a miss and verify recovery. | 379-drop-black-demon | Pending |
| 8 | drop-fire-giant | Accessible fire giant, safe HP, own drop, spare slot. | Disable through drop-black-demon. Force a miss and verify recovery. | 379-drop-fire-giant | Pending |

## ice-kit 373

**Swordfish × 1** · One missing unit in a 7/8 kit. Protect 2149. Follow shared meal order.

Resolver — reuse [control/tasks/quest-meals.ts#ensureQuestMeals](../../../tasks/quest-meals.ts) → [control/tasks/food.ts#ensureFood](../../../tasks/food.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 373-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 373-bank | Pending |
| 3 | brimhaven-373 | On Karamja with coins and swordfish in stock | Disable all meal sources through brimhaven-379. | food-brimhaven-373 | Pending |
| 4 | cook-371 | Raw 371, a range and Cooking 45 | Disable all meal sources through cook-359. | food-cook-371 | Pending |
| 5 | gerrant-371 | At Gerrant with one surplus raw fish and Cooking 45 | Disable all meal sources through gerrant-377. | food-gerrant-371 | Pending |
| 6 | guild | Fishing 68, surplus row only. Verify access, stock, 995 and price. | Disable through gerrant-371. Force a miss and verify recovery. | 373-guild | Pending |

## ice-kit 2140

**Cooked chicken × 1** · One missing unit in a 7/8 kit. Protect 2149. Follow shared meal order.

Resolver — reuse [control/tasks/quest-meals.ts#ensureQuestMeals](../../../tasks/quest-meals.ts) → [control/tasks/food.ts#ensureFood](../../../tasks/food.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 2140-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 2140-bank | Pending |
| 3 | cook-2138 | Raw 2138, a range and Cooking 1 | Disable all meal sources through cook-2132. | food-cook-2138 | Pending |
| 4 | wydin-2138 | Port Sarim stock, coins and Cooking 1 | Disable all meal sources through wydin-2132. | food-wydin-2138 | Pending |
| 5 | chicken | Trained profile at the chicken pen with Cooking 1 | Disable all meal sources through cow. | food-chicken | Pending |
| 6 | spawn-2975-3381 | Plane 1, (2975, 3381), accessible unclaimed spawn and return. | Disable through chicken. Force a miss and verify recovery. | 2140-spawn-2975-3381 | Pending |

## ice-kit 329

**Salmon × 1** · One missing unit in a 7/8 kit. Protect 2149. Follow shared meal order.

Resolver — reuse [control/tasks/quest-meals.ts#ensureQuestMeals](../../../tasks/quest-meals.ts) → [control/tasks/food.ts#ensureFood](../../../tasks/food.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 329-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 329-bank | Pending |
| 3 | cook-331 | Raw 331, a range and Cooking 25 | Disable all meal sources through cook-2138. | food-cook-331 | Pending |
| 4 | gerrant-331 | At Gerrant with one surplus raw fish and Cooking 25 | Disable all meal sources through gerrant-335. | food-gerrant-331 | Pending |
| 5 | west-ardougne-329 | West access. Verify access, stock, 995 and price. | Disable all meal sources through west-ardougne-2142. | 329-west-ardougne | Pending |

## ice-kit 333

**Trout × 1** · One missing unit in a 7/8 kit. Protect 2149. Follow shared meal order.

Resolver — reuse [control/tasks/quest-meals.ts#ensureQuestMeals](../../../tasks/quest-meals.ts) → [control/tasks/food.ts#ensureFood](../../../tasks/food.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 333-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 333-bank | Pending |
| 3 | cook-335 | Raw 335, a range and Cooking 15 | Disable all meal sources through cook-331. | food-cook-335 | Pending |
| 4 | gerrant-335 | At Gerrant with one surplus raw fish and Cooking 15 | Disable all meal sources through wydin-2138. | food-gerrant-335 | Pending |

## ice-kit 385

**Shark × 1** · One missing unit in a 7/8 kit. Protect 2149. Follow shared meal order.

Resolver — reuse [control/tasks/quest-meals.ts#ensureQuestMeals](../../../tasks/quest-meals.ts) → [control/tasks/food.ts#ensureFood](../../../tasks/food.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 385-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 385-bank | Pending |
| 3 | cook-383 | Raw 383, a range and Cooking 80 | Disable all meal sources through cook-377. | food-cook-383 | Pending |

## ice-kit 1893

**2/3 cake × 1** · Count each edible slot once, including partial cake.

Resolver — reuse [control/tasks/quest-meals.ts#ensureQuestMeals](../../../tasks/quest-meals.ts) → [control/tasks/food.ts#ensureFood](../../../tasks/food.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1893-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1893-bank | Pending |
| 3 | retained | After healing with 1891, retain remainder. | Disable through bank. Force a miss and verify recovery. | 1893-retained | Pending |

## ice-kit 1895

**Slice of cake × 1** · Count each edible slot once, including partial cake.

Resolver — reuse [control/tasks/quest-meals.ts#ensureQuestMeals](../../../tasks/quest-meals.ts) → [control/tasks/food.ts#ensureFood](../../../tasks/food.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1895-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1895-bank | Pending |
| 3 | spawn-2691-3203 | Plane 0, (2691, 3203), accessible unclaimed spawn and return. | Disable through bank. Force a miss and verify recovery. | 1895-spawn-2691-3203 | Pending |
| 4 | spawn-2691-3218 | Plane 0, (2691, 3218), accessible unclaimed spawn and return. | Disable through spawn-2691-3203. Force a miss and verify recovery. | 1895-spawn-2691-3218 | Pending |
| 5 | retained | After healing with 1893, retain remainder. | Disable through spawn-2691-3218. Force a miss and verify recovery. | 1895-retained | [Probe pass · 246947862317546](evidence/ice-kit-ice-t13a/001.json) |

## ice-kit 2132

**Raw beef × 1** · One per cook. Cooking 1. Recheck on burn.

Resolver — extend [control/tasks/food-cooking.ts](../../../tasks/food-cooking.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 2132-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 2132-bank | Pending |
| 3 | wydin | Port Sarim. Verify access, stock, 995 and price. | Disable through bank. | 2132-wydin | Pending |
| 4 | canifis | Morytania access. Verify access, stock, 995 and price. | Disable through wydin. | 2132-canifis | Pending |
| 5 | drop-cow | Accessible cow, safe HP, own drop, spare slot. | Disable through canifis. | 2132-drop-cow | Pending |
| 6 | drop-werewolf | Accessible werewolf, safe HP, own drop, spare slot. | Disable through drop-cow. | 2132-drop-werewolf | Pending |

## ice-kit 2138

**Raw chicken × 1** · One per cook. Cooking 1. Recheck on burn.

Resolver — extend [control/tasks/food-cooking.ts](../../../tasks/food-cooking.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 2138-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 2138-bank | Pending |
| 3 | wydin | Port Sarim. Verify access, stock, 995 and price. | Disable through bank. | 2138-wydin | Pending |
| 4 | canifis | Morytania access. Verify access, stock, 995 and price. | Disable through wydin. | 2138-canifis | Pending |
| 5 | drop-chicken | Accessible chicken, safe HP, own drop, spare slot. | Disable through canifis. | 2138-drop-chicken | Pending |
| 6 | drop-imp | Accessible imp, safe HP, own drop, spare slot. | Disable through drop-chicken. | 2138-drop-imp | Pending |
| 7 | drop-werewolf | Accessible werewolf, safe HP, own drop, spare slot. | Disable through drop-imp. | 2138-drop-werewolf | Pending |

## ice-kit 2134

**Raw rat meat × 1** · One per cook. Cooking 1. Recheck on burn.

Resolver — extend [control/tasks/food-cooking.ts](../../../tasks/food-cooking.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 2134-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 2134-bank | Pending |
| 3 | canifis | Morytania access. Verify access, stock, 995 and price. | Disable through bank. | 2134-canifis | Pending |
| 4 | drop-giant-rat | Accessible giant rat, safe HP, own drop, spare slot. | Disable through canifis. | 2134-drop-giant-rat | Pending |

## ice-kit 2136

**Raw bear meat × 1** · One per cook. Cooking 1. Recheck on burn.

Resolver — extend [control/tasks/food-cooking.ts](../../../tasks/food-cooking.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 2136-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 2136-bank | Pending |
| 3 | canifis | Morytania access. Verify access, stock, 995 and price. | Disable through bank. | 2136-canifis | Pending |
| 4 | drop-bear | Accessible bear, safe HP, own drop, spare slot. | Disable through canifis. | 2136-drop-bear | Pending |
| 5 | drop-werewolf | Accessible werewolf, safe HP, own drop, spare slot. | Disable through drop-bear. | 2136-drop-werewolf | Pending |

## ice-kit 331

**Raw salmon × 1** · One per cook at Cooking 25. Switch recipes if ineligible.

Resolver — extend [control/tasks/food-cooking.ts](../../../tasks/food-cooking.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 331-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 331-bank | Pending |
| 3 | gerrant | Port Sarim, surplus only. Verify access, stock, 995 and price. | Disable through bank. | 331-gerrant | Pending |
| 4 | canifis | Morytania access. Verify access, stock, 995 and price. | Disable through gerrant. | 331-canifis | Pending |
| 5 | shilo | Village access, surplus only. Verify access, stock, 995 and price. | Disable through canifis. | 331-shilo | Pending |
| 6 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through shilo. | 331-rellekka | Pending |
| 7 | misc | Miscellania. Verify access, stock, 995 and price. | Disable through rellekka. | 331-misc | Pending |
| 8 | etc | Etceteria. Verify access, stock, 995 and price. | Disable through misc. | 331-etc | Pending |
| 9 | fish | Fishing 30, 309 + 314 per catch. Check actual catch. | Disable through etc. | 331-fish | Pending |
| 10 | stall-viking | Fish stall, local access, Thieving 42, guard clear. Verify loot. | Disable through fish. | 331-stall-viking | Pending |
| 11 | stall-misc | Fish stall, local access, Thieving 42, guard clear. Verify loot. | Disable through stall-viking. | 331-stall-misc | Pending |
| 12 | stall-etc | Fish stall, local access, Thieving 42, guard clear. Verify loot. | Disable through stall-misc. | 331-stall-etc | Pending |

## ice-kit 335

**Raw trout × 1** · One per cook at Cooking 15. Switch recipes if ineligible.

Resolver — extend [control/tasks/food-cooking.ts](../../../tasks/food-cooking.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 335-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 335-bank | Pending |
| 3 | gerrant | Port Sarim, surplus only. Verify access, stock, 995 and price. | Disable through bank. | 335-gerrant | Pending |
| 4 | canifis | Morytania access. Verify access, stock, 995 and price. | Disable through gerrant. | 335-canifis | Pending |
| 5 | shilo | Village access, surplus only. Verify access, stock, 995 and price. | Disable through canifis. | 335-shilo | Pending |
| 6 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through shilo. | 335-rellekka | Pending |
| 7 | misc | Miscellania. Verify access, stock, 995 and price. | Disable through rellekka. | 335-misc | Pending |
| 8 | etc | Etceteria. Verify access, stock, 995 and price. | Disable through misc. | 335-etc | Pending |
| 9 | fish | Fishing 20, 309 + 314 per catch. Check actual catch. | Disable through etc. | 335-fish | Pending |

## ice-kit 359

**Raw tuna × 1** · One per cook at Cooking 30. Switch recipes if ineligible.

Resolver — extend [control/tasks/food-cooking.ts](../../../tasks/food-cooking.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 359-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 359-bank | Pending |
| 3 | gerrant | Port Sarim, surplus only. Verify access, stock, 995 and price. | Disable through bank. | 359-gerrant | Pending |
| 4 | catherby | Surplus only. Verify access, stock, 995 and price. | Disable through gerrant. | 359-catherby | Pending |
| 5 | guild | Fishing 68, surplus only. Verify access, stock, 995 and price. | Disable through catherby. | 359-guild | Pending |
| 6 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through guild. | 359-rellekka | Pending |
| 7 | misc | Miscellania. Verify access, stock, 995 and price. | Disable through rellekka. | 359-misc | Pending |
| 8 | etc | Etceteria. Verify access, stock, 995 and price. | Disable through misc. | 359-etc | Pending |
| 9 | fish | Fishing 35, 311. Check actual catch. | Disable through etc. | 359-fish | Pending |
| 10 | stall-viking | Fish stall, local access, Thieving 42, guard clear. Verify loot. | Disable through fish. | 359-stall-viking | Pending |
| 11 | stall-misc | Fish stall, local access, Thieving 42, guard clear. Verify loot. | Disable through stall-viking. | 359-stall-misc | Pending |
| 12 | stall-etc | Fish stall, local access, Thieving 42, guard clear. Verify loot. | Disable through stall-misc. | 359-stall-etc | Pending |

## ice-kit 371

**Raw swordfish × 1** · One per cook at Cooking 45. Switch recipes if ineligible.

Resolver — extend [control/tasks/food-cooking.ts](../../../tasks/food-cooking.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 371-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 371-bank | Pending |
| 3 | gerrant | Port Sarim, surplus only. Verify access, stock, 995 and price. | Disable through bank. | 371-gerrant | Pending |
| 4 | catherby | Surplus only. Verify access, stock, 995 and price. | Disable through gerrant. | 371-catherby | Pending |
| 5 | guild | Fishing 68, surplus only. Verify access, stock, 995 and price. | Disable through catherby. | 371-guild | Pending |
| 6 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through guild. | 371-rellekka | Pending |
| 7 | misc | Miscellania. Verify access, stock, 995 and price. | Disable through rellekka. | 371-misc | Pending |
| 8 | etc | Etceteria. Verify access, stock, 995 and price. | Disable through misc. | 371-etc | Pending |
| 9 | fish | Fishing 50, 311. Check actual catch. | Disable through etc. | 371-fish | Pending |

## ice-kit 377

**Raw lobster × 1** · One per cook at Cooking 40. Switch recipes if ineligible.

Resolver — extend [control/tasks/food-cooking.ts](../../../tasks/food-cooking.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 377-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 377-bank | Pending |
| 3 | gerrant | Port Sarim, surplus only. Verify access, stock, 995 and price. | Disable through bank. | 377-gerrant | Pending |
| 4 | catherby | Surplus only. Verify access, stock, 995 and price. | Disable through gerrant. | 377-catherby | Pending |
| 5 | guild | Fishing 68, surplus only. Verify access, stock, 995 and price. | Disable through catherby. | 377-guild | Pending |
| 6 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through guild. | 377-rellekka | Pending |
| 7 | misc | Miscellania. Verify access, stock, 995 and price. | Disable through rellekka. | 377-misc | Pending |
| 8 | etc | Etceteria. Verify access, stock, 995 and price. | Disable through misc. | 377-etc | Pending |
| 9 | fish | Fishing 40, 301. Check actual catch. | Disable through etc. | 377-fish | [Probe pass · 190037195887224](evidence/ice-kit-ice-t13b/001.json) |
| 10 | stall-viking | Fish stall, local access, Thieving 42, guard clear. Verify loot. | Disable through fish. | 377-stall-viking | [Earlier replay](evidence/ice-kit-viking7.json) · [Interrupted diagnostic](stage-reports/ice-kit.md#interrupted-stall-diagnostic) · [Scoped pass](evidence/ice-kit-viking8.json) |
| 11 | stall-misc | Fish stall, local access, Thieving 42, guard clear. Verify loot. | Disable through stall-viking. | 377-stall-misc | Pending |
| 12 | stall-etc | Fish stall, local access, Thieving 42, guard clear. Verify loot. | Disable through stall-misc. | 377-stall-etc | Pending |

## ice-kit 383

**Raw shark × 1** · One per cook at Cooking 80. Switch recipes if ineligible.

Resolver — extend [control/tasks/food-cooking.ts](../../../tasks/food-cooking.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 383-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 383-bank | Pending |
| 3 | canifis | Morytania access. Verify access, stock, 995 and price. | Disable through bank. | 383-canifis | Pending |
| 4 | catherby | Surplus only. Verify access, stock, 995 and price. | Disable through canifis. | 383-catherby | Pending |
| 5 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through catherby. | 383-rellekka | Pending |
| 6 | misc | Miscellania. Verify access, stock, 995 and price. | Disable through rellekka. | 383-misc | Pending |
| 7 | etc | Etceteria. Verify access, stock, 995 and price. | Disable through misc. | 383-etc | Pending |
| 8 | fish | Fishing 76, 311. Check actual catch. | Disable through etc. | 383-fish | Pending |
| 9 | castle | East Ardougne castle chest, Thieving 72. Check landing and return. | Disable through fish. | 383-castle | Pending |

## ice-kit 309

**Fly fishing rod × 1** · One reusable tool for the meal branch.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 309-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 309-bank | Pending |
| 3 | gerrant | Port Sarim. Verify access, stock, 995 and price. | Disable through bank. | 309-gerrant | Pending |
| 4 | shilo | Village access. Verify access, stock, 995 and price. | Disable through gerrant. | 309-shilo | Pending |
| 5 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through shilo. | 309-rellekka | Pending |
| 6 | misc | Miscellania. Verify access, stock, 995 and price. | Disable through rellekka. | 309-misc | Pending |
| 7 | etc | Etceteria. Verify access, stock, 995 and price. | Disable through misc. | 309-etc | Pending |

## ice-kit 314

**Feather × 1** · Ordinary 314 per catch. Never substitute firebird 1583.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 314-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 314-bank | Pending |
| 3 | gerrant | Port Sarim. Verify access, stock, 995 and price. | Disable through bank. | 314-gerrant | Pending |
| 4 | shilo | Village access. Verify access, stock, 995 and price. | Disable through gerrant. | 314-shilo | Pending |
| 5 | shantay | Verify access, stock, 995 and price. | Disable through shilo. | 314-shantay | Pending |
| 6 | guild | Fishing 68. Verify access, stock, 995 and price. | Disable through shantay. | 314-guild | Pending |
| 7 | drop-chicken | Accessible chicken, safe HP, own drop, spare slot. | Disable through guild. | 314-drop-chicken | Pending |
| 8 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through drop-chicken. | 314-rellekka | Pending |
| 9 | misc | Miscellania. Verify access, stock, 995 and price. | Disable through rellekka. | 314-misc | Pending |
| 10 | etc | Etceteria. Verify access, stock, 995 and price. | Disable through misc. | 314-etc | Pending |

## ice-kit 311

**Harpoon × 1** · One reusable tool for the meal branch.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 311-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 311-bank | Pending |
| 3 | gerrant | Port Sarim. Verify access, stock, 995 and price. | Disable through bank. | 311-gerrant | Pending |
| 4 | catherby | Verify access, stock, 995 and price. | Disable through gerrant. | 311-catherby | Pending |
| 5 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through catherby. | 311-rellekka | Pending |
| 6 | misc | Miscellania. Verify access, stock, 995 and price. | Disable through rellekka. | 311-misc | Pending |
| 7 | etc | Etceteria. Verify access, stock, 995 and price. | Disable through misc. | 311-etc | Pending |
| 8 | spawn-2605-3396 | Plane 0, (2605, 3396), accessible unclaimed spawn and return. | Disable through etc. | 311-spawn-2605-3396 | Pending |

## ice-kit 301

**Lobster pot × 1** · One reusable tool for the meal branch.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 301-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 301-bank | Pending |
| 3 | gerrant | Port Sarim. Verify access, stock, 995 and price. | Disable through bank. | 301-gerrant | Pending |
| 4 | catherby | Verify access, stock, 995 and price. | Disable through gerrant. | 301-catherby | Pending |
| 5 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through catherby. | 301-rellekka | Pending |
| 6 | misc | Miscellania. Verify access, stock, 995 and price. | Disable through rellekka. | 301-misc | Pending |
| 7 | etc | Etceteria. Verify access, stock, 995 and price. | Disable through misc. | 301-etc | Pending |
| 8 | spawn-2608-3397 | Plane 0, (2608, 3397), accessible unclaimed spawn and return. | Disable through etc. | 301-spawn-2608-3397 | Pending |

## ice-kit 1889

**Uncooked cake × 1** · Cooking 40. Range, one extra slot for returned tin.

Resolver — reuse/extend [control/tasks/food-cake.ts](../../../tasks/food-cake.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1889-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1889-bank | Pending |
| 3 | mix | One each 1887, 1944, 1927, 1933. Confirm 1889. | Disable through bank. | 1889-mix | Pending |

## ice-kit 1887

**Cake tin × 1** · Reuse after baking, including burn.

Resolver — reuse/extend [control/tasks/food-cake.ts](../../../tasks/food-cake.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1887-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1887-bank | Pending |
| 3 | arhein | Verify access, stock, 995 and price. | Disable through bank. | 1887-arhein | Pending |
| 4 | frenita | Verify access, stock, 995 and price. | Disable through arhein. | 1887-frenita | Pending |
| 5 | guild | Wear 1949 at Chefs’ Guild. Plane 1, (3141,3452), verify return. | Disable through frenita. | 1887-guild | Pending |

## ice-kit 1949

**Chef’s hat × 1** · Worn for guild tin route only.

Resolver — reuse/extend [control/tasks/food-cake.ts](../../../tasks/food-cake.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1949-held | [Probe fail · 80793478349193](evidence/ice-kit-ice-t14c/001.json) · [Replay failed on slot](evidence/ice-kit-ice-t16a/001.json) · [Replay pass · 80793478349193](evidence/ice-kit-ice-t22a/001.json) · [Scoped pass](evidence/ice-kit-guild4.json) |
| 2 | worn | Chef’s hat already worn. | No carried or banked hat. | 1949-worn | Pending |
| 3 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1949-bank | Pending |
| 4 | varrock | Fancy clothes store, surplus only. Verify access, stock, 995 and price. | Disable through bank. | 1949-varrock | Pending |
| 5 | drop-goblin | Accessible goblin, safe HP, own drop, spare slot. | Disable through varrock. | 1949-drop-goblin | Pending |
| 6 | drop-imp | Accessible imp, safe HP, own drop, spare slot. | Disable through drop-goblin. | 1949-drop-imp | Pending |
| 7 | drop-pirate | Accessible pirate, safe HP, own drop, spare slot. | Disable through drop-imp. | 1949-drop-pirate | Pending |

## ice-kit 1944

**Egg × 1** · One per mix.

Resolver — reuse/extend [control/tasks/food-cake.ts](../../../tasks/food-cake.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1944-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1944-bank | Pending |
| 3 | spawn-3226-3301 | Plane 0, (3226, 3301), accessible unclaimed spawn and return. | Disable through bank. | 1944-spawn-3226-3301 | Pending |
| 4 | spawn-3229-3299 | Plane 0, (3229, 3299), accessible unclaimed spawn and return. | Disable through spawn-3226-3301. | 1944-spawn-3229-3299 | Pending |
| 5 | spawn-2851-3372 | Plane 0, (2851, 3372), accessible unclaimed spawn and return. | Disable through spawn-3229-3299. | 1944-spawn-2851-3372 | [Probe fail · 62260052496281](evidence/ice-kit-ice-t14b/001.json) · [Replay pass · 62260052496281](evidence/ice-kit-ice-t19b/001.json) · [Scoped pass](evidence/ice-kit-egg4.json) |
| 6 | spawn-2852-3369 | Plane 0, (2852, 3369), accessible unclaimed spawn and return. | Disable through spawn-2851-3372. | 1944-spawn-2852-3369 | Pending |
| 7 | spawn-2853-3370 | Plane 0, (2853, 3370), accessible unclaimed spawn and return. | Disable through spawn-2852-3369. | 1944-spawn-2853-3370 | Pending |
| 8 | spawn-3016-3295 | Plane 0, (3016, 3295), accessible unclaimed spawn and return. | Disable through spawn-2853-3370. | 1944-spawn-3016-3295 | Pending |
| 9 | spawn-3017-3295 | Plane 0, (3017, 3295), accessible unclaimed spawn and return. | Disable through spawn-3016-3295. | 1944-spawn-3017-3295 | Pending |
| 10 | spawn-3221-9596 | Plane 0, (3221, 9596), accessible unclaimed spawn and return. | Disable through spawn-3017-3295. | 1944-spawn-3221-9596 | Pending |
| 11 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through spawn-3221-9596. | 1944-rellekka | Pending |
| 12 | drop-imp | Accessible imp, safe HP, own drop, spare slot. | Disable through rellekka. | 1944-drop-imp | Pending |

## ice-kit 1927

**Bucket of milk × 1** · One per mix.

Resolver — reuse/extend [control/tasks/food-cake.ts](../../../tasks/food-cake.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1927-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1927-bank | Pending |
| 3 | milk | Use spare 1925 on Cow. Observe 1927. | Disable through bank. | 1927-milk | Pending |
| 4 | heck | Verify access, stock, 995 and price. | Disable through milk. | 1927-heck | Pending |
| 5 | hudo | Verify access, stock, 995 and price. | Disable through heck. | 1927-hudo | Pending |
| 6 | spawn-2685-3683 | Plane 0, (2685, 3683), accessible unclaimed spawn and return. | Disable through hudo. | 1927-spawn-2685-3683 | Pending |

## ice-kit 1933

**Pot of flour × 1** · One per mix. Reuse control/tasks/quests/flour.ts.

Resolver — reuse/extend [control/tasks/food-cake.ts](../../../tasks/food-cake.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1933-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1933-bank | Pending |
| 3 | khazard | Verify access, stock, 995 and price. | Disable through bank. | 1933-khazard | Pending |
| 4 | frenita | Verify access, stock, 995 and price. | Disable through khazard. | 1933-frenita | Pending |
| 5 | wydin | Verify access, stock, 995 and price. | Disable through frenita. | 1933-wydin | Pending |
| 6 | hudo | Verify access, stock, 995 and price. | Disable through wydin. | 1933-hudo | Pending |
| 7 | razmire | Mort’ton trade access. Verify access, stock, 995 and price. | Disable through hudo. | 1933-razmire | Pending |
| 8 | bin | Lumbridge mill, 1931 and flour in bin. | Disable through razmire. | 1933-bin | Pending |
| 9 | mill | 1931 + 1947. Operate hopper, descend, empty bin. | Disable through bin. | 1933-mill | Pending |
| 10 | drop-imp | Accessible imp, safe HP, own drop, spare slot. | Disable through mill. | 1933-drop-imp | Pending |
| 11 | drop-white-knight | Accessible white knight, safe HP, own drop, spare slot. | Disable through drop-imp. | 1933-drop-white-knight | Pending |
| 12 | drop-black-knight | Accessible black knight, safe HP, own drop, spare slot. | Disable through drop-white-knight. | 1933-drop-black-knight | Pending |
| 13 | drop-tribesman | Accessible tribesman, safe HP, own drop, spare slot. | Disable through drop-black-knight. | 1933-drop-tribesman | Pending |

## ice-kit 1947

**Grain × 1** · One per hopper load.

Resolver — reuse/extend [control/tasks/food-cake.ts](../../../tasks/food-cake.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1947-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1947-bank | Pending |
| 3 | pick | Pick Wheat near Lumbridge mill at (3158,3300). | Disable through bank. | 1947-pick | Pending |

## ice-kit 1925

**Bucket × 1** · Use one spare empty container. Return to recipe.

Resolver — reuse/extend [control/tasks/merlin-tools.ts](../../../tasks/merlin-tools.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | meal-eel-1925-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | meal-eel-1925-bank | Pending |
| 3 | spawn-m36-153-0-5-9 | Reachable 2309,9801 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m36-153-0-5-9 | Pending |
| 4 | spawn-m37-48-0-3-55 | Reachable 2371,3127 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m37-48-0-3-55 | Pending |
| 5 | spawn-m37-48-0-3-56 | Reachable 2371,3128 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m37-48-0-3-56 | Pending |
| 6 | spawn-m37-48-0-60-7 | Reachable 2428,3079 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m37-48-0-60-7 | Pending |
| 7 | spawn-m37-48-0-60-8 | Reachable 2428,3080 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m37-48-0-60-8 | Pending |
| 8 | spawn-m40-50-0-56-55 | Reachable 2616,3255 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m40-50-0-56-55 | Pending |
| 9 | spawn-m41-154-0-9-52 | Reachable 2633,9908 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m41-154-0-9-52 | Pending |
| 10 | spawn-m43-53-0-14-49 | Reachable 2766,3441 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m43-53-0-14-49 | Pending |
| 11 | spawn-m44-56-0-42-2 | Reachable 2858,3586 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m44-56-0-42-2 | Pending |
| 12 | spawn-m44-56-0-48-1 | Reachable 2864,3585 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m44-56-0-48-1 | Pending |
| 13 | spawn-m46-54-0-14-54 | Reachable 2958,3510 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m46-54-0-14-54 | Pending |
| 14 | spawn-m47-51-0-12-27 | Reachable 3020,3291 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m47-51-0-12-27 | Pending |
| 15 | spawn-m47-51-0-18-25 | Reachable 3026,3289 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m47-51-0-18-25 | Pending |
| 16 | spawn-m48-52-0-49-31 | Reachable 3121,3359 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m48-52-0-49-31 | Pending |
| 17 | spawn-m49-149-0-29-45 | Reachable 3165,9581 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m49-149-0-29-45 | Pending |
| 18 | spawn-m50-150-0-16-25 | Reachable 3216,9625 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m50-150-0-16-25 | Pending |
| 19 | spawn-m50-51-0-25-30 | Reachable 3225,3294 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m50-51-0-25-30 | Pending |
| 20 | spawn-m50-54-1-21-41 | Reachable 3221,3497 p1, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m50-54-1-21-41 | Pending |
| 21 | spawn-m50-54-1-22-35 | Reachable 3222,3491 p1, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m50-54-1-22-35 | Pending |
| 22 | spawn-m51-49-0-43-59 | Reachable 3307,3195 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m51-49-0-43-59 | Pending |
| 23 | spawn-m52-152-0-27-32 | Reachable 3355,9760 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m52-152-0-27-32 | Pending |
| 24 | spawn-m52-152-0-28-27 | Reachable 3356,9755 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m52-152-0-28-27 | Pending |
| 25 | spawn-m52-152-0-30-29 | Reachable 3358,9757 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m52-152-0-30-29 | Pending |
| 26 | spawn-m52-153-0-27-32 | Reachable 3355,9824 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m52-153-0-27-32 | Pending |
| 27 | spawn-m52-153-0-28-27 | Reachable 3356,9819 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m52-153-0-28-27 | Pending |
| 28 | spawn-m52-153-0-30-29 | Reachable 3358,9821 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m52-153-0-30-29 | Pending |
| 29 | shop-arheinstore | arheinstore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-arheinstore | Pending |
| 30 | shop-death-generalshop | death_generalshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-death-generalshop | Pending |
| 31 | shop-generaldwarf | generaldwarf access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-generaldwarf | Pending |
| 32 | shop-generalshop1 | generalshop1 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-generalshop1 | Pending |
| 33 | shop-generalshop2 | generalshop2 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-generalshop2 | Pending |
| 34 | shop-generalshop3 | generalshop3 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-generalshop3 | Pending |
| 35 | shop-generalshop4 | generalshop4 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-generalshop4 | Pending |
| 36 | shop-generalshop5 | generalshop5 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-generalshop5 | Pending |
| 37 | shop-generalshop6 | generalshop6 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-generalshop6 | Pending |
| 38 | shop-generalshop7 | generalshop7 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-generalshop7 | Pending |
| 39 | shop-generalshop8 | generalshop8 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-generalshop8 | Pending |
| 40 | shop-generalshopogre | generalshopogre access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-generalshopogre | Pending |
| 41 | shop-gnomeshop | gnomeshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-gnomeshop | Pending |
| 42 | shop-khazardshop | khazardshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-khazardshop | Pending |
| 43 | shop-lighthouseshop | lighthouseshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-lighthouseshop | Pending |
| 44 | shop-mm-general-shop | mm_general_shop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-mm-general-shop | Pending |
| 45 | shop-razmiregeneralstore | razmiregeneralstore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-razmiregeneralstore | Pending |
| 46 | shop-upassgeneralshop | upassgeneralshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-upassgeneralshop | Pending |
| 47 | shop-viking-general-store | viking_general_store access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-viking-general-store | Pending |
| 48 | shop-werewolfgeneralstore | werewolfgeneralstore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-werewolfgeneralstore | Pending |
| 49 | drop-canafis-citizen | canafis_citizen loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | meal-eel-1925-drop-canafis-citizen | Pending |
| 50 | drop-imp | imp loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | meal-eel-1925-drop-imp | Pending |
| 51 | drop-viking-citizen | viking_citizen loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | meal-eel-1925-drop-viking-citizen | Pending |
| 52 | empty | Empty an expendable filled bucket | No earlier source available. Verify transfer and replacement. | meal-eel-1925-empty | Pending |

## ice-kit 1931

**Pot × 1** · Use one spare empty container. Return to recipe.

Resolver — reuse/extend [control/tasks/food-cake.ts](../../../tasks/food-cake.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1931-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1931-bank | Pending |
| 3 | spawn-3210-3212 | Plane 0, (3210, 3212), accessible unclaimed spawn and return. | Disable through bank. | 1931-spawn-3210-3212 | Pending |
| 4 | spawn-3148-3211 | Plane 0, (3148, 3211), accessible unclaimed spawn and return. | Disable through spawn-3210-3212. | 1931-spawn-3148-3211 | Pending |
| 5 | spawn-3232-3399 | Plane 0, (3232, 3399), accessible unclaimed spawn and return. | Disable through spawn-3148-3211. | 1931-spawn-3232-3399 | Pending |
| 6 | spawn-3074-3431 | Plane 0, (3074, 3431), accessible unclaimed spawn and return. | Disable through spawn-3232-3399. | 1931-spawn-3074-3431 | Pending |
| 7 | spawn-3144-3449 | Plane 2, (3144, 3449), accessible unclaimed spawn and return. | Disable through spawn-3074-3431. | 1931-spawn-3144-3449 | Pending |
| 8 | spawn-2199-3257 | Plane 0, (2199, 3257), accessible unclaimed spawn and return. | Disable through spawn-3144-3449. | 1931-spawn-2199-3257 | Pending |
| 9 | khazard | Verify access, stock, 995 and price. | Disable through spawn-2199-3257. | 1931-khazard | Pending |
| 10 | arhein | Verify access, stock, 995 and price. | Disable through khazard. | 1931-arhein | Pending |
| 11 | lumbridge | Verify access, stock, 995 and price. | Disable through arhein. | 1931-lumbridge | Pending |
| 12 | falador | Verify access, stock, 995 and price. | Disable through lumbridge. | 1931-falador | Pending |
| 13 | varrock | Verify access, stock, 995 and price. | Disable through falador. | 1931-varrock | Pending |
| 14 | edgeville | Verify access, stock, 995 and price. | Disable through varrock. | 1931-edgeville | Pending |
| 15 | rimmington | Verify access, stock, 995 and price. | Disable through edgeville. | 1931-rimmington | Pending |
| 16 | burthorpe | Verify access, stock, 995 and price. | Disable through rimmington. | 1931-burthorpe | Pending |
| 17 | alkharid | Verify access, stock, 995 and price. | Disable through burthorpe. | 1931-alkharid | Pending |
| 18 | dwarven-mine | Verify access, stock, 995 and price. | Disable through alkharid. | 1931-dwarven-mine | Pending |
| 19 | karamja | Verify access, stock, 995 and price. | Disable through dwarven-mine. | 1931-karamja | [Probe fail · 94243606100098](evidence/ice-kit-ice-t14d/001.json) · [Interrupted replay](evidence/ice-kit-interrupted-replays.json) · [Replay pass · 94243606100098](evidence/ice-kit-ice-t19a/001.json) · [Scoped pass](evidence/ice-kit-pot4.json) |
| 20 | gnome | Verify access, stock, 995 and price. | Disable through karamja. | 1931-gnome | Pending |
| 21 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through gnome. | 1931-rellekka | Pending |
| 22 | canifis | Morytania access. Verify access, stock, 995 and price. | Disable through rellekka. | 1931-canifis | Pending |
| 23 | west-ardougne | West access. Verify access, stock, 995 and price. | Disable through canifis. | 1931-west-ardougne | Pending |
| 24 | razmire | Mort’ton trade access. Verify access, stock, 995 and price. | Disable through west-ardougne. | 1931-razmire | Pending |
| 25 | gutanoth | Local access. Verify access, stock, 995 and price. | Disable through razmire. | 1931-gutanoth | Pending |
| 26 | frenita | Verify access, stock, 995 and price. | Disable through gutanoth. | 1931-frenita | Pending |
| 27 | jiminua | Verify access, stock, 995 and price. | Disable through frenita. | 1931-jiminua | Pending |
| 28 | shilo | Village access. Verify access, stock, 995 and price. | Disable through jiminua. | 1931-shilo | Pending |
| 29 | lighthouse | With shop access. Verify access, stock, 995 and price. | Disable through shilo. | 1931-lighthouse | Pending |
| 30 | regicide-general-1 | With trade access. Verify access, stock, 995 and price. | Disable through lighthouse. | 1931-regicide-general-1 | Pending |
| 31 | regicide-general-2 | With trade access. Verify access, stock, 995 and price. | Disable through regicide-general-1. | 1931-regicide-general-2 | Pending |
| 32 | drop-imp | Accessible imp, safe HP, own drop, spare slot. | Disable through regicide-general-2. | 1931-drop-imp | Pending |

## ice-kit 995

**Coins × 12** · Conditional minimum. Recompute total at live prices, protect fare.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Fund Bob reserve, verify the pick and approach.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | [Probe fail · 226595249551973](evidence/ice-kit-ice-t9a/001.json) · [Import failure](evidence/ice-kit-ice-t10a/001.json) · [Replay passed](evidence/ice-kit-ice-t11a/001.json) · [Replay pass · 226595249551973](evidence/ice-kit-ice-t21a/001.json) · [Scoped pass](evidence/ice-kit-purse4.json) |
| 2 | bank | Cash in bank | Empty pack | i995-bank | [Probe fail · 212896606458741](evidence/ice-kit-ice-t9b/001.json) · [Import failure](evidence/ice-kit-ice-t10b/001.json) · [Replay passed](evidence/ice-kit-ice-t11b/001.json) · [Replay pass · 212896606458741](evidence/ice-kit-ice-t21b/001.json) · [Scoped pass](evidence/ice-kit-bank4.json) |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | [Probe fail · 256969555223934](evidence/ice-kit-ice-t9c/001.json) · [Import failure](evidence/ice-kit-ice-t10c/001.json) · [Replay passed](evidence/ice-kit-ice-t11c/001.json) · [Replay pass · 256969555223934](evidence/ice-kit-ice-t21c/001.json) · [Scoped pass](evidence/ice-kit-citizen4.json) |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Pending |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Pending |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | [Probe fail · 20453459376711](evidence/ice-kit-ice-t18b/001.json) · [Scoped pass](evidence/ice-kit-rogue4.json) |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Pending |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Pending |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Pending |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Pending |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Pending |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Pending |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Pending |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Pending |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Pending |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Pending |

## ice-kit 1583

**Fire feather × 1** · Pre-owned items only. The ice-kit cohort separately probes acquisition and replacement.

Resolver — [control/tasks/quests/heroes-quest/ice-kit.ts#prepareHeroesIceKit](../../../tasks/quests/heroes-quest/ice-kit.ts)

Verify — Confirm J1, 55 points and route to eel-kit

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | One Fire feather in pack. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | feather-carried | Pending |
| 2 | bank | One Fire feather in bank. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | feather-banked | Pending |

## ice-gloves 1580

[Clean replay](stage-reports/ice-gloves.md) confirmed one credited drop and the west return. Both contested and replacement fixtures below remain pending.

**Ice gloves × 1** · No gloves or feather in inventory, equipment or bank. Pair each pickup to its own credited Queen.

Resolver — [control/tasks/quests/heroes-quest-gloves.ts#continueHeroesIceGloves](../../../tasks/quests/heroes-quest-gloves.ts)

Verify — Retain one pair through all five return ladders, west crossing, journal read and reload at J1.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | queen | Defeat 795 with a free slot and no gloves available. | A second client defeats the first Queen and claims its private drop. Wait for the Queen to respawn and win the next pair. | i1580-queen | Pending |
| 2 | queen-again | Collect the first pair from 795 and start the return route. | Drop that pair at the first return ladder. No stored pair. Defeat 795 again and take the new drop. | i1580-queen-again | Pending |

## ice-lair--ice-gloves 1580

**Ice gloves × 1** · No gloves or feather in inventory, equipment or bank. Pair each pickup to its own credited Queen.

Resolver — [control/tasks/quests/heroes-quest-gloves.ts#continueHeroesIceGloves](../../../tasks/quests/heroes-quest-gloves.ts)

Verify — Retain one pair through all five return ladders, west crossing, journal read and reload at J1.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | queen | Defeat 795 with a free slot and no gloves available. | A second client defeats the first Queen and claims its private drop. Wait for the Queen to respawn and win the next pair. | i1580-queen | Pending |
| 2 | queen-again | Collect the first pair from 795 and start the return route. | Drop that pair at the first return ladder. No stored pair. Defeat 795 again and take the new drop. | i1580-queen-again | Pending |

## entrana 1580

**Ice gloves × 1** · One pair required. Recover a lost pair through the Ice Queen when the bank has none.

Resolver — [control/tasks/quests/heroes-quest/entrana-kit.ts#prepareEntranaKit](../../../tasks/quests/heroes-quest/entrana-kit.ts)

Verify — Wear 1580 in slot 9 ashore on Entrana with one free slot for 1583 and reload at J1.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | worn | Wear one pair in slot 9. | No spare gloves in the pack or bank. | i1580-worn | Pending |
| 2 | pack | Carry one pair. | Empty hands and no banked pair. Equip the carried gloves. | i1580-pack | Pending |
| 3 | bank | Store one pair in the bank. | No worn or carried pair. Withdraw and equip one. | i1580-bank | Pending |
| 4 | queen-again | Lose the equipped pair during the monk conversation and respawn at J1. | No banked gloves or combat kit. Rebuild, defeat the Queen and verify a fresh pair. | entrana-death-total-empty | Pending |

## ice-gloves--entrana 1580

**Ice gloves × 1** · One pair required. Recover a lost pair through the Ice Queen when the bank has none.

Resolver — [control/tasks/quests/heroes-quest-gloves.ts#continueHeroesIceGloves](../../../tasks/quests/heroes-quest-gloves.ts)

Verify — Wear 1580 in slot 9 ashore on Entrana with one free slot for 1583 and reload at J1.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | queen | Enter the Queen cavern with a pickaxe, eight meals and no gloves or feather. | No banked pair. Carry the credited Queen drop across the slide and through the monk search. | i1580-queen | Pending |

## ice-kit--entrana 1580

**Ice gloves × 1** · One pair required. Recover a lost pair through the Ice Queen when the bank has none.

Resolver — [control/tasks/quests/heroes-quest/ice-kit.ts#prepareHeroesIceKit](../../../tasks/quests/heroes-quest/ice-kit.ts)

Verify — Wear 1580 in slot 9 ashore on Entrana with one free slot for 1583 and reload at J1.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | worn | Wear one pair in slot 9. | No spare gloves in the pack or bank. | i1580-worn | Pending |
| 2 | pack | Carry one pair. | Empty hands and no banked pair. Equip the carried gloves. | i1580-pack | Pending |
| 3 | bank | Store one pair in the bank. | No worn or carried pair. Withdraw and equip one. | i1580-bank | Pending |

## fire-feather 1583

**Fire feather × 1** · J1 only. Reserve the feather for Achietties. Require 1580 worn for every pickup.

Resolver — [control/tasks/quests/heroes-quest/fire-feather.ts#continueHeroesFireFeather](../../../tasks/quests/heroes-quest/fire-feather.ts)

Verify — Confirm one feather, the journal possession line and J1 after reload.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | fire-bird | Wear 1580, obtain credit for NPC 139 and collect one fire feather. | No stored feather. Wait for the missing fire bird to respawn. | i1583-fire-bird | Pending |
| 2 | replace-feather | Collect one credited drop with gloves equipped. | Lose that feather and let the first replacement drop expire. Verify the next pickup. | i1583-replace-feather | Pending |

## sarim-return 1583

**Fire feather × 1** · J1 only. Reserve the feather for Achietties. Require 1580 worn for every pickup.

Resolver — [control/tasks/quests/heroes-quest/sarim-return.ts#continueHeroesSarimReturn](../../../tasks/quests/heroes-quest/sarim-return.ts)

Verify — Retain 1583 at Port Sarim and verify J1 after reload.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Carry one fire feather on Entrana. | No spare in the bank. Keep the original feather through both crossings. | i1583-held | Pending |
| 2 | bank | One banked fire feather after a death at the return monk. | Lose the carried feather. Withdraw one replacement and reach Port Sarim on the mainland. | return-death-partial-bank | Pending |
| 3 | fire-bird | Wear 1580 on Entrana with a free slot after losing the feather. | Lose the feather before talking to monk 658. No banked spare. Fight the bird again. | i1583-return-loss | Pending |

## entrana--fire-feather 1583

**Fire feather × 1** · J1 only. Reserve the feather for Achietties. Require 1580 worn for every pickup.

Resolver — [control/tasks/quests/heroes-quest/fire-feather.ts#continueHeroesFireFeather](../../../tasks/quests/heroes-quest/fire-feather.ts)

Verify — Confirm one feather, the journal possession line and J1 after reload.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | fire-bird | Wear 1580, obtain credit for NPC 139 and collect one fire feather. | No stored feather. Wait for the missing fire bird to respawn. | i1583-fire-bird | Pending |
| 2 | replace-feather | Collect one credited drop with gloves equipped. | Lose that feather and let the first replacement drop expire. Verify the next pickup. | i1583-replace-feather | Pending |

## fire-feather--sarim-return 1583

**Fire feather × 1** · J1 only. Reserve the feather for Achietties. Require 1580 worn for every pickup.

Resolver — [control/tasks/quests/heroes-quest/fire-feather.ts#continueHeroesFireFeather](../../../tasks/quests/heroes-quest/fire-feather.ts)

Verify — Retain 1583 at Port Sarim and verify J1 after reload.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | fire-bird | Wear 1580, obtain credit for NPC 139 and collect one fire feather. | No stored feather. Wait for the missing fire bird to respawn. | i1583-fire-bird | Pending |
| 2 | replace-feather | Collect one credited drop with gloves equipped. | Lose that feather and let the first replacement drop expire. Verify the next pickup. | i1583-replace-feather | Pending |

## eel-kit 1581

**Blamish snail slime × 1** · Members, active quest, free slot. Gerrant checks inventory, bank and worn for 1581, 1582, 1585.

Resolver — new [control/tasks/quests/heroes-quest.ts](../../../tasks/quests/heroes-quest.ts)

Verify — Confirm 1581, then combine with 97.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1581-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1581-bank | Pending |
| 3 | gerrant | Ask about lava eels, no conflicting clue or existing kit | No earlier source available. Verify transfer and replacement. | eel-1581-gerrant | Pending |
| 4 | gerrant-reissue | Lose kit, reopen same dialogue after freeing space | No earlier source available. Lose stock and force reissue. | eel-1581-gerrant-reissue | Pending |

## sarim-return--eel-kit 1581

**Blamish snail slime × 1** · Members, active quest, free slot. Gerrant checks inventory, bank and worn for 1581, 1582, 1585.

Resolver — [control/tasks/quests/heroes-quest/eel-kit.ts#prepareHeroesEelKit](../../../tasks/quests/heroes-quest/eel-kit.ts)

Verify — Confirm 1581, then combine with 97.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1581-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1581-bank | Pending |
| 3 | gerrant | Ask about lava eels, no conflicting clue or existing kit | No earlier source available. Verify transfer and replacement. | eel-1581-gerrant | Pending |
| 4 | gerrant-reissue | Lose kit, reopen same dialogue after freeing space | No earlier source available. Lose stock and force reissue. | eel-1581-gerrant-reissue | Pending |

## eel-oil 1582

**Blamish oil × 1** · Viking drop requires Heroes complete. No pre-completion credit.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Coat 307 and verify 1585 plus 229.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1582-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1582-bank | Pending |
| 3 | brew | Herblore 25, 97 + 1581 | No earlier source available. Verify transfer and replacement. | eel-1582-brew | Pending |
| 4 | canifis | Canifis citizen drop, keep 2952 worn to prevent transformation | No earlier source available. Verify transfer and replacement. | eel-1582-canifis | Pending |

## eel-oil 2952

**Wolfbane × 1** · Optional Canifis citizen route only.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify worn 2952 and citizen drop 1582.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-2952-held | Pending |
| 2 | worn | Already equipped | No earlier source available. Verify transfer and replacement. | eel-2952-worn | Pending |
| 3 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-2952-bank | Pending |
| 4 | drezel-reissue | Priest in Peril complete, no copy in bank, pack or worn | No earlier source available. Lose stock and force reissue. | eel-2952-drezel-reissue | Pending |

## eel-oil 97

**Unfinished potion (Harralander) × 1** · Check ID, reject other unfinished potions.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Mix with 1581 to obtain oil.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-97-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-97-bank | Pending |
| 3 | mix | Herblore 22, 255 + 227 | No earlier source available. Verify transfer and replacement. | eel-97-mix | Pending |

## eel-oil 255

**Harralander × 1** · One clean herb per 97.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Add to 227, verify 97.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-255-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-255-bank | Pending |
| 3 | identify | Herblore 20, identify 205 | No earlier source available. Verify transfer and replacement. | eel-255-identify | Pending |
| 4 | kingdom | Available Miscellania herb collection, unnote 256 | No earlier source available. Verify transfer and replacement. | eel-255-kingdom | Pending |

## eel-oil 205

**Unidentified herb (Harralander) × 1** · Match 205, never identify by name. Preserve space for chest outputs.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Identify to 255.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-205-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-205-bank | Pending |
| 3 | drop-chaos-druid | chaos_druid loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-chaos-druid | Pending |
| 4 | drop-druid | druid loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-druid | Pending |
| 5 | drop-man | man loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-man | Pending |
| 6 | drop-farmer | farmer loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-farmer | Pending |
| 7 | drop-mugger | mugger loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-mugger | Pending |
| 8 | drop-goblin | goblin loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-goblin | Pending |
| 9 | drop-zombie | zombie loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-zombie | Pending |
| 10 | drop-canafis-citizen | canafis_citizen loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-canafis-citizen | Pending |
| 11 | drop-vampire | vampire loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-vampire | Pending |
| 12 | drop-bandit | bandit loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-bandit | Pending |
| 13 | drop-bandit-camp-leaders | bandit_camp_leaders loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-bandit-camp-leaders | Pending |
| 14 | drop-black-demon | black_demon loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-black-demon | Pending |
| 15 | drop-black-knight | black_knight loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-black-knight | Pending |
| 16 | drop-blue-dragon | blue_dragon loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-blue-dragon | Pending |
| 17 | drop-chaos-druid-warrior | chaos_druid_warrior loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-chaos-druid-warrior | Pending |
| 18 | drop-dark-warrior | dark_warrior loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-dark-warrior | Pending |
| 19 | drop-death-ig-solider-wander | death_ig_solider_wander loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-death-ig-solider-wander | Pending |
| 20 | drop-earth-warrior | earth_warrior loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-earth-warrior | Pending |
| 21 | drop-fire-giant | fire_giant loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-fire-giant | Pending |
| 22 | drop-giant | giant loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-giant | Pending |
| 23 | drop-green-dragon | green_dragon loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-green-dragon | Pending |
| 24 | drop-hobgoblin | hobgoblin loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-hobgoblin | Pending |
| 25 | drop-ice-warrior | ice_warrior loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-ice-warrior | Pending |
| 26 | drop-jogre | jogre loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-jogre | Pending |
| 27 | drop-kalphite-guardian | kalphite_guardian loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-kalphite-guardian | Pending |
| 28 | drop-kalphite-soldier | kalphite_soldier loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-kalphite-soldier | Pending |
| 29 | drop-kalphite-worker | kalphite_worker loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-kalphite-worker | Pending |
| 30 | drop-lesser-demon | lesser_demon loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-lesser-demon | Pending |
| 31 | drop-moss-giant | moss_giant loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-moss-giant | Pending |
| 32 | drop-mountain-troll | mountain_troll loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-mountain-troll | Pending |
| 33 | drop-otherworldly-being | otherworldly_being loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-otherworldly-being | Pending |
| 34 | drop-paladin | paladin loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-paladin | Pending |
| 35 | drop-red-dragon | red_dragon loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-red-dragon | Pending |
| 36 | drop-rogue | rogue loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-rogue | Pending |
| 37 | drop-salarin-the-twisted | salarin_the_twisted loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-salarin-the-twisted | Pending |
| 38 | drop-shadow-warrior | shadow_warrior loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-shadow-warrior | Pending |
| 39 | drop-skeletal-miner | skeletal_miner loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-skeletal-miner | Pending |
| 40 | drop-skeleton | skeleton loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-skeleton | Pending |
| 41 | drop-thug | thug loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-thug | Pending |
| 42 | drop-tribesman | tribesman loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-tribesman | Pending |
| 43 | drop-troll-commander | troll_commander loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-troll-commander | Pending |
| 44 | drop-viking-guard | viking_guard loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-viking-guard | Pending |
| 45 | drop-werewolf | werewolf loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-werewolf | Pending |
| 46 | drop-white-knight | white_knight loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-white-knight | Pending |
| 47 | drop-macro-event-watchman | macro_event_watchman loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-macro-event-watchman | Pending |
| 48 | drop-macro-event-dryad | macro_event_dryad loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-macro-event-dryad | Pending |
| 49 | drop-ghast | ghast loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-ghast | Pending |
| 50 | drop-elemental-air | elemental_air loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-elemental-air | Pending |
| 51 | drop-elemental-earth | elemental_earth loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-elemental-earth | Pending |
| 52 | drop-elemental-fire | elemental_fire loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-elemental-fire | Pending |
| 53 | drop-elemental-water | elemental_water loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-elemental-water | Pending |
| 54 | drop-black-knight-titan | black_knight_titan loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-black-knight-titan | Pending |
| 55 | drop-afflicted | afflicted loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-afflicted | Pending |
| 56 | drop-regicide-darkelf | regicide_darkelf loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-regicide-darkelf | Pending |
| 57 | drop-viking-citizen | viking_citizen loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-viking-citizen | Pending |
| 58 | sinister-chest | Yanille locked chest, 993, poison recovery and 9 slots | No earlier source available. Verify transfer and replacement. | eel-205-sinister-chest | Pending |
| 59 | sanfew | Eadgar complete, trade 3261 for a random herb | No earlier source available. Verify transfer and replacement. | eel-205-sanfew | Pending |

## eel-oil 3261

**Goutweed × 1** · Only for Sanfew exchange.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify herb roll. Repeat until 205.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-3261-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-3261-bank | Pending |
| 3 | storeroom | Troll storeroom crate, avoid guards | No earlier source available. Verify transfer and replacement. | eel-3261-storeroom | Pending |

## eel-oil 993

**Sinister key × 1** · Optional chest route, consumed.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Unlock chest and verify two 205.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-993-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-993-bank | Pending |
| 3 | salarin | Agility 67 rubble, Salarin, Wind Strike, refill 556 + 558 | No earlier source available. Verify transfer and replacement. | eel-993-salarin | Pending |

## eel-oil 227

**Vial of water × 1** · Single vial for 97. Never empty a reserved supply.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify 97.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-227-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-227-bank | Pending |
| 3 | fill | 229 used on accessible water source | No earlier source available. Verify transfer and replacement. | eel-227-fill | Pending |
| 4 | shop-adventurershop | adventurershop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-227-shop-adventurershop | Pending |
| 5 | shop-junglestore | junglestore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-227-shop-junglestore | Pending |
| 6 | shop-lighthouseshop | lighthouseshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-227-shop-lighthouseshop | Pending |
| 7 | shop-razmiregeneralstore | razmiregeneralstore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-227-shop-razmiregeneralstore | Pending |
| 8 | shop-shilojunglestore | shilojunglestore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-227-shop-shilojunglestore | Pending |
| 9 | shop-viking-general-store | viking_general_store access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-227-shop-viking-general-store | Pending |
| 10 | drop-canafis-citizen | canafis_citizen loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-227-drop-canafis-citizen | Pending |
| 11 | drop-chaos-druid | chaos_druid loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-227-drop-chaos-druid | Pending |
| 12 | drop-chaos-druid-warrior | chaos_druid_warrior loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-227-drop-chaos-druid-warrior | Pending |
| 13 | drop-salarin-the-twisted | salarin_the_twisted loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-227-drop-salarin-the-twisted | Pending |
| 14 | drop-viking-citizen | viking_citizen loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-227-drop-viking-citizen | Pending |
| 15 | water-elemental | Elemental Workshop access and water elemental death drop | No earlier source available. Verify transfer and replacement. | eel-227-water-elemental | Pending |
| 16 | afflicted-cure | Mort’ton cure reward, eligible serum supply | No earlier source available. Verify transfer and replacement. | eel-227-afflicted-cure | Pending |

## eel-oil 229

**Vial × 1** · Needed only to fill 227. Do not create a dependency cycle with oil.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Fill with water. Verify 227.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-229-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-229-bank | Pending |
| 3 | spawn-m43-52-0-56-15 | Reachable 2808,3343 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-229-spawn-m43-52-0-56-15 | Pending |
| 4 | spawn-m43-52-0-57-14 | Reachable 2809,3342 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-229-spawn-m43-52-0-57-14 | Pending |
| 5 | shop-herbloreshop | herbloreshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-229-shop-herbloreshop | Pending |
| 6 | spawn-m40-48-2-27-18 | Reachable 2587,3090 p2, observed ground stock | No earlier source available. Force one miss, then release. | eel-229-spawn-m40-48-2-27-18 | Pending |
| 7 | spawn-m40-48-2-28-18 | Reachable 2588,3090 p2, observed ground stock | No earlier source available. Force one miss, then release. | eel-229-spawn-m40-48-2-28-18 | Pending |
| 8 | spawn-m49-59-0-52-63 | Reachable 3188,3839 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-229-spawn-m49-59-0-52-63 | Pending |
| 9 | spawn-m49-60-0-60-9 | Reachable 3196,3849 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-229-spawn-m49-60-0-60-9 | Pending |
| 10 | spawn-m54-51-0-25-14 | Reachable 3481,3278 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-229-spawn-m54-51-0-25-14 | Pending |
| 11 | spawn-m54-51-0-25-15 | Reachable 3481,3279 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-229-spawn-m54-51-0-25-15 | Pending |
| 12 | shop-herbloreshop2 | herbloreshop2 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-229-shop-herbloreshop2 | Pending |
| 13 | shop-herbloreshopogre | herbloreshopogre access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-229-shop-herbloreshopogre | Pending |
| 14 | shop-junglestore | junglestore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-229-shop-junglestore | Pending |
| 15 | shop-lighthouseshop | lighthouseshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-229-shop-lighthouseshop | Pending |
| 16 | shop-shilojunglestore | shilojunglestore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-229-shop-shilojunglestore | Pending |
| 17 | shop-viking-general-store | viking_general_store access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-229-shop-viking-general-store | Pending |
| 18 | drop-canafis-citizen | canafis_citizen loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-229-drop-canafis-citizen | Pending |
| 19 | drop-druid | druid loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-229-drop-druid | Pending |
| 20 | drop-viking-citizen | viking_citizen loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-229-drop-viking-citizen | Pending |
| 21 | emptied | An expendable potion that yields 229 | No earlier source available. Verify transfer and replacement. | eel-229-emptied | Pending |
| 22 | afflicted-cure | Mort’ton cure reward, eligible serum supply | No earlier source available. Verify transfer and replacement. | eel-229-afflicted-cure | Pending |
| 23 | glass | Crafting 33, 1785 + 1775 | No earlier source available. Verify transfer and replacement. | eel-229-glass | Pending |

## eel-oil 1785

**Glassblowing pipe × 1** · Only for crafted vial.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify 229 produced, pipe retained.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1785-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1785-bank | Pending |
| 3 | spawn-m41-53-0-28-62 | Reachable 2652,3454 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1785-spawn-m41-53-0-28-62 | Pending |
| 4 | spawn-m44-52-0-6-27 | Reachable 2822,3355 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1785-spawn-m44-52-0-6-27 | Pending |

## eel-oil 1775

**Molten glass × 1** · Only for crafted vial.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Use with 1785 for 229.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1775-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1775-bank | Pending |
| 3 | furnace | Furnace, 1781 + 1783 | No earlier source available. Verify transfer and replacement. | eel-1775-furnace | Pending |
| 4 | professor | Existing returnable Observatory glass only | No earlier source available. Verify transfer and replacement. | eel-1775-professor | Pending |

## eel-oil 1783

**Bucket of sand × 1** · Glass route, keep 1925 after smelting.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Smelt with 1781 for 1775.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1783-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1783-bank | Pending |
| 3 | sand-pit | 1925 on a general sand pit | No earlier source available. Verify transfer and replacement. | eel-1783-sand-pit | Pending |
| 4 | shilo | 1925 on Shilo sand, any stocked state | No earlier source available. Verify transfer and replacement. | eel-1783-shilo | Pending |

## eel-oil 1925

**Bucket × 1** · Only for glass route.

Resolver — extend [control/tasks/quests/quest-world-supplies.ts#ensureWaterContainer](../../../tasks/quests/quest-world-supplies.ts) + [control/tasks/food-cake.ts](../../../tasks/food-cake.ts)

Verify — Verify sand 1783.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1925-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1925-bank | Pending |
| 3 | spawn-m36-153-0-5-9 | Reachable 2309,9801 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m36-153-0-5-9 | Pending |
| 4 | spawn-m37-48-0-3-55 | Reachable 2371,3127 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m37-48-0-3-55 | Pending |
| 5 | spawn-m37-48-0-3-56 | Reachable 2371,3128 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m37-48-0-3-56 | Pending |
| 6 | spawn-m37-48-0-60-7 | Reachable 2428,3079 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m37-48-0-60-7 | Pending |
| 7 | spawn-m37-48-0-60-8 | Reachable 2428,3080 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m37-48-0-60-8 | Pending |
| 8 | spawn-m40-50-0-56-55 | Reachable 2616,3255 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m40-50-0-56-55 | Pending |
| 9 | spawn-m41-154-0-9-52 | Reachable 2633,9908 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m41-154-0-9-52 | Pending |
| 10 | spawn-m43-53-0-14-49 | Reachable 2766,3441 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m43-53-0-14-49 | Pending |
| 11 | spawn-m44-56-0-42-2 | Reachable 2858,3586 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m44-56-0-42-2 | Pending |
| 12 | spawn-m44-56-0-48-1 | Reachable 2864,3585 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m44-56-0-48-1 | Pending |
| 13 | spawn-m46-54-0-14-54 | Reachable 2958,3510 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m46-54-0-14-54 | Pending |
| 14 | spawn-m47-51-0-12-27 | Reachable 3020,3291 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m47-51-0-12-27 | Pending |
| 15 | spawn-m47-51-0-18-25 | Reachable 3026,3289 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m47-51-0-18-25 | Pending |
| 16 | spawn-m48-52-0-49-31 | Reachable 3121,3359 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m48-52-0-49-31 | Pending |
| 17 | spawn-m49-149-0-29-45 | Reachable 3165,9581 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m49-149-0-29-45 | Pending |
| 18 | spawn-m50-150-0-16-25 | Reachable 3216,9625 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m50-150-0-16-25 | Pending |
| 19 | spawn-m50-51-0-25-30 | Reachable 3225,3294 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m50-51-0-25-30 | Pending |
| 20 | spawn-m50-54-1-21-41 | Reachable 3221,3497 p1, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m50-54-1-21-41 | Pending |
| 21 | spawn-m50-54-1-22-35 | Reachable 3222,3491 p1, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m50-54-1-22-35 | Pending |
| 22 | spawn-m51-49-0-43-59 | Reachable 3307,3195 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m51-49-0-43-59 | Pending |
| 23 | spawn-m52-152-0-27-32 | Reachable 3355,9760 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m52-152-0-27-32 | Pending |
| 24 | spawn-m52-152-0-28-27 | Reachable 3356,9755 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m52-152-0-28-27 | Pending |
| 25 | spawn-m52-152-0-30-29 | Reachable 3358,9757 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m52-152-0-30-29 | Pending |
| 26 | spawn-m52-153-0-27-32 | Reachable 3355,9824 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m52-153-0-27-32 | Pending |
| 27 | spawn-m52-153-0-28-27 | Reachable 3356,9819 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m52-153-0-28-27 | Pending |
| 28 | spawn-m52-153-0-30-29 | Reachable 3358,9821 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m52-153-0-30-29 | Pending |
| 29 | shop-arheinstore | arheinstore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-arheinstore | Pending |
| 30 | shop-death-generalshop | death_generalshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-death-generalshop | Pending |
| 31 | shop-generaldwarf | generaldwarf access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-generaldwarf | Pending |
| 32 | shop-generalshop1 | generalshop1 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-generalshop1 | Pending |
| 33 | shop-generalshop2 | generalshop2 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-generalshop2 | Pending |
| 34 | shop-generalshop3 | generalshop3 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-generalshop3 | Pending |
| 35 | shop-generalshop4 | generalshop4 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-generalshop4 | Pending |
| 36 | shop-generalshop5 | generalshop5 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-generalshop5 | Pending |
| 37 | shop-generalshop6 | generalshop6 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-generalshop6 | Pending |
| 38 | shop-generalshop7 | generalshop7 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-generalshop7 | Pending |
| 39 | shop-generalshop8 | generalshop8 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-generalshop8 | Pending |
| 40 | shop-generalshopogre | generalshopogre access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-generalshopogre | Pending |
| 41 | shop-gnomeshop | gnomeshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-gnomeshop | Pending |
| 42 | shop-khazardshop | khazardshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-khazardshop | Pending |
| 43 | shop-lighthouseshop | lighthouseshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-lighthouseshop | Pending |
| 44 | shop-mm-general-shop | mm_general_shop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-mm-general-shop | Pending |
| 45 | shop-razmiregeneralstore | razmiregeneralstore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-razmiregeneralstore | Pending |
| 46 | shop-upassgeneralshop | upassgeneralshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-upassgeneralshop | Pending |
| 47 | shop-viking-general-store | viking_general_store access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-viking-general-store | Pending |
| 48 | shop-werewolfgeneralstore | werewolfgeneralstore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-werewolfgeneralstore | Pending |
| 49 | drop-canafis-citizen | canafis_citizen loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-1925-drop-canafis-citizen | Pending |
| 50 | drop-imp | imp loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-1925-drop-imp | Pending |
| 51 | drop-viking-citizen | viking_citizen loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-1925-drop-viking-citizen | Pending |
| 52 | empty | Empty an expendable filled bucket | No earlier source available. Verify transfer and replacement. | eel-1925-empty | Pending |

## eel-oil 1781

**Soda ash × 1** · Only for glass route.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Smelt with 1783 for 1775.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1781-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1781-bank | Pending |
| 3 | range | 401 on a range | No earlier source available. Verify transfer and replacement. | eel-1781-range | Pending |
| 4 | fire | 401 on a burning fire | No earlier source available. Verify transfer and replacement. | eel-1781-fire | Pending |

## eel-oil 401

**Seaweed × 1** · Do not use edible seaweed.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Cook to 1781.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-401-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-401-bank | Pending |
| 3 | spawn-m39-71-0-16-47 | Reachable 2512,4591 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m39-71-0-16-47 | Pending |
| 4 | spawn-m39-71-0-33-39 | Reachable 2529,4583 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m39-71-0-33-39 | Pending |
| 5 | spawn-m39-71-0-46-38 | Reachable 2542,4582 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m39-71-0-46-38 | Pending |
| 6 | spawn-m39-71-0-59-1 | Reachable 2555,4545 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m39-71-0-59-1 | Pending |
| 7 | spawn-m39-71-0-60-30 | Reachable 2556,4574 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m39-71-0-60-30 | Pending |
| 8 | spawn-m40-71-0-3-59 | Reachable 2563,4603 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m40-71-0-3-59 | Pending |
| 9 | spawn-m40-71-0-11-2 | Reachable 2571,4546 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m40-71-0-11-2 | Pending |
| 10 | spawn-m40-71-0-31-5 | Reachable 2591,4549 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m40-71-0-31-5 | Pending |
| 11 | spawn-m42-58-0-5-15 | Reachable 2693,3727 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m42-58-0-5-15 | Pending |
| 12 | spawn-m42-58-0-11-17 | Reachable 2699,3729 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m42-58-0-11-17 | Pending |
| 13 | spawn-m42-58-0-13-19 | Reachable 2701,3731 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m42-58-0-13-19 | Pending |
| 14 | spawn-m42-58-0-20-16 | Reachable 2708,3728 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m42-58-0-20-16 | Pending |
| 15 | spawn-m42-58-0-24-20 | Reachable 2712,3732 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m42-58-0-24-20 | Pending |
| 16 | spawn-m42-58-0-26-21 | Reachable 2714,3733 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m42-58-0-26-21 | Pending |
| 17 | spawn-m42-58-0-31-21 | Reachable 2719,3733 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m42-58-0-31-21 | Pending |
| 18 | spawn-m42-58-0-33-19 | Reachable 2721,3731 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m42-58-0-33-19 | Pending |
| 19 | spawn-m42-58-0-37-19 | Reachable 2725,3731 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m42-58-0-37-19 | Pending |
| 20 | spawn-m43-46-0-3-8 | Reachable 2755,2952 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-46-0-3-8 | Pending |
| 21 | spawn-m43-46-0-5-3 | Reachable 2757,2947 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-46-0-5-3 | Pending |
| 22 | spawn-m43-46-0-10-57 | Reachable 2762,3001 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-46-0-10-57 | Pending |
| 23 | spawn-m43-46-0-19-51 | Reachable 2771,2995 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-46-0-19-51 | Pending |
| 24 | spawn-m43-46-0-30-43 | Reachable 2782,2987 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-46-0-30-43 | Pending |
| 25 | spawn-m43-46-0-34-16 | Reachable 2786,2960 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-46-0-34-16 | Pending |
| 26 | spawn-m43-47-0-3-9 | Reachable 2755,3017 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-47-0-3-9 | Pending |
| 27 | spawn-m43-47-0-3-41 | Reachable 2755,3049 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-47-0-3-41 | Pending |
| 28 | spawn-m43-47-0-3-63 | Reachable 2755,3071 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-47-0-3-63 | Pending |
| 29 | spawn-m43-47-0-4-0 | Reachable 2756,3008 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-47-0-4-0 | Pending |
| 30 | spawn-m43-48-0-1-47 | Reachable 2753,3119 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-48-0-1-47 | Pending |
| 31 | spawn-m43-48-0-4-3 | Reachable 2756,3075 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-48-0-4-3 | Pending |
| 32 | spawn-m43-48-0-4-53 | Reachable 2756,3125 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-48-0-4-53 | Pending |
| 33 | spawn-m43-48-0-5-37 | Reachable 2757,3109 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-48-0-5-37 | Pending |
| 34 | spawn-m43-48-0-55-57 | Reachable 2807,3129 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-48-0-55-57 | Pending |
| 35 | spawn-m43-52-0-51-54 | Reachable 2803,3382 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-52-0-51-54 | Pending |
| 36 | spawn-m43-52-0-52-52 | Reachable 2804,3380 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-52-0-52-52 | Pending |
| 37 | spawn-m43-52-0-52-57 | Reachable 2804,3385 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-52-0-52-57 | Pending |
| 38 | spawn-m43-52-0-53-53 | Reachable 2805,3381 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-52-0-53-53 | Pending |
| 39 | spawn-m43-52-0-53-56 | Reachable 2805,3384 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-52-0-53-56 | Pending |
| 40 | spawn-m43-52-0-55-56 | Reachable 2807,3384 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-52-0-55-56 | Pending |
| 41 | spawn-m43-52-0-55-58 | Reachable 2807,3386 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-52-0-55-58 | Pending |
| 42 | spawn-m43-52-0-57-57 | Reachable 2809,3385 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-52-0-57-57 | Pending |
| 43 | spawn-m43-52-0-57-60 | Reachable 2809,3388 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-52-0-57-60 | Pending |
| 44 | spawn-m43-52-0-58-59 | Reachable 2810,3387 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-52-0-58-59 | Pending |
| 45 | spawn-m44-46-0-37-33 | Reachable 2853,2977 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m44-46-0-37-33 | Pending |
| 46 | spawn-m44-46-0-38-33 | Reachable 2854,2977 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m44-46-0-38-33 | Pending |
| 47 | spawn-m44-46-0-50-32 | Reachable 2866,2976 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m44-46-0-50-32 | Pending |
| 48 | spawn-m44-49-0-48-59 | Reachable 2864,3195 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m44-49-0-48-59 | Pending |
| 49 | spawn-m45-48-0-16-47 | Reachable 2896,3119 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m45-48-0-16-47 | Pending |
| 50 | spawn-m45-48-0-33-39 | Reachable 2913,3111 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m45-48-0-33-39 | Pending |
| 51 | spawn-m45-48-0-46-38 | Reachable 2926,3110 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m45-48-0-46-38 | Pending |
| 52 | spawn-m45-48-0-59-1 | Reachable 2939,3073 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m45-48-0-59-1 | Pending |
| 53 | spawn-m45-48-0-60-30 | Reachable 2940,3102 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m45-48-0-60-30 | Pending |
| 54 | spawn-m46-46-0-8-7 | Reachable 2952,2951 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m46-46-0-8-7 | Pending |
| 55 | spawn-m46-46-0-16-15 | Reachable 2960,2959 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m46-46-0-16-15 | Pending |
| 56 | spawn-m46-47-0-3-59 | Reachable 2947,3067 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m46-47-0-3-59 | Pending |
| 57 | spawn-m46-47-0-11-2 | Reachable 2955,3010 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m46-47-0-11-2 | Pending |
| 58 | spawn-m46-47-0-31-5 | Reachable 2975,3013 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m46-47-0-31-5 | Pending |
| 59 | drop-horror-dagannoth | horror_dagannoth loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-401-drop-horror-dagannoth | Pending |
| 60 | drop-horror-rockcrab | horror_rockcrab loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-401-drop-horror-rockcrab | Pending |
| 61 | net | Fishing 16, 305 on memberfish | No earlier source available. Verify transfer and replacement. | eel-401-net | Pending |
| 62 | trawler | Eligible trawler reward | No earlier source available. Verify transfer and replacement. | eel-401-trawler | Pending |

## eel-oil 305

**Big fishing net × 1** · Optional seaweed catch.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify seaweed 401.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-305-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-305-bank | Pending |
| 3 | spawn-m40-53-0-45-3 | Reachable 2605,3395 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-305-spawn-m40-53-0-45-3 | Pending |
| 4 | shop-fishingshop2 | fishingshop2 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-305-shop-fishingshop2 | Pending |
| 5 | shop-etc-fishmonger | etc_fishmonger access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-305-shop-etc-fishmonger | Pending |
| 6 | shop-misc-fishmonger | misc_fishmonger access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-305-shop-misc-fishmonger | Pending |
| 7 | shop-viking-fishmonger | viking_fishmonger access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-305-shop-viking-fishmonger | Pending |

## eel-oil 256

**Harralander note × 1** · Collected kingdom stock only. Unnote at bank.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify 255, then 97.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-256-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-256-bank | Pending |
| 3 | kingdom | Available Miscellania herb collection, inspect random yield | No earlier source available. Verify transfer and replacement. | eel-256-kingdom | Pending |

## eel-oil 556

**Air rune × 8** · Optional Salarin branch. Wind Strike needs 1 air and 1 mind per cast. Refill beyond eight successful casts as needed.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Check 556 + 558 for Wind Strike and verify 993 or a direct ingredient drop from Salarin.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | eel-556-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | eel-556-bank | Pending |
| 3 | aubury | Varrock. Verify access, stock, 995 and price. | Disable through bank. | eel-556-aubury | Pending |
| 4 | betty | Port Sarim. Verify access, stock, 995 and price. | Disable through aubury. | eel-556-betty | Pending |
| 5 | yanille | Magic 66. Verify access, stock, 995 and price. | Disable through betty. | eel-556-yanille | Pending |
| 6 | spawn-3150-3247 | Plane 0, (3150, 3247), accessible unclaimed spawn and return. | Disable through yanille. | eel-556-spawn-3150-3247 | Pending |
| 7 | spawn-2938-3158 | Plane 0, (2938, 3158), accessible unclaimed spawn and return. | Disable through spawn-3150-3247. | eel-556-spawn-2938-3158 | Pending |
| 8 | craft | Runecraft 1, 1438 + 1436 per batch. Count output. | Disable through spawn-2938-3158. | eel-556-craft | Pending |
| 9 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through craft. | eel-556-drop-wizard | Pending |
| 10 | drop-dark-wizard | Accessible dark wizard, safe HP, own drop, spare slot. | Disable through drop-wizard. | eel-556-drop-dark-wizard | Pending |
| 11 | drop-zombie | Accessible zombie, safe HP, own drop, spare slot. | Disable through drop-dark-wizard. | eel-556-drop-zombie | Pending |
| 12 | drop-chaos-druid | Accessible chaos druid, safe HP, own drop, spare slot. | Disable through drop-zombie. | eel-556-drop-chaos-druid | Pending |
| 13 | drop-chaos-dwarf | Accessible chaos dwarf, safe HP, own drop, spare slot. | Disable through drop-chaos-druid. | eel-556-drop-chaos-dwarf | Pending |
| 14 | drop-necromancer | Accessible necromancer, safe HP, own drop, spare slot. | Disable through drop-chaos-dwarf. | eel-556-drop-necromancer | Pending |
| 15 | drop-guard | Accessible guard, safe HP, own drop, spare slot. | Disable through drop-necromancer. | eel-556-drop-guard | Pending |
| 16 | drop-skeleton | Accessible skeleton, safe HP, own drop, spare slot. | Disable through drop-guard. | eel-556-drop-skeleton | Pending |
| 17 | drop-moss-giant | Accessible moss giant, safe HP, own drop, spare slot. | Disable through drop-skeleton. | eel-556-drop-moss-giant | Pending |
| 18 | drop-pirate | Accessible pirate, safe HP, own drop, spare slot. | Disable through drop-moss-giant. | eel-556-drop-pirate | Pending |
| 19 | drop-yanille-soldier-tower-guard | Accessible yanille soldier tower guard, safe HP, own drop, spare slot. | Disable through drop-pirate. | eel-556-drop-yanille-soldier-tower-guard | Pending |
| 20 | drop-chaos-druid-warrior | Accessible chaos druid warrior, safe HP, own drop, spare slot. | Disable through drop-yanille-soldier-tower-guard. | eel-556-drop-chaos-druid-warrior | Pending |
| 21 | drop-black-demon | Accessible black demon, safe HP, own drop, spare slot. | Disable through drop-chaos-druid-warrior. | eel-556-drop-black-demon | Pending |
| 22 | drop-elemental-air | Accessible elemental air, safe HP, own drop, spare slot. | Disable through drop-black-demon. | eel-556-drop-elemental-air | Pending |
| 23 | drop-death-guard | Accessible death guard, safe HP, own drop, spare slot. | Disable through drop-elemental-air. | eel-556-drop-death-guard | Pending |
| 24 | drop-death-archer | Accessible death archer, safe HP, own drop, spare slot. | Disable through drop-death-guard. | eel-556-drop-death-archer | Pending |

## eel-oil 558

**Mind rune × 8** · Optional Salarin branch. Wind Strike needs 1 air and 1 mind per cast. Refill beyond eight successful casts as needed.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Check 556 + 558 for Wind Strike and verify 993 or a direct ingredient drop from Salarin.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | eel-558-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | eel-558-bank | Pending |
| 3 | aubury | Varrock. Verify access, stock, 995 and price. | Disable through bank. | eel-558-aubury | Pending |
| 4 | betty | Port Sarim. Verify access, stock, 995 and price. | Disable through aubury. | eel-558-betty | Pending |
| 5 | yanille | Magic 66. Verify access, stock, 995 and price. | Disable through betty. | eel-558-yanille | Pending |
| 6 | spawn-3206-3208 | Plane 0, (3206, 3208), accessible unclaimed spawn and return. | Disable through yanille. | eel-558-spawn-3206-3208 | Pending |
| 7 | spawn-3224-9910 | Plane 0, (3224, 9910), accessible unclaimed spawn and return. | Disable through spawn-3206-3208. | eel-558-spawn-3224-9910 | Pending |
| 8 | craft | Runecraft 2, 1448 + 1436 per batch. Count output. | Disable through spawn-3224-9910. | eel-558-craft | Pending |
| 9 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through craft. | eel-558-drop-wizard | Pending |
| 10 | drop-dark-wizard | Accessible dark wizard, safe HP, own drop, spare slot. | Disable through drop-wizard. | eel-558-drop-dark-wizard | Pending |
| 11 | drop-zombie | Accessible zombie, safe HP, own drop, spare slot. | Disable through drop-dark-wizard. | eel-558-drop-zombie | Pending |
| 12 | drop-chaos-druid | Accessible chaos druid, safe HP, own drop, spare slot. | Disable through drop-zombie. | eel-558-drop-chaos-druid | Pending |
| 13 | drop-chaos-dwarf | Accessible chaos dwarf, safe HP, own drop, spare slot. | Disable through drop-chaos-druid. | eel-558-drop-chaos-dwarf | Pending |
| 14 | drop-necromancer | Accessible necromancer, safe HP, own drop, spare slot. | Disable through drop-chaos-dwarf. | eel-558-drop-necromancer | Pending |
| 15 | drop-man | Accessible man, safe HP, own drop, spare slot. | Disable through drop-necromancer. | eel-558-drop-man | Pending |
| 16 | drop-goblin | Accessible goblin, safe HP, own drop, spare slot. | Disable through drop-man. | eel-558-drop-goblin | Pending |
| 17 | drop-barbarian | Accessible barbarian, safe HP, own drop, spare slot. | Disable through drop-goblin. | eel-558-drop-barbarian | Pending |
| 18 | drop-farmer | Accessible farmer, safe HP, own drop, spare slot. | Disable through drop-barbarian. | eel-558-drop-farmer | Pending |
| 19 | drop-mugger | Accessible mugger, safe HP, own drop, spare slot. | Disable through drop-farmer. | eel-558-drop-mugger | Pending |
| 20 | drop-giant | Accessible giant, safe HP, own drop, spare slot. | Disable through drop-mugger. | eel-558-drop-giant | Pending |
| 21 | drop-white-knight | Accessible white knight, safe HP, own drop, spare slot. | Disable through drop-giant. | eel-558-drop-white-knight | Pending |
| 22 | drop-black-knight | Accessible black knight, safe HP, own drop, spare slot. | Disable through drop-white-knight. | eel-558-drop-black-knight | Pending |
| 23 | drop-ice-giant | Accessible ice giant, safe HP, own drop, spare slot. | Disable through drop-black-knight. | eel-558-drop-ice-giant | Pending |
| 24 | drop-afflicted | Accessible afflicted, safe HP, own drop, spare slot. | Disable through drop-ice-giant. | eel-558-drop-afflicted | Pending |

## eel-oil 1436

**Rune essence × 1** · Optional Salarin rune crafting. Per batch, ceil(deficit / (1 + floor(Runecraft / (11 air or 14 mind)))).

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Check 556 + 558 for Wind Strike and verify 993 or a direct ingredient drop from Salarin.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | eel-1436-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | eel-1436-bank | Pending |
| 3 | aubury | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through bank. | eel-1436-aubury | Pending |
| 4 | sedridor | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through aubury. | eel-1436-sedridor | Pending |
| 5 | cromperty | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through sedridor. | eel-1436-cromperty | Pending |
| 6 | brimstail | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through cromperty. | eel-1436-brimstail | Pending |
| 7 | distentor | Rune Mysteries, accessible teleport, ice-kit pickaxe, Magic 66. Mine and confirm exit. | Disable through brimstail. | eel-1436-distentor | Pending |

## eel-oil 1438

**Air talisman × 1** · Optional Salarin rune crafting. Use on air ruins. Retain for later batches.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Check 556 + 558 for Wind Strike and verify 993 or a direct ingredient drop from Salarin.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | eel-1438-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | eel-1438-bank | Pending |
| 3 | drop-goblin | Accessible goblin, safe HP, own drop, spare slot. | Disable through bank. | eel-1438-drop-goblin | Pending |
| 4 | duke | Active Rune Mysteries and no talisman anywhere. Reissue only, preserve its quest flag. | Disable through drop-goblin. | eel-1438-duke | Pending |

## eel-oil 1448

**Mind talisman × 1** · Optional Salarin rune crafting. Use on mind ruins. Retain for later batches.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Check 556 + 558 for Wind Strike and verify 993 or a direct ingredient drop from Salarin.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | eel-1448-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | eel-1448-bank | Pending |
| 3 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through bank. | eel-1448-drop-wizard | Pending |
| 4 | drop-imp | Accessible imp, safe HP, own drop, spare slot. | Disable through drop-wizard. | eel-1448-drop-imp | Pending |
| 5 | drop-yanille-soldier-tower-guard | Accessible yanille soldier tower guard, safe HP, own drop, spare slot. | Disable through drop-imp. | eel-1448-drop-yanille-soldier-tower-guard | Pending |

## eel-oil 3408

**Serum 207 (4) × 1** · Mort’ton by-product only. Use existing spare doses. Brewing from a missing vial is a dependency cycle.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify one dose consumed and actual reward. Recount vial deficit.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-3408-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-3408-bank | Pending |

## eel-oil 3410

**Serum 207 (3) × 1** · Mort’ton by-product only. Use existing spare doses. Brewing from a missing vial is a dependency cycle.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify one dose consumed and actual reward. Recount vial deficit.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-3410-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-3410-bank | Pending |

## eel-oil 3412

**Serum 207 (2) × 1** · Mort’ton by-product only. Use existing spare doses. Brewing from a missing vial is a dependency cycle.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify one dose consumed and actual reward. Recount vial deficit.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-3412-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-3412-bank | Pending |

## eel-oil 3414

**Serum 207 (1) × 1** · Mort’ton by-product only. Use existing spare doses. Brewing from a missing vial is a dependency cycle.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify one dose consumed and actual reward. Recount vial deficit.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-3414-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-3414-bank | Pending |

## eel-oil 995

**Coins × 1** · Conditional minimum. Recompute total at live prices, protect fare.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Use the displayed price for optional ingredients and confirm 1582.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | Pending |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Pending |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Pending |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Pending |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Pending |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Pending |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Pending |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Pending |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Pending |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Pending |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Pending |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Pending |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Pending |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Pending |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Pending |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Pending |

## eel-kit--eel-oil 1582

**Blamish oil × 1** · Viking drop requires Heroes complete. No pre-completion credit.

Resolver — [control/tasks/quests/heroes-quest/eel-oil.ts#prepareHeroesEelOil](../../../tasks/quests/heroes-quest/eel-oil.ts)

Verify — Coat 307 and verify 1585 plus 229.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | brew | Herblore 25, 97 + 1581 | No earlier source available. Verify transfer and replacement. | eel-1582-brew | Pending |

## eel-rod 307

**Fishing rod × 1** · Consumed by coating. A plain rod burns in lava.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify oily rod and empty vial.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-307-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-307-bank | Pending |
| 3 | spawn-m44-52-0-44-7 | Reachable 2860,3335 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-307-spawn-m44-52-0-44-7 | Pending |
| 4 | shop-fishingshop | fishingshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-307-shop-fishingshop | Pending |
| 5 | shop-fishingshop2 | fishingshop2 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-307-shop-fishingshop2 | Pending |
| 6 | shop-shilofishingshop | shilofishingshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-307-shop-shilofishingshop | Pending |
| 7 | shop-etc-fishmonger | etc_fishmonger access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-307-shop-etc-fishmonger | Pending |
| 8 | shop-misc-fishmonger | misc_fishmonger access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-307-shop-misc-fishmonger | Pending |
| 9 | shop-viking-fishmonger | viking_fishmonger access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-307-shop-viking-fishmonger | Pending |

## eel-rod 313

**Fishing bait × 1** · One per successful catch. Recount after each roll.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify 1585 and 313 before fishing.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-313-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-313-bank | Pending |
| 3 | shop-fishingshop | fishingshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-313-shop-fishingshop | Pending |
| 4 | shop-fishingshop2 | fishingshop2 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-313-shop-fishingshop2 | Pending |
| 5 | shop-shilofishingshop | shilofishingshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-313-shop-shilofishingshop | Pending |
| 6 | shop-etc-fishmonger | etc_fishmonger access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-313-shop-etc-fishmonger | Pending |
| 7 | shop-fishingguild | Fishing Guild access, 995 and stocked bait | No earlier source available. Force one miss, then release. | eel-313-shop-fishingguild | Pending |
| 8 | shop-misc-fishmonger | misc_fishmonger access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-313-shop-misc-fishmonger | Pending |
| 9 | shop-viking-fishmonger | viking_fishmonger access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-313-shop-viking-fishmonger | Pending |
| 10 | spawn-m46-57-0-44-35 | Reachable 2988,3683 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-313-spawn-m46-57-0-44-35 | Pending |
| 11 | spawn-m46-57-0-54-57 | Reachable 2998,3705 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-313-spawn-m46-57-0-54-57 | Pending |
| 12 | drop-farmer | farmer loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-313-drop-farmer | Pending |
| 13 | drop-man | man loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-313-drop-man | Pending |
| 14 | drop-mugger | mugger loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-313-drop-mugger | Pending |
| 15 | drop-rogue | rogue loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-313-drop-rogue | Pending |
| 16 | drop-zombie | zombie loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-313-drop-zombie | Pending |
| 17 | drop-macro-event-river-troll | macro_event_river_troll loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-313-drop-macro-event-river-troll | Pending |
| 18 | drop-macro-event-zombie | macro_event_zombie loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-313-drop-macro-event-zombie | Pending |
| 19 | drop-ghast | ghast loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-313-drop-ghast | Pending |
| 20 | drop-horror-dagannoth | horror_dagannoth loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-313-drop-horror-dagannoth | Pending |
| 21 | drop-afflicted | afflicted loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-313-drop-afflicted | Pending |
| 22 | drop-horror-rockcrab | horror_rockcrab loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-313-drop-horror-rockcrab | Pending |

## eel-rod 1585

**Oily fishing rod × 1** · Do not substitute 307 or 309.

Resolver — new [control/tasks/quests/heroes-quest.ts](../../../tasks/quests/heroes-quest.ts)

Verify — Verify 313 and reach a fishing approach.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1585-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1585-bank | Pending |
| 3 | coat | 307 + 1582, verify both consumed and 229 returned | No earlier source available. Verify transfer and replacement. | eel-1585-coat | Pending |
| 4 | recoat | After rod loss check journal, Gerrant and bank. Rebuild missing inputs. | No earlier source available. Verify transfer and replacement. | eel-1585-recoat | Pending |

## eel-rod 995

**Coins × 1** · Conditional minimum. Recompute total at live prices, protect fare.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Fund live shortfall and obtain rod or bait.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | Pending |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Pending |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Pending |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Pending |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Pending |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Pending |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Pending |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Pending |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Pending |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Pending |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Pending |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Pending |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Pending |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Pending |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Pending |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Pending |

## eel-oil--eel-rod 307

**Fishing rod × 1** · Consumed by coating. A plain rod burns in lava.

Resolver — [control/tasks/quests/heroes-quest/eel-rod.ts#prepareHeroesEelRod](../../../tasks/quests/heroes-quest/eel-rod.ts)

Verify — Verify oily rod and empty vial.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | shop-fishingshop | fishingshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-307-shop-fishingshop | Pending |

## eel-oil--eel-rod 1585

**Oily fishing rod × 1** · Do not substitute 307 or 309.

Resolver — [control/tasks/quests/heroes-quest/eel-rod.ts#prepareHeroesEelRod](../../../tasks/quests/heroes-quest/eel-rod.ts)

Verify — Verify 313 and reach a fishing approach.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | coat | 307 + 1582, verify both consumed and 229 returned | No earlier source available. Verify transfer and replacement. | eel-1585-coat | Pending |

## eel-kit--eel-rod 307

**Fishing rod × 1** · Consumed by coating. A plain rod burns in lava.

Resolver — [control/tasks/quests/heroes-quest/eel-rod.ts#prepareHeroesEelRod](../../../tasks/quests/heroes-quest/eel-rod.ts)

Verify — Verify oily rod and empty vial.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | shop-fishingshop | fishingshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-307-shop-fishingshop | Pending |

## eel-kit--eel-rod 1585

**Oily fishing rod × 1** · Do not substitute 307 or 309.

Resolver — [control/tasks/quests/heroes-quest/eel-rod.ts#prepareHeroesEelRod](../../../tasks/quests/heroes-quest/eel-rod.ts)

Verify — Verify 313 and reach a fishing approach.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | coat | 307 + 1582, verify both consumed and 229 returned | No earlier source available. Verify transfer and replacement. | eel-1585-coat | Pending |

## eel-entry 1540

**Dragonfire shield × 1** · Proposed dragon approach protection only.

Resolver — [control/tasks/quests/heroes-quest/eel-shield.ts#ensureHeroesEelShield](../../../tasks/quests/heroes-quest/eel-shield.ts)

Verify — Verify shield worn across dragon approach.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1540-held | Pending |
| 2 | worn | Already equipped | No earlier source available. Verify transfer and replacement. | eel-1540-worn | Pending |
| 3 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1540-bank | Pending |
| 4 | duke-reissue | Dragon Slayer complete. Ask Duke Horacio with free space and no held or worn copy. | No earlier source available. Lose stock and force reissue. | eel-1540-duke-reissue | Pending |

## eel-kit--eel-entry 1540

**Dragonfire shield × 1** · Proposed dragon approach protection only.

Resolver — [control/tasks/quests/heroes-quest/eel-shield.ts#ensureHeroesEelShield](../../../tasks/quests/heroes-quest/eel-shield.ts)

Verify — Verify shield worn across dragon approach.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1540-held | Pending |
| 2 | worn | Already equipped | No earlier source available. Verify transfer and replacement. | eel-1540-worn | Pending |
| 3 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1540-bank | Pending |
| 4 | duke-reissue | Dragon Slayer complete. Ask Duke Horacio with free space and no held or worn copy. | No earlier source available. Lose stock and force reissue. | eel-1540-duke-reissue | Pending |

## eel-rod--eel-entry 1540

**Dragonfire shield × 1** · Proposed dragon approach protection only.

Resolver — [control/tasks/quests/heroes-quest/eel-shield.ts#ensureHeroesEelShield](../../../tasks/quests/heroes-quest/eel-shield.ts)

Verify — Verify shield worn across dragon approach.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1540-held | Pending |
| 2 | worn | Already equipped | No earlier source available. Verify transfer and replacement. | eel-1540-worn | Pending |
| 3 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1540-bank | Pending |
| 4 | duke-reissue | Dragon Slayer complete. Ask Duke Horacio with free space and no held or worn copy. | No earlier source available. Lose stock and force reissue. | eel-1540-duke-reissue | Pending |

## eel-jail 1591

**Jail key × 1** · Only when entering the cell. Retain key.

Resolver — [control/tasks/quests/heroes-quest/eel-jail.ts#continueHeroesEelJail](../../../tasks/quests/heroes-quest/eel-jail.ts)

Verify — Verify 2631 crossing.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1591-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1591-bank | [Replay passed](evidence/eel-jail-in1.json) · zero fresh |
| 3 | jailer | Claim Jailer 201 drop before it expires | No earlier source available. Verify transfer and replacement. | eel-1591-jailer | Pending |
| 4 | jailer-reissue | Miss first pile or lose key. Wait for respawn and recover another. | No earlier source available. Lose stock and force reissue. | eel-1591-jailer-reissue | Pending |

## eel-entry--eel-jail 1591

**Jail key × 1** · Only when entering the cell. Retain key.

Resolver — [control/tasks/quests/heroes-quest/eel-jail.ts#continueHeroesEelJail](../../../tasks/quests/heroes-quest/eel-jail.ts)

Verify — Verify 2631 crossing.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1591-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1591-bank | Pending |
| 3 | jailer | Claim Jailer 201 drop before it expires | No earlier source available. Verify transfer and replacement. | eel-1591-jailer | Pending |
| 4 | jailer-reissue | Miss first pile or lose key. Wait for respawn and recover another. | No earlier source available. Lose stock and force reissue. | eel-1591-jailer-reissue | Pending |

## eel-key 1590

**Dusty key × 1** · Legends’ shop requires prior Heroes completion. Ground spawn is a recovery candidate only from a reachable side.

Resolver — [control/tasks/quests/heroes-quest/eel-route.ts#continueHeroesEelRoute](../../../tasks/quests/heroes-quest/eel-route.ts)

Verify — Verify door 2623 crossing, key retained.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1590-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1590-bank | Pending |
| 3 | velrak | 1591 access, no carried 1590, ask about exploring and accept | No earlier source available. Verify transfer and replacement. | eel-1590-velrak | Pending |
| 4 | velrak-reissue | Return after loss with space and no carried key | No earlier source available. Lose stock and force reissue. | eel-1590-velrak-reissue | Pending |
| 5 | spawn-m45-152-0-20-38 | Recover 1590 on the dragon side at (2900,9766,0) before leaving for bait and re-entering. | No earlier source available. Force one miss, then release. | eel-1590-spawn-m45-152-0-20-38 | [Replay passed](evidence/eel-key-dust1.json) · zero fresh |

## eel-jail--eel-key 1590

**Dusty key × 1** · Legends’ shop requires prior Heroes completion. Ground spawn is a recovery candidate only from a reachable side.

Resolver — [control/tasks/quests/heroes-quest/eel-key.ts#continueHeroesEelKey](../../../tasks/quests/heroes-quest/eel-key.ts)

Verify — Verify door 2623 crossing, key retained.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | velrak | 1591 access, no carried 1590, ask about exploring and accept | No earlier source available. Verify transfer and replacement. | eel-1590-velrak | Pending |
| 2 | velrak-reissue | Return after loss with space and no carried key | No earlier source available. Lose stock and force reissue. | eel-1590-velrak-reissue | Pending |

## eel-gate 1590

**Dusty key × 1** · Carry the dusty key at the east gate. Bank and Velrak acquisition run through the incoming pairs.

Resolver — [control/tasks/quests/heroes-quest/eel-gate.ts#continueHeroesEelGate](../../../tasks/quests/heroes-quest/eel-gate.ts)

Verify — Verify door 2623 crossing, key retained.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1590-held | Pending |

## eel-entry--eel-gate 1590

**Dusty key × 1** · Legends’ shop requires prior Heroes completion. Ground spawn is a recovery candidate only from a reachable side.

Resolver — [control/tasks/quests/heroes-quest/eel-entry.ts#continueHeroesEelEntry](../../../tasks/quests/heroes-quest/eel-entry.ts)

Verify — Verify door 2623 crossing, key retained.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1590-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1590-bank | Pending |

## eel-key--eel-gate 1590

**Dusty key × 1** · Legends’ shop requires prior Heroes completion. Ground spawn is a recovery candidate only from a reachable side.

Resolver — [control/tasks/quests/heroes-quest/eel-key.ts#continueHeroesEelKey](../../../tasks/quests/heroes-quest/eel-key.ts)

Verify — Verify door 2623 crossing, key retained.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | velrak | 1591 access, no carried 1590, ask about exploring and accept | No earlier source available. Verify transfer and replacement. | eel-1590-velrak | Pending |

## eel-fish 2148

**Raw lava eel × 1** · Fishing 53, 1585, 313. Need room unless final bait. Verify reachability separately for both static sites.

Resolver — [control/tasks/quests/heroes-quest/eel-fish.ts#continueHeroesEelFish](../../../tasks/quests/heroes-quest/eel-fish.ts)

Verify — Cook to 2149.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-2148-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-2148-bank | Pending |
| 3 | taverley | NPC 800, follow fishing movement enum | No earlier source available. Verify transfer and replacement. | eel-2148-taverley | Pending |
| 4 | lava-maze | Loc 2630 at 3070–3071,3839. Check approach and return, 946 or slash option if a web intervenes. | No earlier source available. Verify transfer and replacement. | eel-2148-lava-maze | Pending |
| 5 | underground | Loc 2630 at 2750,9533–9534. Prove legal access and return first. Do not assume a connection to Saniboch. | No earlier source available. Verify transfer and replacement. | eel-2148-underground | Pending |
| 6 | refish | After loss restore 1585 and 313, recheck nearest accessible spot | No earlier source available. Verify transfer and replacement. | eel-2148-refish | Pending |

## eel-fish 946

**Knife × 1** · Optional loc 2630 route only if web 733 blocks access. Check existing slash option first.

Resolver — [control/tasks/quests/heroes-quest/eel-maze.ts#catchHeroesMazeEel](../../../tasks/quests/heroes-quest/eel-maze.ts)

Verify — Verify web crossed and bait fishing available.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-946-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-946-bank | Pending |
| 3 | spawn-m39-47-0-33-22 | Reachable 2529,3030 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m39-47-0-33-22 | Pending |
| 4 | spawn-m39-51-0-47-24 | Reachable 2543,3288 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m39-51-0-47-24 | Pending |
| 5 | spawn-m40-148-0-7-54 | Reachable 2567,9526 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m40-148-0-7-54 | Pending |
| 6 | spawn-m40-151-0-4-5 | Reachable 2564,9669 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m40-151-0-4-5 | Pending |
| 7 | spawn-m41-152-0-29-39 | Reachable 2653,9767 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m41-152-0-29-39 | Pending |
| 8 | spawn-m41-58-0-57-5 | Reachable 2681,3717 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m41-58-0-57-5 | Pending |
| 9 | spawn-m42-53-0-12-15 | Reachable 2700,3407 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m42-53-0-12-15 | Pending |
| 10 | spawn-m42-54-0-16-19 | Reachable 2704,3475 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m42-54-0-16-19 | Pending |
| 11 | spawn-m44-53-0-4-58 | Reachable 2820,3450 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m44-53-0-4-58 | Pending |
| 12 | spawn-m45-49-0-23-12 | Reachable 2903,3148 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m45-49-0-23-12 | Pending |
| 13 | spawn-m50-150-0-15-25 | Reachable 3215,9625 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m50-150-0-15-25 | Pending |
| 14 | spawn-m50-50-0-24-2 | Reachable 3224,3202 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m50-50-0-24-2 | Pending |
| 15 | spawn-m50-53-1-18-26 | Reachable 3218,3418 p1, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m50-53-1-18-26 | Pending |
| 16 | shop-bedabincampshop | bedabincampshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-946-shop-bedabincampshop | Pending |
| 17 | shop-generalshopogre | generalshopogre access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-946-shop-generalshopogre | Pending |
| 18 | shop-gnomeshop-heck | gnomeshop_heck access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-946-shop-gnomeshop-heck | Pending |
| 19 | shop-gnomeshop-hudo | gnomeshop_hudo access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-946-shop-gnomeshop-hudo | Pending |
| 20 | shop-junglestore | junglestore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-946-shop-junglestore | Pending |
| 21 | shop-lighthouseshop | lighthouseshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-946-shop-lighthouseshop | Pending |
| 22 | shop-shantayshop | shantayshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-946-shop-shantayshop | Pending |
| 23 | drop-jogre | jogre loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-946-drop-jogre | Pending |
| 24 | drop-mugger | mugger loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-946-drop-mugger | Pending |
| 25 | drop-macro-event-dryad | macro_event_dryad loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-946-drop-macro-event-dryad | Pending |

## eel-gate--eel-fish 2148

**Raw lava eel × 1** · Fishing 53, 1585, 313. Need room unless final bait. Verify reachability separately for both static sites.

Resolver — [control/tasks/quests/heroes-quest/eel-fish.ts#continueHeroesEelFish](../../../tasks/quests/heroes-quest/eel-fish.ts)

Verify — Cook to 2149.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | taverley | NPC 800, follow fishing movement enum | No earlier source available. Verify transfer and replacement. | eel-2148-taverley | Pending |

## eel-cook 2149

**Lava eel × 1** · Cooking 53. Both cooked and burnt outputs map to 2149. Protect from eating.

Resolver — [control/tasks/quests/heroes-quest/eel-cook.ts#continueHeroesEelCook](../../../tasks/quests/heroes-quest/eel-cook.ts)

Verify — Verify journal and reserve one for Achietties.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-2149-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-2149-bank | Pending |
| 3 | range | 2148 on range | No earlier source available. Verify transfer and replacement. | eel-2149-range | Pending |
| 4 | fire | 2148 on active fire | No earlier source available. Verify transfer and replacement. | eel-2149-fire | Pending |
| 5 | recook | After loss recheck 2148, recatch only if necessary | No earlier source available. Verify transfer and replacement. | eel-2149-recook | Pending |

## eel-fish--eel-cook 2149

**Lava eel × 1** · Cooking 53. Both cooked and burnt outputs map to 2149. Protect from eating.

Resolver — [control/tasks/quests/heroes-quest/eel-cook.ts#continueHeroesEelCook](../../../tasks/quests/heroes-quest/eel-cook.ts)

Verify — Verify journal and reserve one for Achietties.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | range | 2148 on range | No earlier source available. Verify transfer and replacement. | eel-2149-range | Pending |

## eel-kit--eel-cook 2149

**Lava eel × 1** · Cooking 53. Both cooked and burnt outputs map to 2149. Protect from eating.

Resolver — [control/tasks/quests/heroes-quest/eel-cook.ts#continueHeroesEelCook](../../../tasks/quests/heroes-quest/eel-cook.ts)

Verify — Verify journal and reserve one for Achietties.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | range | 2148 on range | No earlier source available. Verify transfer and replacement. | eel-2149-range | Pending |

## phoenix 556

**Air rune × 55** · Wind Strike uses one per cast. Verify both stacks, including after loss.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 556-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 556-bank | Pending |
| 3 | aubury | Varrock. Verify access, stock, 995 and price. | Disable through bank. | 556-aubury | Pending |
| 4 | betty | Port Sarim. Verify access, stock, 995 and price. | Disable through aubury. | 556-betty | Pending |
| 5 | yanille | Magic 66. Verify access, stock, 995 and price. | Disable through betty. | 556-yanille | Pending |
| 6 | spawn-3150-3247 | Plane 0, (3150, 3247), accessible unclaimed spawn and return. | Disable through yanille. | 556-spawn-3150-3247 | Pending |
| 7 | spawn-2938-3158 | Plane 0, (2938, 3158), accessible unclaimed spawn and return. | Disable through spawn-3150-3247. | 556-spawn-2938-3158 | Pending |
| 8 | craft | Runecraft 1, 1438 + 1436 per batch. Count output. | Disable through spawn-2938-3158. | 556-craft | Pending |
| 9 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through craft. | 556-drop-wizard | Pending |
| 10 | drop-dark-wizard | Accessible dark wizard, safe HP, own drop, spare slot. | Disable through drop-wizard. | 556-drop-dark-wizard | Pending |
| 11 | drop-zombie | Accessible zombie, safe HP, own drop, spare slot. | Disable through drop-dark-wizard. | 556-drop-zombie | Pending |
| 12 | drop-chaos-druid | Accessible chaos druid, safe HP, own drop, spare slot. | Disable through drop-zombie. | 556-drop-chaos-druid | Pending |
| 13 | drop-chaos-dwarf | Accessible chaos dwarf, safe HP, own drop, spare slot. | Disable through drop-chaos-druid. | 556-drop-chaos-dwarf | Pending |
| 14 | drop-necromancer | Accessible necromancer, safe HP, own drop, spare slot. | Disable through drop-chaos-dwarf. | 556-drop-necromancer | Pending |
| 15 | drop-guard | Accessible guard, safe HP, own drop, spare slot. | Disable through drop-necromancer. | 556-drop-guard | Pending |
| 16 | drop-skeleton | Accessible skeleton, safe HP, own drop, spare slot. | Disable through drop-guard. | 556-drop-skeleton | Pending |
| 17 | drop-moss-giant | Accessible moss giant, safe HP, own drop, spare slot. | Disable through drop-skeleton. | 556-drop-moss-giant | Pending |
| 18 | drop-pirate | Accessible pirate, safe HP, own drop, spare slot. | Disable through drop-moss-giant. | 556-drop-pirate | Pending |
| 19 | drop-yanille-soldier-tower-guard | Accessible yanille soldier tower guard, safe HP, own drop, spare slot. | Disable through drop-pirate. | 556-drop-yanille-soldier-tower-guard | Pending |
| 20 | drop-chaos-druid-warrior | Accessible chaos druid warrior, safe HP, own drop, spare slot. | Disable through drop-yanille-soldier-tower-guard. | 556-drop-chaos-druid-warrior | Pending |
| 21 | drop-black-demon | Accessible black demon, safe HP, own drop, spare slot. | Disable through drop-chaos-druid-warrior. | 556-drop-black-demon | Pending |
| 22 | drop-elemental-air | Accessible elemental air, safe HP, own drop, spare slot. | Disable through drop-black-demon. | 556-drop-elemental-air | Pending |
| 23 | drop-death-guard | Accessible death guard, safe HP, own drop, spare slot. | Disable through drop-elemental-air. | 556-drop-death-guard | Pending |
| 24 | drop-death-archer | Accessible death archer, safe HP, own drop, spare slot. | Disable through drop-death-guard. | 556-drop-death-archer | Pending |

## phoenix 558

**Mind rune × 55** · Wind Strike uses one per cast. Verify both stacks, including after loss.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 558-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 558-bank | Pending |
| 3 | aubury | Varrock. Verify access, stock, 995 and price. | Disable through bank. | 558-aubury | Pending |
| 4 | betty | Port Sarim. Verify access, stock, 995 and price. | Disable through aubury. | 558-betty | Pending |
| 5 | yanille | Magic 66. Verify access, stock, 995 and price. | Disable through betty. | 558-yanille | Pending |
| 6 | spawn-3206-3208 | Plane 0, (3206, 3208), accessible unclaimed spawn and return. | Disable through yanille. | 558-spawn-3206-3208 | Pending |
| 7 | spawn-3224-9910 | Plane 0, (3224, 9910), accessible unclaimed spawn and return. | Disable through spawn-3206-3208. | 558-spawn-3224-9910 | Pending |
| 8 | craft | Runecraft 2, 1448 + 1436 per batch. Count output. | Disable through spawn-3224-9910. | 558-craft | Pending |
| 9 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through craft. | 558-drop-wizard | Pending |
| 10 | drop-dark-wizard | Accessible dark wizard, safe HP, own drop, spare slot. | Disable through drop-wizard. | 558-drop-dark-wizard | Pending |
| 11 | drop-zombie | Accessible zombie, safe HP, own drop, spare slot. | Disable through drop-dark-wizard. | 558-drop-zombie | Pending |
| 12 | drop-chaos-druid | Accessible chaos druid, safe HP, own drop, spare slot. | Disable through drop-zombie. | 558-drop-chaos-druid | Pending |
| 13 | drop-chaos-dwarf | Accessible chaos dwarf, safe HP, own drop, spare slot. | Disable through drop-chaos-druid. | 558-drop-chaos-dwarf | Pending |
| 14 | drop-necromancer | Accessible necromancer, safe HP, own drop, spare slot. | Disable through drop-chaos-dwarf. | 558-drop-necromancer | Pending |
| 15 | drop-man | Accessible man, safe HP, own drop, spare slot. | Disable through drop-necromancer. | 558-drop-man | Pending |
| 16 | drop-goblin | Accessible goblin, safe HP, own drop, spare slot. | Disable through drop-man. | 558-drop-goblin | Pending |
| 17 | drop-barbarian | Accessible barbarian, safe HP, own drop, spare slot. | Disable through drop-goblin. | 558-drop-barbarian | Pending |
| 18 | drop-farmer | Accessible farmer, safe HP, own drop, spare slot. | Disable through drop-barbarian. | 558-drop-farmer | Pending |
| 19 | drop-mugger | Accessible mugger, safe HP, own drop, spare slot. | Disable through drop-farmer. | 558-drop-mugger | Pending |
| 20 | drop-giant | Accessible giant, safe HP, own drop, spare slot. | Disable through drop-mugger. | 558-drop-giant | Pending |
| 21 | drop-white-knight | Accessible white knight, safe HP, own drop, spare slot. | Disable through drop-giant. | 558-drop-white-knight | Pending |
| 22 | drop-black-knight | Accessible black knight, safe HP, own drop, spare slot. | Disable through drop-white-knight. | 558-drop-black-knight | Pending |
| 23 | drop-ice-giant | Accessible ice giant, safe HP, own drop, spare slot. | Disable through drop-black-knight. | 558-drop-ice-giant | Pending |
| 24 | drop-afflicted | Accessible afflicted, safe HP, own drop, spare slot. | Disable through drop-ice-giant. | 558-drop-afflicted | Pending |

## phoenix 1436

**Rune essence × 1** · Per batch, ceil(deficit / (1 + floor(Runecraft / (11 air or 14 mind)))).

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1436-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1436-bank | Pending |
| 3 | aubury | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through bank. | 1436-aubury | Pending |
| 4 | sedridor | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through aubury. | 1436-sedridor | Pending |
| 5 | cromperty | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through sedridor. | 1436-cromperty | Pending |
| 6 | brimstail | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through cromperty. | 1436-brimstail | Pending |
| 7 | distentor | Rune Mysteries, accessible teleport, ice-kit pickaxe, Magic 66. Mine and confirm exit. | Disable through brimstail. | 1436-distentor | Pending |

## phoenix 1438

**Air talisman × 1** · Use on air ruins. Retain for later batches.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1438-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1438-bank | Pending |
| 3 | drop-goblin | Accessible goblin, safe HP, own drop, spare slot. | Disable through bank. | 1438-drop-goblin | Pending |
| 4 | duke | Active Rune Mysteries and no talisman anywhere. Reissue only, preserve its quest flag. | Disable through drop-goblin. | 1438-duke | Pending |

## phoenix 1448

**Mind talisman × 1** · Use on mind ruins. Retain for later batches.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1448-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1448-bank | Pending |
| 3 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through bank. | 1448-drop-wizard | Pending |
| 4 | drop-imp | Accessible imp, safe HP, own drop, spare slot. | Disable through drop-wizard. | 1448-drop-imp | Pending |
| 5 | drop-yanille-soldier-tower-guard | Accessible yanille soldier tower guard, safe HP, own drop, spare slot. | Disable through drop-imp. | 1448-drop-yanille-soldier-tower-guard | Pending |

## phoenix 995

**Coins × 1** · Conditional minimum. Recompute total at live prices, protect fare.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Buy missing runes and verify both stacks.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | Pending |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Pending |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Pending |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Pending |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Pending |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Pending |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Pending |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Pending |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Pending |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Pending |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Pending |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Pending |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Pending |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Pending |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Pending |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Pending |

## phoenix-outbound 995

**Coins × 60** · Each crossing 30. Island requires local targets.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Pay once, observe landing and balance.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | Pending |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Pending |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Pending |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Pending |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Pending |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Pending |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Pending |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Pending |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Pending |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Pending |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Pending |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Pending |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Pending |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Pending |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Pending |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Pending |

## side-key 1586

**Miscellaneous key × 1** · Phoenix J4. Not consumed.

Resolver — [control/tasks/quests/heroes-quest.ts](../../../tasks/quests/heroes-quest.ts) (planned)

Verify — Cross 2622.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | side-key-1586-held | Pending |
| 2 | bank | Withdraw observed deficit | None on player | side-key-1586-bank | Pending |
| 3 | partner | Named Black Arm with 1586 | Unowned, delay transfer | side-key-1586-partner | Pending |
| 4 | retrade | Partner returns to Grip | Lost after transfer | side-key-1586-retrade | Pending |
| 5 | resale | Observed all-stock resale | No partner stock | side-key-1586-resale | Pending |

## receive-candle 1577

**Pete's candlestick × 1** · Phoenix must have J5.

Resolver — [control/tasks/quests/heroes-quest.ts](../../../tasks/quests/heroes-quest.ts) (planned)

Verify — Straven J6.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | receive-candle-1577-held | Pending |
| 2 | bank | Withdraw observed deficit | None on player | receive-candle-1577-bank | Pending |
| 3 | partner | Verified Black Arm surplus | Delay partner | receive-candle-1577-partner | Pending |
| 4 | retrade | Partner reopens chest | Lost after receipt | receive-candle-1577-retrade | Pending |
| 5 | resale | Observed all-stock resale | No partner stock | receive-candle-1577-resale | Pending |

## phoenix-return 995

**Coins × 30** · Each crossing 30. Island requires local targets.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Pay once, observe landing and balance.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | Pending |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Pending |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Pending |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Pending |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Pending |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Pending |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Pending |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Pending |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Pending |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Pending |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Pending |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Pending |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Pending |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Pending |

## straven 1579

**Thieves' armband × 1** · Exchange J5. Recovery J6.

Resolver — [control/tasks/quests/heroes-quest.ts](../../../tasks/quests/heroes-quest.ts) (planned)

Verify — J6 and reward.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | straven-1579-held | Pending |
| 2 | bank | Withdraw observed deficit | None on player | straven-1579-bank | Pending |
| 3 | exchange | Straven takes 1577 ×1 | Delay NPC after credit | straven-1579-exchange | Pending |
| 4 | spare | Straven with zero total | Lost before reward | straven-1579-spare | Pending |

## disguise 1165

**Black full helm × 1** · Plain, Defence 10, 995 at live price. Replace until J10.

Resolver — [control/tasks/quests/heroes-quest/black-arm-disguise.ts#prepareHeroesDisguise](../../../tasks/quests/heroes-quest/black-arm-disguise.ts)

Verify — Confirm all worn, then J10.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | disguise-1165-held | Pending |
| 2 | worn | Exact equipped slot | Empty pack | disguise-1165-worn | Pending |
| 3 | bank | Withdraw observed deficit | None on player | disguise-1165-bank | Pending |
| 4 | valaine | Valaine, 32 QP | No owned helm | disguise-1165-valaine | Pending |
| 5 | resale | Observed all-stock shop resale | Fixed stock absent | disguise-1165-resale | Pending |
| 6 | easy-clue | Eligible easy trail normal reward | Shops dry, prove exact roll | disguise-1165-easy-clue | Pending |
| 7 | restock | Observe actual refill | All alternatives dry | disguise-1165-restock | Pending |

## disguise 1125

**Black platebody × 1** · Plain, Defence 10, 995 at live price. Replace until J10.

Resolver — [control/tasks/quests/heroes-quest/black-arm-disguise.ts#prepareHeroesDisguise](../../../tasks/quests/heroes-quest/black-arm-disguise.ts)

Verify — Confirm all worn, then J10.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | disguise-1125-held | Pending |
| 2 | worn | Exact equipped slot | Empty pack | disguise-1125-worn | Pending |
| 3 | bank | Withdraw observed deficit | None on player | disguise-1125-bank | Pending |
| 4 | horvik | Horvik, Varrock | No owned body | disguise-1125-horvik | Pending |
| 5 | zenesha | Zenesha, Ardougne | Horvik depleted | disguise-1125-zenesha | Pending |
| 6 | resale | Observed all-stock shop resale | Fixed stock absent | disguise-1125-resale | Pending |
| 7 | easy-clue | Eligible easy trail normal reward | Shops dry, prove exact roll | disguise-1125-easy-clue | Pending |
| 8 | restock | Observe actual refill | All alternatives dry | disguise-1125-restock | Pending |

## disguise 1077

**Black platelegs × 1** · Plain, Defence 10, 995 at live price. Replace until J10.

Resolver — [control/tasks/quests/heroes-quest/black-arm-disguise.ts#prepareHeroesDisguise](../../../tasks/quests/heroes-quest/black-arm-disguise.ts)

Verify — Confirm all worn, then J10.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | disguise-1077-held | Pending |
| 2 | worn | Exact equipped slot | Empty pack | disguise-1077-worn | Pending |
| 3 | bank | Withdraw observed deficit | None on player | disguise-1077-bank | Pending |
| 4 | louie | Louie legs, Al Kharid | No owned legs | disguise-1077-louie | Pending |
| 5 | valaine | Valaine, 32 QP | Louie depleted | disguise-1077-valaine | Pending |
| 6 | resale | Observed all-stock shop resale | Fixed stock absent | disguise-1077-resale | Pending |
| 7 | easy-clue | Eligible easy trail normal reward | Shops dry, prove exact roll | disguise-1077-easy-clue | Pending |
| 8 | restock | Observe actual refill | All alternatives dry | disguise-1077-restock | Pending |

## disguise 995

**Coins × 1372** · Conditional minimum. Recompute total at live prices, protect fare.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Check current prices. Equip all three, preserve fare.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | Pending |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Pending |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Pending |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Pending |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Pending |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Pending |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Pending |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Pending |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Pending |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Pending |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Pending |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Pending |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Pending |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Pending |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Pending |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Pending |

## black-arm-outbound 995

**Coins × 60** · Each crossing 30. Island requires local targets.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Pay once, observe landing and balance.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | Pending |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Pending |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Pending |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Pending |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Pending |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Pending |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Pending |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Pending |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Pending |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Pending |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Pending |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Pending |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Pending |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Pending |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Pending |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Pending |

## papers 1584

**Id papers × 1** · J8 issue or J9–10 recovery. Consumed J11.

Resolver — [control/tasks/quests/heroes-quest/black-arm.ts#continueHeroesBlackArm](../../../tasks/quests/heroes-quest/black-arm.ts)

Verify — Garv J10 then Grip J11.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | papers-1584-held | Pending |
| 2 | bank | Withdraw observed deficit | None on player | papers-1584-bank | Pending |
| 3 | trobert | Volunteer at HQ | Unowned, delay NPC | papers-1584-trobert | Pending |
| 4 | spare | Ask Trobert with total zero | Lose at J9 and J10 | papers-1584-spare | Pending |

## misc-key 1586

**Miscellaneous key × 1** · Grip checks own total. Trade only after both checks.

Resolver — [control/tasks/quests/heroes-quest/black-arm.ts#continueHeroesBlackArm](../../../tasks/quests/heroes-quest/black-arm.ts)

Verify — 1586 reaches Phoenix.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | misc-key-1586-held | Pending |
| 2 | bank | Withdraw observed deficit | None on player | misc-key-1586-bank | Pending |
| 3 | grip | Duties then work at J11 | Unowned, Grip absent then returns | misc-key-1586-grip | Pending |
| 4 | reissue | Repeat with total zero | Lost after issue | misc-key-1586-reissue | [Replay passed](evidence/misc-key-reissue1.json) · zero fresh |

## keyring 1588

**Grips' keyring × 1** · Public drop, untradeable. No telegrab.

Resolver — [control/tasks/quests/heroes-quest/black-arm.ts#continueHeroesBlackArm](../../../tasks/quests/heroes-quest/black-arm.ts)

Verify — Unlock and cross 2621.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | keyring-1588-held | Pending |
| 2 | bank | Withdraw observed deficit | None on player | keyring-1588-bank | Pending |
| 3 | drop | Phoenix kills Grip | No owned ring | keyring-1588-drop | Pending |
| 4 | retry | Repeat on respawn | Contested drop or lost ring | keyring-1588-retry | Pending |

## chest 1577

**Pete's candlestick × 2** · J11 needs chest credit. Held/bank recovery only at J12.

Resolver — [control/tasks/quests/heroes-quest/black-arm.ts#continueHeroesBlackArm](../../../tasks/quests/heroes-quest/black-arm.ts)

Verify — J12 then one each.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | chest-1577-held | Pending |
| 2 | bank | Withdraw observed deficit | None on player | chest-1577-bank | [Replay passed](evidence/chest-shilo1.json) · zero fresh |
| 3 | search | Two slots, zero total | Ring access, chest closed | chest-1577-search | Pending |
| 4 | repeat | Zero total at J12 | Lost after credit | chest-1577-repeat | Pending |

## black-arm-return 995

**Coins × 30** · Each crossing 30. Island requires local targets.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Pay once, observe landing and balance.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | Pending |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Pending |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Pending |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Pending |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Pending |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Pending |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Pending |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Pending |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Pending |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Pending |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Pending |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Pending |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Pending |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Pending |
| 15 | ground-brimhaven-1 | Already J12 with 1588, pile at 2765,3198 | No local cash. Prove exit. | i995-ground-brimhaven-1 | Pending |
| 16 | ground-brimhaven-2 | Already J12 with 1588, pile at 2767,3197 | No local cash. Prove exit. | i995-ground-brimhaven-2 | Pending |
| 17 | ground-brimhaven-3 | Already J12 with 1588, pile at 2767,3199 | No local cash. Prove exit. | i995-ground-brimhaven-3 | Pending |
| 18 | ground-brimhaven-4 | Already J12 with 1588, pile at 2768,3198 | No local cash. Prove exit. | i995-ground-brimhaven-4 | Pending |
| 19 | ground-brimhaven-5 | Already J12 with 1588, pile at 2772,3197 | No local cash. Prove exit. | i995-ground-brimhaven-5 | Pending |

## katrine 1577

**Pete's candlestick × 1** · Black Arm must have J12.

Resolver — [control/tasks/quests/heroes-quest/black-arm.ts#continueHeroesBlackArm](../../../tasks/quests/heroes-quest/black-arm.ts)

Verify — Katrine J13.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | katrine-1577-held | Pending |
| 2 | bank | Withdraw observed deficit | None on player | katrine-1577-bank | Pending |
| 3 | retained | Keep one of chest pair | Transfer first to partner | katrine-1577-retained | Pending |
| 4 | repeat | Reopen chest with zero total | Lost retained candle | katrine-1577-repeat | Pending |
| 5 | partner | Verified surplus via trade | No ring after loss | katrine-1577-partner | Pending |
| 6 | resale | Observed all-stock resale | No partner surplus | katrine-1577-resale | Pending |

## katrine 1579

**Thieves' armband × 1** · Exchange J12. Recovery J13.

Resolver — [control/tasks/quests/heroes-quest/black-arm.ts#continueHeroesBlackArm](../../../tasks/quests/heroes-quest/black-arm.ts)

Verify — J13 and reward.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | katrine-1579-held | Pending |
| 2 | bank | Withdraw observed deficit | None on player | katrine-1579-bank | Pending |
| 3 | exchange | Katrine takes 1577 ×1 | Delay NPC after credit | katrine-1579-exchange | Pending |
| 4 | spare | Katrine with zero total | Lost before reward | katrine-1579-spare | Pending |

## reward 1583

**Fire feather × 1** · Reserve through turn-in. Never eat 2149.

Resolver — [control/tasks/quests/heroes-quest/reward.ts#continueHeroesReward](../../../tasks/quests/heroes-quest/reward.ts)

Verify — J15, −1 each, +1 QP.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | In pack | No spare | i1583-held | Pending |
| 2 | bank | One banked, slot free | No carried copy | i1583-bank | Pending |
| 3 | fire-feather | Replace via fire-feather at saved gang stage | Lost before turn-in, no stock | i1583-fire-feather | Pending |

## reward 2149

**Lava eel × 1** · Reserve through turn-in. Never eat 2149.

Resolver — [control/tasks/quests/heroes-quest/reward.ts#continueHeroesReward](../../../tasks/quests/heroes-quest/reward.ts)

Verify — J15, −1 each, +1 QP.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | In pack | No spare | i2149-held | Pending |
| 2 | bank | One banked, slot free | No carried copy | i2149-bank | Pending |
| 3 | eel-cook | Replace via eel-cook at saved gang stage | Lost before turn-in, no stock | i2149-eel-cook | Pending |

## reward 1579

**Thieves’ armband × 1** · Reserve through turn-in. Never eat 2149.

Resolver — [control/tasks/quests/heroes-quest/reward.ts#continueHeroesReward](../../../tasks/quests/heroes-quest/reward.ts)

Verify — J15, −1 each, +1 QP.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | In pack | No spare | i1579-held | Pending |
| 2 | bank | One banked, slot free | No carried copy | i1579-bank | Pending |
| 3 | straven | Replace via straven at saved gang stage | Lost before turn-in, no stock | i1579-straven | Pending |
| 4 | katrine | Replace via katrine at saved gang stage | Lost before turn-in, no stock | i1579-katrine | Pending |

## accept--ice-kit 1580

**Ice gloves × 1** · Pre-owned items only. The ice-kit cohort separately probes acquisition and replacement.

Resolver — [control/tasks/quests/heroes-quest/ice-kit.ts#prepareHeroesIceKit](../../../tasks/quests/heroes-quest/ice-kit.ts)

Verify — Confirm J1, 55 points and route to entrana

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | worn | One Ice gloves in worn. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | gloves-worn | Pending |
| 2 | pack | One Ice gloves in pack. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | gloves-carried | Pending |
| 3 | bank | One Ice gloves in bank. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | gloves-banked | Pending |

## accept--ice-kit 1265

**Bronze pickaxe × 1** · Pre-owned items only. The ice-kit cohort separately probes acquisition and replacement.

Resolver — [control/tasks/mining-pickaxes.ts#ensureUsablePickaxe](../../../tasks/mining-pickaxes.ts)

Verify — Confirm J1, 55 points and route to rockslide

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | One Bronze pickaxe in pack. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1265-pack | Pending |
| 2 | worn | One Bronze pickaxe in worn. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1265-worn | Pending |
| 3 | bank | One Bronze pickaxe in bank. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1265-bank | Pending |

## accept--ice-kit 1267

**Iron pickaxe × 1** · Pre-owned items only. The ice-kit cohort separately probes acquisition and replacement.

Resolver — [control/tasks/mining-pickaxes.ts#ensureUsablePickaxe](../../../tasks/mining-pickaxes.ts)

Verify — Confirm J1, 55 points and route to rockslide

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | One Iron pickaxe in pack. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1267-pack | Pending |
| 2 | worn | One Iron pickaxe in worn. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1267-worn | Pending |
| 3 | bank | One Iron pickaxe in bank. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1267-bank | Pending |

## accept--ice-kit 1269

**Steel pickaxe × 1** · Pre-owned items only. The ice-kit cohort separately probes acquisition and replacement.

Resolver — [control/tasks/mining-pickaxes.ts#ensureUsablePickaxe](../../../tasks/mining-pickaxes.ts)

Verify — Confirm J1, 55 points and route to rockslide

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | One Steel pickaxe in pack. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1269-pack | Pending |
| 2 | worn | One Steel pickaxe in worn. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1269-worn | Pending |
| 3 | bank | One Steel pickaxe in bank. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1269-bank | Pending |

## accept--ice-kit 1273

**Mithril pickaxe × 1** · Pre-owned items only. The ice-kit cohort separately probes acquisition and replacement.

Resolver — [control/tasks/mining-pickaxes.ts#ensureUsablePickaxe](../../../tasks/mining-pickaxes.ts)

Verify — Confirm J1, 55 points and route to rockslide

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | One Mithril pickaxe in pack. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1273-pack | Pending |
| 2 | worn | One Mithril pickaxe in worn. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1273-worn | Pending |
| 3 | bank | One Mithril pickaxe in bank. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1273-bank | Pending |

## accept--ice-kit 1271

**Adamant pickaxe × 1** · Pre-owned items only. The ice-kit cohort separately probes acquisition and replacement.

Resolver — [control/tasks/mining-pickaxes.ts#ensureUsablePickaxe](../../../tasks/mining-pickaxes.ts)

Verify — Confirm J1, 55 points and route to rockslide

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | One Adamant pickaxe in pack. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1271-pack | Pending |
| 2 | worn | One Adamant pickaxe in worn. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1271-worn | Pending |
| 3 | bank | One Adamant pickaxe in bank. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1271-bank | Pending |

## accept--ice-kit 1275

**Rune pickaxe × 1** · Pre-owned items only. The ice-kit cohort separately probes acquisition and replacement.

Resolver — [control/tasks/mining-pickaxes.ts#ensureUsablePickaxe](../../../tasks/mining-pickaxes.ts)

Verify — Confirm J1, 55 points and route to rockslide

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | One Rune pickaxe in pack. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1275-pack | Pending |
| 2 | worn | One Rune pickaxe in worn. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1275-worn | Pending |
| 3 | bank | One Rune pickaxe in bank. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1275-bank | Pending |

## phoenix--phoenix-outbound 556

**Air rune × 55** · Wind Strike uses one per cast. Verify both stacks, including after loss.

Resolver — [control/tasks/quests/heroes-quest/phoenix-supplies.ts#preparePhoenixRunes](../../../tasks/quests/heroes-quest/phoenix-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 556-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 556-bank | Pending |
| 3 | aubury | Varrock. Verify access, stock, 995 and price. | Disable through bank. | 556-aubury | Pending |
| 4 | betty | Port Sarim. Verify access, stock, 995 and price. | Disable through aubury. | 556-betty | Pending |
| 5 | yanille | Magic 66. Verify access, stock, 995 and price. | Disable through betty. | 556-yanille | Pending |
| 6 | spawn-3150-3247 | Plane 0, (3150, 3247), accessible unclaimed spawn and return. | Disable through yanille. | 556-spawn-3150-3247 | Pending |
| 7 | spawn-2938-3158 | Plane 0, (2938, 3158), accessible unclaimed spawn and return. | Disable through spawn-3150-3247. | 556-spawn-2938-3158 | Pending |
| 8 | craft | Runecraft 1, 1438 + 1436 per batch. Count output. | Disable through spawn-2938-3158. | 556-craft | Pending |
| 9 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through craft. | 556-drop-wizard | Pending |
| 10 | drop-dark-wizard | Accessible dark wizard, safe HP, own drop, spare slot. | Disable through drop-wizard. | 556-drop-dark-wizard | Pending |
| 11 | drop-zombie | Accessible zombie, safe HP, own drop, spare slot. | Disable through drop-dark-wizard. | 556-drop-zombie | Pending |
| 12 | drop-chaos-druid | Accessible chaos druid, safe HP, own drop, spare slot. | Disable through drop-zombie. | 556-drop-chaos-druid | Pending |
| 13 | drop-chaos-dwarf | Accessible chaos dwarf, safe HP, own drop, spare slot. | Disable through drop-chaos-druid. | 556-drop-chaos-dwarf | Pending |
| 14 | drop-necromancer | Accessible necromancer, safe HP, own drop, spare slot. | Disable through drop-chaos-dwarf. | 556-drop-necromancer | Pending |
| 15 | drop-guard | Accessible guard, safe HP, own drop, spare slot. | Disable through drop-necromancer. | 556-drop-guard | Pending |
| 16 | drop-skeleton | Accessible skeleton, safe HP, own drop, spare slot. | Disable through drop-guard. | 556-drop-skeleton | Pending |
| 17 | drop-moss-giant | Accessible moss giant, safe HP, own drop, spare slot. | Disable through drop-skeleton. | 556-drop-moss-giant | Pending |
| 18 | drop-pirate | Accessible pirate, safe HP, own drop, spare slot. | Disable through drop-moss-giant. | 556-drop-pirate | Pending |
| 19 | drop-yanille-soldier-tower-guard | Accessible yanille soldier tower guard, safe HP, own drop, spare slot. | Disable through drop-pirate. | 556-drop-yanille-soldier-tower-guard | Pending |
| 20 | drop-chaos-druid-warrior | Accessible chaos druid warrior, safe HP, own drop, spare slot. | Disable through drop-yanille-soldier-tower-guard. | 556-drop-chaos-druid-warrior | Pending |
| 21 | drop-black-demon | Accessible black demon, safe HP, own drop, spare slot. | Disable through drop-chaos-druid-warrior. | 556-drop-black-demon | Pending |
| 22 | drop-elemental-air | Accessible elemental air, safe HP, own drop, spare slot. | Disable through drop-black-demon. | 556-drop-elemental-air | Pending |
| 23 | drop-death-guard | Accessible death guard, safe HP, own drop, spare slot. | Disable through drop-elemental-air. | 556-drop-death-guard | Pending |
| 24 | drop-death-archer | Accessible death archer, safe HP, own drop, spare slot. | Disable through drop-death-guard. | 556-drop-death-archer | Pending |

## phoenix--phoenix-outbound 558

**Mind rune × 55** · Wind Strike uses one per cast. Verify both stacks, including after loss.

Resolver — [control/tasks/quests/heroes-quest/phoenix-supplies.ts#preparePhoenixRunes](../../../tasks/quests/heroes-quest/phoenix-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 558-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 558-bank | Pending |
| 3 | aubury | Varrock. Verify access, stock, 995 and price. | Disable through bank. | 558-aubury | Pending |
| 4 | betty | Port Sarim. Verify access, stock, 995 and price. | Disable through aubury. | 558-betty | Pending |
| 5 | yanille | Magic 66. Verify access, stock, 995 and price. | Disable through betty. | 558-yanille | Pending |
| 6 | spawn-3206-3208 | Plane 0, (3206, 3208), accessible unclaimed spawn and return. | Disable through yanille. | 558-spawn-3206-3208 | Pending |
| 7 | spawn-3224-9910 | Plane 0, (3224, 9910), accessible unclaimed spawn and return. | Disable through spawn-3206-3208. | 558-spawn-3224-9910 | Pending |
| 8 | craft | Runecraft 2, 1448 + 1436 per batch. Count output. | Disable through spawn-3224-9910. | 558-craft | Pending |
| 9 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through craft. | 558-drop-wizard | Pending |
| 10 | drop-dark-wizard | Accessible dark wizard, safe HP, own drop, spare slot. | Disable through drop-wizard. | 558-drop-dark-wizard | Pending |
| 11 | drop-zombie | Accessible zombie, safe HP, own drop, spare slot. | Disable through drop-dark-wizard. | 558-drop-zombie | Pending |
| 12 | drop-chaos-druid | Accessible chaos druid, safe HP, own drop, spare slot. | Disable through drop-zombie. | 558-drop-chaos-druid | Pending |
| 13 | drop-chaos-dwarf | Accessible chaos dwarf, safe HP, own drop, spare slot. | Disable through drop-chaos-druid. | 558-drop-chaos-dwarf | Pending |
| 14 | drop-necromancer | Accessible necromancer, safe HP, own drop, spare slot. | Disable through drop-chaos-dwarf. | 558-drop-necromancer | Pending |
| 15 | drop-man | Accessible man, safe HP, own drop, spare slot. | Disable through drop-necromancer. | 558-drop-man | Pending |
| 16 | drop-goblin | Accessible goblin, safe HP, own drop, spare slot. | Disable through drop-man. | 558-drop-goblin | Pending |
| 17 | drop-barbarian | Accessible barbarian, safe HP, own drop, spare slot. | Disable through drop-goblin. | 558-drop-barbarian | Pending |
| 18 | drop-farmer | Accessible farmer, safe HP, own drop, spare slot. | Disable through drop-barbarian. | 558-drop-farmer | Pending |
| 19 | drop-mugger | Accessible mugger, safe HP, own drop, spare slot. | Disable through drop-farmer. | 558-drop-mugger | Pending |
| 20 | drop-giant | Accessible giant, safe HP, own drop, spare slot. | Disable through drop-mugger. | 558-drop-giant | Pending |
| 21 | drop-white-knight | Accessible white knight, safe HP, own drop, spare slot. | Disable through drop-giant. | 558-drop-white-knight | Pending |
| 22 | drop-black-knight | Accessible black knight, safe HP, own drop, spare slot. | Disable through drop-white-knight. | 558-drop-black-knight | Pending |
| 23 | drop-ice-giant | Accessible ice giant, safe HP, own drop, spare slot. | Disable through drop-black-knight. | 558-drop-ice-giant | Pending |
| 24 | drop-afflicted | Accessible afflicted, safe HP, own drop, spare slot. | Disable through drop-ice-giant. | 558-drop-afflicted | Pending |

## phoenix--phoenix-outbound 1436

**Rune essence × 1** · Per batch, ceil(deficit / (1 + floor(Runecraft / (11 air or 14 mind)))).

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1436-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1436-bank | Pending |
| 3 | aubury | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through bank. | 1436-aubury | Pending |
| 4 | sedridor | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through aubury. | 1436-sedridor | Pending |
| 5 | cromperty | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through sedridor. | 1436-cromperty | Pending |
| 6 | brimstail | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through cromperty. | 1436-brimstail | Pending |
| 7 | distentor | Rune Mysteries, accessible teleport, ice-kit pickaxe, Magic 66. Mine and confirm exit. | Disable through brimstail. | 1436-distentor | Pending |

## phoenix--phoenix-outbound 1438

**Air talisman × 1** · Use on air ruins. Retain for later batches.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1438-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1438-bank | Pending |
| 3 | drop-goblin | Accessible goblin, safe HP, own drop, spare slot. | Disable through bank. | 1438-drop-goblin | Pending |
| 4 | duke | Active Rune Mysteries and no talisman anywhere. Reissue only, preserve its quest flag. | Disable through drop-goblin. | 1438-duke | Pending |

## phoenix--phoenix-outbound 1448

**Mind talisman × 1** · Use on mind ruins. Retain for later batches.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1448-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1448-bank | Pending |
| 3 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through bank. | 1448-drop-wizard | Pending |
| 4 | drop-imp | Accessible imp, safe HP, own drop, spare slot. | Disable through drop-wizard. | 1448-drop-imp | Pending |
| 5 | drop-yanille-soldier-tower-guard | Accessible yanille soldier tower guard, safe HP, own drop, spare slot. | Disable through drop-imp. | 1448-drop-yanille-soldier-tower-guard | Pending |

## phoenix--phoenix-outbound 995

**Coins × 60** · Each crossing 30. Island requires local targets.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Pay once, observe landing and balance.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | Pending |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Pending |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Pending |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Pending |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Pending |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Pending |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Pending |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Pending |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Pending |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Pending |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Pending |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Pending |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Pending |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Pending |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Pending |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Pending |

## phoenix-outbound--alfonse 995

**Coins × 60** · Each crossing 30. Island requires local targets.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Pay once, observe landing and balance.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | Pending |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Pending |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Pending |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Pending |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Pending |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Pending |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Pending |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Pending |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Pending |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Pending |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Pending |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Pending |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Pending |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Pending |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Pending |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Pending |

## phoenix-return--straven 995

**Coins × 30** · Each crossing 30. Island requires local targets.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Pay once, observe landing and balance.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | Pending |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Pending |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Pending |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Pending |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Pending |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Pending |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Pending |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Pending |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Pending |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Pending |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Pending |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Pending |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Pending |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Pending |

## phoenix-return--straven 1579

**Thieves' armband × 1** · Exchange J5. Recovery J6.

Resolver — [control/tasks/quests/heroes-quest/phoenix.ts#continueHeroesPhoenix](../../../tasks/quests/heroes-quest/phoenix.ts)

Verify — J6 and reward.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | exchange | Straven takes 1577 ×1 | Delay NPC after credit | straven-1579-exchange | Pending |

## black-arm--disguise 1165

**Black full helm × 1** · Plain, Defence 10, 995 at live price. Replace until J10.

Resolver — [control/tasks/quests/heroes-quest/black-arm-disguise.ts#prepareHeroesDisguise](../../../tasks/quests/heroes-quest/black-arm-disguise.ts)

Verify — Confirm all worn, then J10.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | disguise-1165-held | Pending |
| 2 | worn | Exact equipped slot | Empty pack | disguise-1165-worn | Pending |
| 3 | bank | Withdraw observed deficit | None on player | disguise-1165-bank | Pending |
| 4 | valaine | Valaine, 32 QP | No owned helm | disguise-1165-valaine | Pending |
| 5 | resale | Observed all-stock shop resale | Fixed stock absent | disguise-1165-resale | Pending |
| 6 | easy-clue | Eligible easy trail normal reward | Shops dry, prove exact roll | disguise-1165-easy-clue | Pending |
| 7 | restock | Observe actual refill | All alternatives dry | disguise-1165-restock | Pending |

## black-arm--disguise 1125

**Black platebody × 1** · Plain, Defence 10, 995 at live price. Replace until J10.

Resolver — [control/tasks/quests/heroes-quest/black-arm-disguise.ts#prepareHeroesDisguise](../../../tasks/quests/heroes-quest/black-arm-disguise.ts)

Verify — Confirm all worn, then J10.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | disguise-1125-held | Pending |
| 2 | worn | Exact equipped slot | Empty pack | disguise-1125-worn | Pending |
| 3 | bank | Withdraw observed deficit | None on player | disguise-1125-bank | Pending |
| 4 | horvik | Horvik, Varrock | No owned body | disguise-1125-horvik | Pending |
| 5 | zenesha | Zenesha, Ardougne | Horvik depleted | disguise-1125-zenesha | Pending |
| 6 | resale | Observed all-stock shop resale | Fixed stock absent | disguise-1125-resale | Pending |
| 7 | easy-clue | Eligible easy trail normal reward | Shops dry, prove exact roll | disguise-1125-easy-clue | Pending |
| 8 | restock | Observe actual refill | All alternatives dry | disguise-1125-restock | Pending |

## black-arm--disguise 1077

**Black platelegs × 1** · Plain, Defence 10, 995 at live price. Replace until J10.

Resolver — [control/tasks/quests/heroes-quest/black-arm-disguise.ts#prepareHeroesDisguise](../../../tasks/quests/heroes-quest/black-arm-disguise.ts)

Verify — Confirm all worn, then J10.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | disguise-1077-held | Pending |
| 2 | worn | Exact equipped slot | Empty pack | disguise-1077-worn | Pending |
| 3 | bank | Withdraw observed deficit | None on player | disguise-1077-bank | Pending |
| 4 | louie | Louie legs, Al Kharid | No owned legs | disguise-1077-louie | Pending |
| 5 | valaine | Valaine, 32 QP | Louie depleted | disguise-1077-valaine | Pending |
| 6 | resale | Observed all-stock shop resale | Fixed stock absent | disguise-1077-resale | Pending |
| 7 | easy-clue | Eligible easy trail normal reward | Shops dry, prove exact roll | disguise-1077-easy-clue | Pending |
| 8 | restock | Observe actual refill | All alternatives dry | disguise-1077-restock | Pending |

## black-arm--disguise 995

**Coins × 1372** · Conditional minimum. Recompute total at live prices, protect fare.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Check current prices. Equip all three, preserve fare.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | Pending |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Pending |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Pending |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Pending |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Pending |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Pending |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Pending |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Pending |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Pending |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Pending |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Pending |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Pending |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Pending |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Pending |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Pending |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Pending |

## disguise--black-arm-outbound 995

**Coins × 60** · Each crossing 30. Island requires local targets.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Pay once, observe landing and balance.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | Pending |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Pending |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Pending |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Pending |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Pending |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Pending |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Pending |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Pending |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Pending |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Pending |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Pending |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Pending |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Pending |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Pending |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Pending |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Pending |

## grubor--papers 1584

**Id papers × 1** · J8 issue or J9–10 recovery. Consumed J11.

Resolver — [control/tasks/quests/heroes-quest/black-arm.ts#continueHeroesBlackArm](../../../tasks/quests/heroes-quest/black-arm.ts)

Verify — Garv J10 then Grip J11.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | papers-1584-held | Pending |
| 2 | bank | Withdraw observed deficit | None on player | papers-1584-bank | Pending |
| 3 | trobert | Volunteer at HQ | Unowned, delay NPC | papers-1584-trobert | Pending |
| 4 | spare | Ask Trobert with total zero | Lose at J9 and J10 | papers-1584-spare | Pending |

## present-papers--misc-key 1586

**Miscellaneous key × 1** · Grip checks own total. Trade only after both checks.

Resolver — [control/tasks/quests/heroes-quest/black-arm.ts#continueHeroesBlackArm](../../../tasks/quests/heroes-quest/black-arm.ts)

Verify — 1586 reaches Phoenix.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | misc-key-1586-held | Pending |
| 2 | bank | Withdraw observed deficit | None on player | misc-key-1586-bank | Pending |
| 3 | grip | Duties then work at J11 | Unowned, Grip absent then returns | misc-key-1586-grip | Pending |
| 4 | reissue | Repeat with total zero | Lost after issue | misc-key-1586-reissue | Pending |

## treasure--chest 1577

**Pete's candlestick × 2** · J11 needs chest credit. Held/bank recovery only at J12.

Resolver — [control/tasks/quests/heroes-quest/black-arm.ts#continueHeroesBlackArm](../../../tasks/quests/heroes-quest/black-arm.ts)

Verify — J12 then one each.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | chest-1577-held | Pending |
| 2 | bank | Withdraw observed deficit | None on player | chest-1577-bank | Pending |
| 3 | search | Two slots, zero total | Ring access, chest closed | chest-1577-search | Pending |
| 4 | repeat | Zero total at J12 | Lost after credit | chest-1577-repeat | Pending |

## black-arm-return--katrine 1577

**Pete's candlestick × 1** · Black Arm must have J12.

Resolver — [control/tasks/quests/heroes-quest/black-arm.ts#continueHeroesBlackArm](../../../tasks/quests/heroes-quest/black-arm.ts)

Verify — Katrine J13.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | katrine-1577-held | Pending |
| 2 | bank | Withdraw observed deficit | None on player | katrine-1577-bank | Pending |
| 3 | retained | Keep one of chest pair | Transfer first to partner | katrine-1577-retained | Pending |
| 4 | repeat | Reopen chest with zero total | Lost retained candle | katrine-1577-repeat | Pending |
| 5 | partner | Verified surplus via trade | No ring after loss | katrine-1577-partner | Pending |
| 6 | resale | Observed all-stock resale | No partner surplus | katrine-1577-resale | Pending |

## black-arm-return--katrine 1579

**Thieves' armband × 1** · Exchange J12. Recovery J13.

Resolver — [control/tasks/quests/heroes-quest/black-arm.ts#continueHeroesBlackArm](../../../tasks/quests/heroes-quest/black-arm.ts)

Verify — J13 and reward.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | katrine-1579-held | Pending |
| 2 | bank | Withdraw observed deficit | None on player | katrine-1579-bank | Pending |
| 3 | exchange | Katrine takes 1577 ×1 | Delay NPC after credit | katrine-1579-exchange | Pending |
| 4 | spare | Katrine with zero total | Lost before reward | katrine-1579-spare | Pending |

## charlie--side-key 1586

**Miscellaneous key × 1** · Phoenix J4. Not consumed.

Resolver — [control/tasks/quests/heroes-quest.ts](../../../tasks/quests/heroes-quest.ts) (planned)

Verify — Cross 2622.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | side-key-1586-held | Pending |
| 2 | bank | Withdraw observed deficit | None on player | side-key-1586-bank | Pending |
| 3 | partner | Named Black Arm with 1586 | Unowned, delay transfer | side-key-1586-partner | Pending |
| 4 | retrade | Partner returns to Grip | Lost after transfer | side-key-1586-retrade | Pending |
| 5 | resale | Observed all-stock resale | No partner stock | side-key-1586-resale | Pending |

## grip--receive-candle 1577

**Pete's candlestick × 1** · Phoenix must have J5.

Resolver — [control/tasks/quests/heroes-quest.ts](../../../tasks/quests/heroes-quest.ts) (planned)

Verify — Straven J6.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | receive-candle-1577-held | Pending |
| 2 | bank | Withdraw observed deficit | None on player | receive-candle-1577-bank | Pending |
| 3 | partner | Verified Black Arm surplus | Delay partner | receive-candle-1577-partner | Pending |
| 4 | retrade | Partner reopens chest | Lost after receipt | receive-candle-1577-retrade | Pending |
| 5 | resale | Observed all-stock resale | No partner stock | receive-candle-1577-resale | Pending |

## receive-candle--phoenix-return 995

**Coins × 30** · Each crossing 30. Island requires local targets.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Pay once, observe landing and balance.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | Pending |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Pending |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Pending |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Pending |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Pending |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Pending |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Pending |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Pending |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Pending |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Pending |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Pending |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Pending |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Pending |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Pending |

## share-candle--black-arm-return 995

**Coins × 30** · Each crossing 30. Island requires local targets.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Pay once, observe landing and balance.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | Pending |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Pending |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Pending |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Pending |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Pending |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Pending |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Pending |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Pending |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Pending |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Pending |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Pending |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Pending |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Pending |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Pending |
| 15 | ground-brimhaven-1 | Already J12 with 1588, pile at 2765,3198 | No local cash. Prove exit. | i995-ground-brimhaven-1 | Pending |
| 16 | ground-brimhaven-2 | Already J12 with 1588, pile at 2767,3197 | No local cash. Prove exit. | i995-ground-brimhaven-2 | Pending |
| 17 | ground-brimhaven-3 | Already J12 with 1588, pile at 2767,3199 | No local cash. Prove exit. | i995-ground-brimhaven-3 | Pending |
| 18 | ground-brimhaven-4 | Already J12 with 1588, pile at 2768,3198 | No local cash. Prove exit. | i995-ground-brimhaven-4 | Pending |
| 19 | ground-brimhaven-5 | Already J12 with 1588, pile at 2772,3197 | No local cash. Prove exit. | i995-ground-brimhaven-5 | Pending |

## eel-kit--phoenix 2149

**Lava eel × 1** · Direct J1 handoff requires a cooked eel in the pack or bank.

Resolver — [control/tasks/quests/heroes-quest/eel-kit.ts#prepareHeroesEelKit](../../../tasks/quests/heroes-quest/eel-kit.ts)

Verify — Verify journal and reserve one for Achietties.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-2149-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-2149-bank | Pending |

## eel-kit--phoenix 556

**Air rune × 55** · Wind Strike uses one per cast. Verify both stacks, including after loss.

Resolver — [control/tasks/quests/heroes-quest/phoenix-supplies.ts#preparePhoenixRunes](../../../tasks/quests/heroes-quest/phoenix-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 556-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 556-bank | Pending |
| 3 | aubury | Varrock. Verify access, stock, 995 and price. | Disable through bank. | 556-aubury | Pending |
| 4 | betty | Port Sarim. Verify access, stock, 995 and price. | Disable through aubury. | 556-betty | Pending |
| 5 | yanille | Magic 66. Verify access, stock, 995 and price. | Disable through betty. | 556-yanille | Pending |
| 6 | spawn-3150-3247 | Plane 0, (3150, 3247), accessible unclaimed spawn and return. | Disable through yanille. | 556-spawn-3150-3247 | Pending |
| 7 | spawn-2938-3158 | Plane 0, (2938, 3158), accessible unclaimed spawn and return. | Disable through spawn-3150-3247. | 556-spawn-2938-3158 | Pending |
| 8 | craft | Runecraft 1, 1438 + 1436 per batch. Count output. | Disable through spawn-2938-3158. | 556-craft | Pending |
| 9 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through craft. | 556-drop-wizard | Pending |
| 10 | drop-dark-wizard | Accessible dark wizard, safe HP, own drop, spare slot. | Disable through drop-wizard. | 556-drop-dark-wizard | Pending |
| 11 | drop-zombie | Accessible zombie, safe HP, own drop, spare slot. | Disable through drop-dark-wizard. | 556-drop-zombie | Pending |
| 12 | drop-chaos-druid | Accessible chaos druid, safe HP, own drop, spare slot. | Disable through drop-zombie. | 556-drop-chaos-druid | Pending |
| 13 | drop-chaos-dwarf | Accessible chaos dwarf, safe HP, own drop, spare slot. | Disable through drop-chaos-druid. | 556-drop-chaos-dwarf | Pending |
| 14 | drop-necromancer | Accessible necromancer, safe HP, own drop, spare slot. | Disable through drop-chaos-dwarf. | 556-drop-necromancer | Pending |
| 15 | drop-guard | Accessible guard, safe HP, own drop, spare slot. | Disable through drop-necromancer. | 556-drop-guard | Pending |
| 16 | drop-skeleton | Accessible skeleton, safe HP, own drop, spare slot. | Disable through drop-guard. | 556-drop-skeleton | Pending |
| 17 | drop-moss-giant | Accessible moss giant, safe HP, own drop, spare slot. | Disable through drop-skeleton. | 556-drop-moss-giant | Pending |
| 18 | drop-pirate | Accessible pirate, safe HP, own drop, spare slot. | Disable through drop-moss-giant. | 556-drop-pirate | Pending |
| 19 | drop-yanille-soldier-tower-guard | Accessible yanille soldier tower guard, safe HP, own drop, spare slot. | Disable through drop-pirate. | 556-drop-yanille-soldier-tower-guard | Pending |
| 20 | drop-chaos-druid-warrior | Accessible chaos druid warrior, safe HP, own drop, spare slot. | Disable through drop-yanille-soldier-tower-guard. | 556-drop-chaos-druid-warrior | Pending |
| 21 | drop-black-demon | Accessible black demon, safe HP, own drop, spare slot. | Disable through drop-chaos-druid-warrior. | 556-drop-black-demon | Pending |
| 22 | drop-elemental-air | Accessible elemental air, safe HP, own drop, spare slot. | Disable through drop-black-demon. | 556-drop-elemental-air | Pending |
| 23 | drop-death-guard | Accessible death guard, safe HP, own drop, spare slot. | Disable through drop-elemental-air. | 556-drop-death-guard | Pending |
| 24 | drop-death-archer | Accessible death archer, safe HP, own drop, spare slot. | Disable through drop-death-guard. | 556-drop-death-archer | Pending |

## eel-kit--phoenix 558

**Mind rune × 55** · Wind Strike uses one per cast. Verify both stacks, including after loss.

Resolver — [control/tasks/quests/heroes-quest/phoenix-supplies.ts#preparePhoenixRunes](../../../tasks/quests/heroes-quest/phoenix-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 558-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 558-bank | Pending |
| 3 | aubury | Varrock. Verify access, stock, 995 and price. | Disable through bank. | 558-aubury | Pending |
| 4 | betty | Port Sarim. Verify access, stock, 995 and price. | Disable through aubury. | 558-betty | Pending |
| 5 | yanille | Magic 66. Verify access, stock, 995 and price. | Disable through betty. | 558-yanille | Pending |
| 6 | spawn-3206-3208 | Plane 0, (3206, 3208), accessible unclaimed spawn and return. | Disable through yanille. | 558-spawn-3206-3208 | Pending |
| 7 | spawn-3224-9910 | Plane 0, (3224, 9910), accessible unclaimed spawn and return. | Disable through spawn-3206-3208. | 558-spawn-3224-9910 | Pending |
| 8 | craft | Runecraft 2, 1448 + 1436 per batch. Count output. | Disable through spawn-3224-9910. | 558-craft | Pending |
| 9 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through craft. | 558-drop-wizard | Pending |
| 10 | drop-dark-wizard | Accessible dark wizard, safe HP, own drop, spare slot. | Disable through drop-wizard. | 558-drop-dark-wizard | Pending |
| 11 | drop-zombie | Accessible zombie, safe HP, own drop, spare slot. | Disable through drop-dark-wizard. | 558-drop-zombie | Pending |
| 12 | drop-chaos-druid | Accessible chaos druid, safe HP, own drop, spare slot. | Disable through drop-zombie. | 558-drop-chaos-druid | Pending |
| 13 | drop-chaos-dwarf | Accessible chaos dwarf, safe HP, own drop, spare slot. | Disable through drop-chaos-druid. | 558-drop-chaos-dwarf | Pending |
| 14 | drop-necromancer | Accessible necromancer, safe HP, own drop, spare slot. | Disable through drop-chaos-dwarf. | 558-drop-necromancer | Pending |
| 15 | drop-man | Accessible man, safe HP, own drop, spare slot. | Disable through drop-necromancer. | 558-drop-man | Pending |
| 16 | drop-goblin | Accessible goblin, safe HP, own drop, spare slot. | Disable through drop-man. | 558-drop-goblin | Pending |
| 17 | drop-barbarian | Accessible barbarian, safe HP, own drop, spare slot. | Disable through drop-goblin. | 558-drop-barbarian | Pending |
| 18 | drop-farmer | Accessible farmer, safe HP, own drop, spare slot. | Disable through drop-barbarian. | 558-drop-farmer | Pending |
| 19 | drop-mugger | Accessible mugger, safe HP, own drop, spare slot. | Disable through drop-farmer. | 558-drop-mugger | Pending |
| 20 | drop-giant | Accessible giant, safe HP, own drop, spare slot. | Disable through drop-mugger. | 558-drop-giant | Pending |
| 21 | drop-white-knight | Accessible white knight, safe HP, own drop, spare slot. | Disable through drop-giant. | 558-drop-white-knight | Pending |
| 22 | drop-black-knight | Accessible black knight, safe HP, own drop, spare slot. | Disable through drop-white-knight. | 558-drop-black-knight | Pending |
| 23 | drop-ice-giant | Accessible ice giant, safe HP, own drop, spare slot. | Disable through drop-black-knight. | 558-drop-ice-giant | Pending |
| 24 | drop-afflicted | Accessible afflicted, safe HP, own drop, spare slot. | Disable through drop-ice-giant. | 558-drop-afflicted | Pending |

## eel-kit--phoenix 1436

**Rune essence × 1** · Per batch, ceil(deficit / (1 + floor(Runecraft / (11 air or 14 mind)))).

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1436-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1436-bank | Pending |
| 3 | aubury | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through bank. | 1436-aubury | Pending |
| 4 | sedridor | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through aubury. | 1436-sedridor | Pending |
| 5 | cromperty | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through sedridor. | 1436-cromperty | Pending |
| 6 | brimstail | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through cromperty. | 1436-brimstail | Pending |
| 7 | distentor | Rune Mysteries, accessible teleport, ice-kit pickaxe, Magic 66. Mine and confirm exit. | Disable through brimstail. | 1436-distentor | Pending |

## eel-kit--phoenix 1438

**Air talisman × 1** · Use on air ruins. Retain for later batches.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1438-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1438-bank | Pending |
| 3 | drop-goblin | Accessible goblin, safe HP, own drop, spare slot. | Disable through bank. | 1438-drop-goblin | Pending |
| 4 | duke | Active Rune Mysteries and no talisman anywhere. Reissue only, preserve its quest flag. | Disable through drop-goblin. | 1438-duke | Pending |

## eel-kit--phoenix 1448

**Mind talisman × 1** · Use on mind ruins. Retain for later batches.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1448-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1448-bank | Pending |
| 3 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through bank. | 1448-drop-wizard | Pending |
| 4 | drop-imp | Accessible imp, safe HP, own drop, spare slot. | Disable through drop-wizard. | 1448-drop-imp | Pending |
| 5 | drop-yanille-soldier-tower-guard | Accessible yanille soldier tower guard, safe HP, own drop, spare slot. | Disable through drop-imp. | 1448-drop-yanille-soldier-tower-guard | Pending |

## eel-kit--phoenix 995

**Coins × 1** · Conditional minimum. Recompute total at live prices, protect fare.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Buy missing runes and verify both stacks.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | Pending |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Pending |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Pending |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Pending |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Pending |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Pending |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Pending |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Pending |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Pending |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Pending |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Pending |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Pending |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Pending |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Pending |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Pending |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Pending |

## eel-kit--black-arm 2149

**Lava eel × 1** · Direct J1 handoff requires a cooked eel in the pack or bank.

Resolver — [control/tasks/quests/heroes-quest/eel-kit.ts#prepareHeroesEelKit](../../../tasks/quests/heroes-quest/eel-kit.ts)

Verify — Verify journal and reserve one for Achietties.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-2149-held | Pending |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-2149-bank | Pending |

## eel-cook--phoenix 2149

**Lava eel × 1** · Cooking 53. Both cooked and burnt outputs map to 2149. Protect from eating.

Resolver — [control/tasks/quests/heroes-quest/eel-cook.ts#continueHeroesEelCook](../../../tasks/quests/heroes-quest/eel-cook.ts)

Verify — Verify journal and reserve one for Achietties.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | range | 2148 on range | No earlier source available. Verify transfer and replacement. | eel-2149-range | Pending |
| 2 | fire | 2148 on active fire | No earlier source available. Verify transfer and replacement. | eel-2149-fire | Pending |
| 3 | recook | After loss recheck 2148, recatch only if necessary | No earlier source available. Verify transfer and replacement. | eel-2149-recook | Pending |

## eel-cook--phoenix 556

**Air rune × 55** · Wind Strike uses one per cast. Verify both stacks, including after loss.

Resolver — [control/tasks/quests/heroes-quest/phoenix-supplies.ts#preparePhoenixRunes](../../../tasks/quests/heroes-quest/phoenix-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 556-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 556-bank | Pending |
| 3 | aubury | Varrock. Verify access, stock, 995 and price. | Disable through bank. | 556-aubury | Pending |
| 4 | betty | Port Sarim. Verify access, stock, 995 and price. | Disable through aubury. | 556-betty | Pending |
| 5 | yanille | Magic 66. Verify access, stock, 995 and price. | Disable through betty. | 556-yanille | Pending |
| 6 | spawn-3150-3247 | Plane 0, (3150, 3247), accessible unclaimed spawn and return. | Disable through yanille. | 556-spawn-3150-3247 | Pending |
| 7 | spawn-2938-3158 | Plane 0, (2938, 3158), accessible unclaimed spawn and return. | Disable through spawn-3150-3247. | 556-spawn-2938-3158 | Pending |
| 8 | craft | Runecraft 1, 1438 + 1436 per batch. Count output. | Disable through spawn-2938-3158. | 556-craft | Pending |
| 9 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through craft. | 556-drop-wizard | Pending |
| 10 | drop-dark-wizard | Accessible dark wizard, safe HP, own drop, spare slot. | Disable through drop-wizard. | 556-drop-dark-wizard | Pending |
| 11 | drop-zombie | Accessible zombie, safe HP, own drop, spare slot. | Disable through drop-dark-wizard. | 556-drop-zombie | Pending |
| 12 | drop-chaos-druid | Accessible chaos druid, safe HP, own drop, spare slot. | Disable through drop-zombie. | 556-drop-chaos-druid | Pending |
| 13 | drop-chaos-dwarf | Accessible chaos dwarf, safe HP, own drop, spare slot. | Disable through drop-chaos-druid. | 556-drop-chaos-dwarf | Pending |
| 14 | drop-necromancer | Accessible necromancer, safe HP, own drop, spare slot. | Disable through drop-chaos-dwarf. | 556-drop-necromancer | Pending |
| 15 | drop-guard | Accessible guard, safe HP, own drop, spare slot. | Disable through drop-necromancer. | 556-drop-guard | Pending |
| 16 | drop-skeleton | Accessible skeleton, safe HP, own drop, spare slot. | Disable through drop-guard. | 556-drop-skeleton | Pending |
| 17 | drop-moss-giant | Accessible moss giant, safe HP, own drop, spare slot. | Disable through drop-skeleton. | 556-drop-moss-giant | Pending |
| 18 | drop-pirate | Accessible pirate, safe HP, own drop, spare slot. | Disable through drop-moss-giant. | 556-drop-pirate | Pending |
| 19 | drop-yanille-soldier-tower-guard | Accessible yanille soldier tower guard, safe HP, own drop, spare slot. | Disable through drop-pirate. | 556-drop-yanille-soldier-tower-guard | Pending |
| 20 | drop-chaos-druid-warrior | Accessible chaos druid warrior, safe HP, own drop, spare slot. | Disable through drop-yanille-soldier-tower-guard. | 556-drop-chaos-druid-warrior | Pending |
| 21 | drop-black-demon | Accessible black demon, safe HP, own drop, spare slot. | Disable through drop-chaos-druid-warrior. | 556-drop-black-demon | Pending |
| 22 | drop-elemental-air | Accessible elemental air, safe HP, own drop, spare slot. | Disable through drop-black-demon. | 556-drop-elemental-air | Pending |
| 23 | drop-death-guard | Accessible death guard, safe HP, own drop, spare slot. | Disable through drop-elemental-air. | 556-drop-death-guard | Pending |
| 24 | drop-death-archer | Accessible death archer, safe HP, own drop, spare slot. | Disable through drop-death-guard. | 556-drop-death-archer | Pending |

## eel-cook--phoenix 558

**Mind rune × 55** · Wind Strike uses one per cast. Verify both stacks, including after loss.

Resolver — [control/tasks/quests/heroes-quest/phoenix-supplies.ts#preparePhoenixRunes](../../../tasks/quests/heroes-quest/phoenix-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 558-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 558-bank | Pending |
| 3 | aubury | Varrock. Verify access, stock, 995 and price. | Disable through bank. | 558-aubury | Pending |
| 4 | betty | Port Sarim. Verify access, stock, 995 and price. | Disable through aubury. | 558-betty | Pending |
| 5 | yanille | Magic 66. Verify access, stock, 995 and price. | Disable through betty. | 558-yanille | Pending |
| 6 | spawn-3206-3208 | Plane 0, (3206, 3208), accessible unclaimed spawn and return. | Disable through yanille. | 558-spawn-3206-3208 | Pending |
| 7 | spawn-3224-9910 | Plane 0, (3224, 9910), accessible unclaimed spawn and return. | Disable through spawn-3206-3208. | 558-spawn-3224-9910 | Pending |
| 8 | craft | Runecraft 2, 1448 + 1436 per batch. Count output. | Disable through spawn-3224-9910. | 558-craft | Pending |
| 9 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through craft. | 558-drop-wizard | Pending |
| 10 | drop-dark-wizard | Accessible dark wizard, safe HP, own drop, spare slot. | Disable through drop-wizard. | 558-drop-dark-wizard | Pending |
| 11 | drop-zombie | Accessible zombie, safe HP, own drop, spare slot. | Disable through drop-dark-wizard. | 558-drop-zombie | Pending |
| 12 | drop-chaos-druid | Accessible chaos druid, safe HP, own drop, spare slot. | Disable through drop-zombie. | 558-drop-chaos-druid | Pending |
| 13 | drop-chaos-dwarf | Accessible chaos dwarf, safe HP, own drop, spare slot. | Disable through drop-chaos-druid. | 558-drop-chaos-dwarf | Pending |
| 14 | drop-necromancer | Accessible necromancer, safe HP, own drop, spare slot. | Disable through drop-chaos-dwarf. | 558-drop-necromancer | Pending |
| 15 | drop-man | Accessible man, safe HP, own drop, spare slot. | Disable through drop-necromancer. | 558-drop-man | Pending |
| 16 | drop-goblin | Accessible goblin, safe HP, own drop, spare slot. | Disable through drop-man. | 558-drop-goblin | Pending |
| 17 | drop-barbarian | Accessible barbarian, safe HP, own drop, spare slot. | Disable through drop-goblin. | 558-drop-barbarian | Pending |
| 18 | drop-farmer | Accessible farmer, safe HP, own drop, spare slot. | Disable through drop-barbarian. | 558-drop-farmer | Pending |
| 19 | drop-mugger | Accessible mugger, safe HP, own drop, spare slot. | Disable through drop-farmer. | 558-drop-mugger | Pending |
| 20 | drop-giant | Accessible giant, safe HP, own drop, spare slot. | Disable through drop-mugger. | 558-drop-giant | Pending |
| 21 | drop-white-knight | Accessible white knight, safe HP, own drop, spare slot. | Disable through drop-giant. | 558-drop-white-knight | Pending |
| 22 | drop-black-knight | Accessible black knight, safe HP, own drop, spare slot. | Disable through drop-white-knight. | 558-drop-black-knight | Pending |
| 23 | drop-ice-giant | Accessible ice giant, safe HP, own drop, spare slot. | Disable through drop-black-knight. | 558-drop-ice-giant | Pending |
| 24 | drop-afflicted | Accessible afflicted, safe HP, own drop, spare slot. | Disable through drop-ice-giant. | 558-drop-afflicted | Pending |

## eel-cook--phoenix 1436

**Rune essence × 1** · Per batch, ceil(deficit / (1 + floor(Runecraft / (11 air or 14 mind)))).

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1436-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1436-bank | Pending |
| 3 | aubury | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through bank. | 1436-aubury | Pending |
| 4 | sedridor | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through aubury. | 1436-sedridor | Pending |
| 5 | cromperty | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through sedridor. | 1436-cromperty | Pending |
| 6 | brimstail | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through cromperty. | 1436-brimstail | Pending |
| 7 | distentor | Rune Mysteries, accessible teleport, ice-kit pickaxe, Magic 66. Mine and confirm exit. | Disable through brimstail. | 1436-distentor | Pending |

## eel-cook--phoenix 1438

**Air talisman × 1** · Use on air ruins. Retain for later batches.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1438-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1438-bank | Pending |
| 3 | drop-goblin | Accessible goblin, safe HP, own drop, spare slot. | Disable through bank. | 1438-drop-goblin | Pending |
| 4 | duke | Active Rune Mysteries and no talisman anywhere. Reissue only, preserve its quest flag. | Disable through drop-goblin. | 1438-duke | Pending |

## eel-cook--phoenix 1448

**Mind talisman × 1** · Use on mind ruins. Retain for later batches.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1448-held | Pending |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1448-bank | Pending |
| 3 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through bank. | 1448-drop-wizard | Pending |
| 4 | drop-imp | Accessible imp, safe HP, own drop, spare slot. | Disable through drop-wizard. | 1448-drop-imp | Pending |
| 5 | drop-yanille-soldier-tower-guard | Accessible yanille soldier tower guard, safe HP, own drop, spare slot. | Disable through drop-imp. | 1448-drop-yanille-soldier-tower-guard | Pending |

## eel-cook--phoenix 995

**Coins × 1** · Conditional minimum. Recompute total at live prices, protect fare.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Buy missing runes and verify both stacks.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | Pending |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Pending |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Pending |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Pending |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Pending |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Pending |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Pending |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Pending |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Pending |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Pending |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Pending |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Pending |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Pending |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Pending |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Pending |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Pending |

## eel-cook--black-arm 2149

**Lava eel × 1** · Cooking 53. Both cooked and burnt outputs map to 2149. Protect from eating.

Resolver — [control/tasks/quests/heroes-quest/eel-cook.ts#continueHeroesEelCook](../../../tasks/quests/heroes-quest/eel-cook.ts)

Verify — Verify journal and reserve one for Achietties.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | range | 2148 on range | No earlier source available. Verify transfer and replacement. | eel-2149-range | Pending |
| 2 | fire | 2148 on active fire | No earlier source available. Verify transfer and replacement. | eel-2149-fire | Pending |
| 3 | recook | After loss recheck 2148, recatch only if necessary | No earlier source available. Verify transfer and replacement. | eel-2149-recook | Pending |

## eel-rod--eel-fish 1585

**Oily fishing rod × 1** · West of gate 2623 with worn shield, bait and either a rod or both coating inputs. Bank retrieval requires leaving the dungeon and returning through eel-entry.

Resolver — [control/tasks/quests/heroes-quest/eel-rod.ts#prepareHeroesEelRod](../../../tasks/quests/heroes-quest/eel-rod.ts)

Verify — Verify 313 and reach a fishing approach.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1585-held | Pending |
| 2 | coat | 307 + 1582, verify both consumed and 229 returned | No earlier source available. Verify transfer and replacement. | eel-1585-coat | Pending |

## eel-rod--eel-fish 2148

**Raw lava eel × 1** · Fishing 53, 1585, 313. Need room unless final bait. Verify reachability separately for both static sites.

Resolver — [control/tasks/quests/heroes-quest/eel-fish.ts#continueHeroesEelFish](../../../tasks/quests/heroes-quest/eel-fish.ts)

Verify — Cook to 2149.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | taverley | NPC 800, follow fishing movement enum | No earlier source available. Verify transfer and replacement. | eel-2148-taverley | Pending |

## ice-lair 1275

**Rune pickaxe × 1** · Owned tools on entry and recovery inside the mountain. The ice-kit cohort covers acquisition before crossing.

Resolver — [control/tasks/quests/heroes-quest/ice-lair.ts#continueHeroesIceLair](../../../tasks/quests/heroes-quest/ice-lair.ts)

Verify — Retain the pickaxe and eight meals at (2866,9954) on plane 0 at J1 and on reload.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | One rune pickaxe in inventory. | No worn or banked pickaxe. | lair-pack | Pending |
| 2 | worn | One rune pickaxe in slot 3. | No carried or banked pickaxe. | lair-worn | Pending |
| 3 | bank | One banked rune pickaxe west of the slide. | No carried or worn pickaxe. | lair-bank | Pending |
| 4 | ground | Drop a rune pickaxe east of the slide before starting the controller. | No held, worn or banked pickaxe. Recover the dropped tool. | lair-ground | Pending |
| 5 | teleport-bank | One banked rune pickaxe and one Falador teleport with Magic 70, one water rune (555), three air runes (556) and one law rune (563). | Start underground without a held, worn or reachable pickaxe. Escape and withdraw the tool. | lair-teleport-bank | Pending |

## rockslide--ice-lair 1275

**Rune pickaxe × 1** · Owned tools on entry and recovery inside the mountain. The ice-kit cohort covers acquisition before crossing.

Resolver — [control/tasks/quests/heroes-quest/ice-lair.ts#continueHeroesIceLair](../../../tasks/quests/heroes-quest/ice-lair.ts)

Verify — Retain the pickaxe and eight meals at (2866,9954) on plane 0 at J1 and on reload.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | One rune pickaxe in inventory. | No worn or banked pickaxe. | lair-pack | Pending |
| 2 | worn | One rune pickaxe in slot 3. | No carried or banked pickaxe. | lair-worn | Pending |
| 3 | bank | One banked rune pickaxe west of the slide. | No carried or worn pickaxe. | lair-bank | Pending |

## rockslide 1275

**Rune pickaxe × 1** · Owned tool recovery at the crossing. The ice-kit cohort separately gates acquisition and replacements.

Resolver — [control/tasks/quests/heroes-quest/ice-kit.ts#prepareHeroesIceKit](../../../tasks/quests/heroes-quest/ice-kit.ts)

Verify — Retain the same pickaxe at (2840,3516) P0 on J1 and reload.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | One rune pickaxe in pack. Retain it across the slide. | No other tool. Leave higher priority locations empty. | mine-pack | Pending |
| 2 | worn | One rune pickaxe in worn. Retain it across the slide. | No other tool. Leave higher priority locations empty. | mine-worn | Pending |
| 3 | bank | One rune pickaxe in bank. Retain it across the slide. | No other tool. Leave higher priority locations empty. | mine-bank | Pending |

## ice-kit--rockslide 1275

**Rune pickaxe × 1** · Owned tool recovery at the crossing. The ice-kit cohort separately gates acquisition and replacements.

Resolver — [control/tasks/quests/heroes-quest/ice-kit.ts#prepareHeroesIceKit](../../../tasks/quests/heroes-quest/ice-kit.ts)

Verify — Retain the same pickaxe at (2840,3516) P0 on J1 and reload.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | One rune pickaxe in pack. Retain it across the slide. | No other tool. Leave higher priority locations empty. | mine-pack | Pending |
| 2 | worn | One rune pickaxe in worn. Retain it across the slide. | No other tool. Leave higher priority locations empty. | mine-worn | Pending |
| 3 | bank | One rune pickaxe in bank. Retain it across the slide. | No other tool. Leave higher priority locations empty. | mine-bank | Pending |

<!-- item-fallbacks:end -->
