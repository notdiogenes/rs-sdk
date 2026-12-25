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
