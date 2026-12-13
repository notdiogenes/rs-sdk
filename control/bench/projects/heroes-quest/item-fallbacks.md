# Item acquisition and replacement

The [manifest](suite.json) is the executable specification. The [source index](#source-index) lists each planned source in priority order. The [controller](../../../tasks/quests/heroes-quest.ts) runs the quest. [Tool cases](pickaxe-cases.md) and [food and funding cases](meal-cases.md) document pending routes. Reuse the [planner](../../../requirements.ts), [supplies](../../../tasks/supply-requirements.ts) and [coin routes](../../../tasks/coin-supply.ts). Extend shared sources with [regressions](../../../tasks/supply-requirements.test.ts) before enabling each consumer. Keep journal-specific interactions in the quest. See [combat](combat-sources.md), [eel](eel-sources.md) and [route notes](README.md#route-and-recovery).

Read each group in priority order. Require each earlier candidate to be unavailable in the source test. Alternate meal choices, tools and routes are substitutes. Check carried, worn and banked counts first. Verify a real deficit, including the remaining live price for purchases. Test empty, short, missing, contested, lost and replenished supplies. Record the exact source tick, observed count before consumption, next effect and saved state. A map or shop entry still needs eligibility and reachability checks. Apply [I02](../../../../docs/agents/script-project.md#specify-and-test-item-fallbacks) to every eligible case. Record exclusions with evidence.

## Reading and updating the results

**31 historical passes, one failed case, 691 ready without a matching run and 914 needing setup.** The [individual stage plans](suite.json) account for 31 passes and [one Lava Maze logout failure](stage-reports/eel-fish.md) across 1,167 sources. No matching run was found for the 470 pair sources. [Common item results](test-reports/I02.md#common-item-checks) include the baker, both partner deliveries and all three banked hand-in items.

| Status | Meaning |
| --- | --- |
| Historical pass | A [recorded run](test-reports/I02.md) matched the planned stage, case, values, fixture and scenarios. The expected result and a saved checkpoint hash were present on the recorded revision. |
| Failed | The recorded attempt failed and the review found no matching pass. |
| Earlier probe | Preserved evidence outside the matching results, including older fixture definitions. |
| Needs setup | The [fixture inventory](fixture-coverage.md) found a missing source setup. The test cannot create its starting save yet. |
| No matching run | Setup can create a starting save. No matching gameplay result was found in the reviewed campaigns. |

The review used [campaign 193](../../script-project/suite.py) on [3c61dc9](https://github.com/notdiogenes/rs-sdk/commit/3c61dc9dbb5abcc62335286a8c7a675ece13612f). It counted each source once across indexed campaigns and their linked parts, retaining a passing retry when available. Historical passes do not establish [current qualification](../../script-project/scopes.py#L192-L208).

The links record individual runs on their original revisions. See [fixture coverage](fixture-coverage.md) for setup availability and [qualification checks](checks.md) for live gates. Record each new result in its source row. Keep previous evidence alongside it. Run `python3 -B control/bench/projects/heroes-quest/item_fallbacks.py` from the repository root to check for drift. Use `--write` to regenerate the ranked entries from the manifest.

### accept--ice-kit 1583

The [J0 pickup rule](https://github.com/notdiogenes/rs-sdk/blob/3c61dc9dbb5abcc62335286a8c7a675ece13612f/server/content/scripts/quests/quest_hero/scripts/objs/fire_feather.rs2) prevents collecting the feather before acceptance. The previous admission table pointed to these five **single-stage J1** probes. Their [first](evidence/ice-kit-ice-t1.json), [second](evidence/ice-kit-ice-t2.json) and [fourth](evidence/ice-kit-ice-t4.json) indexes all record `ice-kit`. Paired admission and the [J1 feather sources](#ice-kit-1583) require independent I02 evidence.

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
| 1 | pack | Usable in inventory | No equipped pick | i1265-pack | No matching run · Earlier probe · [Probe pass · 61867884499457](evidence/ice-kit-ice-t3/001.json) |
| 2 | worn | Right hand, required Attack | Empty backpack | i1265-worn | No matching run · Earlier probe · [Probe pass · 81063583524448](evidence/ice-kit-ice-t3/001.json) |
| 3 | bank | Exact ID in bank | No usable pick on person | i1265-bank | No matching run · Earlier probe · [Probe pass · 229431870771517](evidence/ice-kit-ice-t3/001.json) |
| 4 | reattach | 466 + 480 in inventory | No intact pick, detached head | i1265-reattach | No matching run · Earlier probe · [Probe pass · 215982377582173](evidence/ice-kit-ice-t7/001.json) |
| 5 | repair | Use 468 on Nurmof, 0 coins | Only broken tool | i1265-repair | No matching run · Earlier probe · [Probe pass · 2933461498974](evidence/ice-kit-ice-t7/001.json) |
| 6 | spawn-2963-3216 | 2963,3216 P0 | Earlier routes unavailable, contest then release | i1265-spawn-2963-3216 | No matching run · Earlier probe · [Probe pass · 75028121751286](evidence/ice-kit-ice-t12b/001.json) |
| 7 | spawn-3081-3429 | 3081,3429 P0 | Earlier routes unavailable, contest then release | i1265-spawn-3081-3429 | No matching run |
| 8 | spawn-3009-3342 | 3009,3342 P0 | Earlier routes unavailable, contest then release | i1265-spawn-3009-3342 | No matching run |
| 9 | spawn-3229-3215 | 3229,3215 P2 | Earlier routes unavailable, contest then release | i1265-spawn-3229-3215 | No matching run |
| 10 | spawn-3229-3223 | 3229,3223 P2 | Earlier routes unavailable, contest then release | i1265-spawn-3229-3223 | No matching run |
| 11 | bob | 995 at quoted price, Lumbridge, resolver budgets 12 | Earlier routes unavailable, force stock recovery | i1265-bob | No matching run |
| 12 | dwarf | Combat-ready, Dwarf drop | No stock, force miss then drop | i1265-dwarf | No matching run |
| 13 | arhein | 995 at quoted price, Catherby | Earlier routes unavailable, force stock recovery | i1265-arhein | No matching run · Earlier probe · [Probe pass · 211880827611318](evidence/ice-kit-ice-t8/001.json) |
| 14 | drogo | 995 at quoted price, Dwarven Mine | Earlier routes unavailable, force stock recovery | i1265-drogo | No matching run |
| 15 | aemad | 995 at quoted price, East Ardougne | Earlier routes unavailable, force stock recovery | i1265-aemad | No matching run |
| 16 | kortan | 995 at quoted price, Aemad absent, shared stock available | Earlier routes unavailable, force stock recovery | i1265-kortan | No matching run |
| 17 | khazard | 995 at quoted price, Port Khazard | Earlier routes unavailable, force stock recovery | i1265-khazard | No matching run |
| 18 | bolkoy | 995 at quoted price, Gnome Village | Earlier routes unavailable, force stock recovery | i1265-bolkoy | No matching run |
| 19 | chadwell | 995 at quoted price, West Ardougne access | Earlier routes unavailable, force stock recovery | i1265-chadwell | No matching run |
| 20 | jiminua | 995 at quoted price, Karamja access | Earlier routes unavailable, force stock recovery | i1265-jiminua | No matching run |
| 21 | obli | 995 at quoted price, Shilo access | Earlier routes unavailable, force stock recovery | i1265-obli | No matching run |
| 22 | taxfree | 995 at quoted price, Bandit camp access and safe route | Earlier routes unavailable, force stock recovery | i1265-taxfree | No matching run |
| 23 | nurmof | 995 at quoted price, Dwarven Mine, base 1 | Earlier routes unavailable, force stock recovery | i1265-nurmof | No matching run · Earlier probe · [Probe pass · 278304209836770](evidence/ice-kit-ice-t8/001.json) |
| 24 | rock-crab | Eligible rock crab kill | No earlier source, contested drop | i1265-rock-crab | No matching run |
| 25 | spawn-3288-9431 | 3288,9431 Desert mining camp access | Earlier routes unavailable, contest then release | i1265-spawn-3288-9431 | No matching run |
| 26 | spawn-3288-9442 | 3288,9442 Desert mining camp access | Earlier routes unavailable, contest then release | i1265-spawn-3288-9442 | No matching run |
| 27 | castle-wars | Active match and table, verify retained on exit | Other sources unavailable | i1265-castle-wars | [Historical pass · 400 ms · 156701043948200](evidence/ice-kit-castle3.json) · [Probe fail · 156701043948200](evidence/ice-kit-ice-t17a/001.json) · [Replay pass · 156701043948200](evidence/ice-kit-ice-t18a/001.json) |
| 28 | spawn-2795-4579 | 2795,4579 Haunted Mine access | Earlier routes unavailable, contest then release | i1265-spawn-2795-4579 | No matching run |
| 29 | spawn-2811-4572 | 2811,4572 Haunted Mine access | Earlier routes unavailable, contest then release | i1265-spawn-2811-4572 | No matching run |
| 30 | spawn-2801-4493 | 2801,4493 Haunted Mine access | Earlier routes unavailable, contest then release | i1265-spawn-2801-4493 | No matching run |
| 31 | spawn-2801-4513 | 2801,4513 Haunted Mine access | Earlier routes unavailable, contest then release | i1265-spawn-2801-4513 | No matching run |

## ice-kit 1267

**Iron pickaxe × 1** · Any ONE tier, if 1580 missing. Retain for exit.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify exact tool at 2634, then test crossing in pair.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Usable in inventory | No equipped pick | i1267-pack | No matching run |
| 2 | worn | Right hand, required Attack | Empty backpack | i1267-worn | No matching run |
| 3 | bank | Exact ID in bank | No usable pick on person | i1267-bank | No matching run |
| 4 | reattach | 466 + 482 in inventory | No intact pick, detached head | i1267-reattach | No matching run |
| 5 | repair | Use 470 on Nurmof, 0 coins | Only broken tool | i1267-repair | No matching run |
| 6 | spawn-2672-3728 | 2672,3728 P0 if reachable | Earlier routes unavailable, contest then release | i1267-spawn-2672-3728 | No matching run |
| 7 | spawn-3348-9754 | 3348,9754 P0 if reachable | Earlier routes unavailable, contest then release | i1267-spawn-3348-9754 | No matching run |
| 8 | spawn-3349-9753 | 3349,9753 P0 if reachable | Earlier routes unavailable, contest then release | i1267-spawn-3349-9753 | No matching run |
| 9 | spawn-3351-9752 | 3351,9752 P0 if reachable | Earlier routes unavailable, contest then release | i1267-spawn-3351-9752 | No matching run |
| 10 | spawn-3348-9818 | 3348,9818 P0 if reachable | Earlier routes unavailable, contest then release | i1267-spawn-3348-9818 | No matching run |
| 11 | spawn-3349-9817 | 3349,9817 P0 if reachable | Earlier routes unavailable, contest then release | i1267-spawn-3349-9817 | No matching run |
| 12 | spawn-3350-9816 | 3350,9816 P0 if reachable | Earlier routes unavailable, contest then release | i1267-spawn-3350-9816 | No matching run |
| 13 | nurmof | 995 at quoted price, Dwarven Mine, base 140 | Earlier routes unavailable, force stock recovery | i1267-nurmof | No matching run |
| 14 | rock-crab | Eligible rock crab kill | No earlier source, contested drop | i1267-rock-crab | No matching run |
| 15 | spawn-2770-4515 | 2770,4515 Haunted Mine access | Earlier routes unavailable, contest then release | i1267-spawn-2770-4515 | No matching run |
| 16 | possessed | Haunted Mine, Possessed pickaxe drop | All earlier sources unavailable. Contest or lose the first guaranteed iron drop, then verify another credited gain. | i1267-possessed | [Historical pass · 400 ms · 56543276241764](evidence/ice-kit-iron4.json) · [Interrupted after pickup](evidence/ice-kit-interrupted-iron.json) · [Interrupted · 56543276241764](evidence/ice-kit-interrupted-mine.json) |

## ice-kit 1269

**Steel pickaxe × 1** · Any ONE tier, if 1580 missing. Retain for exit.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify exact tool at 2634, then test crossing in pair.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Usable in inventory | No equipped pick | i1269-pack | No matching run |
| 2 | worn | Right hand, required Attack | Empty backpack | i1269-worn | No matching run |
| 3 | bank | Exact ID in bank | No usable pick on person | i1269-bank | No matching run |
| 4 | reattach | 466 + 484 in inventory | No intact pick, detached head | i1269-reattach | No matching run |
| 5 | repair | Use 472 on Nurmof, 17 coins | Only broken tool | i1269-repair | No matching run |
| 6 | nurmof | 995 at quoted price, Dwarven Mine, base 500 | Earlier routes unavailable, force stock recovery | i1269-nurmof | No matching run |
| 7 | spawn-2812-4571 | 2812,4571 Haunted Mine access | Earlier routes unavailable, contest then release | i1269-spawn-2812-4571 | No matching run |
| 8 | possessed | Haunted Mine, Possessed pickaxe drop | Other routes unavailable, wrong tier first | i1269-possessed | No matching run |
| 9 | trail-reward | Easy eligible reward roll | Other sources unavailable, verify actual award | i1269-trail-reward | No matching run · Earlier probe · [Probe pass · 226701366773230](evidence/ice-kit-ice-t14a/001.json) |

## ice-kit 1273

**Mithril pickaxe × 1** · Any ONE tier, if 1580 missing. Retain for exit.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify exact tool at 2634, then test crossing in pair.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Usable in inventory | No equipped pick | i1273-pack | No matching run |
| 2 | worn | Right hand, required Attack | Empty backpack | i1273-worn | No matching run |
| 3 | bank | Exact ID in bank | No usable pick on person | i1273-bank | No matching run |
| 4 | reattach | 466 + 486 in inventory | No intact pick, detached head | i1273-reattach | No matching run |
| 5 | repair | Use 474 on Nurmof, 43 coins | Only broken tool | i1273-repair | No matching run |
| 6 | nurmof | 995 at quoted price, Dwarven Mine, base 1300 | Earlier routes unavailable, force stock recovery | i1273-nurmof | No matching run |
| 7 | possessed | Haunted Mine, Possessed pickaxe drop | Other routes unavailable, wrong tier first | i1273-possessed | No matching run |

## ice-kit 1271

**Adamant pickaxe × 1** · Any ONE tier, if 1580 missing. Retain for exit.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify exact tool at 2634, then test crossing in pair.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Usable in inventory | No equipped pick | i1271-pack | No matching run |
| 2 | worn | Right hand, required Attack | Empty backpack | i1271-worn | No matching run |
| 3 | bank | Exact ID in bank | No usable pick on person | i1271-bank | No matching run |
| 4 | reattach | 466 + 488 in inventory | No intact pick, detached head | i1271-reattach | No matching run |
| 5 | repair | Use 476 on Nurmof, 107 coins | Only broken tool | i1271-repair | No matching run |
| 6 | nurmof | 995 at quoted price, Dwarven Mine, base 3200 | Earlier routes unavailable, force stock recovery | i1271-nurmof | No matching run |
| 7 | possessed | Haunted Mine, Possessed pickaxe drop | Other routes unavailable, wrong tier first | i1271-possessed | No matching run |
| 8 | trail-reward | Medium eligible reward roll | Other sources unavailable, verify actual award | i1271-trail-reward | No matching run |

## ice-kit 1275

**Rune pickaxe × 1** · Any ONE tier, if 1580 missing. Retain for exit.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify exact tool at 2634, then test crossing in pair.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Usable in inventory | No equipped pick | i1275-pack | No matching run |
| 2 | worn | Right hand, required Attack | Empty backpack | i1275-worn | No matching run |
| 3 | bank | Exact ID in bank | No usable pick on person | i1275-bank | No matching run |
| 4 | reattach | 466 + 490 in inventory | No intact pick, detached head | i1275-reattach | No matching run |
| 5 | repair | Use 478 on Nurmof, 1100 coins | Only broken tool | i1275-repair | No matching run |
| 6 | nurmof | 995 at quoted price, Dwarven Mine, base 32000 | Earlier routes unavailable, force stock recovery | i1275-nurmof | No matching run |
| 7 | possessed | Haunted Mine, Possessed pickaxe drop | Other routes unavailable, wrong tier first | i1275-possessed | No matching run |
| 8 | trail-reward | Hard eligible reward roll | Other sources unavailable, verify actual award | i1275-trail-reward | No matching run |

## ice-kit 466

**Pickaxe handle × 1** · Optional reassembly only.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Combine with matching head, verify resulting pick.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Handle in bag | No intact pick | i466-pack | [Historical pass · 400 ms · 257037198243797](evidence/ice-kit-ice8/001.json) |
| 2 | worn | Unequip retained handle | No loose handle | i466-worn | No matching run |
| 3 | bank | Stored handle | None on person | i466-bank | No matching run |

## ice-kit 480

**Bronze pickaxe head × 1** · Conditional on handle 466.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify reassembled tool.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Retained head | No fixed pick | i480-pack | No matching run · Earlier probe · [Probe pass · 150686889557290](evidence/ice-kit-ice-t7/001.json) |
| 2 | bank | Stored head | No carried head | i480-bank | No matching run |
| 3 | lost-head | Recover loose head after mining event | Head on ground, empty bank | i480-lost-head | No matching run · Earlier probe · [Probe pass · 31017803318726](evidence/ice-kit-ice-t12a/001.json) |

## ice-kit 468

**Broken bronze pickaxe × 1** · Repair only, reuse retained stock.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify restored tool and exact cost.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | In bag | No usable pick | i468-pack | No matching run |
| 2 | worn | Unequip broken tool | None in pack | i468-worn | No matching run |
| 3 | bank | Stored tool | None on person | i468-bank | No matching run |

## ice-kit 482

**Iron pickaxe head × 1** · Conditional on handle 466.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify reassembled tool.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Retained head | No fixed pick | i482-pack | No matching run |
| 2 | bank | Stored head | No carried head | i482-bank | No matching run |
| 3 | lost-head | Recover loose head after mining event | Head on ground, empty bank | i482-lost-head | No matching run |

## ice-kit 470

**Broken iron pickaxe × 1** · Repair only, reuse retained stock.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify restored tool and exact cost.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | In bag | No usable pick | i470-pack | No matching run |
| 2 | worn | Unequip broken tool | None in pack | i470-worn | No matching run |
| 3 | bank | Stored tool | None on person | i470-bank | No matching run |

## ice-kit 484

**Steel pickaxe head × 1** · Conditional on handle 466.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify reassembled tool.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Retained head | No fixed pick | i484-pack | No matching run |
| 2 | bank | Stored head | No carried head | i484-bank | No matching run |
| 3 | lost-head | Recover loose head after mining event | Head on ground, empty bank | i484-lost-head | No matching run |

## ice-kit 472

**Broken steel pickaxe × 1** · Repair only, reuse retained stock.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify restored tool and exact cost.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | In bag | No usable pick | i472-pack | No matching run |
| 2 | worn | Unequip broken tool | None in pack | i472-worn | No matching run |
| 3 | bank | Stored tool | None on person | i472-bank | No matching run |

## ice-kit 486

**Mithril pickaxe head × 1** · Conditional on handle 466.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify reassembled tool.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Retained head | No fixed pick | i486-pack | No matching run |
| 2 | bank | Stored head | No carried head | i486-bank | No matching run |
| 3 | lost-head | Recover loose head after mining event | Head on ground, empty bank | i486-lost-head | No matching run |

## ice-kit 474

**Broken mithril pickaxe × 1** · Repair only, reuse retained stock.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify restored tool and exact cost.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | In bag | No usable pick | i474-pack | No matching run |
| 2 | worn | Unequip broken tool | None in pack | i474-worn | No matching run |
| 3 | bank | Stored tool | None on person | i474-bank | No matching run |

## ice-kit 488

**Adamant pickaxe head × 1** · Conditional on handle 466.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify reassembled tool.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Retained head | No fixed pick | i488-pack | No matching run |
| 2 | bank | Stored head | No carried head | i488-bank | No matching run |
| 3 | lost-head | Recover loose head after mining event | Head on ground, empty bank | i488-lost-head | No matching run |

## ice-kit 476

**Broken adamant pickaxe × 1** · Repair only, reuse retained stock.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify restored tool and exact cost.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | In bag | No usable pick | i476-pack | No matching run |
| 2 | worn | Unequip broken tool | None in pack | i476-worn | No matching run |
| 3 | bank | Stored tool | None on person | i476-bank | No matching run |

## ice-kit 490

**Rune pickaxe head × 1** · Conditional on handle 466.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify reassembled tool.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | Retained head | No fixed pick | i490-pack | No matching run |
| 2 | bank | Stored head | No carried head | i490-bank | No matching run |
| 3 | lost-head | Recover loose head after mining event | Head on ground, empty bank | i490-lost-head | No matching run |

## ice-kit 478

**Broken rune pickaxe × 1** · Repair only, reuse retained stock.

Resolver — Extend [control/tasks/supply-requirements.ts#ensureMiningPickaxe](../../../tasks/supply-requirements.ts)

Verify — Verify restored tool and exact cost.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | In bag | No usable pick | i478-pack | No matching run |
| 2 | worn | Unequip broken tool | None in pack | i478-worn | No matching run |
| 3 | bank | Stored tool | None on person | i478-bank | No matching run |

## ice-kit 1580

**Ice gloves × 1** · Skip mining if held.

Resolver — New [control/tasks/quests/heroes-quest.ts](../../../tasks/quests/heroes-quest.ts)

Verify — Ready for monk inspection.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | worn | Hands | Empty inventory | i1580-worn | No matching run · Earlier probe · [Probe pass · 85971439077145](evidence/ice-kit-ice-t2/001.json) |
| 2 | pack | Carry gloves | Bare hands | i1580-pack | No matching run · Earlier probe · [Probe pass · 113545289334009](evidence/ice-kit-ice-t2/001.json) |
| 3 | bank | Withdraw one | No pair on person | i1580-bank | No matching run · Earlier probe · [Probe pass · 223865161699442](evidence/ice-kit-ice-t2/001.json) |

## ice-kit 1891

**Cake × 1** · One missing unit in a 7/8 kit. Protect 2149. Follow shared meal order.

Resolver — reuse [control/tasks/quest-meals.ts#ensureQuestMeals](../../../tasks/quest-meals.ts) → [control/tasks/food.ts#ensureFood](../../../tasks/food.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1891-held | No matching run |
| 2 | bank | Banked cake and a free slot | One banked meal, seven carried. | food-bank | No matching run |
| 3 | baker | Reachable East Ardougne Baker with a cake for sale | Disable all meal sources through bank. | food-baker | [Historical pass · 140 ms · 80225005851639](evidence/ice-kit-food-baker-retry193.json) · [First run exited −9](evidence/ice-kit-food-baker-193.json) |
| 4 | bakery-stall | Thieving 5, free space and sufficient health | Disable all meal sources through baker. | food-bakery-stall | No matching run |
| 5 | cake-oven | Cooking 40, uncooked cake and room for the tin | Disable all meal sources through chicken. | food-cake-oven | No matching run |
| 6 | cake-mix | Cooking 40, flour, cake tin, egg and milk | Disable all meal sources through cake-oven. | food-cake-mix | No matching run |
| 7 | drop-viking-guard | Accessible viking guard, safe HP, own drop, spare slot. | Disable through cake-mix. Force a miss and verify recovery. | 1891-drop-viking-guard | No matching run |

## ice-kit 2142

**Cooked meat × 1** · One missing unit in a 7/8 kit. Protect 2149. Follow shared meal order.

Resolver — reuse [control/tasks/quest-meals.ts#ensureQuestMeals](../../../tasks/quest-meals.ts) → [control/tasks/food.ts#ensureFood](../../../tasks/food.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 2142-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 2142-bank | No matching run |
| 3 | aemad | Reachable Aemad with cooked meat in stock | Disable all meal sources through bakery-stall. | food-aemad | No matching run |
| 4 | kortan | Reachable Kortan with cooked meat in stock | Disable all meal sources through aemad. | food-kortan | No matching run |
| 5 | ground-meat | Unclaimed meat at 3077,3441 | Disable all meal sources through kortan. | food-ground-meat | No matching run |
| 6 | ground-meat-east | Unclaimed meat at 3080,3443 | Disable all meal sources through ground-meat. | food-ground-meat-east | No matching run |
| 7 | cook-2132 | Raw 2132, a range and Cooking 1 | Disable all meal sources through brimhaven-373. | food-cook-2132 | No matching run |
| 8 | cook-2134 | Cooking 1, range, 2134. Force burn then reacquire. | Disable all meal sources through cook-383. | 2142-cook-2134 | No matching run |
| 9 | cook-2136 | Cooking 1, range, 2136. Force burn then reacquire. | Disable all meal sources through cook-2134. | 2142-cook-2136 | No matching run |
| 10 | wydin-2132 | Port Sarim stock, coins and Cooking 1 | Disable all meal sources through cook-2136. | food-wydin-2132 | No matching run |
| 11 | cow | Trained profile at the cow pen with Cooking 1 | Disable all meal sources through gerrant-371. | food-cow | No matching run |
| 12 | west-ardougne-2142 | West access. Verify access, stock, 995 and price. | Disable all meal sources through cake-mix. | 2142-west-ardougne | No matching run |
| 13 | jiminua | Karamja. Verify access, stock, 995 and price. | Disable all meal sources through west-ardougne-329. | 2142-jiminua | No matching run |
| 14 | shilo | Village access. Verify access, stock, 995 and price. | Disable all meal sources through jiminua. | 2142-shilo | No matching run |
| 15 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable all meal sources through shilo. | 2142-rellekka | No matching run |
| 16 | gnomeshop | Verify access, stock, 995 and price. | Disable through rellekka. Force a miss and verify recovery. | 2142-gnomeshop | No matching run |
| 17 | drop-barbarian | Accessible barbarian, safe HP, own drop, spare slot. | Disable through gnomeshop. Force a miss and verify recovery. | 2142-drop-barbarian | No matching run |
| 18 | drop-imp | Accessible imp, safe HP, own drop, spare slot. | Disable through drop-barbarian. Force a miss and verify recovery. | 2142-drop-imp | No matching run |

## ice-kit 361

**Tuna × 1** · One missing unit in a 7/8 kit. Protect 2149. Follow shared meal order.

Resolver — reuse [control/tasks/quest-meals.ts#ensureQuestMeals](../../../tasks/quest-meals.ts) → [control/tasks/food.ts#ensureFood](../../../tasks/food.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 361-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 361-bank | No matching run |
| 3 | brimhaven-361 | On Karamja with coins and tuna in stock | Disable all meal sources through ground-meat-east. | food-brimhaven-361 | No matching run |
| 4 | cook-359 | Raw 359, a range and Cooking 30 | Disable all meal sources through cook-335. | food-cook-359 | No matching run |
| 5 | gerrant-359 | At Gerrant with one surplus raw fish and Cooking 30 | Disable all meal sources through gerrant-331. | food-gerrant-359 | No matching run |
| 6 | guild | Fishing 68, surplus row only. Verify access, stock, 995 and price. | Disable through gerrant-359. Force a miss and verify recovery. | 361-guild | No matching run |
| 7 | drop-greater-demon | Accessible greater demon, safe HP, own drop, spare slot. | Disable through guild. Force a miss and verify recovery. | 361-drop-greater-demon | No matching run |

## ice-kit 379

**Lobster × 1** · One missing unit in a 7/8 kit. Protect 2149. Follow shared meal order.

Resolver — reuse [control/tasks/quest-meals.ts#ensureQuestMeals](../../../tasks/quest-meals.ts) → [control/tasks/food.ts#ensureFood](../../../tasks/food.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 379-held | No matching run · Earlier probe · [Probe pass · 254942792610900](evidence/ice-kit-ice-t3/001.json) |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 379-bank | No matching run · Earlier probe · [Probe pass · 177550016140732](evidence/ice-kit-ice-t3/001.json) |
| 3 | brimhaven-379 | On Karamja with coins and lobster in stock | Disable all meal sources through brimhaven-361. | food-brimhaven-379 | No matching run |
| 4 | cook-377 | Raw 377, a range and Cooking 40 | Disable all meal sources through cook-371. | food-cook-377 | No matching run |
| 5 | gerrant-377 | At Gerrant with one surplus raw fish and Cooking 40 | Disable all meal sources through gerrant-359. | food-gerrant-377 | No matching run |
| 6 | guild | Fishing 68, surplus row only. Verify access, stock, 995 and price. | Disable through gerrant-377. Force a miss and verify recovery. | 379-guild | No matching run |
| 7 | drop-black-demon | Accessible black demon, safe HP, own drop, spare slot. | Disable through guild. Force a miss and verify recovery. | 379-drop-black-demon | No matching run |
| 8 | drop-fire-giant | Accessible fire giant, safe HP, own drop, spare slot. | Disable through drop-black-demon. Force a miss and verify recovery. | 379-drop-fire-giant | No matching run |

## ice-kit 373

**Swordfish × 1** · One missing unit in a 7/8 kit. Protect 2149. Follow shared meal order.

Resolver — reuse [control/tasks/quest-meals.ts#ensureQuestMeals](../../../tasks/quest-meals.ts) → [control/tasks/food.ts#ensureFood](../../../tasks/food.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 373-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 373-bank | No matching run |
| 3 | brimhaven-373 | On Karamja with coins and swordfish in stock | Disable all meal sources through brimhaven-379. | food-brimhaven-373 | No matching run |
| 4 | cook-371 | Raw 371, a range and Cooking 45 | Disable all meal sources through cook-359. | food-cook-371 | No matching run |
| 5 | gerrant-371 | At Gerrant with one surplus raw fish and Cooking 45 | Disable all meal sources through gerrant-377. | food-gerrant-371 | No matching run |
| 6 | guild | Fishing 68, surplus row only. Verify access, stock, 995 and price. | Disable through gerrant-371. Force a miss and verify recovery. | 373-guild | No matching run |

## ice-kit 2140

**Cooked chicken × 1** · One missing unit in a 7/8 kit. Protect 2149. Follow shared meal order.

Resolver — reuse [control/tasks/quest-meals.ts#ensureQuestMeals](../../../tasks/quest-meals.ts) → [control/tasks/food.ts#ensureFood](../../../tasks/food.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 2140-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 2140-bank | No matching run |
| 3 | cook-2138 | Raw 2138, a range and Cooking 1 | Disable all meal sources through cook-2132. | food-cook-2138 | [Historical pass · 400 ms · 52995730373073](evidence/ice-kit-ice8/001.json) |
| 4 | wydin-2138 | Port Sarim stock, coins and Cooking 1 | Disable all meal sources through wydin-2132. | food-wydin-2138 | No matching run |
| 5 | chicken | Trained profile at the chicken pen with Cooking 1 | Disable all meal sources through cow. | food-chicken | No matching run |
| 6 | spawn-2975-3381 | Plane 1, (2975, 3381), accessible unclaimed spawn and return. | Disable through chicken. Force a miss and verify recovery. | 2140-spawn-2975-3381 | No matching run |

## ice-kit 329

**Salmon × 1** · One missing unit in a 7/8 kit. Protect 2149. Follow shared meal order.

Resolver — reuse [control/tasks/quest-meals.ts#ensureQuestMeals](../../../tasks/quest-meals.ts) → [control/tasks/food.ts#ensureFood](../../../tasks/food.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 329-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 329-bank | No matching run |
| 3 | cook-331 | Raw 331, a range and Cooking 25 | Disable all meal sources through cook-2138. | food-cook-331 | No matching run |
| 4 | gerrant-331 | At Gerrant with one surplus raw fish and Cooking 25 | Disable all meal sources through gerrant-335. | food-gerrant-331 | No matching run |
| 5 | west-ardougne-329 | West access. Verify access, stock, 995 and price. | Disable all meal sources through west-ardougne-2142. | 329-west-ardougne | No matching run |

## ice-kit 333

**Trout × 1** · One missing unit in a 7/8 kit. Protect 2149. Follow shared meal order.

Resolver — reuse [control/tasks/quest-meals.ts#ensureQuestMeals](../../../tasks/quest-meals.ts) → [control/tasks/food.ts#ensureFood](../../../tasks/food.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 333-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 333-bank | No matching run |
| 3 | cook-335 | Raw 335, a range and Cooking 15 | Disable all meal sources through cook-331. | food-cook-335 | No matching run |
| 4 | gerrant-335 | At Gerrant with one surplus raw fish and Cooking 15 | Disable all meal sources through wydin-2138. | food-gerrant-335 | No matching run |

## ice-kit 385

**Shark × 1** · One missing unit in a 7/8 kit. Protect 2149. Follow shared meal order.

Resolver — reuse [control/tasks/quest-meals.ts#ensureQuestMeals](../../../tasks/quest-meals.ts) → [control/tasks/food.ts#ensureFood](../../../tasks/food.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 385-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 385-bank | No matching run |
| 3 | cook-383 | Raw 383, a range and Cooking 80 | Disable all meal sources through cook-377. | food-cook-383 | No matching run |

## ice-kit 1893

**2/3 cake × 1** · Count each edible slot once, including partial cake.

Resolver — reuse [control/tasks/quest-meals.ts#ensureQuestMeals](../../../tasks/quest-meals.ts) → [control/tasks/food.ts#ensureFood](../../../tasks/food.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1893-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1893-bank | No matching run |
| 3 | retained | After healing with 1891, retain remainder. | Disable through bank. Force a miss and verify recovery. | 1893-retained | No matching run |

## ice-kit 1895

**Slice of cake × 1** · Count each edible slot once, including partial cake.

Resolver — reuse [control/tasks/quest-meals.ts#ensureQuestMeals](../../../tasks/quest-meals.ts) → [control/tasks/food.ts#ensureFood](../../../tasks/food.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1895-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1895-bank | No matching run |
| 3 | spawn-2691-3203 | Plane 0, (2691, 3203), accessible unclaimed spawn and return. | Disable through bank. Force a miss and verify recovery. | 1895-spawn-2691-3203 | No matching run |
| 4 | spawn-2691-3218 | Plane 0, (2691, 3218), accessible unclaimed spawn and return. | Disable through spawn-2691-3203. Force a miss and verify recovery. | 1895-spawn-2691-3218 | No matching run |
| 5 | retained | After healing with 1893, retain remainder. | Disable through spawn-2691-3218. Force a miss and verify recovery. | 1895-retained | No matching run · Earlier probe · [Probe pass · 246947862317546](evidence/ice-kit-ice-t13a/001.json) |

## ice-kit 2132

**Raw beef × 1** · One per cook. Cooking 1. Recheck on burn.

Resolver — extend [control/tasks/food-cooking.ts](../../../tasks/food-cooking.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 2132-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 2132-bank | No matching run |
| 3 | wydin | Port Sarim. Verify access, stock, 995 and price. | Disable through bank. | 2132-wydin | [Historical pass · 400 ms · 251595254353902](evidence/ice-kit-ice8/001.json) |
| 4 | canifis | Morytania access. Verify access, stock, 995 and price. | Disable through wydin. | 2132-canifis | No matching run |
| 5 | drop-cow | Accessible cow, safe HP, own drop, spare slot. | Disable through canifis. | 2132-drop-cow | No matching run |
| 6 | drop-werewolf | Accessible werewolf, safe HP, own drop, spare slot. | Disable through drop-cow. | 2132-drop-werewolf | No matching run |

## ice-kit 2138

**Raw chicken × 1** · One per cook. Cooking 1. Recheck on burn.

Resolver — extend [control/tasks/food-cooking.ts](../../../tasks/food-cooking.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 2138-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 2138-bank | No matching run |
| 3 | wydin | Port Sarim. Verify access, stock, 995 and price. | Disable through bank. | 2138-wydin | No matching run |
| 4 | canifis | Morytania access. Verify access, stock, 995 and price. | Disable through wydin. | 2138-canifis | No matching run |
| 5 | drop-chicken | Accessible chicken, safe HP, own drop, spare slot. | Disable through canifis. | 2138-drop-chicken | No matching run |
| 6 | drop-imp | Accessible imp, safe HP, own drop, spare slot. | Disable through drop-chicken. | 2138-drop-imp | No matching run |
| 7 | drop-werewolf | Accessible werewolf, safe HP, own drop, spare slot. | Disable through drop-imp. | 2138-drop-werewolf | No matching run |

## ice-kit 2134

**Raw rat meat × 1** · One per cook. Cooking 1. Recheck on burn.

Resolver — extend [control/tasks/food-cooking.ts](../../../tasks/food-cooking.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 2134-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 2134-bank | No matching run |
| 3 | canifis | Morytania access. Verify access, stock, 995 and price. | Disable through bank. | 2134-canifis | No matching run |
| 4 | drop-giant-rat | Accessible giant rat, safe HP, own drop, spare slot. | Disable through canifis. | 2134-drop-giant-rat | No matching run |

## ice-kit 2136

**Raw bear meat × 1** · One per cook. Cooking 1. Recheck on burn.

Resolver — extend [control/tasks/food-cooking.ts](../../../tasks/food-cooking.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 2136-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 2136-bank | No matching run |
| 3 | canifis | Morytania access. Verify access, stock, 995 and price. | Disable through bank. | 2136-canifis | No matching run |
| 4 | drop-bear | Accessible bear, safe HP, own drop, spare slot. | Disable through canifis. | 2136-drop-bear | No matching run |
| 5 | drop-werewolf | Accessible werewolf, safe HP, own drop, spare slot. | Disable through drop-bear. | 2136-drop-werewolf | No matching run |

## ice-kit 331

**Raw salmon × 1** · One per cook at Cooking 25. Switch recipes if ineligible.

Resolver — extend [control/tasks/food-cooking.ts](../../../tasks/food-cooking.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 331-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 331-bank | No matching run |
| 3 | gerrant | Port Sarim, surplus only. Verify access, stock, 995 and price. | Disable through bank. | 331-gerrant | No matching run |
| 4 | canifis | Morytania access. Verify access, stock, 995 and price. | Disable through gerrant. | 331-canifis | No matching run |
| 5 | shilo | Village access, surplus only. Verify access, stock, 995 and price. | Disable through canifis. | 331-shilo | No matching run |
| 6 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through shilo. | 331-rellekka | No matching run |
| 7 | misc | Miscellania. Verify access, stock, 995 and price. | Disable through rellekka. | 331-misc | No matching run |
| 8 | etc | Etceteria. Verify access, stock, 995 and price. | Disable through misc. | 331-etc | No matching run |
| 9 | fish | Fishing 30, 309 + 314 per catch. Check actual catch. | Disable through etc. | 331-fish | No matching run |
| 10 | stall-viking | Fish stall, local access, Thieving 42, guard clear. Verify loot. | Disable through fish. | 331-stall-viking | No matching run |
| 11 | stall-misc | Fish stall, local access, Thieving 42, guard clear. Verify loot. | Disable through stall-viking. | 331-stall-misc | No matching run |
| 12 | stall-etc | Fish stall, local access, Thieving 42, guard clear. Verify loot. | Disable through stall-misc. | 331-stall-etc | No matching run |

## ice-kit 335

**Raw trout × 1** · One per cook at Cooking 15. Switch recipes if ineligible.

Resolver — extend [control/tasks/food-cooking.ts](../../../tasks/food-cooking.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 335-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 335-bank | No matching run |
| 3 | gerrant | Port Sarim, surplus only. Verify access, stock, 995 and price. | Disable through bank. | 335-gerrant | No matching run |
| 4 | canifis | Morytania access. Verify access, stock, 995 and price. | Disable through gerrant. | 335-canifis | No matching run |
| 5 | shilo | Village access, surplus only. Verify access, stock, 995 and price. | Disable through canifis. | 335-shilo | No matching run |
| 6 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through shilo. | 335-rellekka | No matching run |
| 7 | misc | Miscellania. Verify access, stock, 995 and price. | Disable through rellekka. | 335-misc | No matching run |
| 8 | etc | Etceteria. Verify access, stock, 995 and price. | Disable through misc. | 335-etc | No matching run |
| 9 | fish | Fishing 20, 309 + 314 per catch. Check actual catch. | Disable through etc. | 335-fish | No matching run |

## ice-kit 359

**Raw tuna × 1** · One per cook at Cooking 30. Switch recipes if ineligible.

Resolver — extend [control/tasks/food-cooking.ts](../../../tasks/food-cooking.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 359-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 359-bank | No matching run |
| 3 | gerrant | Port Sarim, surplus only. Verify access, stock, 995 and price. | Disable through bank. | 359-gerrant | No matching run |
| 4 | catherby | Surplus only. Verify access, stock, 995 and price. | Disable through gerrant. | 359-catherby | No matching run |
| 5 | guild | Fishing 68, surplus only. Verify access, stock, 995 and price. | Disable through catherby. | 359-guild | No matching run |
| 6 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through guild. | 359-rellekka | No matching run |
| 7 | misc | Miscellania. Verify access, stock, 995 and price. | Disable through rellekka. | 359-misc | No matching run |
| 8 | etc | Etceteria. Verify access, stock, 995 and price. | Disable through misc. | 359-etc | No matching run |
| 9 | fish | Fishing 35, 311. Check actual catch. | Disable through etc. | 359-fish | [Historical pass · 400 ms · 122179677384466](evidence/ice-kit-ice8/001.json) |
| 10 | stall-viking | Fish stall, local access, Thieving 42, guard clear. Verify loot. | Disable through fish. | 359-stall-viking | No matching run |
| 11 | stall-misc | Fish stall, local access, Thieving 42, guard clear. Verify loot. | Disable through stall-viking. | 359-stall-misc | No matching run |
| 12 | stall-etc | Fish stall, local access, Thieving 42, guard clear. Verify loot. | Disable through stall-misc. | 359-stall-etc | No matching run |

## ice-kit 371

**Raw swordfish × 1** · One per cook at Cooking 45. Switch recipes if ineligible.

Resolver — extend [control/tasks/food-cooking.ts](../../../tasks/food-cooking.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 371-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 371-bank | No matching run |
| 3 | gerrant | Port Sarim, surplus only. Verify access, stock, 995 and price. | Disable through bank. | 371-gerrant | No matching run |
| 4 | catherby | Surplus only. Verify access, stock, 995 and price. | Disable through gerrant. | 371-catherby | No matching run |
| 5 | guild | Fishing 68, surplus only. Verify access, stock, 995 and price. | Disable through catherby. | 371-guild | No matching run |
| 6 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through guild. | 371-rellekka | No matching run |
| 7 | misc | Miscellania. Verify access, stock, 995 and price. | Disable through rellekka. | 371-misc | No matching run |
| 8 | etc | Etceteria. Verify access, stock, 995 and price. | Disable through misc. | 371-etc | No matching run |
| 9 | fish | Fishing 50, 311. Check actual catch. | Disable through etc. | 371-fish | No matching run |

## ice-kit 377

**Raw lobster × 1** · One per cook at Cooking 40. Switch recipes if ineligible.

Resolver — extend [control/tasks/food-cooking.ts](../../../tasks/food-cooking.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 377-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 377-bank | No matching run |
| 3 | gerrant | Port Sarim, surplus only. Verify access, stock, 995 and price. | Disable through bank. | 377-gerrant | No matching run |
| 4 | catherby | Surplus only. Verify access, stock, 995 and price. | Disable through gerrant. | 377-catherby | No matching run |
| 5 | guild | Fishing 68, surplus only. Verify access, stock, 995 and price. | Disable through catherby. | 377-guild | No matching run |
| 6 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through guild. | 377-rellekka | No matching run |
| 7 | misc | Miscellania. Verify access, stock, 995 and price. | Disable through rellekka. | 377-misc | No matching run |
| 8 | etc | Etceteria. Verify access, stock, 995 and price. | Disable through misc. | 377-etc | No matching run |
| 9 | fish | Fishing 40, 301. Check actual catch. | Disable through etc. | 377-fish | No matching run · Earlier probe · [Probe pass · 190037195887224](evidence/ice-kit-ice-t13b/001.json) |
| 10 | stall-viking | Fish stall, local access, Thieving 42, guard clear. Verify loot. | Disable through fish. | 377-stall-viking | [Earlier replay](evidence/ice-kit-viking7.json) · [Interrupted diagnostic](stage-reports/ice-kit.md#interrupted-stall-diagnostic) · [Historical pass · 400 ms · 151054111998579](evidence/ice-kit-viking8.json) |
| 11 | stall-misc | Fish stall, local access, Thieving 42, guard clear. Verify loot. | Disable through stall-viking. | 377-stall-misc | No matching run |
| 12 | stall-etc | Fish stall, local access, Thieving 42, guard clear. Verify loot. | Disable through stall-misc. | 377-stall-etc | No matching run |

## ice-kit 383

**Raw shark × 1** · One per cook at Cooking 80. Switch recipes if ineligible.

Resolver — extend [control/tasks/food-cooking.ts](../../../tasks/food-cooking.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 383-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 383-bank | No matching run |
| 3 | canifis | Morytania access. Verify access, stock, 995 and price. | Disable through bank. | 383-canifis | No matching run |
| 4 | catherby | Surplus only. Verify access, stock, 995 and price. | Disable through canifis. | 383-catherby | No matching run |
| 5 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through catherby. | 383-rellekka | No matching run |
| 6 | misc | Miscellania. Verify access, stock, 995 and price. | Disable through rellekka. | 383-misc | No matching run |
| 7 | etc | Etceteria. Verify access, stock, 995 and price. | Disable through misc. | 383-etc | No matching run |
| 8 | fish | Fishing 76, 311. Check actual catch. | Disable through etc. | 383-fish | No matching run |
| 9 | castle | East Ardougne castle chest, Thieving 72. Check landing and return. | Disable through fish. | 383-castle | No matching run |

## ice-kit 309

**Fly fishing rod × 1** · One reusable tool for the meal branch.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 309-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 309-bank | No matching run |
| 3 | gerrant | Port Sarim. Verify access, stock, 995 and price. | Disable through bank. | 309-gerrant | No matching run |
| 4 | shilo | Village access. Verify access, stock, 995 and price. | Disable through gerrant. | 309-shilo | No matching run |
| 5 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through shilo. | 309-rellekka | No matching run |
| 6 | misc | Miscellania. Verify access, stock, 995 and price. | Disable through rellekka. | 309-misc | No matching run |
| 7 | etc | Etceteria. Verify access, stock, 995 and price. | Disable through misc. | 309-etc | No matching run |

## ice-kit 314

**Feather × 1** · Ordinary 314 per catch. Never substitute firebird 1583.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 314-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 314-bank | No matching run |
| 3 | gerrant | Port Sarim. Verify access, stock, 995 and price. | Disable through bank. | 314-gerrant | No matching run |
| 4 | shilo | Village access. Verify access, stock, 995 and price. | Disable through gerrant. | 314-shilo | No matching run |
| 5 | shantay | Verify access, stock, 995 and price. | Disable through shilo. | 314-shantay | No matching run |
| 6 | guild | Fishing 68. Verify access, stock, 995 and price. | Disable through shantay. | 314-guild | No matching run |
| 7 | drop-chicken | Accessible chicken, safe HP, own drop, spare slot. | Disable through guild. | 314-drop-chicken | No matching run |
| 8 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through drop-chicken. | 314-rellekka | No matching run |
| 9 | misc | Miscellania. Verify access, stock, 995 and price. | Disable through rellekka. | 314-misc | No matching run |
| 10 | etc | Etceteria. Verify access, stock, 995 and price. | Disable through misc. | 314-etc | No matching run |

## ice-kit 311

**Harpoon × 1** · One reusable tool for the meal branch.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 311-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 311-bank | No matching run |
| 3 | gerrant | Port Sarim. Verify access, stock, 995 and price. | Disable through bank. | 311-gerrant | No matching run |
| 4 | catherby | Verify access, stock, 995 and price. | Disable through gerrant. | 311-catherby | No matching run |
| 5 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through catherby. | 311-rellekka | No matching run |
| 6 | misc | Miscellania. Verify access, stock, 995 and price. | Disable through rellekka. | 311-misc | No matching run |
| 7 | etc | Etceteria. Verify access, stock, 995 and price. | Disable through misc. | 311-etc | No matching run |
| 8 | spawn-2605-3396 | Plane 0, (2605, 3396), accessible unclaimed spawn and return. | Disable through etc. | 311-spawn-2605-3396 | No matching run |

## ice-kit 301

**Lobster pot × 1** · One reusable tool for the meal branch.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 301-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 301-bank | No matching run |
| 3 | gerrant | Port Sarim. Verify access, stock, 995 and price. | Disable through bank. | 301-gerrant | No matching run |
| 4 | catherby | Verify access, stock, 995 and price. | Disable through gerrant. | 301-catherby | No matching run |
| 5 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through catherby. | 301-rellekka | No matching run |
| 6 | misc | Miscellania. Verify access, stock, 995 and price. | Disable through rellekka. | 301-misc | No matching run |
| 7 | etc | Etceteria. Verify access, stock, 995 and price. | Disable through misc. | 301-etc | No matching run |
| 8 | spawn-2608-3397 | Plane 0, (2608, 3397), accessible unclaimed spawn and return. | Disable through etc. | 301-spawn-2608-3397 | No matching run |

## ice-kit 1889

**Uncooked cake × 1** · Cooking 40. Range, one extra slot for returned tin.

Resolver — reuse/extend [control/tasks/food-cake.ts](../../../tasks/food-cake.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1889-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1889-bank | No matching run |
| 3 | mix | One each 1887, 1944, 1927, 1933. Confirm 1889. | Disable through bank. | 1889-mix | No matching run |

## ice-kit 1887

**Cake tin × 1** · Reuse after baking, including burn.

Resolver — reuse/extend [control/tasks/food-cake.ts](../../../tasks/food-cake.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1887-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1887-bank | No matching run |
| 3 | arhein | Verify access, stock, 995 and price. | Disable through bank. | 1887-arhein | No matching run |
| 4 | frenita | Verify access, stock, 995 and price. | Disable through arhein. | 1887-frenita | No matching run |
| 5 | guild | Wear 1949 at Chefs’ Guild. Plane 1, (3141,3452), verify return. | Disable through frenita. | 1887-guild | No matching run |

## ice-kit 1949

**Chef’s hat × 1** · Worn for guild tin route only.

Resolver — reuse/extend [control/tasks/food-cake.ts](../../../tasks/food-cake.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1949-held | [Probe fail · 80793478349193](evidence/ice-kit-ice-t14c/001.json) · [Replay failed on slot](evidence/ice-kit-ice-t16a/001.json) · [Replay pass · 80793478349193](evidence/ice-kit-ice-t22a/001.json) · [Historical pass · 400 ms · 80793478349193](evidence/ice-kit-guild4.json) |
| 2 | worn | Chef’s hat already worn. | No carried or banked hat. | 1949-worn | No matching run |
| 3 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1949-bank | No matching run |
| 4 | varrock | Fancy clothes store, surplus only. Verify access, stock, 995 and price. | Disable through bank. | 1949-varrock | No matching run |
| 5 | drop-goblin | Accessible goblin, safe HP, own drop, spare slot. | Disable through varrock. | 1949-drop-goblin | No matching run |
| 6 | drop-imp | Accessible imp, safe HP, own drop, spare slot. | Disable through drop-goblin. | 1949-drop-imp | No matching run |
| 7 | drop-pirate | Accessible pirate, safe HP, own drop, spare slot. | Disable through drop-imp. | 1949-drop-pirate | No matching run |

## ice-kit 1944

**Egg × 1** · One per mix.

Resolver — reuse/extend [control/tasks/food-cake.ts](../../../tasks/food-cake.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1944-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1944-bank | No matching run |
| 3 | spawn-3226-3301 | Plane 0, (3226, 3301), accessible unclaimed spawn and return. | Disable through bank. | 1944-spawn-3226-3301 | No matching run |
| 4 | spawn-3229-3299 | Plane 0, (3229, 3299), accessible unclaimed spawn and return. | Disable through spawn-3226-3301. | 1944-spawn-3229-3299 | No matching run |
| 5 | spawn-2851-3372 | Plane 0, (2851, 3372), accessible unclaimed spawn and return. | Disable through spawn-3229-3299. | 1944-spawn-2851-3372 | [Probe fail · 62260052496281](evidence/ice-kit-ice-t14b/001.json) · [Replay pass · 62260052496281](evidence/ice-kit-ice-t19b/001.json) · [Historical pass · 400 ms · 62260052496281](evidence/ice-kit-egg4.json) |
| 6 | spawn-2852-3369 | Plane 0, (2852, 3369), accessible unclaimed spawn and return. | Disable through spawn-2851-3372. | 1944-spawn-2852-3369 | No matching run |
| 7 | spawn-2853-3370 | Plane 0, (2853, 3370), accessible unclaimed spawn and return. | Disable through spawn-2852-3369. | 1944-spawn-2853-3370 | No matching run |
| 8 | spawn-3016-3295 | Plane 0, (3016, 3295), accessible unclaimed spawn and return. | Disable through spawn-2853-3370. | 1944-spawn-3016-3295 | No matching run |
| 9 | spawn-3017-3295 | Plane 0, (3017, 3295), accessible unclaimed spawn and return. | Disable through spawn-3016-3295. | 1944-spawn-3017-3295 | No matching run |
| 10 | spawn-3221-9596 | Plane 0, (3221, 9596), accessible unclaimed spawn and return. | Disable through spawn-3017-3295. | 1944-spawn-3221-9596 | No matching run |
| 11 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through spawn-3221-9596. | 1944-rellekka | No matching run |
| 12 | drop-imp | Accessible imp, safe HP, own drop, spare slot. | Disable through rellekka. | 1944-drop-imp | No matching run |

## ice-kit 1927

**Bucket of milk × 1** · One per mix.

Resolver — reuse/extend [control/tasks/food-cake.ts](../../../tasks/food-cake.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1927-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1927-bank | No matching run |
| 3 | milk | Use spare 1925 on Cow. Observe 1927. | Disable through bank. | 1927-milk | No matching run |
| 4 | heck | Verify access, stock, 995 and price. | Disable through milk. | 1927-heck | No matching run |
| 5 | hudo | Verify access, stock, 995 and price. | Disable through heck. | 1927-hudo | No matching run |
| 6 | spawn-2685-3683 | Plane 0, (2685, 3683), accessible unclaimed spawn and return. | Disable through hudo. | 1927-spawn-2685-3683 | No matching run |

## ice-kit 1933

**Pot of flour × 1** · One per mix. Reuse control/tasks/quests/flour.ts.

Resolver — reuse/extend [control/tasks/food-cake.ts](../../../tasks/food-cake.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1933-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1933-bank | [Historical pass · 400 ms · 42001457323391](evidence/ice-kit-ice8/001-2.json) |
| 3 | khazard | Verify access, stock, 995 and price. | Disable through bank. | 1933-khazard | No matching run |
| 4 | frenita | Verify access, stock, 995 and price. | Disable through khazard. | 1933-frenita | No matching run |
| 5 | wydin | Verify access, stock, 995 and price. | Disable through frenita. | 1933-wydin | No matching run |
| 6 | hudo | Verify access, stock, 995 and price. | Disable through wydin. | 1933-hudo | No matching run |
| 7 | razmire | Mort’ton trade access. Verify access, stock, 995 and price. | Disable through hudo. | 1933-razmire | No matching run |
| 8 | bin | Lumbridge mill, 1931 and flour in bin. | Disable through razmire. | 1933-bin | No matching run |
| 9 | mill | 1931 + 1947. Operate hopper, descend, empty bin. | Disable through bin. | 1933-mill | No matching run |
| 10 | drop-imp | Accessible imp, safe HP, own drop, spare slot. | Disable through mill. | 1933-drop-imp | No matching run |
| 11 | drop-white-knight | Accessible white knight, safe HP, own drop, spare slot. | Disable through drop-imp. | 1933-drop-white-knight | No matching run |
| 12 | drop-black-knight | Accessible black knight, safe HP, own drop, spare slot. | Disable through drop-white-knight. | 1933-drop-black-knight | No matching run |
| 13 | drop-tribesman | Accessible tribesman, safe HP, own drop, spare slot. | Disable through drop-black-knight. | 1933-drop-tribesman | No matching run |

## ice-kit 1947

**Grain × 1** · One per hopper load.

Resolver — reuse/extend [control/tasks/food-cake.ts](../../../tasks/food-cake.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1947-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1947-bank | No matching run |
| 3 | pick | Pick Wheat near Lumbridge mill at (3158,3300). | Disable through bank. | 1947-pick | No matching run |

## ice-kit 1925

**Bucket × 1** · Use one spare empty container. Return to recipe.

Resolver — reuse/extend [control/tasks/merlin-tools.ts](../../../tasks/merlin-tools.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | meal-eel-1925-held | No matching run |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | meal-eel-1925-bank | No matching run |
| 3 | spawn-m36-153-0-5-9 | Reachable 2309,9801 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m36-153-0-5-9 | No matching run |
| 4 | spawn-m37-48-0-3-55 | Reachable 2371,3127 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m37-48-0-3-55 | No matching run |
| 5 | spawn-m37-48-0-3-56 | Reachable 2371,3128 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m37-48-0-3-56 | No matching run |
| 6 | spawn-m37-48-0-60-7 | Reachable 2428,3079 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m37-48-0-60-7 | No matching run |
| 7 | spawn-m37-48-0-60-8 | Reachable 2428,3080 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m37-48-0-60-8 | No matching run |
| 8 | spawn-m40-50-0-56-55 | Reachable 2616,3255 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m40-50-0-56-55 | No matching run |
| 9 | spawn-m41-154-0-9-52 | Reachable 2633,9908 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m41-154-0-9-52 | No matching run |
| 10 | spawn-m43-53-0-14-49 | Reachable 2766,3441 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m43-53-0-14-49 | No matching run |
| 11 | spawn-m44-56-0-42-2 | Reachable 2858,3586 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m44-56-0-42-2 | No matching run |
| 12 | spawn-m44-56-0-48-1 | Reachable 2864,3585 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m44-56-0-48-1 | No matching run |
| 13 | spawn-m46-54-0-14-54 | Reachable 2958,3510 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m46-54-0-14-54 | No matching run |
| 14 | spawn-m47-51-0-12-27 | Reachable 3020,3291 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m47-51-0-12-27 | No matching run |
| 15 | spawn-m47-51-0-18-25 | Reachable 3026,3289 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m47-51-0-18-25 | No matching run |
| 16 | spawn-m48-52-0-49-31 | Reachable 3121,3359 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m48-52-0-49-31 | No matching run |
| 17 | spawn-m49-149-0-29-45 | Reachable 3165,9581 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m49-149-0-29-45 | No matching run |
| 18 | spawn-m50-150-0-16-25 | Reachable 3216,9625 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m50-150-0-16-25 | No matching run |
| 19 | spawn-m50-51-0-25-30 | Reachable 3225,3294 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m50-51-0-25-30 | No matching run |
| 20 | spawn-m50-54-1-21-41 | Reachable 3221,3497 p1, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m50-54-1-21-41 | No matching run |
| 21 | spawn-m50-54-1-22-35 | Reachable 3222,3491 p1, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m50-54-1-22-35 | No matching run |
| 22 | spawn-m51-49-0-43-59 | Reachable 3307,3195 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m51-49-0-43-59 | No matching run |
| 23 | spawn-m52-152-0-27-32 | Reachable 3355,9760 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m52-152-0-27-32 | No matching run |
| 24 | spawn-m52-152-0-28-27 | Reachable 3356,9755 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m52-152-0-28-27 | No matching run |
| 25 | spawn-m52-152-0-30-29 | Reachable 3358,9757 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m52-152-0-30-29 | No matching run |
| 26 | spawn-m52-153-0-27-32 | Reachable 3355,9824 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m52-153-0-27-32 | No matching run |
| 27 | spawn-m52-153-0-28-27 | Reachable 3356,9819 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m52-153-0-28-27 | No matching run |
| 28 | spawn-m52-153-0-30-29 | Reachable 3358,9821 p0, observed ground stock | No earlier source available. Force one miss, then release. | meal-eel-1925-spawn-m52-153-0-30-29 | No matching run |
| 29 | shop-arheinstore | arheinstore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-arheinstore | No matching run |
| 30 | shop-death-generalshop | death_generalshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-death-generalshop | No matching run |
| 31 | shop-generaldwarf | generaldwarf access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-generaldwarf | No matching run |
| 32 | shop-generalshop1 | generalshop1 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-generalshop1 | No matching run |
| 33 | shop-generalshop2 | generalshop2 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-generalshop2 | [Historical pass · 400 ms · 65960257047478](evidence/ice-kit-ice8/001.json) |
| 34 | shop-generalshop3 | generalshop3 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-generalshop3 | [Historical pass · 400 ms · 269799809800611](evidence/ice-kit-ice8/001.json) |
| 35 | shop-generalshop4 | generalshop4 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-generalshop4 | No matching run |
| 36 | shop-generalshop5 | generalshop5 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-generalshop5 | No matching run |
| 37 | shop-generalshop6 | generalshop6 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-generalshop6 | No matching run |
| 38 | shop-generalshop7 | generalshop7 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-generalshop7 | No matching run |
| 39 | shop-generalshop8 | generalshop8 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-generalshop8 | No matching run |
| 40 | shop-generalshopogre | generalshopogre access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-generalshopogre | No matching run |
| 41 | shop-gnomeshop | gnomeshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-gnomeshop | No matching run |
| 42 | shop-khazardshop | khazardshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-khazardshop | No matching run |
| 43 | shop-lighthouseshop | lighthouseshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-lighthouseshop | No matching run |
| 44 | shop-mm-general-shop | mm_general_shop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-mm-general-shop | No matching run |
| 45 | shop-razmiregeneralstore | razmiregeneralstore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-razmiregeneralstore | No matching run |
| 46 | shop-upassgeneralshop | upassgeneralshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-upassgeneralshop | No matching run |
| 47 | shop-viking-general-store | viking_general_store access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-viking-general-store | No matching run |
| 48 | shop-werewolfgeneralstore | werewolfgeneralstore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | meal-eel-1925-shop-werewolfgeneralstore | No matching run |
| 49 | drop-canafis-citizen | canafis_citizen loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | meal-eel-1925-drop-canafis-citizen | No matching run |
| 50 | drop-imp | imp loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | meal-eel-1925-drop-imp | No matching run |
| 51 | drop-viking-citizen | viking_citizen loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | meal-eel-1925-drop-viking-citizen | No matching run |
| 52 | empty | Empty an expendable filled bucket | No earlier source available. Verify transfer and replacement. | meal-eel-1925-empty | No matching run |

## ice-kit 1931

**Pot × 1** · Use one spare empty container. Return to recipe.

Resolver — reuse/extend [control/tasks/food-cake.ts](../../../tasks/food-cake.ts)

Verify — Recount after use or loss. Verify eight mixed meals, then the ice route.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1931-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1931-bank | No matching run |
| 3 | spawn-3210-3212 | Plane 0, (3210, 3212), accessible unclaimed spawn and return. | Disable through bank. | 1931-spawn-3210-3212 | No matching run |
| 4 | spawn-3148-3211 | Plane 0, (3148, 3211), accessible unclaimed spawn and return. | Disable through spawn-3210-3212. | 1931-spawn-3148-3211 | No matching run |
| 5 | spawn-3232-3399 | Plane 0, (3232, 3399), accessible unclaimed spawn and return. | Disable through spawn-3148-3211. | 1931-spawn-3232-3399 | No matching run |
| 6 | spawn-3074-3431 | Plane 0, (3074, 3431), accessible unclaimed spawn and return. | Disable through spawn-3232-3399. | 1931-spawn-3074-3431 | No matching run |
| 7 | spawn-3144-3449 | Plane 2, (3144, 3449), accessible unclaimed spawn and return. | Disable through spawn-3074-3431. | 1931-spawn-3144-3449 | No matching run |
| 8 | spawn-2199-3257 | Plane 0, (2199, 3257), accessible unclaimed spawn and return. | Disable through spawn-3144-3449. | 1931-spawn-2199-3257 | No matching run |
| 9 | khazard | Verify access, stock, 995 and price. | Disable through spawn-2199-3257. | 1931-khazard | No matching run |
| 10 | arhein | Verify access, stock, 995 and price. | Disable through khazard. | 1931-arhein | No matching run |
| 11 | lumbridge | Verify access, stock, 995 and price. | Disable through arhein. | 1931-lumbridge | No matching run |
| 12 | falador | Verify access, stock, 995 and price. | Disable through lumbridge. | 1931-falador | No matching run |
| 13 | varrock | Verify access, stock, 995 and price. | Disable through falador. | 1931-varrock | No matching run |
| 14 | edgeville | Verify access, stock, 995 and price. | Disable through varrock. | 1931-edgeville | No matching run |
| 15 | rimmington | Verify access, stock, 995 and price. | Disable through edgeville. | 1931-rimmington | No matching run |
| 16 | burthorpe | Verify access, stock, 995 and price. | Disable through rimmington. | 1931-burthorpe | No matching run |
| 17 | alkharid | Verify access, stock, 995 and price. | Disable through burthorpe. | 1931-alkharid | No matching run |
| 18 | dwarven-mine | Verify access, stock, 995 and price. | Disable through alkharid. | 1931-dwarven-mine | No matching run |
| 19 | karamja | Verify access, stock, 995 and price. | Disable through dwarven-mine. | 1931-karamja | [Probe fail · 94243606100098](evidence/ice-kit-ice-t14d/001.json) · [Interrupted replay](evidence/ice-kit-interrupted-replays.json) · [Replay pass · 94243606100098](evidence/ice-kit-ice-t19a/001.json) · [Historical pass · 400 ms · 94243606100098](evidence/ice-kit-pot4.json) |
| 20 | gnome | Verify access, stock, 995 and price. | Disable through karamja. | 1931-gnome | No matching run |
| 21 | rellekka | Fremennik trade access. Verify access, stock, 995 and price. | Disable through gnome. | 1931-rellekka | No matching run |
| 22 | canifis | Morytania access. Verify access, stock, 995 and price. | Disable through rellekka. | 1931-canifis | No matching run |
| 23 | west-ardougne | West access. Verify access, stock, 995 and price. | Disable through canifis. | 1931-west-ardougne | No matching run |
| 24 | razmire | Mort’ton trade access. Verify access, stock, 995 and price. | Disable through west-ardougne. | 1931-razmire | No matching run |
| 25 | gutanoth | Local access. Verify access, stock, 995 and price. | Disable through razmire. | 1931-gutanoth | No matching run |
| 26 | frenita | Verify access, stock, 995 and price. | Disable through gutanoth. | 1931-frenita | No matching run |
| 27 | jiminua | Verify access, stock, 995 and price. | Disable through frenita. | 1931-jiminua | No matching run |
| 28 | shilo | Village access. Verify access, stock, 995 and price. | Disable through jiminua. | 1931-shilo | No matching run |
| 29 | lighthouse | With shop access. Verify access, stock, 995 and price. | Disable through shilo. | 1931-lighthouse | No matching run |
| 30 | regicide-general-1 | With trade access. Verify access, stock, 995 and price. | Disable through lighthouse. | 1931-regicide-general-1 | No matching run |
| 31 | regicide-general-2 | With trade access. Verify access, stock, 995 and price. | Disable through regicide-general-1. | 1931-regicide-general-2 | No matching run |
| 32 | drop-imp | Accessible imp, safe HP, own drop, spare slot. | Disable through regicide-general-2. | 1931-drop-imp | No matching run |

## ice-kit 995

**Coins × 12** · Conditional minimum. Recompute total at live prices, protect fare.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Fund Bob reserve, verify the pick and approach.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | [Probe fail · 226595249551973](evidence/ice-kit-ice-t9a/001.json) · [Import failure](evidence/ice-kit-ice-t10a/001.json) · [Replay passed](evidence/ice-kit-ice-t11a/001.json) · [Replay pass · 226595249551973](evidence/ice-kit-ice-t21a/001.json) · [Historical pass · 400 ms · 226595249551973](evidence/ice-kit-purse4.json) |
| 2 | bank | Cash in bank | Empty pack | i995-bank | [Probe fail · 212896606458741](evidence/ice-kit-ice-t9b/001.json) · [Import failure](evidence/ice-kit-ice-t10b/001.json) · [Replay passed](evidence/ice-kit-ice-t11b/001.json) · [Replay pass · 212896606458741](evidence/ice-kit-ice-t21b/001.json) · [Historical pass · 400 ms · 212896606458741](evidence/ice-kit-bank4.json) |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | [Probe fail · 256969555223934](evidence/ice-kit-ice-t9c/001.json) · [Import failure](evidence/ice-kit-ice-t10c/001.json) · [Replay passed](evidence/ice-kit-ice-t11c/001.json) · [Replay pass · 256969555223934](evidence/ice-kit-ice-t21c/001.json) · [Historical pass · 400 ms · 256969555223934](evidence/ice-kit-citizen4.json) |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | No matching run |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | No matching run |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | [Probe fail · 20453459376711](evidence/ice-kit-ice-t18b/001.json) · [Historical pass · 400 ms · 20453459376711](evidence/ice-kit-rogue4.json) |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | No matching run |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | No matching run |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | No matching run |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | No matching run |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | No matching run |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | No matching run |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | No matching run |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | No matching run |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | No matching run |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | No matching run |

## ice-kit 1583

**Fire feather × 1** · Pre-owned items only. The ice-kit cohort separately probes acquisition and replacement.

Resolver — [control/tasks/quests/heroes-quest/ice-kit.ts#prepareHeroesIceKit](../../../tasks/quests/heroes-quest/ice-kit.ts)

Verify — Confirm J1, 55 points and route to eel-kit

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | One Fire feather in pack. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | feather-carried | No matching run |
| 2 | bank | One Fire feather in bank. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | feather-banked | No matching run |

## ice-gloves 1580

[Clean replay](stage-reports/ice-gloves.md) confirmed one credited drop and the west return. Both contested and replacement fixtures below remain pending.

**Ice gloves × 1** · No gloves or feather in inventory, equipment or bank. Pair each pickup to its own credited Queen.

Resolver — [control/tasks/quests/heroes-quest-gloves.ts#continueHeroesIceGloves](../../../tasks/quests/heroes-quest-gloves.ts)

Verify — Retain one pair through all five return ladders, west crossing, journal read and reload at J1.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | queen | Defeat 795 with a free slot and no gloves available. | A second client defeats the first Queen and claims its private drop. Wait for the Queen to respawn and win the next pair. | i1580-queen | No matching run |
| 2 | queen-again | Collect the first pair from 795 and start the return route. | Drop that pair at the first return ladder. No stored pair. Defeat 795 again and take the new drop. | i1580-queen-again | No matching run |

## ice-lair--ice-gloves 1580

**Ice gloves × 1** · No gloves or feather in inventory, equipment or bank. Pair each pickup to its own credited Queen.

Resolver — [control/tasks/quests/heroes-quest-gloves.ts#continueHeroesIceGloves](../../../tasks/quests/heroes-quest-gloves.ts)

Verify — Retain one pair through all five return ladders, west crossing, journal read and reload at J1.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | queen | Defeat 795 with a free slot and no gloves available. | A second client defeats the first Queen and claims its private drop. Wait for the Queen to respawn and win the next pair. | i1580-queen | No matching run |
| 2 | queen-again | Collect the first pair from 795 and start the return route. | Drop that pair at the first return ladder. No stored pair. Defeat 795 again and take the new drop. | i1580-queen-again | No matching run |

## entrana 1580

**Ice gloves × 1** · One pair required. Recover a lost pair through the Ice Queen when the bank has none.

Resolver — [control/tasks/quests/heroes-quest/entrana-kit.ts#prepareEntranaKit](../../../tasks/quests/heroes-quest/entrana-kit.ts)

Verify — Wear 1580 in slot 9 ashore on Entrana with one free slot for 1583 and reload at J1.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | worn | Wear one pair in slot 9. | No spare gloves in the pack or bank. | i1580-worn | No matching run |
| 2 | pack | Carry one pair. | Empty hands and no banked pair. Equip the carried gloves. | i1580-pack | No matching run |
| 3 | bank | Store one pair in the bank. | No worn or carried pair. Withdraw and equip one. | i1580-bank | No matching run |
| 4 | queen-again | Lose the equipped pair during the monk conversation and respawn at J1. | No banked gloves or combat kit. Rebuild, defeat the Queen and verify a fresh pair. | entrana-death-total-empty | No matching run |

## ice-gloves--entrana 1580

**Ice gloves × 1** · One pair required. Recover a lost pair through the Ice Queen when the bank has none.

Resolver — [control/tasks/quests/heroes-quest-gloves.ts#continueHeroesIceGloves](../../../tasks/quests/heroes-quest-gloves.ts)

Verify — Wear 1580 in slot 9 ashore on Entrana with one free slot for 1583 and reload at J1.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | queen | Enter the Queen cavern with a pickaxe, eight meals and no gloves or feather. | No banked pair. Carry the credited Queen drop across the slide and through the monk search. | i1580-queen | No matching run |

## ice-kit--entrana 1580

**Ice gloves × 1** · One pair required. Recover a lost pair through the Ice Queen when the bank has none.

Resolver — [control/tasks/quests/heroes-quest/ice-kit.ts#prepareHeroesIceKit](../../../tasks/quests/heroes-quest/ice-kit.ts)

Verify — Wear 1580 in slot 9 ashore on Entrana with one free slot for 1583 and reload at J1.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | worn | Wear one pair in slot 9. | No spare gloves in the pack or bank. | i1580-worn | No matching run |
| 2 | pack | Carry one pair. | Empty hands and no banked pair. Equip the carried gloves. | i1580-pack | No matching run |
| 3 | bank | Store one pair in the bank. | No worn or carried pair. Withdraw and equip one. | i1580-bank | No matching run |

## fire-feather 1583

**Fire feather × 1** · J1 only. Reserve the feather for Achietties. Require 1580 worn for every pickup.

Resolver — [control/tasks/quests/heroes-quest/fire-feather.ts#continueHeroesFireFeather](../../../tasks/quests/heroes-quest/fire-feather.ts)

Verify — Confirm one feather, the journal possession line and J1 after reload.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | fire-bird | Wear 1580, obtain credit for NPC 139 and collect one fire feather. | No stored feather. Wait for the missing fire bird to respawn. | i1583-fire-bird | [Passed · 264687646743297](evidence/fire-feather-fresh-219570054184939.json#L13630) |
| 2 | replace-feather | Collect one credited drop with gloves equipped. | Lose that feather and let the first replacement drop expire. Verify the next pickup. | i1583-replace-feather | [Passed · 163233893973802](evidence/fire-feather-fresh-219570054184939.json#L8459) |

## sarim-return 1583

**Fire feather × 1** · J1 only. Reserve the feather for Achietties. Require 1580 worn for every pickup.

Resolver — [control/tasks/quests/heroes-quest/sarim-return.ts#continueHeroesSarimReturn](../../../tasks/quests/heroes-quest/sarim-return.ts)

Verify — Retain 1583 at Port Sarim and verify J1 after reload.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Carry one fire feather on Entrana. | No spare in the bank. Keep the original feather through both crossings. | i1583-held | No matching run |
| 2 | bank | One banked fire feather after a death at the return monk. | Lose the carried feather. Withdraw one replacement and reach Port Sarim on the mainland. | return-death-partial-bank | No matching run |
| 3 | fire-bird | Wear 1580 on Entrana with a free slot after losing the feather. | Lose the feather before talking to monk 658. No banked spare. Fight the bird again. | i1583-return-loss | [Historical pass · 400 ms · 141009404381965](evidence/sarim-return-loss3.json) |

## entrana--fire-feather 1583

**Fire feather × 1** · J1 only. Reserve the feather for Achietties. Require 1580 worn for every pickup.

Resolver — [control/tasks/quests/heroes-quest/fire-feather.ts#continueHeroesFireFeather](../../../tasks/quests/heroes-quest/fire-feather.ts)

Verify — Confirm one feather, the journal possession line and J1 after reload.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | fire-bird | Wear 1580, obtain credit for NPC 139 and collect one fire feather. | No stored feather. Wait for the missing fire bird to respawn. | i1583-fire-bird | No matching run |
| 2 | replace-feather | Collect one credited drop with gloves equipped. | Lose that feather and let the first replacement drop expire. Verify the next pickup. | i1583-replace-feather | No matching run |

## fire-feather--sarim-return 1583

**Fire feather × 1** · J1 only. Reserve the feather for Achietties. Require 1580 worn for every pickup.

Resolver — [control/tasks/quests/heroes-quest/fire-feather.ts#continueHeroesFireFeather](../../../tasks/quests/heroes-quest/fire-feather.ts)

Verify — Retain 1583 at Port Sarim and verify J1 after reload.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | fire-bird | Wear 1580, obtain credit for NPC 139 and collect one fire feather. | No stored feather. Wait for the missing fire bird to respawn. | i1583-fire-bird | No matching run |
| 2 | replace-feather | Collect one credited drop with gloves equipped. | Lose that feather and let the first replacement drop expire. Verify the next pickup. | i1583-replace-feather | No matching run |

## eel-kit 1581

**Blamish snail slime × 1** · Members, active quest, free slot. Gerrant checks inventory, bank and worn for 1581, 1582, 1585.

Resolver — new [control/tasks/quests/heroes-quest.ts](../../../tasks/quests/heroes-quest.ts)

Verify — Confirm 1581, then combine with 97.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1581-held | No matching run |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1581-bank | No matching run |
| 3 | gerrant | Ask about lava eels, no conflicting clue or existing kit | No earlier source available. Verify transfer and replacement. | eel-1581-gerrant | No matching run |
| 4 | gerrant-reissue | Lose kit, reopen same dialogue after freeing space | No earlier source available. Lose stock and force reissue. | eel-1581-gerrant-reissue | No matching run |

## sarim-return--eel-kit 1581

**Blamish snail slime × 1** · Members, active quest, free slot. Gerrant checks inventory, bank and worn for 1581, 1582, 1585.

Resolver — [control/tasks/quests/heroes-quest/eel-kit.ts#prepareHeroesEelKit](../../../tasks/quests/heroes-quest/eel-kit.ts)

Verify — Confirm 1581, then combine with 97.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1581-held | No matching run |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1581-bank | No matching run |
| 3 | gerrant | Ask about lava eels, no conflicting clue or existing kit | No earlier source available. Verify transfer and replacement. | eel-1581-gerrant | No matching run |
| 4 | gerrant-reissue | Lose kit, reopen same dialogue after freeing space | No earlier source available. Lose stock and force reissue. | eel-1581-gerrant-reissue | No matching run |

## eel-oil 1582

**Blamish oil × 1** · Viking drop requires Heroes complete. No pre-completion credit.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Coat 307 and verify 1585 plus 229.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1582-held | No matching run |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1582-bank | No matching run |
| 3 | brew | Herblore 25, 97 + 1581 | No earlier source available. Verify transfer and replacement. | eel-1582-brew | No matching run |
| 4 | canifis | Canifis citizen drop, keep 2952 worn to prevent transformation | No earlier source available. Verify transfer and replacement. | eel-1582-canifis | Needs setup |

## eel-oil 2952

**Wolfbane × 1** · Optional Canifis citizen route only.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify worn 2952 and citizen drop 1582.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-2952-held | Needs setup |
| 2 | worn | Already equipped | No earlier source available. Verify transfer and replacement. | eel-2952-worn | Needs setup |
| 3 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-2952-bank | Needs setup |
| 4 | drezel-reissue | Priest in Peril complete, no copy in bank, pack or worn | No earlier source available. Lose stock and force reissue. | eel-2952-drezel-reissue | Needs setup |

## eel-oil 97

**Unfinished potion (Harralander) × 1** · Check ID, reject other unfinished potions.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Mix with 1581 to obtain oil.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-97-held | No matching run |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-97-bank | No matching run |
| 3 | mix | Herblore 22, 255 + 227 | No earlier source available. Verify transfer and replacement. | eel-97-mix | No matching run |

## eel-oil 255

**Harralander × 1** · One clean herb per 97.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Add to 227, verify 97.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-255-held | No matching run |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-255-bank | No matching run |
| 3 | identify | Herblore 20, identify 205 | No earlier source available. Verify transfer and replacement. | eel-255-identify | No matching run |
| 4 | kingdom | Available Miscellania herb collection, unnote 256 | No earlier source available. Verify transfer and replacement. | eel-255-kingdom | Needs setup |

## eel-oil 205

**Unidentified herb (Harralander) × 1** · Match 205, never identify by name. Preserve space for chest outputs.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Identify to 255.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-205-held | No matching run |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-205-bank | No matching run |
| 3 | drop-chaos-druid | chaos_druid loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-chaos-druid | Needs setup |
| 4 | drop-druid | druid loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-druid | Needs setup |
| 5 | drop-man | man loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-man | Needs setup |
| 6 | drop-farmer | farmer loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-farmer | Needs setup |
| 7 | drop-mugger | mugger loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-mugger | Needs setup |
| 8 | drop-goblin | goblin loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-goblin | Needs setup |
| 9 | drop-zombie | zombie loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-zombie | Needs setup |
| 10 | drop-canafis-citizen | canafis_citizen loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-canafis-citizen | Needs setup |
| 11 | drop-vampire | vampire loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-vampire | Needs setup |
| 12 | drop-bandit | bandit loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-bandit | Needs setup |
| 13 | drop-bandit-camp-leaders | bandit_camp_leaders loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-bandit-camp-leaders | Needs setup |
| 14 | drop-black-demon | black_demon loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-black-demon | Needs setup |
| 15 | drop-black-knight | black_knight loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-black-knight | Needs setup |
| 16 | drop-blue-dragon | blue_dragon loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-blue-dragon | Needs setup |
| 17 | drop-chaos-druid-warrior | chaos_druid_warrior loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-chaos-druid-warrior | Needs setup |
| 18 | drop-dark-warrior | dark_warrior loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-dark-warrior | Needs setup |
| 19 | drop-death-ig-solider-wander | death_ig_solider_wander loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-death-ig-solider-wander | Needs setup |
| 20 | drop-earth-warrior | earth_warrior loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-earth-warrior | Needs setup |
| 21 | drop-fire-giant | fire_giant loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-fire-giant | Needs setup |
| 22 | drop-giant | giant loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-giant | Needs setup |
| 23 | drop-green-dragon | green_dragon loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-green-dragon | Needs setup |
| 24 | drop-hobgoblin | hobgoblin loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-hobgoblin | Needs setup |
| 25 | drop-ice-warrior | ice_warrior loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-ice-warrior | Needs setup |
| 26 | drop-jogre | jogre loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-jogre | Needs setup |
| 27 | drop-kalphite-guardian | kalphite_guardian loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-kalphite-guardian | Needs setup |
| 28 | drop-kalphite-soldier | kalphite_soldier loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-kalphite-soldier | Needs setup |
| 29 | drop-kalphite-worker | kalphite_worker loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-kalphite-worker | Needs setup |
| 30 | drop-lesser-demon | lesser_demon loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-lesser-demon | Needs setup |
| 31 | drop-moss-giant | moss_giant loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-moss-giant | Needs setup |
| 32 | drop-mountain-troll | mountain_troll loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-mountain-troll | Needs setup |
| 33 | drop-otherworldly-being | otherworldly_being loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-otherworldly-being | Needs setup |
| 34 | drop-paladin | paladin loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-paladin | Needs setup |
| 35 | drop-red-dragon | red_dragon loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-red-dragon | Needs setup |
| 36 | drop-rogue | rogue loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-rogue | Needs setup |
| 37 | drop-salarin-the-twisted | salarin_the_twisted loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-salarin-the-twisted | Needs setup |
| 38 | drop-shadow-warrior | shadow_warrior loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-shadow-warrior | Needs setup |
| 39 | drop-skeletal-miner | skeletal_miner loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-skeletal-miner | Needs setup |
| 40 | drop-skeleton | skeleton loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-skeleton | Needs setup |
| 41 | drop-thug | thug loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-thug | Needs setup |
| 42 | drop-tribesman | tribesman loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-tribesman | Needs setup |
| 43 | drop-troll-commander | troll_commander loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-troll-commander | Needs setup |
| 44 | drop-viking-guard | viking_guard loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-viking-guard | Needs setup |
| 45 | drop-werewolf | werewolf loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-werewolf | Needs setup |
| 46 | drop-white-knight | white_knight loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-white-knight | Needs setup |
| 47 | drop-macro-event-watchman | macro_event_watchman loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-macro-event-watchman | Needs setup |
| 48 | drop-macro-event-dryad | macro_event_dryad loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-macro-event-dryad | Needs setup |
| 49 | drop-ghast | ghast loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-ghast | Needs setup |
| 50 | drop-elemental-air | elemental_air loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-elemental-air | Needs setup |
| 51 | drop-elemental-earth | elemental_earth loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-elemental-earth | Needs setup |
| 52 | drop-elemental-fire | elemental_fire loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-elemental-fire | Needs setup |
| 53 | drop-elemental-water | elemental_water loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-elemental-water | Needs setup |
| 54 | drop-black-knight-titan | black_knight_titan loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-black-knight-titan | Needs setup |
| 55 | drop-afflicted | afflicted loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-afflicted | Needs setup |
| 56 | drop-regicide-darkelf | regicide_darkelf loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-regicide-darkelf | Needs setup |
| 57 | drop-viking-citizen | viking_citizen loot, eligible encounter and pickup of 205 on randomherb roll | No earlier source available. Force one miss, then release. | eel-205-drop-viking-citizen | Needs setup |
| 58 | sinister-chest | Yanille locked chest, 993, poison recovery and 9 slots | No earlier source available. Verify transfer and replacement. | eel-205-sinister-chest | Needs setup |
| 59 | sanfew | Eadgar complete, trade 3261 for a random herb | No earlier source available. Verify transfer and replacement. | eel-205-sanfew | Needs setup |

## eel-oil 3261

**Goutweed × 1** · Only for Sanfew exchange.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify herb roll. Repeat until 205.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-3261-held | Needs setup |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-3261-bank | Needs setup |
| 3 | storeroom | Troll storeroom crate, avoid guards | No earlier source available. Verify transfer and replacement. | eel-3261-storeroom | Needs setup |

## eel-oil 993

**Sinister key × 1** · Optional chest route, consumed.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Unlock chest and verify two 205.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-993-held | Needs setup |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-993-bank | Needs setup |
| 3 | salarin | Agility 67 rubble, Salarin, Wind Strike, refill 556 + 558 | No earlier source available. Verify transfer and replacement. | eel-993-salarin | Needs setup |

## eel-oil 227

**Vial of water × 1** · Single vial for 97. Never empty a reserved supply.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify 97.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-227-held | No matching run |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-227-bank | No matching run |
| 3 | fill | 229 used on accessible water source | No earlier source available. Verify transfer and replacement. | eel-227-fill | No matching run |
| 4 | shop-adventurershop | adventurershop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-227-shop-adventurershop | No matching run |
| 5 | shop-junglestore | junglestore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-227-shop-junglestore | Needs setup |
| 6 | shop-lighthouseshop | lighthouseshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-227-shop-lighthouseshop | Needs setup |
| 7 | shop-razmiregeneralstore | razmiregeneralstore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-227-shop-razmiregeneralstore | Needs setup |
| 8 | shop-shilojunglestore | shilojunglestore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-227-shop-shilojunglestore | Needs setup |
| 9 | shop-viking-general-store | viking_general_store access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-227-shop-viking-general-store | Needs setup |
| 10 | drop-canafis-citizen | canafis_citizen loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-227-drop-canafis-citizen | Needs setup |
| 11 | drop-chaos-druid | chaos_druid loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-227-drop-chaos-druid | Needs setup |
| 12 | drop-chaos-druid-warrior | chaos_druid_warrior loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-227-drop-chaos-druid-warrior | Needs setup |
| 13 | drop-salarin-the-twisted | salarin_the_twisted loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-227-drop-salarin-the-twisted | Needs setup |
| 14 | drop-viking-citizen | viking_citizen loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-227-drop-viking-citizen | Needs setup |
| 15 | water-elemental | Elemental Workshop access and water elemental death drop | No earlier source available. Verify transfer and replacement. | eel-227-water-elemental | Needs setup |
| 16 | afflicted-cure | Mort’ton cure reward, eligible serum supply | No earlier source available. Verify transfer and replacement. | eel-227-afflicted-cure | Needs setup |

## eel-oil 229

**Vial × 1** · Needed only to fill 227. Do not create a dependency cycle with oil.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Fill with water. Verify 227.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-229-held | No matching run |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-229-bank | No matching run |
| 3 | spawn-m43-52-0-56-15 | Reachable 2808,3343 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-229-spawn-m43-52-0-56-15 | No matching run |
| 4 | spawn-m43-52-0-57-14 | Reachable 2809,3342 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-229-spawn-m43-52-0-57-14 | No matching run |
| 5 | shop-herbloreshop | herbloreshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-229-shop-herbloreshop | No matching run |
| 6 | spawn-m40-48-2-27-18 | Reachable 2587,3090 p2, observed ground stock | No earlier source available. Force one miss, then release. | eel-229-spawn-m40-48-2-27-18 | Needs setup |
| 7 | spawn-m40-48-2-28-18 | Reachable 2588,3090 p2, observed ground stock | No earlier source available. Force one miss, then release. | eel-229-spawn-m40-48-2-28-18 | Needs setup |
| 8 | spawn-m49-59-0-52-63 | Reachable 3188,3839 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-229-spawn-m49-59-0-52-63 | Needs setup |
| 9 | spawn-m49-60-0-60-9 | Reachable 3196,3849 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-229-spawn-m49-60-0-60-9 | Needs setup |
| 10 | spawn-m54-51-0-25-14 | Reachable 3481,3278 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-229-spawn-m54-51-0-25-14 | Needs setup |
| 11 | spawn-m54-51-0-25-15 | Reachable 3481,3279 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-229-spawn-m54-51-0-25-15 | Needs setup |
| 12 | shop-herbloreshop2 | herbloreshop2 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-229-shop-herbloreshop2 | Needs setup |
| 13 | shop-herbloreshopogre | herbloreshopogre access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-229-shop-herbloreshopogre | Needs setup |
| 14 | shop-junglestore | junglestore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-229-shop-junglestore | Needs setup |
| 15 | shop-lighthouseshop | lighthouseshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-229-shop-lighthouseshop | Needs setup |
| 16 | shop-shilojunglestore | shilojunglestore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-229-shop-shilojunglestore | Needs setup |
| 17 | shop-viking-general-store | viking_general_store access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-229-shop-viking-general-store | Needs setup |
| 18 | drop-canafis-citizen | canafis_citizen loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-229-drop-canafis-citizen | Needs setup |
| 19 | drop-druid | druid loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-229-drop-druid | Needs setup |
| 20 | drop-viking-citizen | viking_citizen loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-229-drop-viking-citizen | Needs setup |
| 21 | emptied | An expendable potion that yields 229 | No earlier source available. Verify transfer and replacement. | eel-229-emptied | Needs setup |
| 22 | afflicted-cure | Mort’ton cure reward, eligible serum supply | No earlier source available. Verify transfer and replacement. | eel-229-afflicted-cure | Needs setup |
| 23 | glass | Crafting 33, 1785 + 1775 | No earlier source available. Verify transfer and replacement. | eel-229-glass | Needs setup |

## eel-oil 1785

**Glassblowing pipe × 1** · Only for crafted vial.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify 229 produced, pipe retained.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1785-held | Needs setup |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1785-bank | Needs setup |
| 3 | spawn-m41-53-0-28-62 | Reachable 2652,3454 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1785-spawn-m41-53-0-28-62 | Needs setup |
| 4 | spawn-m44-52-0-6-27 | Reachable 2822,3355 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1785-spawn-m44-52-0-6-27 | Needs setup |

## eel-oil 1775

**Molten glass × 1** · Only for crafted vial.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Use with 1785 for 229.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1775-held | Needs setup |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1775-bank | Needs setup |
| 3 | furnace | Furnace, 1781 + 1783 | No earlier source available. Verify transfer and replacement. | eel-1775-furnace | Needs setup |
| 4 | professor | Existing returnable Observatory glass only | No earlier source available. Verify transfer and replacement. | eel-1775-professor | Needs setup |

## eel-oil 1783

**Bucket of sand × 1** · Glass route, keep 1925 after smelting.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Smelt with 1781 for 1775.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1783-held | Needs setup |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1783-bank | Needs setup |
| 3 | sand-pit | 1925 on a general sand pit | No earlier source available. Verify transfer and replacement. | eel-1783-sand-pit | Needs setup |
| 4 | shilo | 1925 on Shilo sand, any stocked state | No earlier source available. Verify transfer and replacement. | eel-1783-shilo | Needs setup |

## eel-oil 1925

**Bucket × 1** · Only for glass route.

Resolver — extend [control/tasks/quests/quest-world-supplies.ts#ensureWaterContainer](../../../tasks/quests/quest-world-supplies.ts) + [control/tasks/food-cake.ts](../../../tasks/food-cake.ts)

Verify — Verify sand 1783.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1925-held | Needs setup |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1925-bank | Needs setup |
| 3 | spawn-m36-153-0-5-9 | Reachable 2309,9801 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m36-153-0-5-9 | Needs setup |
| 4 | spawn-m37-48-0-3-55 | Reachable 2371,3127 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m37-48-0-3-55 | Needs setup |
| 5 | spawn-m37-48-0-3-56 | Reachable 2371,3128 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m37-48-0-3-56 | Needs setup |
| 6 | spawn-m37-48-0-60-7 | Reachable 2428,3079 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m37-48-0-60-7 | Needs setup |
| 7 | spawn-m37-48-0-60-8 | Reachable 2428,3080 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m37-48-0-60-8 | Needs setup |
| 8 | spawn-m40-50-0-56-55 | Reachable 2616,3255 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m40-50-0-56-55 | Needs setup |
| 9 | spawn-m41-154-0-9-52 | Reachable 2633,9908 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m41-154-0-9-52 | Needs setup |
| 10 | spawn-m43-53-0-14-49 | Reachable 2766,3441 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m43-53-0-14-49 | Needs setup |
| 11 | spawn-m44-56-0-42-2 | Reachable 2858,3586 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m44-56-0-42-2 | Needs setup |
| 12 | spawn-m44-56-0-48-1 | Reachable 2864,3585 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m44-56-0-48-1 | Needs setup |
| 13 | spawn-m46-54-0-14-54 | Reachable 2958,3510 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m46-54-0-14-54 | Needs setup |
| 14 | spawn-m47-51-0-12-27 | Reachable 3020,3291 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m47-51-0-12-27 | Needs setup |
| 15 | spawn-m47-51-0-18-25 | Reachable 3026,3289 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m47-51-0-18-25 | Needs setup |
| 16 | spawn-m48-52-0-49-31 | Reachable 3121,3359 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m48-52-0-49-31 | Needs setup |
| 17 | spawn-m49-149-0-29-45 | Reachable 3165,9581 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m49-149-0-29-45 | Needs setup |
| 18 | spawn-m50-150-0-16-25 | Reachable 3216,9625 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m50-150-0-16-25 | Needs setup |
| 19 | spawn-m50-51-0-25-30 | Reachable 3225,3294 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m50-51-0-25-30 | Needs setup |
| 20 | spawn-m50-54-1-21-41 | Reachable 3221,3497 p1, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m50-54-1-21-41 | Needs setup |
| 21 | spawn-m50-54-1-22-35 | Reachable 3222,3491 p1, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m50-54-1-22-35 | Needs setup |
| 22 | spawn-m51-49-0-43-59 | Reachable 3307,3195 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m51-49-0-43-59 | Needs setup |
| 23 | spawn-m52-152-0-27-32 | Reachable 3355,9760 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m52-152-0-27-32 | Needs setup |
| 24 | spawn-m52-152-0-28-27 | Reachable 3356,9755 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m52-152-0-28-27 | Needs setup |
| 25 | spawn-m52-152-0-30-29 | Reachable 3358,9757 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m52-152-0-30-29 | Needs setup |
| 26 | spawn-m52-153-0-27-32 | Reachable 3355,9824 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m52-153-0-27-32 | Needs setup |
| 27 | spawn-m52-153-0-28-27 | Reachable 3356,9819 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m52-153-0-28-27 | Needs setup |
| 28 | spawn-m52-153-0-30-29 | Reachable 3358,9821 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-1925-spawn-m52-153-0-30-29 | Needs setup |
| 29 | shop-arheinstore | arheinstore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-arheinstore | Needs setup |
| 30 | shop-death-generalshop | death_generalshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-death-generalshop | Needs setup |
| 31 | shop-generaldwarf | generaldwarf access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-generaldwarf | Needs setup |
| 32 | shop-generalshop1 | generalshop1 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-generalshop1 | Needs setup |
| 33 | shop-generalshop2 | generalshop2 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-generalshop2 | Needs setup |
| 34 | shop-generalshop3 | generalshop3 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-generalshop3 | Needs setup |
| 35 | shop-generalshop4 | generalshop4 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-generalshop4 | Needs setup |
| 36 | shop-generalshop5 | generalshop5 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-generalshop5 | Needs setup |
| 37 | shop-generalshop6 | generalshop6 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-generalshop6 | Needs setup |
| 38 | shop-generalshop7 | generalshop7 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-generalshop7 | Needs setup |
| 39 | shop-generalshop8 | generalshop8 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-generalshop8 | Needs setup |
| 40 | shop-generalshopogre | generalshopogre access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-generalshopogre | Needs setup |
| 41 | shop-gnomeshop | gnomeshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-gnomeshop | Needs setup |
| 42 | shop-khazardshop | khazardshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-khazardshop | Needs setup |
| 43 | shop-lighthouseshop | lighthouseshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-lighthouseshop | Needs setup |
| 44 | shop-mm-general-shop | mm_general_shop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-mm-general-shop | Needs setup |
| 45 | shop-razmiregeneralstore | razmiregeneralstore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-razmiregeneralstore | Needs setup |
| 46 | shop-upassgeneralshop | upassgeneralshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-upassgeneralshop | Needs setup |
| 47 | shop-viking-general-store | viking_general_store access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-viking-general-store | Needs setup |
| 48 | shop-werewolfgeneralstore | werewolfgeneralstore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-1925-shop-werewolfgeneralstore | Needs setup |
| 49 | drop-canafis-citizen | canafis_citizen loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-1925-drop-canafis-citizen | Needs setup |
| 50 | drop-imp | imp loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-1925-drop-imp | Needs setup |
| 51 | drop-viking-citizen | viking_citizen loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-1925-drop-viking-citizen | Needs setup |
| 52 | empty | Empty an expendable filled bucket | No earlier source available. Verify transfer and replacement. | eel-1925-empty | Needs setup |

## eel-oil 1781

**Soda ash × 1** · Only for glass route.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Smelt with 1783 for 1775.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1781-held | Needs setup |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1781-bank | Needs setup |
| 3 | range | 401 on a range | No earlier source available. Verify transfer and replacement. | eel-1781-range | Needs setup |
| 4 | fire | 401 on a burning fire | No earlier source available. Verify transfer and replacement. | eel-1781-fire | Needs setup |

## eel-oil 401

**Seaweed × 1** · Do not use edible seaweed.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Cook to 1781.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-401-held | Needs setup |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-401-bank | Needs setup |
| 3 | spawn-m39-71-0-16-47 | Reachable 2512,4591 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m39-71-0-16-47 | Needs setup |
| 4 | spawn-m39-71-0-33-39 | Reachable 2529,4583 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m39-71-0-33-39 | Needs setup |
| 5 | spawn-m39-71-0-46-38 | Reachable 2542,4582 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m39-71-0-46-38 | Needs setup |
| 6 | spawn-m39-71-0-59-1 | Reachable 2555,4545 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m39-71-0-59-1 | Needs setup |
| 7 | spawn-m39-71-0-60-30 | Reachable 2556,4574 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m39-71-0-60-30 | Needs setup |
| 8 | spawn-m40-71-0-3-59 | Reachable 2563,4603 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m40-71-0-3-59 | Needs setup |
| 9 | spawn-m40-71-0-11-2 | Reachable 2571,4546 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m40-71-0-11-2 | Needs setup |
| 10 | spawn-m40-71-0-31-5 | Reachable 2591,4549 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m40-71-0-31-5 | Needs setup |
| 11 | spawn-m42-58-0-5-15 | Reachable 2693,3727 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m42-58-0-5-15 | Needs setup |
| 12 | spawn-m42-58-0-11-17 | Reachable 2699,3729 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m42-58-0-11-17 | Needs setup |
| 13 | spawn-m42-58-0-13-19 | Reachable 2701,3731 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m42-58-0-13-19 | Needs setup |
| 14 | spawn-m42-58-0-20-16 | Reachable 2708,3728 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m42-58-0-20-16 | Needs setup |
| 15 | spawn-m42-58-0-24-20 | Reachable 2712,3732 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m42-58-0-24-20 | Needs setup |
| 16 | spawn-m42-58-0-26-21 | Reachable 2714,3733 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m42-58-0-26-21 | Needs setup |
| 17 | spawn-m42-58-0-31-21 | Reachable 2719,3733 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m42-58-0-31-21 | Needs setup |
| 18 | spawn-m42-58-0-33-19 | Reachable 2721,3731 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m42-58-0-33-19 | Needs setup |
| 19 | spawn-m42-58-0-37-19 | Reachable 2725,3731 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m42-58-0-37-19 | Needs setup |
| 20 | spawn-m43-46-0-3-8 | Reachable 2755,2952 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-46-0-3-8 | Needs setup |
| 21 | spawn-m43-46-0-5-3 | Reachable 2757,2947 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-46-0-5-3 | Needs setup |
| 22 | spawn-m43-46-0-10-57 | Reachable 2762,3001 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-46-0-10-57 | Needs setup |
| 23 | spawn-m43-46-0-19-51 | Reachable 2771,2995 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-46-0-19-51 | Needs setup |
| 24 | spawn-m43-46-0-30-43 | Reachable 2782,2987 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-46-0-30-43 | Needs setup |
| 25 | spawn-m43-46-0-34-16 | Reachable 2786,2960 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-46-0-34-16 | Needs setup |
| 26 | spawn-m43-47-0-3-9 | Reachable 2755,3017 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-47-0-3-9 | Needs setup |
| 27 | spawn-m43-47-0-3-41 | Reachable 2755,3049 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-47-0-3-41 | Needs setup |
| 28 | spawn-m43-47-0-3-63 | Reachable 2755,3071 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-47-0-3-63 | Needs setup |
| 29 | spawn-m43-47-0-4-0 | Reachable 2756,3008 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-47-0-4-0 | Needs setup |
| 30 | spawn-m43-48-0-1-47 | Reachable 2753,3119 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-48-0-1-47 | Needs setup |
| 31 | spawn-m43-48-0-4-3 | Reachable 2756,3075 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-48-0-4-3 | Needs setup |
| 32 | spawn-m43-48-0-4-53 | Reachable 2756,3125 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-48-0-4-53 | Needs setup |
| 33 | spawn-m43-48-0-5-37 | Reachable 2757,3109 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-48-0-5-37 | Needs setup |
| 34 | spawn-m43-48-0-55-57 | Reachable 2807,3129 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-48-0-55-57 | Needs setup |
| 35 | spawn-m43-52-0-51-54 | Reachable 2803,3382 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-52-0-51-54 | Needs setup |
| 36 | spawn-m43-52-0-52-52 | Reachable 2804,3380 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-52-0-52-52 | Needs setup |
| 37 | spawn-m43-52-0-52-57 | Reachable 2804,3385 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-52-0-52-57 | Needs setup |
| 38 | spawn-m43-52-0-53-53 | Reachable 2805,3381 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-52-0-53-53 | Needs setup |
| 39 | spawn-m43-52-0-53-56 | Reachable 2805,3384 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-52-0-53-56 | Needs setup |
| 40 | spawn-m43-52-0-55-56 | Reachable 2807,3384 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-52-0-55-56 | Needs setup |
| 41 | spawn-m43-52-0-55-58 | Reachable 2807,3386 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-52-0-55-58 | Needs setup |
| 42 | spawn-m43-52-0-57-57 | Reachable 2809,3385 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-52-0-57-57 | Needs setup |
| 43 | spawn-m43-52-0-57-60 | Reachable 2809,3388 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-52-0-57-60 | Needs setup |
| 44 | spawn-m43-52-0-58-59 | Reachable 2810,3387 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m43-52-0-58-59 | Needs setup |
| 45 | spawn-m44-46-0-37-33 | Reachable 2853,2977 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m44-46-0-37-33 | Needs setup |
| 46 | spawn-m44-46-0-38-33 | Reachable 2854,2977 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m44-46-0-38-33 | Needs setup |
| 47 | spawn-m44-46-0-50-32 | Reachable 2866,2976 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m44-46-0-50-32 | Needs setup |
| 48 | spawn-m44-49-0-48-59 | Reachable 2864,3195 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m44-49-0-48-59 | Needs setup |
| 49 | spawn-m45-48-0-16-47 | Reachable 2896,3119 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m45-48-0-16-47 | Needs setup |
| 50 | spawn-m45-48-0-33-39 | Reachable 2913,3111 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m45-48-0-33-39 | Needs setup |
| 51 | spawn-m45-48-0-46-38 | Reachable 2926,3110 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m45-48-0-46-38 | Needs setup |
| 52 | spawn-m45-48-0-59-1 | Reachable 2939,3073 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m45-48-0-59-1 | Needs setup |
| 53 | spawn-m45-48-0-60-30 | Reachable 2940,3102 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m45-48-0-60-30 | Needs setup |
| 54 | spawn-m46-46-0-8-7 | Reachable 2952,2951 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m46-46-0-8-7 | Needs setup |
| 55 | spawn-m46-46-0-16-15 | Reachable 2960,2959 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m46-46-0-16-15 | Needs setup |
| 56 | spawn-m46-47-0-3-59 | Reachable 2947,3067 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m46-47-0-3-59 | Needs setup |
| 57 | spawn-m46-47-0-11-2 | Reachable 2955,3010 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m46-47-0-11-2 | Needs setup |
| 58 | spawn-m46-47-0-31-5 | Reachable 2975,3013 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-401-spawn-m46-47-0-31-5 | Needs setup |
| 59 | drop-horror-dagannoth | horror_dagannoth loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-401-drop-horror-dagannoth | Needs setup |
| 60 | drop-horror-rockcrab | horror_rockcrab loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-401-drop-horror-rockcrab | Needs setup |
| 61 | net | Fishing 16, 305 on memberfish | No earlier source available. Verify transfer and replacement. | eel-401-net | Needs setup |
| 62 | trawler | Eligible trawler reward | No earlier source available. Verify transfer and replacement. | eel-401-trawler | Needs setup |

## eel-oil 305

**Big fishing net × 1** · Optional seaweed catch.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify seaweed 401.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-305-held | Needs setup |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-305-bank | Needs setup |
| 3 | spawn-m40-53-0-45-3 | Reachable 2605,3395 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-305-spawn-m40-53-0-45-3 | Needs setup |
| 4 | shop-fishingshop2 | fishingshop2 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-305-shop-fishingshop2 | Needs setup |
| 5 | shop-etc-fishmonger | etc_fishmonger access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-305-shop-etc-fishmonger | Needs setup |
| 6 | shop-misc-fishmonger | misc_fishmonger access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-305-shop-misc-fishmonger | Needs setup |
| 7 | shop-viking-fishmonger | viking_fishmonger access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-305-shop-viking-fishmonger | Needs setup |

## eel-oil 256

**Harralander note × 1** · Collected kingdom stock only. Unnote at bank.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify 255, then 97.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-256-held | Needs setup |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-256-bank | Needs setup |
| 3 | kingdom | Available Miscellania herb collection, inspect random yield | No earlier source available. Verify transfer and replacement. | eel-256-kingdom | Needs setup |

## eel-oil 556

**Air rune × 8** · Optional Salarin branch. Wind Strike needs 1 air and 1 mind per cast. Refill beyond eight successful casts as needed.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Check 556 + 558 for Wind Strike and verify 993 or a direct ingredient drop from Salarin.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | eel-556-held | Needs setup |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | eel-556-bank | Needs setup |
| 3 | aubury | Varrock. Verify access, stock, 995 and price. | Disable through bank. | eel-556-aubury | Needs setup |
| 4 | betty | Port Sarim. Verify access, stock, 995 and price. | Disable through aubury. | eel-556-betty | Needs setup |
| 5 | yanille | Magic 66. Verify access, stock, 995 and price. | Disable through betty. | eel-556-yanille | Needs setup |
| 6 | spawn-3150-3247 | Plane 0, (3150, 3247), accessible unclaimed spawn and return. | Disable through yanille. | eel-556-spawn-3150-3247 | Needs setup |
| 7 | spawn-2938-3158 | Plane 0, (2938, 3158), accessible unclaimed spawn and return. | Disable through spawn-3150-3247. | eel-556-spawn-2938-3158 | Needs setup |
| 8 | craft | Runecraft 1, 1438 + 1436 per batch. Count output. | Disable through spawn-2938-3158. | eel-556-craft | Needs setup |
| 9 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through craft. | eel-556-drop-wizard | Needs setup |
| 10 | drop-dark-wizard | Accessible dark wizard, safe HP, own drop, spare slot. | Disable through drop-wizard. | eel-556-drop-dark-wizard | Needs setup |
| 11 | drop-zombie | Accessible zombie, safe HP, own drop, spare slot. | Disable through drop-dark-wizard. | eel-556-drop-zombie | Needs setup |
| 12 | drop-chaos-druid | Accessible chaos druid, safe HP, own drop, spare slot. | Disable through drop-zombie. | eel-556-drop-chaos-druid | Needs setup |
| 13 | drop-chaos-dwarf | Accessible chaos dwarf, safe HP, own drop, spare slot. | Disable through drop-chaos-druid. | eel-556-drop-chaos-dwarf | Needs setup |
| 14 | drop-necromancer | Accessible necromancer, safe HP, own drop, spare slot. | Disable through drop-chaos-dwarf. | eel-556-drop-necromancer | Needs setup |
| 15 | drop-guard | Accessible guard, safe HP, own drop, spare slot. | Disable through drop-necromancer. | eel-556-drop-guard | Needs setup |
| 16 | drop-skeleton | Accessible skeleton, safe HP, own drop, spare slot. | Disable through drop-guard. | eel-556-drop-skeleton | Needs setup |
| 17 | drop-moss-giant | Accessible moss giant, safe HP, own drop, spare slot. | Disable through drop-skeleton. | eel-556-drop-moss-giant | Needs setup |
| 18 | drop-pirate | Accessible pirate, safe HP, own drop, spare slot. | Disable through drop-moss-giant. | eel-556-drop-pirate | Needs setup |
| 19 | drop-yanille-soldier-tower-guard | Accessible yanille soldier tower guard, safe HP, own drop, spare slot. | Disable through drop-pirate. | eel-556-drop-yanille-soldier-tower-guard | Needs setup |
| 20 | drop-chaos-druid-warrior | Accessible chaos druid warrior, safe HP, own drop, spare slot. | Disable through drop-yanille-soldier-tower-guard. | eel-556-drop-chaos-druid-warrior | Needs setup |
| 21 | drop-black-demon | Accessible black demon, safe HP, own drop, spare slot. | Disable through drop-chaos-druid-warrior. | eel-556-drop-black-demon | Needs setup |
| 22 | drop-elemental-air | Accessible elemental air, safe HP, own drop, spare slot. | Disable through drop-black-demon. | eel-556-drop-elemental-air | Needs setup |
| 23 | drop-death-guard | Accessible death guard, safe HP, own drop, spare slot. | Disable through drop-elemental-air. | eel-556-drop-death-guard | Needs setup |
| 24 | drop-death-archer | Accessible death archer, safe HP, own drop, spare slot. | Disable through drop-death-guard. | eel-556-drop-death-archer | Needs setup |

## eel-oil 558

**Mind rune × 8** · Optional Salarin branch. Wind Strike needs 1 air and 1 mind per cast. Refill beyond eight successful casts as needed.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Check 556 + 558 for Wind Strike and verify 993 or a direct ingredient drop from Salarin.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | eel-558-held | Needs setup |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | eel-558-bank | Needs setup |
| 3 | aubury | Varrock. Verify access, stock, 995 and price. | Disable through bank. | eel-558-aubury | Needs setup |
| 4 | betty | Port Sarim. Verify access, stock, 995 and price. | Disable through aubury. | eel-558-betty | Needs setup |
| 5 | yanille | Magic 66. Verify access, stock, 995 and price. | Disable through betty. | eel-558-yanille | Needs setup |
| 6 | spawn-3206-3208 | Plane 0, (3206, 3208), accessible unclaimed spawn and return. | Disable through yanille. | eel-558-spawn-3206-3208 | Needs setup |
| 7 | spawn-3224-9910 | Plane 0, (3224, 9910), accessible unclaimed spawn and return. | Disable through spawn-3206-3208. | eel-558-spawn-3224-9910 | Needs setup |
| 8 | craft | Runecraft 2, 1448 + 1436 per batch. Count output. | Disable through spawn-3224-9910. | eel-558-craft | Needs setup |
| 9 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through craft. | eel-558-drop-wizard | Needs setup |
| 10 | drop-dark-wizard | Accessible dark wizard, safe HP, own drop, spare slot. | Disable through drop-wizard. | eel-558-drop-dark-wizard | Needs setup |
| 11 | drop-zombie | Accessible zombie, safe HP, own drop, spare slot. | Disable through drop-dark-wizard. | eel-558-drop-zombie | Needs setup |
| 12 | drop-chaos-druid | Accessible chaos druid, safe HP, own drop, spare slot. | Disable through drop-zombie. | eel-558-drop-chaos-druid | Needs setup |
| 13 | drop-chaos-dwarf | Accessible chaos dwarf, safe HP, own drop, spare slot. | Disable through drop-chaos-druid. | eel-558-drop-chaos-dwarf | Needs setup |
| 14 | drop-necromancer | Accessible necromancer, safe HP, own drop, spare slot. | Disable through drop-chaos-dwarf. | eel-558-drop-necromancer | Needs setup |
| 15 | drop-man | Accessible man, safe HP, own drop, spare slot. | Disable through drop-necromancer. | eel-558-drop-man | Needs setup |
| 16 | drop-goblin | Accessible goblin, safe HP, own drop, spare slot. | Disable through drop-man. | eel-558-drop-goblin | Needs setup |
| 17 | drop-barbarian | Accessible barbarian, safe HP, own drop, spare slot. | Disable through drop-goblin. | eel-558-drop-barbarian | Needs setup |
| 18 | drop-farmer | Accessible farmer, safe HP, own drop, spare slot. | Disable through drop-barbarian. | eel-558-drop-farmer | Needs setup |
| 19 | drop-mugger | Accessible mugger, safe HP, own drop, spare slot. | Disable through drop-farmer. | eel-558-drop-mugger | Needs setup |
| 20 | drop-giant | Accessible giant, safe HP, own drop, spare slot. | Disable through drop-mugger. | eel-558-drop-giant | Needs setup |
| 21 | drop-white-knight | Accessible white knight, safe HP, own drop, spare slot. | Disable through drop-giant. | eel-558-drop-white-knight | Needs setup |
| 22 | drop-black-knight | Accessible black knight, safe HP, own drop, spare slot. | Disable through drop-white-knight. | eel-558-drop-black-knight | Needs setup |
| 23 | drop-ice-giant | Accessible ice giant, safe HP, own drop, spare slot. | Disable through drop-black-knight. | eel-558-drop-ice-giant | Needs setup |
| 24 | drop-afflicted | Accessible afflicted, safe HP, own drop, spare slot. | Disable through drop-ice-giant. | eel-558-drop-afflicted | Needs setup |

## eel-oil 1436

**Rune essence × 1** · Optional Salarin rune crafting. Per batch, ceil(deficit / (1 + floor(Runecraft / (11 air or 14 mind)))).

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Check 556 + 558 for Wind Strike and verify 993 or a direct ingredient drop from Salarin.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | eel-1436-held | Needs setup |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | eel-1436-bank | Needs setup |
| 3 | aubury | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through bank. | eel-1436-aubury | Needs setup |
| 4 | sedridor | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through aubury. | eel-1436-sedridor | Needs setup |
| 5 | cromperty | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through sedridor. | eel-1436-cromperty | Needs setup |
| 6 | brimstail | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through cromperty. | eel-1436-brimstail | Needs setup |
| 7 | distentor | Rune Mysteries, accessible teleport, ice-kit pickaxe, Magic 66. Mine and confirm exit. | Disable through brimstail. | eel-1436-distentor | Needs setup |

## eel-oil 1438

**Air talisman × 1** · Optional Salarin rune crafting. Use on air ruins. Retain for later batches.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Check 556 + 558 for Wind Strike and verify 993 or a direct ingredient drop from Salarin.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | eel-1438-held | Needs setup |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | eel-1438-bank | Needs setup |
| 3 | drop-goblin | Accessible goblin, safe HP, own drop, spare slot. | Disable through bank. | eel-1438-drop-goblin | Needs setup |
| 4 | duke | Active Rune Mysteries and no talisman anywhere. Reissue only, preserve its quest flag. | Disable through drop-goblin. | eel-1438-duke | Needs setup |

## eel-oil 1448

**Mind talisman × 1** · Optional Salarin rune crafting. Use on mind ruins. Retain for later batches.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Check 556 + 558 for Wind Strike and verify 993 or a direct ingredient drop from Salarin.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | eel-1448-held | Needs setup |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | eel-1448-bank | Needs setup |
| 3 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through bank. | eel-1448-drop-wizard | Needs setup |
| 4 | drop-imp | Accessible imp, safe HP, own drop, spare slot. | Disable through drop-wizard. | eel-1448-drop-imp | Needs setup |
| 5 | drop-yanille-soldier-tower-guard | Accessible yanille soldier tower guard, safe HP, own drop, spare slot. | Disable through drop-imp. | eel-1448-drop-yanille-soldier-tower-guard | Needs setup |

## eel-oil 3408

**Serum 207 (4) × 1** · Mort’ton by-product only. Use existing spare doses. Brewing from a missing vial is a dependency cycle.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify one dose consumed and actual reward. Recount vial deficit.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-3408-held | Needs setup |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-3408-bank | Needs setup |

## eel-oil 3410

**Serum 207 (3) × 1** · Mort’ton by-product only. Use existing spare doses. Brewing from a missing vial is a dependency cycle.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify one dose consumed and actual reward. Recount vial deficit.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-3410-held | Needs setup |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-3410-bank | Needs setup |

## eel-oil 3412

**Serum 207 (2) × 1** · Mort’ton by-product only. Use existing spare doses. Brewing from a missing vial is a dependency cycle.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify one dose consumed and actual reward. Recount vial deficit.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-3412-held | Needs setup |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-3412-bank | Needs setup |

## eel-oil 3414

**Serum 207 (1) × 1** · Mort’ton by-product only. Use existing spare doses. Brewing from a missing vial is a dependency cycle.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify one dose consumed and actual reward. Recount vial deficit.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-3414-held | Needs setup |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-3414-bank | Needs setup |

## eel-oil 995

**Coins × 1** · Conditional minimum. Recompute total at live prices, protect fare.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Use the displayed price for optional ingredients and confirm 1582.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | Needs setup |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Needs setup |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Needs setup |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Needs setup |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Needs setup |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Needs setup |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Needs setup |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Needs setup |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Needs setup |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Needs setup |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Needs setup |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Needs setup |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Needs setup |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Needs setup |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Needs setup |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Needs setup |

## eel-kit--eel-oil 1582

**Blamish oil × 1** · Viking drop requires Heroes complete. No pre-completion credit.

Resolver — [control/tasks/quests/heroes-quest/eel-oil.ts#prepareHeroesEelOil](../../../tasks/quests/heroes-quest/eel-oil.ts)

Verify — Coat 307 and verify 1585 plus 229.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | brew | Herblore 25, 97 + 1581 | No earlier source available. Verify transfer and replacement. | eel-1582-brew | No matching run |

## eel-rod 307

**Fishing rod × 1** · Consumed by coating. A plain rod burns in lava.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify oily rod and empty vial.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-307-held | No matching run |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-307-bank | No matching run |
| 3 | spawn-m44-52-0-44-7 | Reachable 2860,3335 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-307-spawn-m44-52-0-44-7 | No matching run |
| 4 | shop-fishingshop | fishingshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-307-shop-fishingshop | No matching run |
| 5 | shop-fishingshop2 | fishingshop2 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-307-shop-fishingshop2 | No matching run |
| 6 | shop-shilofishingshop | shilofishingshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-307-shop-shilofishingshop | Needs setup |
| 7 | shop-etc-fishmonger | etc_fishmonger access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-307-shop-etc-fishmonger | Needs setup |
| 8 | shop-misc-fishmonger | misc_fishmonger access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-307-shop-misc-fishmonger | Needs setup |
| 9 | shop-viking-fishmonger | viking_fishmonger access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-307-shop-viking-fishmonger | Needs setup |

## eel-rod 313

**Fishing bait × 1** · One per successful catch. Recount after each roll.

Resolver — extend [control/tasks/supply-requirements.ts](../../../tasks/supply-requirements.ts)

Verify — Verify 1585 and 313 before fishing.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-313-held | No matching run |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-313-bank | No matching run |
| 3 | shop-fishingshop | fishingshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-313-shop-fishingshop | No matching run |
| 4 | shop-fishingshop2 | fishingshop2 access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-313-shop-fishingshop2 | No matching run |
| 5 | shop-shilofishingshop | shilofishingshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-313-shop-shilofishingshop | Needs setup |
| 6 | shop-etc-fishmonger | etc_fishmonger access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-313-shop-etc-fishmonger | Needs setup |
| 7 | shop-fishingguild | Fishing Guild access, 995 and stocked bait | No earlier source available. Force one miss, then release. | eel-313-shop-fishingguild | Needs setup |
| 8 | shop-misc-fishmonger | misc_fishmonger access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-313-shop-misc-fishmonger | Needs setup |
| 9 | shop-viking-fishmonger | viking_fishmonger access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-313-shop-viking-fishmonger | Needs setup |
| 10 | spawn-m46-57-0-44-35 | Reachable 2988,3683 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-313-spawn-m46-57-0-44-35 | Needs setup |
| 11 | spawn-m46-57-0-54-57 | Reachable 2998,3705 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-313-spawn-m46-57-0-54-57 | Needs setup |
| 12 | drop-farmer | farmer loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-313-drop-farmer | Needs setup |
| 13 | drop-man | man loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-313-drop-man | Needs setup |
| 14 | drop-mugger | mugger loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-313-drop-mugger | Needs setup |
| 15 | drop-rogue | rogue loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-313-drop-rogue | Needs setup |
| 16 | drop-zombie | zombie loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-313-drop-zombie | Needs setup |
| 17 | drop-macro-event-river-troll | macro_event_river_troll loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-313-drop-macro-event-river-troll | Needs setup |
| 18 | drop-macro-event-zombie | macro_event_zombie loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-313-drop-macro-event-zombie | Needs setup |
| 19 | drop-ghast | ghast loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-313-drop-ghast | Needs setup |
| 20 | drop-horror-dagannoth | horror_dagannoth loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-313-drop-horror-dagannoth | Needs setup |
| 21 | drop-afflicted | afflicted loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-313-drop-afflicted | Needs setup |
| 22 | drop-horror-rockcrab | horror_rockcrab loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-313-drop-horror-rockcrab | Needs setup |

## eel-rod 1585

**Oily fishing rod × 1** · Do not substitute 307 or 309.

Resolver — new [control/tasks/quests/heroes-quest.ts](../../../tasks/quests/heroes-quest.ts)

Verify — Verify 313 and reach a fishing approach.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1585-held | No matching run |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1585-bank | No matching run |
| 3 | coat | 307 + 1582, verify both consumed and 229 returned | No earlier source available. Verify transfer and replacement. | eel-1585-coat | No matching run |
| 4 | recoat | After rod loss check journal, Gerrant and bank. Rebuild missing inputs. | No earlier source available. Verify transfer and replacement. | eel-1585-recoat | No matching run |

## eel-rod 995

**Coins × 1** · Conditional minimum. Recompute total at live prices, protect fare.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Fund live shortfall and obtain rod or bait.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | Needs setup |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Needs setup |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Needs setup |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Needs setup |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Needs setup |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Needs setup |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Needs setup |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Needs setup |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Needs setup |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Needs setup |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Needs setup |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Needs setup |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Needs setup |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Needs setup |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Needs setup |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Needs setup |

## eel-oil--eel-rod 307

**Fishing rod × 1** · Consumed by coating. A plain rod burns in lava.

Resolver — [control/tasks/quests/heroes-quest/eel-rod.ts#prepareHeroesEelRod](../../../tasks/quests/heroes-quest/eel-rod.ts)

Verify — Verify oily rod and empty vial.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | shop-fishingshop | fishingshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-307-shop-fishingshop | No matching run |

## eel-oil--eel-rod 1585

**Oily fishing rod × 1** · Do not substitute 307 or 309.

Resolver — [control/tasks/quests/heroes-quest/eel-rod.ts#prepareHeroesEelRod](../../../tasks/quests/heroes-quest/eel-rod.ts)

Verify — Verify 313 and reach a fishing approach.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | coat | 307 + 1582, verify both consumed and 229 returned | No earlier source available. Verify transfer and replacement. | eel-1585-coat | No matching run |

## eel-kit--eel-rod 307

**Fishing rod × 1** · Consumed by coating. A plain rod burns in lava.

Resolver — [control/tasks/quests/heroes-quest/eel-rod.ts#prepareHeroesEelRod](../../../tasks/quests/heroes-quest/eel-rod.ts)

Verify — Verify oily rod and empty vial.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | shop-fishingshop | fishingshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-307-shop-fishingshop | No matching run |

## eel-kit--eel-rod 1585

**Oily fishing rod × 1** · Do not substitute 307 or 309.

Resolver — [control/tasks/quests/heroes-quest/eel-rod.ts#prepareHeroesEelRod](../../../tasks/quests/heroes-quest/eel-rod.ts)

Verify — Verify 313 and reach a fishing approach.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | coat | 307 + 1582, verify both consumed and 229 returned | No earlier source available. Verify transfer and replacement. | eel-1585-coat | No matching run |

## eel-entry 1540

**Dragonfire shield × 1** · Proposed dragon approach protection only.

Resolver — [control/tasks/quests/heroes-quest/eel-shield.ts#ensureHeroesEelShield](../../../tasks/quests/heroes-quest/eel-shield.ts)

Verify — Verify shield worn across dragon approach.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1540-held | No matching run |
| 2 | worn | Already equipped | No earlier source available. Verify transfer and replacement. | eel-1540-worn | No matching run |
| 3 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1540-bank | No matching run |
| 4 | duke-reissue | Dragon Slayer complete. Ask Duke Horacio with free space and no held or worn copy. | No earlier source available. Lose stock and force reissue. | eel-1540-duke-reissue | No matching run |

## eel-kit--eel-entry 1540

**Dragonfire shield × 1** · Proposed dragon approach protection only.

Resolver — [control/tasks/quests/heroes-quest/eel-shield.ts#ensureHeroesEelShield](../../../tasks/quests/heroes-quest/eel-shield.ts)

Verify — Verify shield worn across dragon approach.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1540-held | No matching run |
| 2 | worn | Already equipped | No earlier source available. Verify transfer and replacement. | eel-1540-worn | No matching run |
| 3 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1540-bank | No matching run |
| 4 | duke-reissue | Dragon Slayer complete. Ask Duke Horacio with free space and no held or worn copy. | No earlier source available. Lose stock and force reissue. | eel-1540-duke-reissue | No matching run |

## eel-rod--eel-entry 1540

**Dragonfire shield × 1** · Proposed dragon approach protection only.

Resolver — [control/tasks/quests/heroes-quest/eel-shield.ts#ensureHeroesEelShield](../../../tasks/quests/heroes-quest/eel-shield.ts)

Verify — Verify shield worn across dragon approach.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1540-held | No matching run |
| 2 | worn | Already equipped | No earlier source available. Verify transfer and replacement. | eel-1540-worn | No matching run |
| 3 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1540-bank | No matching run |
| 4 | duke-reissue | Dragon Slayer complete. Ask Duke Horacio with free space and no held or worn copy. | No earlier source available. Lose stock and force reissue. | eel-1540-duke-reissue | No matching run |

## eel-jail 1591

**Jail key × 1** · Only when entering the cell. Retain key.

Resolver — [control/tasks/quests/heroes-quest/eel-jail.ts#continueHeroesEelJail](../../../tasks/quests/heroes-quest/eel-jail.ts)

Verify — Verify 2631 crossing.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1591-held | No matching run |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1591-bank | [Historical pass · 400 ms · 263514953842571](evidence/eel-jail-in1.json) · zero fresh |
| 3 | jailer | Claim Jailer 201 drop before it expires | No earlier source available. Verify transfer and replacement. | eel-1591-jailer | No matching run |
| 4 | jailer-reissue | Miss first pile or lose key. Wait for respawn and recover another. | No earlier source available. Lose stock and force reissue. | eel-1591-jailer-reissue | No matching run |

## eel-entry--eel-jail 1591

**Jail key × 1** · Only when entering the cell. Retain key.

Resolver — [control/tasks/quests/heroes-quest/eel-jail.ts#continueHeroesEelJail](../../../tasks/quests/heroes-quest/eel-jail.ts)

Verify — Verify 2631 crossing.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1591-held | No matching run |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1591-bank | No matching run |
| 3 | jailer | Claim Jailer 201 drop before it expires | No earlier source available. Verify transfer and replacement. | eel-1591-jailer | No matching run |
| 4 | jailer-reissue | Miss first pile or lose key. Wait for respawn and recover another. | No earlier source available. Lose stock and force reissue. | eel-1591-jailer-reissue | No matching run |

## eel-key 1590

**Dusty key × 1** · Legends’ shop requires prior Heroes completion. Ground spawn is a recovery candidate only from a reachable side.

Resolver — [control/tasks/quests/heroes-quest/eel-route.ts#continueHeroesEelRoute](../../../tasks/quests/heroes-quest/eel-route.ts)

Verify — Verify door 2623 crossing, key retained.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1590-held | No matching run |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1590-bank | No matching run |
| 3 | velrak | 1591 access, no carried 1590, ask about exploring and accept | No earlier source available. Verify transfer and replacement. | eel-1590-velrak | No matching run |
| 4 | velrak-reissue | Return after loss with space and no carried key | No earlier source available. Lose stock and force reissue. | eel-1590-velrak-reissue | No matching run |
| 5 | spawn-m45-152-0-20-38 | Recover 1590 on the dragon side at (2900,9766,0) before leaving for bait and re-entering. | No earlier source available. Force one miss, then release. | eel-1590-spawn-m45-152-0-20-38 | [Historical pass · 400 ms · 207718373237089](evidence/eel-key-dust1.json) · zero fresh |

## eel-jail--eel-key 1590

**Dusty key × 1** · Legends’ shop requires prior Heroes completion. Ground spawn is a recovery candidate only from a reachable side.

Resolver — [control/tasks/quests/heroes-quest/eel-key.ts#continueHeroesEelKey](../../../tasks/quests/heroes-quest/eel-key.ts)

Verify — Verify door 2623 crossing, key retained.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | velrak | 1591 access, no carried 1590, ask about exploring and accept | No earlier source available. Verify transfer and replacement. | eel-1590-velrak | No matching run |
| 2 | velrak-reissue | Return after loss with space and no carried key | No earlier source available. Lose stock and force reissue. | eel-1590-velrak-reissue | No matching run |

## eel-gate 1590

**Dusty key × 1** · Carry the dusty key at the east gate. Bank and Velrak acquisition run through the incoming pairs.

Resolver — [control/tasks/quests/heroes-quest/eel-gate.ts#continueHeroesEelGate](../../../tasks/quests/heroes-quest/eel-gate.ts)

Verify — Verify door 2623 crossing, key retained.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1590-held | No matching run |

## eel-entry--eel-gate 1590

**Dusty key × 1** · Legends’ shop requires prior Heroes completion. Ground spawn is a recovery candidate only from a reachable side.

Resolver — [control/tasks/quests/heroes-quest/eel-entry.ts#continueHeroesEelEntry](../../../tasks/quests/heroes-quest/eel-entry.ts)

Verify — Verify door 2623 crossing, key retained.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1590-held | No matching run |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-1590-bank | No matching run |

## eel-key--eel-gate 1590

**Dusty key × 1** · Legends’ shop requires prior Heroes completion. Ground spawn is a recovery candidate only from a reachable side.

Resolver — [control/tasks/quests/heroes-quest/eel-key.ts#continueHeroesEelKey](../../../tasks/quests/heroes-quest/eel-key.ts)

Verify — Verify door 2623 crossing, key retained.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | velrak | 1591 access, no carried 1590, ask about exploring and accept | No earlier source available. Verify transfer and replacement. | eel-1590-velrak | No matching run |

## eel-fish 2148

**Raw lava eel × 1** · Fishing 53, 1585, 313. Need room unless final bait. Verify reachability separately for both static sites.

Resolver — [control/tasks/quests/heroes-quest/eel-fish.ts#continueHeroesEelFish](../../../tasks/quests/heroes-quest/eel-fish.ts)

Verify — Cook to 2149.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-2148-held | No matching run |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-2148-bank | No matching run |
| 3 | taverley | NPC 800, follow fishing movement enum | No earlier source available. Verify transfer and replacement. | eel-2148-taverley | No matching run |
| 4 | lava-maze | Loc 2630 at 3070–3071,3839. Check approach and return, 946 or slash option if a web intervenes. | No earlier source available. Verify transfer and replacement. | eel-2148-lava-maze | [Failed · 400 ms · 195666435318308](evidence/eel-fish-maze1.json) · [Logout timed out](stage-reports/eel-fish.md) |
| 5 | underground | Loc 2630 at 2750,9533–9534. Prove legal access and return first. Do not assume a connection to Saniboch. | No earlier source available. Verify transfer and replacement. | eel-2148-underground | Needs setup |
| 6 | refish | After loss restore 1585 and 313, recheck nearest accessible spot | No earlier source available. Verify transfer and replacement. | eel-2148-refish | No matching run |

## eel-fish 946

**Knife × 1** · Optional loc 2630 route only if web 733 blocks access. Check existing slash option first.

Resolver — [control/tasks/quests/heroes-quest/eel-maze.ts#catchHeroesMazeEel](../../../tasks/quests/heroes-quest/eel-maze.ts)

Verify — Verify web crossed and bait fishing available.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-946-held | No matching run |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-946-bank | Needs setup |
| 3 | spawn-m39-47-0-33-22 | Reachable 2529,3030 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m39-47-0-33-22 | Needs setup |
| 4 | spawn-m39-51-0-47-24 | Reachable 2543,3288 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m39-51-0-47-24 | Needs setup |
| 5 | spawn-m40-148-0-7-54 | Reachable 2567,9526 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m40-148-0-7-54 | Needs setup |
| 6 | spawn-m40-151-0-4-5 | Reachable 2564,9669 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m40-151-0-4-5 | Needs setup |
| 7 | spawn-m41-152-0-29-39 | Reachable 2653,9767 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m41-152-0-29-39 | Needs setup |
| 8 | spawn-m41-58-0-57-5 | Reachable 2681,3717 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m41-58-0-57-5 | Needs setup |
| 9 | spawn-m42-53-0-12-15 | Reachable 2700,3407 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m42-53-0-12-15 | Needs setup |
| 10 | spawn-m42-54-0-16-19 | Reachable 2704,3475 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m42-54-0-16-19 | Needs setup |
| 11 | spawn-m44-53-0-4-58 | Reachable 2820,3450 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m44-53-0-4-58 | Needs setup |
| 12 | spawn-m45-49-0-23-12 | Reachable 2903,3148 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m45-49-0-23-12 | Needs setup |
| 13 | spawn-m50-150-0-15-25 | Reachable 3215,9625 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m50-150-0-15-25 | Needs setup |
| 14 | spawn-m50-50-0-24-2 | Reachable 3224,3202 p0, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m50-50-0-24-2 | Needs setup |
| 15 | spawn-m50-53-1-18-26 | Reachable 3218,3418 p1, observed ground stock | No earlier source available. Force one miss, then release. | eel-946-spawn-m50-53-1-18-26 | Needs setup |
| 16 | shop-bedabincampshop | bedabincampshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-946-shop-bedabincampshop | Needs setup |
| 17 | shop-generalshopogre | generalshopogre access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-946-shop-generalshopogre | Needs setup |
| 18 | shop-gnomeshop-heck | gnomeshop_heck access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-946-shop-gnomeshop-heck | Needs setup |
| 19 | shop-gnomeshop-hudo | gnomeshop_hudo access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-946-shop-gnomeshop-hudo | Needs setup |
| 20 | shop-junglestore | junglestore access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-946-shop-junglestore | Needs setup |
| 21 | shop-lighthouseshop | lighthouseshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-946-shop-lighthouseshop | Needs setup |
| 22 | shop-shantayshop | shantayshop access, 995 for quoted price and a stocked row | No earlier source available. Force one miss, then release. | eel-946-shop-shantayshop | Needs setup |
| 23 | drop-jogre | jogre loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-946-drop-jogre | Needs setup |
| 24 | drop-mugger | mugger loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-946-drop-mugger | Needs setup |
| 25 | drop-macro-event-dryad | macro_event_dryad loot, eligible encounter and pickup | No earlier source available. Force one miss, then release. | eel-946-drop-macro-event-dryad | Needs setup |

## eel-gate--eel-fish 2148

**Raw lava eel × 1** · Fishing 53, 1585, 313. Need room unless final bait. Verify reachability separately for both static sites.

Resolver — [control/tasks/quests/heroes-quest/eel-fish.ts#continueHeroesEelFish](../../../tasks/quests/heroes-quest/eel-fish.ts)

Verify — Cook to 2149.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | taverley | NPC 800, follow fishing movement enum | No earlier source available. Verify transfer and replacement. | eel-2148-taverley | No matching run |

## eel-cook 2149

**Lava eel × 1** · Cooking 53. Both cooked and burnt outputs map to 2149. Protect from eating.

Resolver — [control/tasks/quests/heroes-quest/eel-cook.ts#continueHeroesEelCook](../../../tasks/quests/heroes-quest/eel-cook.ts)

Verify — Verify journal and reserve one for Achietties.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-2149-held | No matching run |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-2149-bank | No matching run |
| 3 | range | 2148 on range | No earlier source available. Verify transfer and replacement. | eel-2149-range | No matching run |
| 4 | fire | 2148 on active fire | No earlier source available. Verify transfer and replacement. | eel-2149-fire | No matching run |
| 5 | recook | After loss recheck 2148, recatch only if necessary | No earlier source available. Verify transfer and replacement. | eel-2149-recook | No matching run |

## eel-fish--eel-cook 2149

**Lava eel × 1** · Cooking 53. Both cooked and burnt outputs map to 2149. Protect from eating.

Resolver — [control/tasks/quests/heroes-quest/eel-cook.ts#continueHeroesEelCook](../../../tasks/quests/heroes-quest/eel-cook.ts)

Verify — Verify journal and reserve one for Achietties.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | range | 2148 on range | No earlier source available. Verify transfer and replacement. | eel-2149-range | No matching run |

## eel-kit--eel-cook 2149

**Lava eel × 1** · Cooking 53. Both cooked and burnt outputs map to 2149. Protect from eating.

Resolver — [control/tasks/quests/heroes-quest/eel-cook.ts#continueHeroesEelCook](../../../tasks/quests/heroes-quest/eel-cook.ts)

Verify — Verify journal and reserve one for Achietties.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | range | 2148 on range | No earlier source available. Verify transfer and replacement. | eel-2149-range | No matching run |

## phoenix 556

**Air rune × 55** · Wind Strike uses one per cast. Verify both stacks, including after loss.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 556-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 556-bank | No matching run |
| 3 | aubury | Varrock. Verify access, stock, 995 and price. | Disable through bank. | 556-aubury | No matching run |
| 4 | betty | Port Sarim. Verify access, stock, 995 and price. | Disable through aubury. | 556-betty | No matching run |
| 5 | yanille | Magic 66. Verify access, stock, 995 and price. | Disable through betty. | 556-yanille | Needs setup |
| 6 | spawn-3150-3247 | Plane 0, (3150, 3247), accessible unclaimed spawn and return. | Disable through yanille. | 556-spawn-3150-3247 | Needs setup |
| 7 | spawn-2938-3158 | Plane 0, (2938, 3158), accessible unclaimed spawn and return. | Disable through spawn-3150-3247. | 556-spawn-2938-3158 | Needs setup |
| 8 | craft | Runecraft 1, 1438 + 1436 per batch. Count output. | Disable through spawn-2938-3158. | 556-craft | Needs setup |
| 9 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through craft. | 556-drop-wizard | Needs setup |
| 10 | drop-dark-wizard | Accessible dark wizard, safe HP, own drop, spare slot. | Disable through drop-wizard. | 556-drop-dark-wizard | Needs setup |
| 11 | drop-zombie | Accessible zombie, safe HP, own drop, spare slot. | Disable through drop-dark-wizard. | 556-drop-zombie | Needs setup |
| 12 | drop-chaos-druid | Accessible chaos druid, safe HP, own drop, spare slot. | Disable through drop-zombie. | 556-drop-chaos-druid | Needs setup |
| 13 | drop-chaos-dwarf | Accessible chaos dwarf, safe HP, own drop, spare slot. | Disable through drop-chaos-druid. | 556-drop-chaos-dwarf | Needs setup |
| 14 | drop-necromancer | Accessible necromancer, safe HP, own drop, spare slot. | Disable through drop-chaos-dwarf. | 556-drop-necromancer | Needs setup |
| 15 | drop-guard | Accessible guard, safe HP, own drop, spare slot. | Disable through drop-necromancer. | 556-drop-guard | Needs setup |
| 16 | drop-skeleton | Accessible skeleton, safe HP, own drop, spare slot. | Disable through drop-guard. | 556-drop-skeleton | Needs setup |
| 17 | drop-moss-giant | Accessible moss giant, safe HP, own drop, spare slot. | Disable through drop-skeleton. | 556-drop-moss-giant | Needs setup |
| 18 | drop-pirate | Accessible pirate, safe HP, own drop, spare slot. | Disable through drop-moss-giant. | 556-drop-pirate | Needs setup |
| 19 | drop-yanille-soldier-tower-guard | Accessible yanille soldier tower guard, safe HP, own drop, spare slot. | Disable through drop-pirate. | 556-drop-yanille-soldier-tower-guard | Needs setup |
| 20 | drop-chaos-druid-warrior | Accessible chaos druid warrior, safe HP, own drop, spare slot. | Disable through drop-yanille-soldier-tower-guard. | 556-drop-chaos-druid-warrior | Needs setup |
| 21 | drop-black-demon | Accessible black demon, safe HP, own drop, spare slot. | Disable through drop-chaos-druid-warrior. | 556-drop-black-demon | Needs setup |
| 22 | drop-elemental-air | Accessible elemental air, safe HP, own drop, spare slot. | Disable through drop-black-demon. | 556-drop-elemental-air | Needs setup |
| 23 | drop-death-guard | Accessible death guard, safe HP, own drop, spare slot. | Disable through drop-elemental-air. | 556-drop-death-guard | Needs setup |
| 24 | drop-death-archer | Accessible death archer, safe HP, own drop, spare slot. | Disable through drop-death-guard. | 556-drop-death-archer | Needs setup |

## phoenix 558

**Mind rune × 55** · Wind Strike uses one per cast. Verify both stacks, including after loss.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 558-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 558-bank | No matching run |
| 3 | aubury | Varrock. Verify access, stock, 995 and price. | Disable through bank. | 558-aubury | No matching run |
| 4 | betty | Port Sarim. Verify access, stock, 995 and price. | Disable through aubury. | 558-betty | No matching run |
| 5 | yanille | Magic 66. Verify access, stock, 995 and price. | Disable through betty. | 558-yanille | Needs setup |
| 6 | spawn-3206-3208 | Plane 0, (3206, 3208), accessible unclaimed spawn and return. | Disable through yanille. | 558-spawn-3206-3208 | Needs setup |
| 7 | spawn-3224-9910 | Plane 0, (3224, 9910), accessible unclaimed spawn and return. | Disable through spawn-3206-3208. | 558-spawn-3224-9910 | Needs setup |
| 8 | craft | Runecraft 2, 1448 + 1436 per batch. Count output. | Disable through spawn-3224-9910. | 558-craft | Needs setup |
| 9 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through craft. | 558-drop-wizard | Needs setup |
| 10 | drop-dark-wizard | Accessible dark wizard, safe HP, own drop, spare slot. | Disable through drop-wizard. | 558-drop-dark-wizard | Needs setup |
| 11 | drop-zombie | Accessible zombie, safe HP, own drop, spare slot. | Disable through drop-dark-wizard. | 558-drop-zombie | Needs setup |
| 12 | drop-chaos-druid | Accessible chaos druid, safe HP, own drop, spare slot. | Disable through drop-zombie. | 558-drop-chaos-druid | Needs setup |
| 13 | drop-chaos-dwarf | Accessible chaos dwarf, safe HP, own drop, spare slot. | Disable through drop-chaos-druid. | 558-drop-chaos-dwarf | Needs setup |
| 14 | drop-necromancer | Accessible necromancer, safe HP, own drop, spare slot. | Disable through drop-chaos-dwarf. | 558-drop-necromancer | Needs setup |
| 15 | drop-man | Accessible man, safe HP, own drop, spare slot. | Disable through drop-necromancer. | 558-drop-man | Needs setup |
| 16 | drop-goblin | Accessible goblin, safe HP, own drop, spare slot. | Disable through drop-man. | 558-drop-goblin | Needs setup |
| 17 | drop-barbarian | Accessible barbarian, safe HP, own drop, spare slot. | Disable through drop-goblin. | 558-drop-barbarian | Needs setup |
| 18 | drop-farmer | Accessible farmer, safe HP, own drop, spare slot. | Disable through drop-barbarian. | 558-drop-farmer | Needs setup |
| 19 | drop-mugger | Accessible mugger, safe HP, own drop, spare slot. | Disable through drop-farmer. | 558-drop-mugger | Needs setup |
| 20 | drop-giant | Accessible giant, safe HP, own drop, spare slot. | Disable through drop-mugger. | 558-drop-giant | Needs setup |
| 21 | drop-white-knight | Accessible white knight, safe HP, own drop, spare slot. | Disable through drop-giant. | 558-drop-white-knight | Needs setup |
| 22 | drop-black-knight | Accessible black knight, safe HP, own drop, spare slot. | Disable through drop-white-knight. | 558-drop-black-knight | Needs setup |
| 23 | drop-ice-giant | Accessible ice giant, safe HP, own drop, spare slot. | Disable through drop-black-knight. | 558-drop-ice-giant | Needs setup |
| 24 | drop-afflicted | Accessible afflicted, safe HP, own drop, spare slot. | Disable through drop-ice-giant. | 558-drop-afflicted | Needs setup |

## phoenix 1436

**Rune essence × 1** · Per batch, ceil(deficit / (1 + floor(Runecraft / (11 air or 14 mind)))).

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1436-held | Needs setup |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1436-bank | Needs setup |
| 3 | aubury | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through bank. | 1436-aubury | Needs setup |
| 4 | sedridor | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through aubury. | 1436-sedridor | Needs setup |
| 5 | cromperty | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through sedridor. | 1436-cromperty | Needs setup |
| 6 | brimstail | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through cromperty. | 1436-brimstail | Needs setup |
| 7 | distentor | Rune Mysteries, accessible teleport, ice-kit pickaxe, Magic 66. Mine and confirm exit. | Disable through brimstail. | 1436-distentor | Needs setup |

## phoenix 1438

**Air talisman × 1** · Use on air ruins. Retain for later batches.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1438-held | Needs setup |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1438-bank | Needs setup |
| 3 | drop-goblin | Accessible goblin, safe HP, own drop, spare slot. | Disable through bank. | 1438-drop-goblin | Needs setup |
| 4 | duke | Active Rune Mysteries and no talisman anywhere. Reissue only, preserve its quest flag. | Disable through drop-goblin. | 1438-duke | Needs setup |

## phoenix 1448

**Mind talisman × 1** · Use on mind ruins. Retain for later batches.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1448-held | Needs setup |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1448-bank | Needs setup |
| 3 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through bank. | 1448-drop-wizard | Needs setup |
| 4 | drop-imp | Accessible imp, safe HP, own drop, spare slot. | Disable through drop-wizard. | 1448-drop-imp | Needs setup |
| 5 | drop-yanille-soldier-tower-guard | Accessible yanille soldier tower guard, safe HP, own drop, spare slot. | Disable through drop-imp. | 1448-drop-yanille-soldier-tower-guard | Needs setup |

## phoenix 995

**Coins × 1** · Conditional minimum. Recompute total at live prices, protect fare.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Buy missing runes and verify both stacks.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | No matching run |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Needs setup |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Needs setup |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Needs setup |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Needs setup |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Needs setup |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Needs setup |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Needs setup |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Needs setup |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Needs setup |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Needs setup |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Needs setup |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Needs setup |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Needs setup |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Needs setup |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Needs setup |

## phoenix-outbound 995

**Coins × 60** · Each crossing 30. Island requires local targets.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Pay once, observe landing and balance.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | No matching run |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Needs setup |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Needs setup |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Needs setup |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Needs setup |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Needs setup |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Needs setup |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Needs setup |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Needs setup |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Needs setup |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Needs setup |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Needs setup |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Needs setup |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Needs setup |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Needs setup |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Needs setup |

## side-key 1586

**Miscellaneous key × 1** · Phoenix J4. Not consumed.

Resolver — [control/tasks/quests/heroes-quest.ts](../../../tasks/quests/heroes-quest.ts) (planned)

Verify — Cross 2622.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | side-key-1586-held | Needs setup |
| 2 | bank | Withdraw observed deficit | None on player | side-key-1586-bank | Needs setup |
| 3 | partner | Named Black Arm with 1586 | Unowned, delay transfer | side-key-1586-partner | [Historical pass · 140 ms · 50962843040947](evidence/side-key-side-key-1586-partner-193.json) |
| 4 | retrade | Partner returns to Grip | Lost after transfer | side-key-1586-retrade | Needs setup |
| 5 | resale | Observed all-stock resale | No partner stock | side-key-1586-resale | Needs setup |

## receive-candle 1577

**Pete's candlestick × 1** · Phoenix must have J5.

Resolver — [control/tasks/quests/heroes-quest.ts](../../../tasks/quests/heroes-quest.ts) (planned)

Verify — Straven J6.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | receive-candle-1577-held | Needs setup |
| 2 | bank | Withdraw observed deficit | None on player | receive-candle-1577-bank | Needs setup |
| 3 | partner | Verified Black Arm surplus | Delay partner | receive-candle-1577-partner | [Historical pass · 140 ms · 50962843040947](evidence/receive-candle-receive-candle-1577-partner-193.json) |
| 4 | retrade | Partner reopens chest | Lost after receipt | receive-candle-1577-retrade | Needs setup |
| 5 | resale | Observed all-stock resale | No partner stock | receive-candle-1577-resale | Needs setup |

## phoenix-return 995

**Coins × 30** · Each crossing 30. Island requires local targets.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Pay once, observe landing and balance.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | No matching run |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Needs setup |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Needs setup |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Needs setup |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Needs setup |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Needs setup |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Needs setup |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Needs setup |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Needs setup |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Needs setup |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Needs setup |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Needs setup |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Needs setup |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Needs setup |

## straven 1579

**Thieves' armband × 1** · Exchange J5. Recovery J6.

Resolver — [control/tasks/quests/heroes-quest.ts](../../../tasks/quests/heroes-quest.ts) (planned)

Verify — J6 and reward.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | straven-1579-held | No matching run |
| 2 | bank | Withdraw observed deficit | None on player | straven-1579-bank | No matching run |
| 3 | exchange | Straven takes 1577 ×1 | Delay NPC after credit | straven-1579-exchange | No matching run |
| 4 | spare | Straven with zero total | Lost before reward | straven-1579-spare | No matching run |

## disguise 1165

**Black full helm × 1** · Plain, Defence 10, 995 at live price. Replace until J10.

Resolver — [control/tasks/quests/heroes-quest/black-arm-disguise.ts#prepareHeroesDisguise](../../../tasks/quests/heroes-quest/black-arm-disguise.ts)

Verify — Confirm all worn, then J10.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | disguise-1165-held | No matching run |
| 2 | worn | Exact equipped slot | Empty pack | disguise-1165-worn | No matching run |
| 3 | bank | Withdraw observed deficit | None on player | disguise-1165-bank | No matching run |
| 4 | valaine | Valaine, 32 QP | No owned helm | disguise-1165-valaine | No matching run |
| 5 | resale | Observed all-stock shop resale | Fixed stock absent | disguise-1165-resale | Needs setup |
| 6 | easy-clue | Eligible easy trail normal reward | Shops dry, prove exact roll | disguise-1165-easy-clue | Needs setup |
| 7 | restock | Observe actual refill | All alternatives dry | disguise-1165-restock | Needs setup |

## disguise 1125

**Black platebody × 1** · Plain, Defence 10, 995 at live price. Replace until J10.

Resolver — [control/tasks/quests/heroes-quest/black-arm-disguise.ts#prepareHeroesDisguise](../../../tasks/quests/heroes-quest/black-arm-disguise.ts)

Verify — Confirm all worn, then J10.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | disguise-1125-held | No matching run |
| 2 | worn | Exact equipped slot | Empty pack | disguise-1125-worn | No matching run |
| 3 | bank | Withdraw observed deficit | None on player | disguise-1125-bank | No matching run |
| 4 | horvik | Horvik, Varrock | No owned body | disguise-1125-horvik | No matching run |
| 5 | zenesha | Zenesha, Ardougne | Horvik depleted | disguise-1125-zenesha | Needs setup |
| 6 | resale | Observed all-stock shop resale | Fixed stock absent | disguise-1125-resale | Needs setup |
| 7 | easy-clue | Eligible easy trail normal reward | Shops dry, prove exact roll | disguise-1125-easy-clue | Needs setup |
| 8 | restock | Observe actual refill | All alternatives dry | disguise-1125-restock | Needs setup |

## disguise 1077

**Black platelegs × 1** · Plain, Defence 10, 995 at live price. Replace until J10.

Resolver — [control/tasks/quests/heroes-quest/black-arm-disguise.ts#prepareHeroesDisguise](../../../tasks/quests/heroes-quest/black-arm-disguise.ts)

Verify — Confirm all worn, then J10.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | disguise-1077-held | No matching run |
| 2 | worn | Exact equipped slot | Empty pack | disguise-1077-worn | No matching run |
| 3 | bank | Withdraw observed deficit | None on player | disguise-1077-bank | No matching run |
| 4 | louie | Louie legs, Al Kharid | No owned legs | disguise-1077-louie | No matching run |
| 5 | valaine | Valaine, 32 QP | Louie depleted | disguise-1077-valaine | Needs setup |
| 6 | resale | Observed all-stock shop resale | Fixed stock absent | disguise-1077-resale | Needs setup |
| 7 | easy-clue | Eligible easy trail normal reward | Shops dry, prove exact roll | disguise-1077-easy-clue | Needs setup |
| 8 | restock | Observe actual refill | All alternatives dry | disguise-1077-restock | Needs setup |

## disguise 995

**Coins × 1372** · Conditional minimum. Recompute total at live prices, protect fare.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Check current prices. Equip all three, preserve fare.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | No matching run |
| 2 | bank | Cash in bank | Empty pack | i995-bank | No matching run |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Needs setup |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Needs setup |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Needs setup |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Needs setup |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Needs setup |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Needs setup |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Needs setup |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Needs setup |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Needs setup |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Needs setup |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Needs setup |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Needs setup |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Needs setup |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Needs setup |

## black-arm-outbound 995

**Coins × 60** · Each crossing 30. Island requires local targets.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Pay once, observe landing and balance.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | No matching run |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Needs setup |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Needs setup |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Needs setup |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Needs setup |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Needs setup |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Needs setup |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Needs setup |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Needs setup |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Needs setup |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Needs setup |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Needs setup |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Needs setup |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Needs setup |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Needs setup |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Needs setup |

## papers 1584

**Id papers × 1** · J8 issue or J9–10 recovery. Consumed J11.

Resolver — [control/tasks/quests/heroes-quest/black-arm.ts#continueHeroesBlackArm](../../../tasks/quests/heroes-quest/black-arm.ts)

Verify — Garv J10 then Grip J11.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | papers-1584-held | No matching run |
| 2 | bank | Withdraw observed deficit | None on player | papers-1584-bank | No matching run |
| 3 | trobert | Volunteer at HQ | Unowned, delay NPC | papers-1584-trobert | No matching run |
| 4 | spare | Ask Trobert with total zero | Lose at J9 and J10 | papers-1584-spare | No matching run |

## misc-key 1586

**Miscellaneous key × 1** · Grip checks own total. Trade only after both checks.

Resolver — [control/tasks/quests/heroes-quest/black-arm.ts#continueHeroesBlackArm](../../../tasks/quests/heroes-quest/black-arm.ts)

Verify — 1586 reaches Phoenix.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | misc-key-1586-held | No matching run |
| 2 | bank | Withdraw observed deficit | None on player | misc-key-1586-bank | No matching run |
| 3 | grip | Duties then work at J11 | Unowned, Grip absent then returns | misc-key-1586-grip | No matching run |
| 4 | reissue | Repeat with total zero | Lost after issue | misc-key-1586-reissue | [Historical pass · 400 ms · 141650116191403](evidence/misc-key-reissue1.json) · zero fresh |

## keyring 1588

**Grips' keyring × 1** · Public drop, untradeable. No telegrab.

Resolver — [control/tasks/quests/heroes-quest/black-arm.ts#continueHeroesBlackArm](../../../tasks/quests/heroes-quest/black-arm.ts)

Verify — Unlock and cross 2621.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | keyring-1588-held | No matching run |
| 2 | bank | Withdraw observed deficit | None on player | keyring-1588-bank | No matching run |
| 3 | drop | Phoenix kills Grip | No owned ring | keyring-1588-drop | No matching run |
| 4 | retry | Repeat on respawn | Contested drop or lost ring | keyring-1588-retry | No matching run |

## chest 1577

**Pete's candlestick × 2** · J11 needs chest credit. Held/bank recovery only at J12.

Resolver — [control/tasks/quests/heroes-quest/black-arm.ts#continueHeroesBlackArm](../../../tasks/quests/heroes-quest/black-arm.ts)

Verify — J12 then one each.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | chest-1577-held | No matching run |
| 2 | bank | Withdraw observed deficit | None on player | chest-1577-bank | [Historical pass · 400 ms · 65208592195798](evidence/chest-shilo1.json) · zero fresh |
| 3 | search | Two slots, zero total | Ring access, chest closed | chest-1577-search | No matching run |
| 4 | repeat | Zero total at J12 | Lost after credit | chest-1577-repeat | No matching run |

## black-arm-return 995

**Coins × 30** · Each crossing 30. Island requires local targets.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Pay once, observe landing and balance.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | No matching run |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Needs setup |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Needs setup |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Needs setup |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Needs setup |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Needs setup |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Needs setup |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Needs setup |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Needs setup |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Needs setup |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Needs setup |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Needs setup |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Needs setup |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Needs setup |
| 15 | ground-brimhaven-1 | Already J12 with 1588, pile at 2765,3198 | No local cash. Prove exit. | i995-ground-brimhaven-1 | Needs setup |
| 16 | ground-brimhaven-2 | Already J12 with 1588, pile at 2767,3197 | No local cash. Prove exit. | i995-ground-brimhaven-2 | Needs setup |
| 17 | ground-brimhaven-3 | Already J12 with 1588, pile at 2767,3199 | No local cash. Prove exit. | i995-ground-brimhaven-3 | Needs setup |
| 18 | ground-brimhaven-4 | Already J12 with 1588, pile at 2768,3198 | No local cash. Prove exit. | i995-ground-brimhaven-4 | Needs setup |
| 19 | ground-brimhaven-5 | Already J12 with 1588, pile at 2772,3197 | No local cash. Prove exit. | i995-ground-brimhaven-5 | Needs setup |

## katrine 1577

**Pete's candlestick × 1** · Black Arm must have J12.

Resolver — [control/tasks/quests/heroes-quest/black-arm.ts#continueHeroesBlackArm](../../../tasks/quests/heroes-quest/black-arm.ts)

Verify — Katrine J13.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | katrine-1577-held | No matching run |
| 2 | bank | Withdraw observed deficit | None on player | katrine-1577-bank | No matching run |
| 3 | retained | Keep one of chest pair | Transfer first to partner | katrine-1577-retained | Needs setup |
| 4 | repeat | Reopen chest with zero total | Lost retained candle | katrine-1577-repeat | Needs setup |
| 5 | partner | Verified surplus via trade | No ring after loss | katrine-1577-partner | Needs setup |
| 6 | resale | Observed all-stock resale | No partner surplus | katrine-1577-resale | Needs setup |

## katrine 1579

**Thieves' armband × 1** · Exchange J12. Recovery J13.

Resolver — [control/tasks/quests/heroes-quest/black-arm.ts#continueHeroesBlackArm](../../../tasks/quests/heroes-quest/black-arm.ts)

Verify — J13 and reward.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | katrine-1579-held | No matching run |
| 2 | bank | Withdraw observed deficit | None on player | katrine-1579-bank | No matching run |
| 3 | exchange | Katrine takes 1577 ×1 | Delay NPC after credit | katrine-1579-exchange | No matching run |
| 4 | spare | Katrine with zero total | Lost before reward | katrine-1579-spare | No matching run |

## reward 1583

**Fire feather × 1** · Reserve through turn-in. Never eat 2149.

Resolver — [control/tasks/quests/heroes-quest/reward.ts#continueHeroesReward](../../../tasks/quests/heroes-quest/reward.ts)

Verify — J15, −1 each, +1 QP.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | In pack | No spare | i1583-held | No matching run |
| 2 | bank | One banked, slot free | No carried copy | i1583-bank | [Historical pass · 140 ms · 79384331944436](evidence/reward-i1583-bank-193.json) |
| 3 | fire-feather | Replace via fire-feather at saved gang stage | Lost before turn-in, no stock | i1583-fire-feather | No matching run |

## reward 2149

**Lava eel × 1** · Reserve through turn-in. Never eat 2149.

Resolver — [control/tasks/quests/heroes-quest/reward.ts#continueHeroesReward](../../../tasks/quests/heroes-quest/reward.ts)

Verify — J15, −1 each, +1 QP.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | In pack | No spare | i2149-held | No matching run |
| 2 | bank | One banked, slot free | No carried copy | i2149-bank | [Historical pass · 140 ms · 182869808190576](evidence/reward-i2149-bank-193.json) |
| 3 | eel-cook | Replace via eel-cook at saved gang stage | Lost before turn-in, no stock | i2149-eel-cook | No matching run |

## reward 1579

**Thieves’ armband × 1** · Reserve through turn-in. Never eat 2149.

Resolver — [control/tasks/quests/heroes-quest/reward.ts#continueHeroesReward](../../../tasks/quests/heroes-quest/reward.ts)

Verify — J15, −1 each, +1 QP.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | In pack | No spare | i1579-held | No matching run |
| 2 | bank | One banked, slot free | No carried copy | i1579-bank | [Historical pass · 140 ms · 164788484222270](evidence/reward-i1579-bank-193.json) |
| 3 | straven | Replace via straven at saved gang stage | Lost before turn-in, no stock | i1579-straven | No matching run |
| 4 | katrine | Replace via katrine at saved gang stage | Lost before turn-in, no stock | i1579-katrine | No matching run |

## accept--ice-kit 1580

**Ice gloves × 1** · Pre-owned items only. The ice-kit cohort separately probes acquisition and replacement.

Resolver — [control/tasks/quests/heroes-quest/ice-kit.ts#prepareHeroesIceKit](../../../tasks/quests/heroes-quest/ice-kit.ts)

Verify — Confirm J1, 55 points and route to entrana

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | worn | One Ice gloves in worn. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | gloves-worn | No matching run |
| 2 | pack | One Ice gloves in pack. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | gloves-carried | No matching run |
| 3 | bank | One Ice gloves in bank. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | gloves-banked | No matching run |

## accept--ice-kit 1265

**Bronze pickaxe × 1** · Pre-owned items only. The ice-kit cohort separately probes acquisition and replacement.

Resolver — [control/tasks/mining-pickaxes.ts#ensureUsablePickaxe](../../../tasks/mining-pickaxes.ts)

Verify — Confirm J1, 55 points and route to rockslide

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | One Bronze pickaxe in pack. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1265-pack | No matching run |
| 2 | worn | One Bronze pickaxe in worn. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1265-worn | No matching run |
| 3 | bank | One Bronze pickaxe in bank. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1265-bank | No matching run |

## accept--ice-kit 1267

**Iron pickaxe × 1** · Pre-owned items only. The ice-kit cohort separately probes acquisition and replacement.

Resolver — [control/tasks/mining-pickaxes.ts#ensureUsablePickaxe](../../../tasks/mining-pickaxes.ts)

Verify — Confirm J1, 55 points and route to rockslide

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | One Iron pickaxe in pack. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1267-pack | No matching run |
| 2 | worn | One Iron pickaxe in worn. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1267-worn | No matching run |
| 3 | bank | One Iron pickaxe in bank. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1267-bank | No matching run |

## accept--ice-kit 1269

**Steel pickaxe × 1** · Pre-owned items only. The ice-kit cohort separately probes acquisition and replacement.

Resolver — [control/tasks/mining-pickaxes.ts#ensureUsablePickaxe](../../../tasks/mining-pickaxes.ts)

Verify — Confirm J1, 55 points and route to rockslide

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | One Steel pickaxe in pack. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1269-pack | No matching run |
| 2 | worn | One Steel pickaxe in worn. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1269-worn | No matching run |
| 3 | bank | One Steel pickaxe in bank. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1269-bank | No matching run |

## accept--ice-kit 1273

**Mithril pickaxe × 1** · Pre-owned items only. The ice-kit cohort separately probes acquisition and replacement.

Resolver — [control/tasks/mining-pickaxes.ts#ensureUsablePickaxe](../../../tasks/mining-pickaxes.ts)

Verify — Confirm J1, 55 points and route to rockslide

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | One Mithril pickaxe in pack. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1273-pack | No matching run |
| 2 | worn | One Mithril pickaxe in worn. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1273-worn | No matching run |
| 3 | bank | One Mithril pickaxe in bank. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1273-bank | No matching run |

## accept--ice-kit 1271

**Adamant pickaxe × 1** · Pre-owned items only. The ice-kit cohort separately probes acquisition and replacement.

Resolver — [control/tasks/mining-pickaxes.ts#ensureUsablePickaxe](../../../tasks/mining-pickaxes.ts)

Verify — Confirm J1, 55 points and route to rockslide

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | One Adamant pickaxe in pack. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1271-pack | No matching run |
| 2 | worn | One Adamant pickaxe in worn. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1271-worn | No matching run |
| 3 | bank | One Adamant pickaxe in bank. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1271-bank | No matching run |

## accept--ice-kit 1275

**Rune pickaxe × 1** · Pre-owned items only. The ice-kit cohort separately probes acquisition and replacement.

Resolver — [control/tasks/mining-pickaxes.ts#ensureUsablePickaxe](../../../tasks/mining-pickaxes.ts)

Verify — Confirm J1, 55 points and route to rockslide

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | One Rune pickaxe in pack. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1275-pack | No matching run |
| 2 | worn | One Rune pickaxe in worn. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1275-worn | No matching run |
| 3 | bank | One Rune pickaxe in bank. Verify it at the J1 handoff. | Leave earlier sources empty. Preserve the other quest supplies. | i1275-bank | No matching run |

## phoenix--phoenix-outbound 556

**Air rune × 55** · Wind Strike uses one per cast. Verify both stacks, including after loss.

Resolver — [control/tasks/quests/heroes-quest/phoenix-supplies.ts#preparePhoenixRunes](../../../tasks/quests/heroes-quest/phoenix-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 556-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 556-bank | Needs setup |
| 3 | aubury | Varrock. Verify access, stock, 995 and price. | Disable through bank. | 556-aubury | Needs setup |
| 4 | betty | Port Sarim. Verify access, stock, 995 and price. | Disable through aubury. | 556-betty | Needs setup |
| 5 | yanille | Magic 66. Verify access, stock, 995 and price. | Disable through betty. | 556-yanille | Needs setup |
| 6 | spawn-3150-3247 | Plane 0, (3150, 3247), accessible unclaimed spawn and return. | Disable through yanille. | 556-spawn-3150-3247 | Needs setup |
| 7 | spawn-2938-3158 | Plane 0, (2938, 3158), accessible unclaimed spawn and return. | Disable through spawn-3150-3247. | 556-spawn-2938-3158 | Needs setup |
| 8 | craft | Runecraft 1, 1438 + 1436 per batch. Count output. | Disable through spawn-2938-3158. | 556-craft | Needs setup |
| 9 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through craft. | 556-drop-wizard | Needs setup |
| 10 | drop-dark-wizard | Accessible dark wizard, safe HP, own drop, spare slot. | Disable through drop-wizard. | 556-drop-dark-wizard | Needs setup |
| 11 | drop-zombie | Accessible zombie, safe HP, own drop, spare slot. | Disable through drop-dark-wizard. | 556-drop-zombie | Needs setup |
| 12 | drop-chaos-druid | Accessible chaos druid, safe HP, own drop, spare slot. | Disable through drop-zombie. | 556-drop-chaos-druid | Needs setup |
| 13 | drop-chaos-dwarf | Accessible chaos dwarf, safe HP, own drop, spare slot. | Disable through drop-chaos-druid. | 556-drop-chaos-dwarf | Needs setup |
| 14 | drop-necromancer | Accessible necromancer, safe HP, own drop, spare slot. | Disable through drop-chaos-dwarf. | 556-drop-necromancer | Needs setup |
| 15 | drop-guard | Accessible guard, safe HP, own drop, spare slot. | Disable through drop-necromancer. | 556-drop-guard | Needs setup |
| 16 | drop-skeleton | Accessible skeleton, safe HP, own drop, spare slot. | Disable through drop-guard. | 556-drop-skeleton | Needs setup |
| 17 | drop-moss-giant | Accessible moss giant, safe HP, own drop, spare slot. | Disable through drop-skeleton. | 556-drop-moss-giant | Needs setup |
| 18 | drop-pirate | Accessible pirate, safe HP, own drop, spare slot. | Disable through drop-moss-giant. | 556-drop-pirate | Needs setup |
| 19 | drop-yanille-soldier-tower-guard | Accessible yanille soldier tower guard, safe HP, own drop, spare slot. | Disable through drop-pirate. | 556-drop-yanille-soldier-tower-guard | Needs setup |
| 20 | drop-chaos-druid-warrior | Accessible chaos druid warrior, safe HP, own drop, spare slot. | Disable through drop-yanille-soldier-tower-guard. | 556-drop-chaos-druid-warrior | Needs setup |
| 21 | drop-black-demon | Accessible black demon, safe HP, own drop, spare slot. | Disable through drop-chaos-druid-warrior. | 556-drop-black-demon | Needs setup |
| 22 | drop-elemental-air | Accessible elemental air, safe HP, own drop, spare slot. | Disable through drop-black-demon. | 556-drop-elemental-air | Needs setup |
| 23 | drop-death-guard | Accessible death guard, safe HP, own drop, spare slot. | Disable through drop-elemental-air. | 556-drop-death-guard | Needs setup |
| 24 | drop-death-archer | Accessible death archer, safe HP, own drop, spare slot. | Disable through drop-death-guard. | 556-drop-death-archer | Needs setup |

## phoenix--phoenix-outbound 558

**Mind rune × 55** · Wind Strike uses one per cast. Verify both stacks, including after loss.

Resolver — [control/tasks/quests/heroes-quest/phoenix-supplies.ts#preparePhoenixRunes](../../../tasks/quests/heroes-quest/phoenix-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 558-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 558-bank | Needs setup |
| 3 | aubury | Varrock. Verify access, stock, 995 and price. | Disable through bank. | 558-aubury | Needs setup |
| 4 | betty | Port Sarim. Verify access, stock, 995 and price. | Disable through aubury. | 558-betty | Needs setup |
| 5 | yanille | Magic 66. Verify access, stock, 995 and price. | Disable through betty. | 558-yanille | Needs setup |
| 6 | spawn-3206-3208 | Plane 0, (3206, 3208), accessible unclaimed spawn and return. | Disable through yanille. | 558-spawn-3206-3208 | Needs setup |
| 7 | spawn-3224-9910 | Plane 0, (3224, 9910), accessible unclaimed spawn and return. | Disable through spawn-3206-3208. | 558-spawn-3224-9910 | Needs setup |
| 8 | craft | Runecraft 2, 1448 + 1436 per batch. Count output. | Disable through spawn-3224-9910. | 558-craft | Needs setup |
| 9 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through craft. | 558-drop-wizard | Needs setup |
| 10 | drop-dark-wizard | Accessible dark wizard, safe HP, own drop, spare slot. | Disable through drop-wizard. | 558-drop-dark-wizard | Needs setup |
| 11 | drop-zombie | Accessible zombie, safe HP, own drop, spare slot. | Disable through drop-dark-wizard. | 558-drop-zombie | Needs setup |
| 12 | drop-chaos-druid | Accessible chaos druid, safe HP, own drop, spare slot. | Disable through drop-zombie. | 558-drop-chaos-druid | Needs setup |
| 13 | drop-chaos-dwarf | Accessible chaos dwarf, safe HP, own drop, spare slot. | Disable through drop-chaos-druid. | 558-drop-chaos-dwarf | Needs setup |
| 14 | drop-necromancer | Accessible necromancer, safe HP, own drop, spare slot. | Disable through drop-chaos-dwarf. | 558-drop-necromancer | Needs setup |
| 15 | drop-man | Accessible man, safe HP, own drop, spare slot. | Disable through drop-necromancer. | 558-drop-man | Needs setup |
| 16 | drop-goblin | Accessible goblin, safe HP, own drop, spare slot. | Disable through drop-man. | 558-drop-goblin | Needs setup |
| 17 | drop-barbarian | Accessible barbarian, safe HP, own drop, spare slot. | Disable through drop-goblin. | 558-drop-barbarian | Needs setup |
| 18 | drop-farmer | Accessible farmer, safe HP, own drop, spare slot. | Disable through drop-barbarian. | 558-drop-farmer | Needs setup |
| 19 | drop-mugger | Accessible mugger, safe HP, own drop, spare slot. | Disable through drop-farmer. | 558-drop-mugger | Needs setup |
| 20 | drop-giant | Accessible giant, safe HP, own drop, spare slot. | Disable through drop-mugger. | 558-drop-giant | Needs setup |
| 21 | drop-white-knight | Accessible white knight, safe HP, own drop, spare slot. | Disable through drop-giant. | 558-drop-white-knight | Needs setup |
| 22 | drop-black-knight | Accessible black knight, safe HP, own drop, spare slot. | Disable through drop-white-knight. | 558-drop-black-knight | Needs setup |
| 23 | drop-ice-giant | Accessible ice giant, safe HP, own drop, spare slot. | Disable through drop-black-knight. | 558-drop-ice-giant | Needs setup |
| 24 | drop-afflicted | Accessible afflicted, safe HP, own drop, spare slot. | Disable through drop-ice-giant. | 558-drop-afflicted | Needs setup |

## phoenix--phoenix-outbound 1436

**Rune essence × 1** · Per batch, ceil(deficit / (1 + floor(Runecraft / (11 air or 14 mind)))).

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1436-held | Needs setup |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1436-bank | Needs setup |
| 3 | aubury | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through bank. | 1436-aubury | Needs setup |
| 4 | sedridor | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through aubury. | 1436-sedridor | Needs setup |
| 5 | cromperty | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through sedridor. | 1436-cromperty | Needs setup |
| 6 | brimstail | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through cromperty. | 1436-brimstail | Needs setup |
| 7 | distentor | Rune Mysteries, accessible teleport, ice-kit pickaxe, Magic 66. Mine and confirm exit. | Disable through brimstail. | 1436-distentor | Needs setup |

## phoenix--phoenix-outbound 1438

**Air talisman × 1** · Use on air ruins. Retain for later batches.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1438-held | Needs setup |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1438-bank | Needs setup |
| 3 | drop-goblin | Accessible goblin, safe HP, own drop, spare slot. | Disable through bank. | 1438-drop-goblin | Needs setup |
| 4 | duke | Active Rune Mysteries and no talisman anywhere. Reissue only, preserve its quest flag. | Disable through drop-goblin. | 1438-duke | Needs setup |

## phoenix--phoenix-outbound 1448

**Mind talisman × 1** · Use on mind ruins. Retain for later batches.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1448-held | Needs setup |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1448-bank | Needs setup |
| 3 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through bank. | 1448-drop-wizard | Needs setup |
| 4 | drop-imp | Accessible imp, safe HP, own drop, spare slot. | Disable through drop-wizard. | 1448-drop-imp | Needs setup |
| 5 | drop-yanille-soldier-tower-guard | Accessible yanille soldier tower guard, safe HP, own drop, spare slot. | Disable through drop-imp. | 1448-drop-yanille-soldier-tower-guard | Needs setup |

## phoenix--phoenix-outbound 995

**Coins × 60** · Each crossing 30. Island requires local targets.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Pay once, observe landing and balance.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | No matching run |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Needs setup |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Needs setup |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Needs setup |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Needs setup |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Needs setup |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Needs setup |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Needs setup |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Needs setup |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Needs setup |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Needs setup |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Needs setup |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Needs setup |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Needs setup |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Needs setup |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Needs setup |

## phoenix-outbound--alfonse 995

**Coins × 60** · Each crossing 30. Island requires local targets.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Pay once, observe landing and balance.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | No matching run |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Needs setup |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Needs setup |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Needs setup |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Needs setup |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Needs setup |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Needs setup |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Needs setup |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Needs setup |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Needs setup |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Needs setup |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Needs setup |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Needs setup |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Needs setup |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Needs setup |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Needs setup |

## phoenix-return--straven 995

**Coins × 30** · Each crossing 30. Island requires local targets.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Pay once, observe landing and balance.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | No matching run |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Needs setup |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Needs setup |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Needs setup |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Needs setup |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Needs setup |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Needs setup |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Needs setup |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Needs setup |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Needs setup |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Needs setup |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Needs setup |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Needs setup |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Needs setup |

## phoenix-return--straven 1579

**Thieves' armband × 1** · Exchange J5. Recovery J6.

Resolver — [control/tasks/quests/heroes-quest/phoenix.ts#continueHeroesPhoenix](../../../tasks/quests/heroes-quest/phoenix.ts)

Verify — J6 and reward.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | exchange | Straven takes 1577 ×1 | Delay NPC after credit | straven-1579-exchange | No matching run |

## black-arm--disguise 1165

**Black full helm × 1** · Plain, Defence 10, 995 at live price. Replace until J10.

Resolver — [control/tasks/quests/heroes-quest/black-arm-disguise.ts#prepareHeroesDisguise](../../../tasks/quests/heroes-quest/black-arm-disguise.ts)

Verify — Confirm all worn, then J10.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | disguise-1165-held | No matching run |
| 2 | worn | Exact equipped slot | Empty pack | disguise-1165-worn | Needs setup |
| 3 | bank | Withdraw observed deficit | None on player | disguise-1165-bank | Needs setup |
| 4 | valaine | Valaine, 32 QP | No owned helm | disguise-1165-valaine | Needs setup |
| 5 | resale | Observed all-stock shop resale | Fixed stock absent | disguise-1165-resale | Needs setup |
| 6 | easy-clue | Eligible easy trail normal reward | Shops dry, prove exact roll | disguise-1165-easy-clue | Needs setup |
| 7 | restock | Observe actual refill | All alternatives dry | disguise-1165-restock | Needs setup |

## black-arm--disguise 1125

**Black platebody × 1** · Plain, Defence 10, 995 at live price. Replace until J10.

Resolver — [control/tasks/quests/heroes-quest/black-arm-disguise.ts#prepareHeroesDisguise](../../../tasks/quests/heroes-quest/black-arm-disguise.ts)

Verify — Confirm all worn, then J10.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | disguise-1125-held | No matching run |
| 2 | worn | Exact equipped slot | Empty pack | disguise-1125-worn | Needs setup |
| 3 | bank | Withdraw observed deficit | None on player | disguise-1125-bank | Needs setup |
| 4 | horvik | Horvik, Varrock | No owned body | disguise-1125-horvik | Needs setup |
| 5 | zenesha | Zenesha, Ardougne | Horvik depleted | disguise-1125-zenesha | Needs setup |
| 6 | resale | Observed all-stock shop resale | Fixed stock absent | disguise-1125-resale | Needs setup |
| 7 | easy-clue | Eligible easy trail normal reward | Shops dry, prove exact roll | disguise-1125-easy-clue | Needs setup |
| 8 | restock | Observe actual refill | All alternatives dry | disguise-1125-restock | Needs setup |

## black-arm--disguise 1077

**Black platelegs × 1** · Plain, Defence 10, 995 at live price. Replace until J10.

Resolver — [control/tasks/quests/heroes-quest/black-arm-disguise.ts#prepareHeroesDisguise](../../../tasks/quests/heroes-quest/black-arm-disguise.ts)

Verify — Confirm all worn, then J10.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | disguise-1077-held | No matching run |
| 2 | worn | Exact equipped slot | Empty pack | disguise-1077-worn | Needs setup |
| 3 | bank | Withdraw observed deficit | None on player | disguise-1077-bank | Needs setup |
| 4 | louie | Louie legs, Al Kharid | No owned legs | disguise-1077-louie | Needs setup |
| 5 | valaine | Valaine, 32 QP | Louie depleted | disguise-1077-valaine | Needs setup |
| 6 | resale | Observed all-stock shop resale | Fixed stock absent | disguise-1077-resale | Needs setup |
| 7 | easy-clue | Eligible easy trail normal reward | Shops dry, prove exact roll | disguise-1077-easy-clue | Needs setup |
| 8 | restock | Observe actual refill | All alternatives dry | disguise-1077-restock | Needs setup |

## black-arm--disguise 995

**Coins × 1372** · Conditional minimum. Recompute total at live prices, protect fare.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Check current prices. Equip all three, preserve fare.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | Needs setup |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Needs setup |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Needs setup |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Needs setup |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Needs setup |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Needs setup |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Needs setup |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Needs setup |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Needs setup |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Needs setup |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Needs setup |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Needs setup |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Needs setup |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Needs setup |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Needs setup |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Needs setup |

## disguise--black-arm-outbound 995

**Coins × 60** · Each crossing 30. Island requires local targets.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Pay once, observe landing and balance.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | No matching run |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Needs setup |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Needs setup |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Needs setup |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Needs setup |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Needs setup |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Needs setup |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Needs setup |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Needs setup |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Needs setup |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Needs setup |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Needs setup |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Needs setup |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Needs setup |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Needs setup |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Needs setup |

## grubor--papers 1584

**Id papers × 1** · J8 issue or J9–10 recovery. Consumed J11.

Resolver — [control/tasks/quests/heroes-quest/black-arm.ts#continueHeroesBlackArm](../../../tasks/quests/heroes-quest/black-arm.ts)

Verify — Garv J10 then Grip J11.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | papers-1584-held | Needs setup |
| 2 | bank | Withdraw observed deficit | None on player | papers-1584-bank | Needs setup |
| 3 | trobert | Volunteer at HQ | Unowned, delay NPC | papers-1584-trobert | No matching run |
| 4 | spare | Ask Trobert with total zero | Lose at J9 and J10 | papers-1584-spare | Needs setup |

## present-papers--misc-key 1586

**Miscellaneous key × 1** · Grip checks own total. Trade only after both checks.

Resolver — [control/tasks/quests/heroes-quest/black-arm.ts#continueHeroesBlackArm](../../../tasks/quests/heroes-quest/black-arm.ts)

Verify — 1586 reaches Phoenix.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | misc-key-1586-held | Needs setup |
| 2 | bank | Withdraw observed deficit | None on player | misc-key-1586-bank | Needs setup |
| 3 | grip | Duties then work at J11 | Unowned, Grip absent then returns | misc-key-1586-grip | No matching run |
| 4 | reissue | Repeat with total zero | Lost after issue | misc-key-1586-reissue | Needs setup |

## treasure--chest 1577

**Pete's candlestick × 2** · J11 needs chest credit. Held/bank recovery only at J12.

Resolver — [control/tasks/quests/heroes-quest/black-arm.ts#continueHeroesBlackArm](../../../tasks/quests/heroes-quest/black-arm.ts)

Verify — J12 then one each.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | chest-1577-held | Needs setup |
| 2 | bank | Withdraw observed deficit | None on player | chest-1577-bank | Needs setup |
| 3 | search | Two slots, zero total | Ring access, chest closed | chest-1577-search | No matching run |
| 4 | repeat | Zero total at J12 | Lost after credit | chest-1577-repeat | Needs setup |

## black-arm-return--katrine 1577

**Pete's candlestick × 1** · Black Arm must have J12.

Resolver — [control/tasks/quests/heroes-quest/black-arm.ts#continueHeroesBlackArm](../../../tasks/quests/heroes-quest/black-arm.ts)

Verify — Katrine J13.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | katrine-1577-held | No matching run |
| 2 | bank | Withdraw observed deficit | None on player | katrine-1577-bank | Needs setup |
| 3 | retained | Keep one of chest pair | Transfer first to partner | katrine-1577-retained | Needs setup |
| 4 | repeat | Reopen chest with zero total | Lost retained candle | katrine-1577-repeat | Needs setup |
| 5 | partner | Verified surplus via trade | No ring after loss | katrine-1577-partner | Needs setup |
| 6 | resale | Observed all-stock resale | No partner surplus | katrine-1577-resale | Needs setup |

## black-arm-return--katrine 1579

**Thieves' armband × 1** · Exchange J12. Recovery J13.

Resolver — [control/tasks/quests/heroes-quest/black-arm.ts#continueHeroesBlackArm](../../../tasks/quests/heroes-quest/black-arm.ts)

Verify — J13 and reward.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | katrine-1579-held | Needs setup |
| 2 | bank | Withdraw observed deficit | None on player | katrine-1579-bank | Needs setup |
| 3 | exchange | Katrine takes 1577 ×1 | Delay NPC after credit | katrine-1579-exchange | No matching run |
| 4 | spare | Katrine with zero total | Lost before reward | katrine-1579-spare | Needs setup |

## charlie--side-key 1586

**Miscellaneous key × 1** · Phoenix J4. Not consumed.

Resolver — [control/tasks/quests/heroes-quest.ts](../../../tasks/quests/heroes-quest.ts) (planned)

Verify — Cross 2622.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | side-key-1586-held | Needs setup |
| 2 | bank | Withdraw observed deficit | None on player | side-key-1586-bank | Needs setup |
| 3 | partner | Named Black Arm with 1586 | Unowned, delay transfer | side-key-1586-partner | No matching run |
| 4 | retrade | Partner returns to Grip | Lost after transfer | side-key-1586-retrade | Needs setup |
| 5 | resale | Observed all-stock resale | No partner stock | side-key-1586-resale | Needs setup |

## grip--receive-candle 1577

**Pete's candlestick × 1** · Phoenix must have J5.

Resolver — [control/tasks/quests/heroes-quest.ts](../../../tasks/quests/heroes-quest.ts) (planned)

Verify — Straven J6.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact ID in pack | Mixed lookalikes | receive-candle-1577-held | Needs setup |
| 2 | bank | Withdraw observed deficit | None on player | receive-candle-1577-bank | Needs setup |
| 3 | partner | Verified Black Arm surplus | Delay partner | receive-candle-1577-partner | Needs setup |
| 4 | retrade | Partner reopens chest | Lost after receipt | receive-candle-1577-retrade | Needs setup |
| 5 | resale | Observed all-stock resale | No partner stock | receive-candle-1577-resale | Needs setup |

## receive-candle--phoenix-return 995

**Coins × 30** · Each crossing 30. Island requires local targets.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Pay once, observe landing and balance.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | No matching run |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Needs setup |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Needs setup |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Needs setup |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Needs setup |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Needs setup |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Needs setup |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Needs setup |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Needs setup |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Needs setup |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Needs setup |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Needs setup |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Needs setup |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Needs setup |

## share-candle--black-arm-return 995

**Coins × 30** · Each crossing 30. Island requires local targets.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Pay once, observe landing and balance.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | No matching run |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Needs setup |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Needs setup |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Needs setup |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Needs setup |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Needs setup |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Needs setup |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Needs setup |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Needs setup |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Needs setup |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Needs setup |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Needs setup |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Needs setup |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Needs setup |
| 15 | ground-brimhaven-1 | Already J12 with 1588, pile at 2765,3198 | No local cash. Prove exit. | i995-ground-brimhaven-1 | Needs setup |
| 16 | ground-brimhaven-2 | Already J12 with 1588, pile at 2767,3197 | No local cash. Prove exit. | i995-ground-brimhaven-2 | Needs setup |
| 17 | ground-brimhaven-3 | Already J12 with 1588, pile at 2767,3199 | No local cash. Prove exit. | i995-ground-brimhaven-3 | Needs setup |
| 18 | ground-brimhaven-4 | Already J12 with 1588, pile at 2768,3198 | No local cash. Prove exit. | i995-ground-brimhaven-4 | Needs setup |
| 19 | ground-brimhaven-5 | Already J12 with 1588, pile at 2772,3197 | No local cash. Prove exit. | i995-ground-brimhaven-5 | Needs setup |

## eel-kit--phoenix 2149

**Lava eel × 1** · Direct J1 handoff requires a cooked eel in the pack or bank.

Resolver — [control/tasks/quests/heroes-quest/eel-kit.ts#prepareHeroesEelKit](../../../tasks/quests/heroes-quest/eel-kit.ts)

Verify — Verify journal and reserve one for Achietties.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-2149-held | No matching run |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-2149-bank | No matching run |

## eel-kit--phoenix 556

**Air rune × 55** · Wind Strike uses one per cast. Verify both stacks, including after loss.

Resolver — [control/tasks/quests/heroes-quest/phoenix-supplies.ts#preparePhoenixRunes](../../../tasks/quests/heroes-quest/phoenix-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 556-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 556-bank | No matching run |
| 3 | aubury | Varrock. Verify access, stock, 995 and price. | Disable through bank. | 556-aubury | No matching run |
| 4 | betty | Port Sarim. Verify access, stock, 995 and price. | Disable through aubury. | 556-betty | No matching run |
| 5 | yanille | Magic 66. Verify access, stock, 995 and price. | Disable through betty. | 556-yanille | Needs setup |
| 6 | spawn-3150-3247 | Plane 0, (3150, 3247), accessible unclaimed spawn and return. | Disable through yanille. | 556-spawn-3150-3247 | Needs setup |
| 7 | spawn-2938-3158 | Plane 0, (2938, 3158), accessible unclaimed spawn and return. | Disable through spawn-3150-3247. | 556-spawn-2938-3158 | Needs setup |
| 8 | craft | Runecraft 1, 1438 + 1436 per batch. Count output. | Disable through spawn-2938-3158. | 556-craft | Needs setup |
| 9 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through craft. | 556-drop-wizard | Needs setup |
| 10 | drop-dark-wizard | Accessible dark wizard, safe HP, own drop, spare slot. | Disable through drop-wizard. | 556-drop-dark-wizard | Needs setup |
| 11 | drop-zombie | Accessible zombie, safe HP, own drop, spare slot. | Disable through drop-dark-wizard. | 556-drop-zombie | Needs setup |
| 12 | drop-chaos-druid | Accessible chaos druid, safe HP, own drop, spare slot. | Disable through drop-zombie. | 556-drop-chaos-druid | Needs setup |
| 13 | drop-chaos-dwarf | Accessible chaos dwarf, safe HP, own drop, spare slot. | Disable through drop-chaos-druid. | 556-drop-chaos-dwarf | Needs setup |
| 14 | drop-necromancer | Accessible necromancer, safe HP, own drop, spare slot. | Disable through drop-chaos-dwarf. | 556-drop-necromancer | Needs setup |
| 15 | drop-guard | Accessible guard, safe HP, own drop, spare slot. | Disable through drop-necromancer. | 556-drop-guard | Needs setup |
| 16 | drop-skeleton | Accessible skeleton, safe HP, own drop, spare slot. | Disable through drop-guard. | 556-drop-skeleton | Needs setup |
| 17 | drop-moss-giant | Accessible moss giant, safe HP, own drop, spare slot. | Disable through drop-skeleton. | 556-drop-moss-giant | Needs setup |
| 18 | drop-pirate | Accessible pirate, safe HP, own drop, spare slot. | Disable through drop-moss-giant. | 556-drop-pirate | Needs setup |
| 19 | drop-yanille-soldier-tower-guard | Accessible yanille soldier tower guard, safe HP, own drop, spare slot. | Disable through drop-pirate. | 556-drop-yanille-soldier-tower-guard | Needs setup |
| 20 | drop-chaos-druid-warrior | Accessible chaos druid warrior, safe HP, own drop, spare slot. | Disable through drop-yanille-soldier-tower-guard. | 556-drop-chaos-druid-warrior | Needs setup |
| 21 | drop-black-demon | Accessible black demon, safe HP, own drop, spare slot. | Disable through drop-chaos-druid-warrior. | 556-drop-black-demon | Needs setup |
| 22 | drop-elemental-air | Accessible elemental air, safe HP, own drop, spare slot. | Disable through drop-black-demon. | 556-drop-elemental-air | Needs setup |
| 23 | drop-death-guard | Accessible death guard, safe HP, own drop, spare slot. | Disable through drop-elemental-air. | 556-drop-death-guard | Needs setup |
| 24 | drop-death-archer | Accessible death archer, safe HP, own drop, spare slot. | Disable through drop-death-guard. | 556-drop-death-archer | Needs setup |

## eel-kit--phoenix 558

**Mind rune × 55** · Wind Strike uses one per cast. Verify both stacks, including after loss.

Resolver — [control/tasks/quests/heroes-quest/phoenix-supplies.ts#preparePhoenixRunes](../../../tasks/quests/heroes-quest/phoenix-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 558-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 558-bank | No matching run |
| 3 | aubury | Varrock. Verify access, stock, 995 and price. | Disable through bank. | 558-aubury | No matching run |
| 4 | betty | Port Sarim. Verify access, stock, 995 and price. | Disable through aubury. | 558-betty | No matching run |
| 5 | yanille | Magic 66. Verify access, stock, 995 and price. | Disable through betty. | 558-yanille | Needs setup |
| 6 | spawn-3206-3208 | Plane 0, (3206, 3208), accessible unclaimed spawn and return. | Disable through yanille. | 558-spawn-3206-3208 | Needs setup |
| 7 | spawn-3224-9910 | Plane 0, (3224, 9910), accessible unclaimed spawn and return. | Disable through spawn-3206-3208. | 558-spawn-3224-9910 | Needs setup |
| 8 | craft | Runecraft 2, 1448 + 1436 per batch. Count output. | Disable through spawn-3224-9910. | 558-craft | Needs setup |
| 9 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through craft. | 558-drop-wizard | Needs setup |
| 10 | drop-dark-wizard | Accessible dark wizard, safe HP, own drop, spare slot. | Disable through drop-wizard. | 558-drop-dark-wizard | Needs setup |
| 11 | drop-zombie | Accessible zombie, safe HP, own drop, spare slot. | Disable through drop-dark-wizard. | 558-drop-zombie | Needs setup |
| 12 | drop-chaos-druid | Accessible chaos druid, safe HP, own drop, spare slot. | Disable through drop-zombie. | 558-drop-chaos-druid | Needs setup |
| 13 | drop-chaos-dwarf | Accessible chaos dwarf, safe HP, own drop, spare slot. | Disable through drop-chaos-druid. | 558-drop-chaos-dwarf | Needs setup |
| 14 | drop-necromancer | Accessible necromancer, safe HP, own drop, spare slot. | Disable through drop-chaos-dwarf. | 558-drop-necromancer | Needs setup |
| 15 | drop-man | Accessible man, safe HP, own drop, spare slot. | Disable through drop-necromancer. | 558-drop-man | Needs setup |
| 16 | drop-goblin | Accessible goblin, safe HP, own drop, spare slot. | Disable through drop-man. | 558-drop-goblin | Needs setup |
| 17 | drop-barbarian | Accessible barbarian, safe HP, own drop, spare slot. | Disable through drop-goblin. | 558-drop-barbarian | Needs setup |
| 18 | drop-farmer | Accessible farmer, safe HP, own drop, spare slot. | Disable through drop-barbarian. | 558-drop-farmer | Needs setup |
| 19 | drop-mugger | Accessible mugger, safe HP, own drop, spare slot. | Disable through drop-farmer. | 558-drop-mugger | Needs setup |
| 20 | drop-giant | Accessible giant, safe HP, own drop, spare slot. | Disable through drop-mugger. | 558-drop-giant | Needs setup |
| 21 | drop-white-knight | Accessible white knight, safe HP, own drop, spare slot. | Disable through drop-giant. | 558-drop-white-knight | Needs setup |
| 22 | drop-black-knight | Accessible black knight, safe HP, own drop, spare slot. | Disable through drop-white-knight. | 558-drop-black-knight | Needs setup |
| 23 | drop-ice-giant | Accessible ice giant, safe HP, own drop, spare slot. | Disable through drop-black-knight. | 558-drop-ice-giant | Needs setup |
| 24 | drop-afflicted | Accessible afflicted, safe HP, own drop, spare slot. | Disable through drop-ice-giant. | 558-drop-afflicted | Needs setup |

## eel-kit--phoenix 1436

**Rune essence × 1** · Per batch, ceil(deficit / (1 + floor(Runecraft / (11 air or 14 mind)))).

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1436-held | Needs setup |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1436-bank | Needs setup |
| 3 | aubury | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through bank. | 1436-aubury | Needs setup |
| 4 | sedridor | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through aubury. | 1436-sedridor | Needs setup |
| 5 | cromperty | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through sedridor. | 1436-cromperty | Needs setup |
| 6 | brimstail | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through cromperty. | 1436-brimstail | Needs setup |
| 7 | distentor | Rune Mysteries, accessible teleport, ice-kit pickaxe, Magic 66. Mine and confirm exit. | Disable through brimstail. | 1436-distentor | Needs setup |

## eel-kit--phoenix 1438

**Air talisman × 1** · Use on air ruins. Retain for later batches.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1438-held | Needs setup |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1438-bank | Needs setup |
| 3 | drop-goblin | Accessible goblin, safe HP, own drop, spare slot. | Disable through bank. | 1438-drop-goblin | Needs setup |
| 4 | duke | Active Rune Mysteries and no talisman anywhere. Reissue only, preserve its quest flag. | Disable through drop-goblin. | 1438-duke | Needs setup |

## eel-kit--phoenix 1448

**Mind talisman × 1** · Use on mind ruins. Retain for later batches.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1448-held | Needs setup |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1448-bank | Needs setup |
| 3 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through bank. | 1448-drop-wizard | Needs setup |
| 4 | drop-imp | Accessible imp, safe HP, own drop, spare slot. | Disable through drop-wizard. | 1448-drop-imp | Needs setup |
| 5 | drop-yanille-soldier-tower-guard | Accessible yanille soldier tower guard, safe HP, own drop, spare slot. | Disable through drop-imp. | 1448-drop-yanille-soldier-tower-guard | Needs setup |

## eel-kit--phoenix 995

**Coins × 1** · Conditional minimum. Recompute total at live prices, protect fare.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Buy missing runes and verify both stacks.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | No matching run |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Needs setup |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Needs setup |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Needs setup |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Needs setup |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Needs setup |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Needs setup |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Needs setup |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Needs setup |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Needs setup |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Needs setup |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Needs setup |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Needs setup |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Needs setup |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Needs setup |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Needs setup |

## eel-kit--black-arm 2149

**Lava eel × 1** · Direct J1 handoff requires a cooked eel in the pack or bank.

Resolver — [control/tasks/quests/heroes-quest/eel-kit.ts#prepareHeroesEelKit](../../../tasks/quests/heroes-quest/eel-kit.ts)

Verify — Verify journal and reserve one for Achietties.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-2149-held | No matching run |
| 2 | bank | Banked stock and a free slot | No carried or worn stock. Interrupt withdrawal and reconcile. | eel-2149-bank | No matching run |

## eel-cook--phoenix 2149

**Lava eel × 1** · Cooking 53. Both cooked and burnt outputs map to 2149. Protect from eating.

Resolver — [control/tasks/quests/heroes-quest/eel-cook.ts#continueHeroesEelCook](../../../tasks/quests/heroes-quest/eel-cook.ts)

Verify — Verify journal and reserve one for Achietties.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | range | 2148 on range | No earlier source available. Verify transfer and replacement. | eel-2149-range | No matching run |
| 2 | fire | 2148 on active fire | No earlier source available. Verify transfer and replacement. | eel-2149-fire | No matching run |
| 3 | recook | After loss recheck 2148, recatch only if necessary | No earlier source available. Verify transfer and replacement. | eel-2149-recook | No matching run |

## eel-cook--phoenix 556

**Air rune × 55** · Wind Strike uses one per cast. Verify both stacks, including after loss.

Resolver — [control/tasks/quests/heroes-quest/phoenix-supplies.ts#preparePhoenixRunes](../../../tasks/quests/heroes-quest/phoenix-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 556-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 556-bank | No matching run |
| 3 | aubury | Varrock. Verify access, stock, 995 and price. | Disable through bank. | 556-aubury | No matching run |
| 4 | betty | Port Sarim. Verify access, stock, 995 and price. | Disable through aubury. | 556-betty | No matching run |
| 5 | yanille | Magic 66. Verify access, stock, 995 and price. | Disable through betty. | 556-yanille | Needs setup |
| 6 | spawn-3150-3247 | Plane 0, (3150, 3247), accessible unclaimed spawn and return. | Disable through yanille. | 556-spawn-3150-3247 | Needs setup |
| 7 | spawn-2938-3158 | Plane 0, (2938, 3158), accessible unclaimed spawn and return. | Disable through spawn-3150-3247. | 556-spawn-2938-3158 | Needs setup |
| 8 | craft | Runecraft 1, 1438 + 1436 per batch. Count output. | Disable through spawn-2938-3158. | 556-craft | Needs setup |
| 9 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through craft. | 556-drop-wizard | Needs setup |
| 10 | drop-dark-wizard | Accessible dark wizard, safe HP, own drop, spare slot. | Disable through drop-wizard. | 556-drop-dark-wizard | Needs setup |
| 11 | drop-zombie | Accessible zombie, safe HP, own drop, spare slot. | Disable through drop-dark-wizard. | 556-drop-zombie | Needs setup |
| 12 | drop-chaos-druid | Accessible chaos druid, safe HP, own drop, spare slot. | Disable through drop-zombie. | 556-drop-chaos-druid | Needs setup |
| 13 | drop-chaos-dwarf | Accessible chaos dwarf, safe HP, own drop, spare slot. | Disable through drop-chaos-druid. | 556-drop-chaos-dwarf | Needs setup |
| 14 | drop-necromancer | Accessible necromancer, safe HP, own drop, spare slot. | Disable through drop-chaos-dwarf. | 556-drop-necromancer | Needs setup |
| 15 | drop-guard | Accessible guard, safe HP, own drop, spare slot. | Disable through drop-necromancer. | 556-drop-guard | Needs setup |
| 16 | drop-skeleton | Accessible skeleton, safe HP, own drop, spare slot. | Disable through drop-guard. | 556-drop-skeleton | Needs setup |
| 17 | drop-moss-giant | Accessible moss giant, safe HP, own drop, spare slot. | Disable through drop-skeleton. | 556-drop-moss-giant | Needs setup |
| 18 | drop-pirate | Accessible pirate, safe HP, own drop, spare slot. | Disable through drop-moss-giant. | 556-drop-pirate | Needs setup |
| 19 | drop-yanille-soldier-tower-guard | Accessible yanille soldier tower guard, safe HP, own drop, spare slot. | Disable through drop-pirate. | 556-drop-yanille-soldier-tower-guard | Needs setup |
| 20 | drop-chaos-druid-warrior | Accessible chaos druid warrior, safe HP, own drop, spare slot. | Disable through drop-yanille-soldier-tower-guard. | 556-drop-chaos-druid-warrior | Needs setup |
| 21 | drop-black-demon | Accessible black demon, safe HP, own drop, spare slot. | Disable through drop-chaos-druid-warrior. | 556-drop-black-demon | Needs setup |
| 22 | drop-elemental-air | Accessible elemental air, safe HP, own drop, spare slot. | Disable through drop-black-demon. | 556-drop-elemental-air | Needs setup |
| 23 | drop-death-guard | Accessible death guard, safe HP, own drop, spare slot. | Disable through drop-elemental-air. | 556-drop-death-guard | Needs setup |
| 24 | drop-death-archer | Accessible death archer, safe HP, own drop, spare slot. | Disable through drop-death-guard. | 556-drop-death-archer | Needs setup |

## eel-cook--phoenix 558

**Mind rune × 55** · Wind Strike uses one per cast. Verify both stacks, including after loss.

Resolver — [control/tasks/quests/heroes-quest/phoenix-supplies.ts#preparePhoenixRunes](../../../tasks/quests/heroes-quest/phoenix-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 558-held | No matching run |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 558-bank | No matching run |
| 3 | aubury | Varrock. Verify access, stock, 995 and price. | Disable through bank. | 558-aubury | No matching run |
| 4 | betty | Port Sarim. Verify access, stock, 995 and price. | Disable through aubury. | 558-betty | No matching run |
| 5 | yanille | Magic 66. Verify access, stock, 995 and price. | Disable through betty. | 558-yanille | Needs setup |
| 6 | spawn-3206-3208 | Plane 0, (3206, 3208), accessible unclaimed spawn and return. | Disable through yanille. | 558-spawn-3206-3208 | Needs setup |
| 7 | spawn-3224-9910 | Plane 0, (3224, 9910), accessible unclaimed spawn and return. | Disable through spawn-3206-3208. | 558-spawn-3224-9910 | Needs setup |
| 8 | craft | Runecraft 2, 1448 + 1436 per batch. Count output. | Disable through spawn-3224-9910. | 558-craft | Needs setup |
| 9 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through craft. | 558-drop-wizard | Needs setup |
| 10 | drop-dark-wizard | Accessible dark wizard, safe HP, own drop, spare slot. | Disable through drop-wizard. | 558-drop-dark-wizard | Needs setup |
| 11 | drop-zombie | Accessible zombie, safe HP, own drop, spare slot. | Disable through drop-dark-wizard. | 558-drop-zombie | Needs setup |
| 12 | drop-chaos-druid | Accessible chaos druid, safe HP, own drop, spare slot. | Disable through drop-zombie. | 558-drop-chaos-druid | Needs setup |
| 13 | drop-chaos-dwarf | Accessible chaos dwarf, safe HP, own drop, spare slot. | Disable through drop-chaos-druid. | 558-drop-chaos-dwarf | Needs setup |
| 14 | drop-necromancer | Accessible necromancer, safe HP, own drop, spare slot. | Disable through drop-chaos-dwarf. | 558-drop-necromancer | Needs setup |
| 15 | drop-man | Accessible man, safe HP, own drop, spare slot. | Disable through drop-necromancer. | 558-drop-man | Needs setup |
| 16 | drop-goblin | Accessible goblin, safe HP, own drop, spare slot. | Disable through drop-man. | 558-drop-goblin | Needs setup |
| 17 | drop-barbarian | Accessible barbarian, safe HP, own drop, spare slot. | Disable through drop-goblin. | 558-drop-barbarian | Needs setup |
| 18 | drop-farmer | Accessible farmer, safe HP, own drop, spare slot. | Disable through drop-barbarian. | 558-drop-farmer | Needs setup |
| 19 | drop-mugger | Accessible mugger, safe HP, own drop, spare slot. | Disable through drop-farmer. | 558-drop-mugger | Needs setup |
| 20 | drop-giant | Accessible giant, safe HP, own drop, spare slot. | Disable through drop-mugger. | 558-drop-giant | Needs setup |
| 21 | drop-white-knight | Accessible white knight, safe HP, own drop, spare slot. | Disable through drop-giant. | 558-drop-white-knight | Needs setup |
| 22 | drop-black-knight | Accessible black knight, safe HP, own drop, spare slot. | Disable through drop-white-knight. | 558-drop-black-knight | Needs setup |
| 23 | drop-ice-giant | Accessible ice giant, safe HP, own drop, spare slot. | Disable through drop-black-knight. | 558-drop-ice-giant | Needs setup |
| 24 | drop-afflicted | Accessible afflicted, safe HP, own drop, spare slot. | Disable through drop-ice-giant. | 558-drop-afflicted | Needs setup |

## eel-cook--phoenix 1436

**Rune essence × 1** · Per batch, ceil(deficit / (1 + floor(Runecraft / (11 air or 14 mind)))).

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1436-held | Needs setup |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1436-bank | Needs setup |
| 3 | aubury | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through bank. | 1436-aubury | Needs setup |
| 4 | sedridor | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through aubury. | 1436-sedridor | Needs setup |
| 5 | cromperty | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through sedridor. | 1436-cromperty | Needs setup |
| 6 | brimstail | Rune Mysteries, accessible teleport, ice-kit pickaxe. Mine and confirm exit. | Disable through cromperty. | 1436-brimstail | Needs setup |
| 7 | distentor | Rune Mysteries, accessible teleport, ice-kit pickaxe, Magic 66. Mine and confirm exit. | Disable through brimstail. | 1436-distentor | Needs setup |

## eel-cook--phoenix 1438

**Air talisman × 1** · Use on air ruins. Retain for later batches.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1438-held | Needs setup |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1438-bank | Needs setup |
| 3 | drop-goblin | Accessible goblin, safe HP, own drop, spare slot. | Disable through bank. | 1438-drop-goblin | Needs setup |
| 4 | duke | Active Rune Mysteries and no talisman anywhere. Reissue only, preserve its quest flag. | Disable through drop-goblin. | 1438-duke | Needs setup |

## eel-cook--phoenix 1448

**Mind talisman × 1** · Use on mind ruins. Retain for later batches.

Resolver — extend [control/tasks/runecrafting-supplies.ts](../../../tasks/runecrafting-supplies.ts)

Verify — Stage 2 with 55 casts. On replacement at 4 verify damage, stage 5 and public 1588.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Exact item in pack before spending. | Empty bank and no replacements. Retain the required count. | 1448-held | Needs setup |
| 2 | bank | Withdraw only the deficit. Make space first. | No carried or worn stock. Reconcile a short withdrawal. | 1448-bank | Needs setup |
| 3 | drop-wizard | Accessible wizard, safe HP, own drop, spare slot. | Disable through bank. | 1448-drop-wizard | Needs setup |
| 4 | drop-imp | Accessible imp, safe HP, own drop, spare slot. | Disable through drop-wizard. | 1448-drop-imp | Needs setup |
| 5 | drop-yanille-soldier-tower-guard | Accessible yanille soldier tower guard, safe HP, own drop, spare slot. | Disable through drop-imp. | 1448-drop-yanille-soldier-tower-guard | Needs setup |

## eel-cook--phoenix 995

**Coins × 1** · Conditional minimum. Recompute total at live prices, protect fare.

Resolver — [control/tasks/coin-supply.ts#ensureCoins](../../../tasks/coin-supply.ts)

Verify — Buy missing runes and verify both stacks.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | inventory | Exact balance before purchase | No banked reserve | i995-inventory | No matching run |
| 2 | bank | Cash in bank | Empty pack | i995-bank | Needs setup |
| 3 | citizens | Thieving 1, safe HP, space | Earlier routes disabled, then release NPC | i995-citizens | Needs setup |
| 4 | farmer | Thieving 10, safe HP, space | Earlier routes disabled, then release NPC | i995-farmer | Needs setup |
| 5 | warrior | Thieving 25, safe HP, space | Earlier routes disabled, then release NPC | i995-warrior | Needs setup |
| 6 | rogue | Thieving 32, safe HP, space, local only | Earlier routes disabled, then release NPC | i995-rogue | Needs setup |
| 7 | guard | Thieving 40, safe HP, space | Earlier routes disabled, then release NPC | i995-guard | Needs setup |
| 8 | fremennik | Thieving 45, safe HP, space, Fremennik Trials | Earlier routes disabled, then release NPC | i995-fremennik | Needs setup |
| 9 | knight | Thieving 55, safe HP, space | Earlier routes disabled, then release NPC | i995-knight | Needs setup |
| 10 | watchman | Thieving 65, safe HP, space. Local or Watchtower access using Agility 18 or started Watchtower. Verify descent. | Earlier routes disabled, then release NPC | i995-watchman | Needs setup |
| 11 | paladin | Thieving 70, safe HP, space | Earlier routes disabled, then release NPC | i995-paladin | Needs setup |
| 12 | gnome | Thieving 75, safe HP, space | Earlier routes disabled, then release NPC | i995-gnome | Needs setup |
| 13 | hero | Thieving 80, safe HP, space | Earlier routes disabled, then release NPC | i995-hero | Needs setup |
| 14 | ground-local | Reachable pile on current landmass | No pocket target, empty bank | i995-ground-local | Needs setup |
| 15 | ground-varrock-west | Varrock 3228,3504 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-west | Needs setup |
| 16 | ground-varrock-east | Varrock 3232,3500 via the sewer and a ladder. Return by the same route after verified pickups. | No closer pile or earlier source | i995-ground-varrock-east | Needs setup |

## eel-cook--black-arm 2149

**Lava eel × 1** · Cooking 53. Both cooked and burnt outputs map to 2149. Protect from eating.

Resolver — [control/tasks/quests/heroes-quest/eel-cook.ts#continueHeroesEelCook](../../../tasks/quests/heroes-quest/eel-cook.ts)

Verify — Verify journal and reserve one for Achietties.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | range | 2148 on range | No earlier source available. Verify transfer and replacement. | eel-2149-range | No matching run |
| 2 | fire | 2148 on active fire | No earlier source available. Verify transfer and replacement. | eel-2149-fire | No matching run |
| 3 | recook | After loss recheck 2148, recatch only if necessary | No earlier source available. Verify transfer and replacement. | eel-2149-recook | No matching run |

## eel-rod--eel-fish 1585

**Oily fishing rod × 1** · West of gate 2623 with worn shield, bait and either a rod or both coating inputs. Bank retrieval requires leaving the dungeon and returning through eel-entry.

Resolver — [control/tasks/quests/heroes-quest/eel-rod.ts#prepareHeroesEelRod](../../../tasks/quests/heroes-quest/eel-rod.ts)

Verify — Verify 313 and reach a fishing approach.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | held | Already carried at required count | No bank stock. Start with exact count. | eel-1585-held | No matching run |
| 2 | coat | 307 + 1582, verify both consumed and 229 returned | No earlier source available. Verify transfer and replacement. | eel-1585-coat | No matching run |

## eel-rod--eel-fish 2148

**Raw lava eel × 1** · Fishing 53, 1585, 313. Need room unless final bait. Verify reachability separately for both static sites.

Resolver — [control/tasks/quests/heroes-quest/eel-fish.ts#continueHeroesEelFish](../../../tasks/quests/heroes-quest/eel-fish.ts)

Verify — Cook to 2149.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | taverley | NPC 800, follow fishing movement enum | No earlier source available. Verify transfer and replacement. | eel-2148-taverley | No matching run |

## ice-lair 1275

**Rune pickaxe × 1** · Owned tools on entry and recovery inside the mountain. The ice-kit cohort covers acquisition before crossing.

Resolver — [control/tasks/quests/heroes-quest/ice-lair.ts#continueHeroesIceLair](../../../tasks/quests/heroes-quest/ice-lair.ts)

Verify — Retain the pickaxe and eight meals at (2866,9954) on plane 0 at J1 and on reload.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | One rune pickaxe in inventory. | No worn or banked pickaxe. | lair-pack | No matching run |
| 2 | worn | One rune pickaxe in slot 3. | No carried or banked pickaxe. | lair-worn | No matching run |
| 3 | bank | One banked rune pickaxe west of the slide. | No carried or worn pickaxe. | lair-bank | No matching run |
| 4 | ground | Drop a rune pickaxe east of the slide before starting the controller. | No held, worn or banked pickaxe. Recover the dropped tool. | lair-ground | No matching run |
| 5 | teleport-bank | One banked rune pickaxe and one Falador teleport with Magic 70, one water rune (555), three air runes (556) and one law rune (563). | Start underground without a held, worn or reachable pickaxe. Escape and withdraw the tool. | lair-teleport-bank | No matching run |

## rockslide--ice-lair 1275

**Rune pickaxe × 1** · Owned tools on entry and recovery inside the mountain. The ice-kit cohort covers acquisition before crossing.

Resolver — [control/tasks/quests/heroes-quest/ice-lair.ts#continueHeroesIceLair](../../../tasks/quests/heroes-quest/ice-lair.ts)

Verify — Retain the pickaxe and eight meals at (2866,9954) on plane 0 at J1 and on reload.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | One rune pickaxe in inventory. | No worn or banked pickaxe. | lair-pack | No matching run |
| 2 | worn | One rune pickaxe in slot 3. | No carried or banked pickaxe. | lair-worn | No matching run |
| 3 | bank | One banked rune pickaxe west of the slide. | No carried or worn pickaxe. | lair-bank | No matching run |

## rockslide 1275

**Rune pickaxe × 1** · Owned tool recovery at the crossing. The ice-kit cohort separately gates acquisition and replacements.

Resolver — [control/tasks/quests/heroes-quest/ice-kit.ts#prepareHeroesIceKit](../../../tasks/quests/heroes-quest/ice-kit.ts)

Verify — Retain the same pickaxe at (2840,3516) P0 on J1 and reload.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | One rune pickaxe in pack. Retain it across the slide. | No other tool. Leave higher priority locations empty. | mine-pack | [Historical pass · 400 ms · 171298823762447](evidence/rockslide-rs1.json) |
| 2 | worn | One rune pickaxe in worn. Retain it across the slide. | No other tool. Leave higher priority locations empty. | mine-worn | [Historical pass · 400 ms · 116178514779277](evidence/rockslide-rs1.json) |
| 3 | bank | One rune pickaxe in bank. Retain it across the slide. | No other tool. Leave higher priority locations empty. | mine-bank | [Historical pass · 400 ms · 72504410243833](evidence/rockslide-rs1.json) |

## ice-kit--rockslide 1275

**Rune pickaxe × 1** · Owned tool recovery at the crossing. The ice-kit cohort separately gates acquisition and replacements.

Resolver — [control/tasks/quests/heroes-quest/ice-kit.ts#prepareHeroesIceKit](../../../tasks/quests/heroes-quest/ice-kit.ts)

Verify — Retain the same pickaxe at (2840,3516) P0 on J1 and reload.

| Rank | Source | Requires | Force | I02 case | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | pack | One rune pickaxe in pack. Retain it across the slide. | No other tool. Leave higher priority locations empty. | mine-pack | No matching run |
| 2 | worn | One rune pickaxe in worn. Retain it across the slide. | No other tool. Leave higher priority locations empty. | mine-worn | No matching run |
| 3 | bank | One rune pickaxe in bank. Retain it across the slide. | No other tool. Leave higher priority locations empty. | mine-bank | No matching run |

<!-- item-fallbacks:end -->
