# Doric’s Quest · gather

Carry six clay, four copper ore and two iron ore.

25 December 2026 · [Candidate](https://github.com/notdiogenes/rs-sdk/commit/525b8f4d988c93e3545acd417d3041e70f97d098) · 10/10 outcomes matched the fresh 400 ms campaign. The runner credited 10 fresh passes. Lockstep earned zero fresh passes.

[Real-time receipts](../evidence/mining/live-gather.json) · [Lockstep receipts](../evidence/mining/lock-gather.json) · [Checksums](../evidence/mining/inputs.json) · [Development history](../development.md)

[Verified digest](../evidence/mining/scope.json) `17a1c85e7059488614205360ed55991b17f4fdded3768978921181b1488bfd44`

## bank-copper

Free three slots for a four-item deficit. Verify the bank supplies copper and the rest of the missing kit.

Pass. Real-time reload showed in-progress, 0 quest point(s), 16,999 Mining XP and tile [2945, 3368, 0]. Counts by ID were bag `{"434": 6, "436": 4, "440": 2}`, bank `{"1511": 16, "995": 17}` and worn `{}`.

[Lockstep seed 73128205167252](../evidence/mining/lock-gather.json) took 12.696 s. [Real-time seed 218579028778396](../evidence/mining/live-gather.json) took 22.837 s. [I01](../test-reports/I01.md) · [I02](../test-reports/I02.md)

## mine-iron

Deplete the first active iron target. Verify the rejected yield, next dispatch and final iron count.

Pass. Real-time reload showed in-progress, 0 quest point(s), 17,874 Mining XP and tile [2969, 3239, 0]. Counts by ID were bag `{"434": 6, "436": 4, "440": 2, "1275": 1}`, bank `{}` and worn `{}`.

[Lockstep seed 266092026239285](../evidence/mining/lock-gather.json) took 16.027 s. [Real-time seed 181590976285319](../evidence/mining/live-gather.json) took 73.868 s. [I02](../test-reports/I02.md) · [T01](../test-reports/T01.md) · [A01](../test-reports/A01.md)

## train-iron

Start with the kit short one iron ore at Mining 1, without a pickaxe or reserves. Train before mining only the missing iron. At tick 902 the controller recorded Mining 16 with 0 quest points. The adapter requires Mining 15 before the first iron dispatch and both ores before delivery.

Pass. Real-time reload showed in-progress, 0 quest point(s), 3,062 Mining XP and tile [2971, 3238, 0]. Counts by ID were bag `{"1265": 1, "434": 6, "436": 4, "440": 2}`, bank `{"436": 5}` and worn `{}`.

[Lockstep seed 71711567826414](../evidence/mining/lock-gather.json) took 44.989 s. [Real-time seed 33962501399305](../evidence/mining/live-gather.json) took 417.796 s. [I02](../test-reports/I02.md)

## bank-iron

Start with exactly four free slots and four missing materials. Verify the bank supplies iron before the controller considers mining.

Pass. Real-time reload showed in-progress, 0 quest point(s), 16,999 Mining XP and tile [2945, 3368, 0]. Counts by ID were bag `{"434": 6, "436": 4, "440": 2}`, bank `{"1511": 15, "995": 17}` and worn `{}`.

[Lockstep seed 130360761878790](../evidence/mining/lock-gather.json) took 13.069 s. [Real-time seed 63250097551341](../evidence/mining/live-gather.json) took 20.344 s. [I01](../test-reports/I01.md) · [I02](../test-reports/I02.md)

## partial-bank

Start with a full backpack including logs and 17 coins. Bank the exact surplus and withdraw two clay and the other missing materials.

Pass. Real-time reload showed in-progress, 0 quest point(s), 16,999 Mining XP and tile [2945, 3368, 0]. Counts by ID were bag `{"434": 6, "436": 4, "440": 2}`, bank `{"1511": 19, "995": 17}` and worn `{}`.

[Lockstep seed 174103282150771](../evidence/mining/lock-gather.json) took 12.794 s. [Real-time seed 106844444667987](../evidence/mining/live-gather.json) took 20.184 s. [I01](../test-reports/I01.md) · [I02](../test-reports/I02.md)

## bank-tool

Start with five free slots, a partial bank and a stored rune pickaxe. Withdraw the usable tool and mine the one remaining iron ore.

Pass. Real-time reload showed in-progress, 0 quest point(s), 17,874 Mining XP and tile [2971, 3238, 0]. Counts by ID were bag `{"434": 6, "436": 4, "440": 2, "1275": 1}`, bank `{"1511": 14, "995": 17}` and worn `{}`.

[Lockstep seed 19093341382969](../evidence/mining/lock-gather.json) took 18.615 s. [Real-time seed 262271283558785](../evidence/mining/live-gather.json) took 65.728 s. [I01](../test-reports/I01.md) · [I02](../test-reports/I02.md)

## mine-copper

Carry three copper ores and the other materials. Inspect an empty bank and mine one copper ore.

Pass. Real-time reload showed in-progress, 0 quest point(s), 17,436 Mining XP and tile [2979, 3247, 0]. Counts by ID were bag `{"434": 6, "436": 4, "440": 2, "1275": 1}`, bank `{}` and worn `{}`.

[Lockstep seed 166286575471069](../evidence/mining/lock-gather.json) took 14.489 s. [Real-time seed 170171453625520](../evidence/mining/live-gather.json) took 59.615 s. [I02](../test-reports/I02.md)

## replace-tool

Die with a skull while mining iron. Lose all carried materials and the worn rune pickaxe. Check the empty bank, pick up a bronze tool, descend from floor 2 and mine all twelve materials.

Pass. Real-time reload showed in-progress, 0 quest point(s), 21,249 Mining XP and tile [2969, 3239, 0]. Counts by ID were bag `{"1265": 1, "434": 6, "436": 4, "440": 2}`, bank `{}` and worn `{}`.

[Lockstep seed 42992676665517](../evidence/mining/lock-gather.json) took 43.347 s. [Real-time seed 230835361773711](../evidence/mining/live-gather.json) took 358.342 s. [C01](../test-reports/C01.md) · [I02](../test-reports/I02.md)

## mine-clay

Carry five clay and the remaining materials. Inspect an empty bank, then obtain one clay through the mining provider.

Pass. Real-time reload showed in-progress, 0 quest point(s), 17,124 Mining XP and tile [2986, 3240, 0]. Counts by ID were bag `{"434": 6, "436": 4, "440": 2, "1275": 1}`, bank `{}` and worn `{}`.

[Lockstep seed 43428970524151](../evidence/mining/lock-gather.json) took 15.593 s. [Real-time seed 235099595054383](../evidence/mining/live-gather.json) took 61.169 s. [I02](../test-reports/I02.md)

## clean

Start with the legal journal state and the full kit. Verify the declared handoff without intervention.

Pass. Real-time reload showed in-progress, 0 quest point(s), 16,999 Mining XP and tile [2953, 3451, 0]. Counts by ID were bag `{"434": 6, "436": 4, "440": 2}`, bank `{}` and worn `{}`.

[Lockstep seed 90963081770528](../evidence/mining/lock-gather.json) took 12.067 s. [Real-time seed 215531550187044](../evidence/mining/live-gather.json) took 13.919 s. [clean](../test-reports/clean.md)

[Controller](../../../../tasks/quests/dorics-quest.ts) · [Game rules](../../../../../server/content/scripts/quests/quest_doric/scripts/quest_doric.rs2) · [Assertions](../adapter.py) · [Faults](../faults.ts)

## Previous qualification

# Doric’s Quest · gather

Carry six clay, four copper ore and two iron ore.

[fc7443f6](https://github.com/notdiogenes/rs-sdk/commit/fc7443f654abf152605997bf855be4074141d620) passed the fresh 400 ms campaign. All 10 outcomes matched the plan. This includes 1 expected safe stop. The bench credited 9 fresh passes. The [lockstep revision](https://github.com/notdiogenes/rs-sdk/commit/fc7443f654abf152605997bf855be4074141d620) earned zero fresh passes.

[Real-time receipts](../evidence/live-gather.json) · [Lockstep receipts](../evidence/flight-gather.json) · [Checksums](../evidence/inputs.json) · [Earlier attempts](../development.md)

Dependency digest `2a96257770f794a45fde75c0dd8fdd7cb493d7f7276b01319f5ac207131d6860`. [Input verification](../evidence/scope.json) covers each stage and its reachable pairs.

[Prior lockstep](../evidence/previous/sim-gather.json) · [Prior real time](../evidence/previous/rt-gather.json) · [Reason for requalification](../development.md#fleet-desk-adapter)

## mine-copper

Carry three copper ores and the other materials. Inspect an empty bank and mine one copper ore.

Passed. Reload showed in-progress, 0 quest points, Mining XP 17,436 and tile [2979, 3247, 0]. Backpack by item ID — 6 × 434, 4 × 436, 2 × 440, 1 × 1275. Bank — empty. Worn — empty.

Lockstep [266737838900492](../evidence/flight-gather.json) took 14.15 s. Real time [56299565721225](../evidence/live-gather.json) took 62.56 s. [I02](../test-reports/I02.md)

## partial-bank

Start with a full backpack including logs and 17 coins. Bank the exact surplus and withdraw two clay and the other missing materials.

Passed. Reload showed in-progress, 0 quest points, Mining XP 16,999 and tile [2945, 3368, 0]. Backpack by item ID — 6 × 434, 4 × 436, 2 × 440. Bank — 19 × 1511, 17 × 995. Worn — empty.

Lockstep [157923208013191](../evidence/flight-gather.json) took 11.47 s. Real time [39693868306846](../evidence/live-gather.json) took 22.65 s. [I01](../test-reports/I01.md) · [I02](../test-reports/I02.md)

## bank-tool

Start with five free slots, a partial bank and a stored rune pickaxe. Withdraw the usable tool and mine the one remaining iron ore.

Passed. Reload showed in-progress, 0 quest points, Mining XP 17,874 and tile [2971, 3238, 0]. Backpack by item ID — 6 × 434, 4 × 436, 2 × 440, 1 × 1275. Bank — 14 × 1511, 17 × 995. Worn — empty.

Lockstep [110350974801946](../evidence/flight-gather.json) took 15.51 s. Real time [96922119933689](../evidence/live-gather.json) took 64.72 s. [I01](../test-reports/I01.md) · [I02](../test-reports/I02.md)

## bank-copper

Free three slots for a four-item deficit. Verify the bank supplies copper and the rest of the missing kit.

Passed. Reload showed in-progress, 0 quest points, Mining XP 16,999 and tile [2945, 3368, 0]. Backpack by item ID — 6 × 434, 4 × 436, 2 × 440. Bank — 16 × 1511, 17 × 995. Worn — empty.

Lockstep [37338065202679](../evidence/flight-gather.json) took 12.58 s. Real time [274386025022214](../evidence/live-gather.json) took 19.80 s. [I01](../test-reports/I01.md) · [I02](../test-reports/I02.md)

## mine-iron

Deplete the first active iron target. Verify the rejected yield, next dispatch and final iron count.

Passed. Reload showed in-progress, 0 quest points, Mining XP 17,874 and tile [2969, 3239, 0]. Backpack by item ID — 6 × 434, 4 × 436, 2 × 440, 1 × 1275. Bank — empty. Worn — empty.

Lockstep [245942440214886](../evidence/flight-gather.json) took 16.04 s. Real time [257783561187473](../evidence/live-gather.json) took 69.44 s. [I02](../test-reports/I02.md) · [T01](../test-reports/T01.md) · [A01](../test-reports/A01.md)

## replace-tool

Die with a skull while mining iron. Lose all carried materials and the worn rune pickaxe. Check the empty bank, pick up a bronze tool, descend from floor 2 and mine all twelve materials.

Passed. Reload showed in-progress, 0 quest points, Mining XP 21,249 and tile [2969, 3239, 0]. Backpack by item ID — 6 × 434, 4 × 436, 2 × 440, 1 × 1265. Bank — empty. Worn — empty.

Lockstep [62871128900939](../evidence/flight-gather.json) took 53.87 s. Real time [183759539175380](../evidence/live-gather.json) took 378.31 s. [C01](../test-reports/C01.md) · [I02](../test-reports/I02.md)

## no-iron

Start at Mining 1 with one iron ore and no replacement. Require the explicit level or supply block with no consumption.

Expected safe stop. Reload showed in-progress, 0 quest points, Mining XP 0 and tile [2945, 3368, 0]. Backpack by item ID — 6 × 434, 4 × 436, 1 × 440. Bank — empty. Worn — empty.

Lockstep [157304303370772](../evidence/flight-gather.json) took 10.64 s. Real time [94091825894419](../evidence/live-gather.json) took 16.68 s. [I02](../test-reports/I02.md)

## mine-clay

Carry five clay and the remaining materials. Inspect an empty bank, then obtain one clay through the mining provider.

Passed. Reload showed in-progress, 0 quest points, Mining XP 17,124 and tile [2986, 3240, 0]. Backpack by item ID — 6 × 434, 4 × 436, 2 × 440, 1 × 1275. Bank — empty. Worn — empty.

Lockstep [56937823311959](../evidence/flight-gather.json) took 15.57 s. Real time [9430475279819](../evidence/live-gather.json) took 60.78 s. [I02](../test-reports/I02.md)

## bank-iron

Start with exactly four free slots and four missing materials. Verify the bank supplies iron before the controller considers mining.

Passed. Reload showed in-progress, 0 quest points, Mining XP 16,999 and tile [2945, 3368, 0]. Backpack by item ID — 6 × 434, 4 × 436, 2 × 440. Bank — 15 × 1511, 17 × 995. Worn — empty.

Lockstep [121850509072525](../evidence/flight-gather.json) took 11.76 s. Real time [203239208133734](../evidence/live-gather.json) took 21.16 s. [I01](../test-reports/I01.md) · [I02](../test-reports/I02.md)

## clean

Start with the legal journal state and the full kit. Verify the declared handoff without intervention.

Passed. Reload showed in-progress, 0 quest points, Mining XP 16,999 and tile [2953, 3451, 0]. Backpack by item ID — 6 × 434, 4 × 436, 2 × 440. Bank — empty. Worn — empty.

Lockstep [265366096868098](../evidence/flight-gather.json) took 11.72 s. Real time [226115885769523](../evidence/live-gather.json) took 13.26 s. [clean](../test-reports/clean.md)

[Quest script](../../../../tasks/quests/dorics-quest.ts) · [Game rules](../../../../../server/content/scripts/quests/quest_doric/scripts/quest_doric.rs2) · [Fault triggers](../faults.ts) · [Assertions](../adapter.py)
