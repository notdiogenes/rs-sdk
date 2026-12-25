# Doric’s Quest · gather--deliver

Carry six clay, four copper ore and two iron ore and Doric consumes the kit, journal completes, reward closes.

[fc7443f6](https://github.com/notdiogenes/rs-sdk/commit/fc7443f654abf152605997bf855be4074141d620) passed the fresh 400 ms campaign. All 2 outcomes matched the plan. The bench credited 2 fresh passes. The [lockstep revision](https://github.com/notdiogenes/rs-sdk/commit/fc7443f654abf152605997bf855be4074141d620) earned zero fresh passes.

[Real-time receipts](../evidence/live-gather--deliver.json) · [Lockstep receipts](../evidence/flight-gather--deliver.json) · [Checksums](../evidence/inputs.json) · [Earlier attempts](../development.md)

Dependency digest `32dc3c399c68b9af3c6d780acc2c7bb7ff5490e2997a3b88c9ff479d7e5feb6f`. [Input verification](../evidence/scope.json) covers each stage and its reachable pairs.

[Prior lockstep](../evidence/previous/sim-gather--deliver.json) · [Prior real time](../evidence/previous/rt-gather--deliver.json) · [Reason for requalification](../development.md#fleet-desk-adapter)

## short-one

Enter with one iron ore and Mining 1. The bank holds the second ore. Verify both ordered handoffs without mining.

Passed. Reload showed complete, 1 quest point, Mining XP 32,500 and tile [2951, 3452, 0]. Backpack by item ID — 180 × 995. Bank — empty. Worn — empty.

Lockstep [9948998007541](../evidence/flight-gather--deliver.json) took 21.66 s. Real time [111336698969829](../evidence/live-gather--deliver.json) took 89.14 s. [I01](../test-reports/I01.md)

## clean

Start with the legal journal state and the full kit. Verify the declared handoff without intervention.

Passed. Reload showed complete, 1 quest point, Mining XP 49,499 and tile [2953, 3451, 0]. Backpack by item ID — 180 × 995. Bank — empty. Worn — empty.

Lockstep [98143396267078](../evidence/flight-gather--deliver.json) took 15.59 s. Real time [255998543817168](../evidence/live-gather--deliver.json) took 32.70 s. [clean](../test-reports/clean.md)

[Quest script](../../../../tasks/quests/dorics-quest.ts) · [Game rules](../../../../../server/content/scripts/quests/quest_doric/scripts/quest_doric.rs2) · [Fault triggers](../faults.ts) · [Assertions](../adapter.py)
