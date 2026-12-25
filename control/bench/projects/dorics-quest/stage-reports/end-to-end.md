# Doric’s Quest · end-to-end

Finish once from an untouched journal with a carried kit or by mining all materials with an empty bank.

25 December 2026 · [Candidate](https://github.com/notdiogenes/rs-sdk/commit/525b8f4d988c93e3545acd417d3041e70f97d098) · 3/3 outcomes matched the fresh 400 ms campaign. The runner credited 3 fresh passes. Lockstep earned zero fresh passes.

[Real-time receipts](../evidence/mining/live-end-to-end.json) · [Lockstep receipts](../evidence/mining/lock-end-to-end.json) · [Checksums](../evidence/mining/inputs.json) · [Development history](../development.md)

## level-one

Begin with an untouched journal, Mining 1, no equipment and empty bank and inventory. Accept, train, gather and deliver without relaunching. At tick 938 the controller recorded Mining 16 with 0 quest points. The adapter requires Mining 15 before the first iron dispatch and both ores before delivery.

Pass. Real-time reload showed complete, 1 quest point(s), 37,187 Mining XP and tile [2952, 3451, 0]. Counts by ID were bag `{"1265": 1, "995": 180}`, bank `{"436": 1}` and worn `{}`.

[Lockstep seed 59101761959569](../evidence/mining/lock-end-to-end.json) took 50.194 s. [Real-time seed 79753247641903](../evidence/mining/live-end-to-end.json) took 532.011 s. [I02](../test-reports/I02.md) · [Q01](../test-reports/Q01.md)

## fresh-mine

Begin beside Doric with an untouched journal, rune pickaxe and empty bank. Gather and deliver the entire kit, then verify completion on reload.

Pass. Real-time reload showed complete, 1 quest point(s), 53,749 Mining XP and tile [2951, 3450, 0]. Counts by ID were bag `{"1275": 1, "995": 180}`, bank `{}` and worn `{}`.

[Lockstep seed 69447540143211](../evidence/mining/lock-end-to-end.json) took 25.512 s. [Real-time seed 90317369143697](../evidence/mining/live-end-to-end.json) took 199.067 s. [Q01](../test-reports/Q01.md)

## clean

Start with the legal journal state and the full kit. Verify the declared handoff without intervention.

Pass. Real-time reload showed complete, 1 quest point(s), 49,499 Mining XP and tile [2953, 3451, 0]. Counts by ID were bag `{"995": 180}`, bank `{}` and worn `{}`.

[Lockstep seed 88715509597557](../evidence/mining/lock-end-to-end.json) took 20.267 s. [Real-time seed 133833173886586](../evidence/mining/live-end-to-end.json) took 39.718 s. [clean](../test-reports/clean.md)

[Controller](../../../../tasks/quests/dorics-quest.ts) · [Game rules](../../../../../server/content/scripts/quests/quest_doric/scripts/quest_doric.rs2) · [Assertions](../adapter.py) · [Faults](../faults.ts)

## Previous qualification

# Doric’s Quest · end-to-end

Finish once from an untouched journal with a carried kit or by mining all materials with an empty bank.

[fc7443f6](https://github.com/notdiogenes/rs-sdk/commit/fc7443f654abf152605997bf855be4074141d620) passed the fresh 400 ms campaign. All 2 outcomes matched the plan. The bench credited 2 fresh passes. The [lockstep revision](https://github.com/notdiogenes/rs-sdk/commit/fc7443f654abf152605997bf855be4074141d620) earned zero fresh passes.

[Real-time receipts](../evidence/live-end-to-end.json) · [Lockstep receipts](../evidence/flight-end-to-end.json) · [Checksums](../evidence/inputs.json) · [Earlier attempts](../development.md)

The shared runner records full file checksums for end-to-end campaigns. Its stage-scoped verifier applies to the five checkpoint and pair rows.

[Prior lockstep](../evidence/previous/sim-end-to-end.json) · [Prior real time](../evidence/previous/rt-end-to-end.json) · [Reason for requalification](../development.md#fleet-desk-adapter)

## clean

Start with the legal journal state and the full kit. Verify the declared handoff without intervention.

Passed. Reload showed complete, 1 quest point, Mining XP 49,499 and tile [2952, 3451, 0]. Backpack by item ID — 180 × 995. Bank — empty. Worn — empty.

Lockstep [280495877971672](../evidence/flight-end-to-end.json) took 17.67 s. Real time [173346828672555](../evidence/live-end-to-end.json) took 39.61 s. [clean](../test-reports/clean.md)

## fresh-mine

Begin beside Doric with an untouched journal, rune pickaxe and empty bank. Gather and deliver the entire kit, then verify completion on reload.

Passed. Reload showed complete, 1 quest point, Mining XP 53,749 and tile [2951, 3451, 0]. Backpack by item ID — 180 × 995, 1 × 1275. Bank — empty. Worn — empty.

Lockstep [171178984896389](../evidence/flight-end-to-end.json) took 35.62 s. Real time [193472989122377](../evidence/live-end-to-end.json) took 192.99 s. [Q01](../test-reports/Q01.md)

[Quest script](../../../../tasks/quests/dorics-quest.ts) · [Game rules](../../../../../server/content/scripts/quests/quest_doric/scripts/quest_doric.rs2) · [Fault triggers](../faults.ts) · [Assertions](../adapter.py)
