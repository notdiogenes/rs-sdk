# Doric’s Quest · gather--deliver

Carry six clay, four copper ore and two iron ore and Doric consumes the kit, journal completes, reward closes.

25 December 2026 · [Candidate](https://github.com/notdiogenes/rs-sdk/commit/525b8f4d988c93e3545acd417d3041e70f97d098) · 3/3 outcomes matched the fresh 400 ms campaign. The runner credited 3 fresh passes. Lockstep earned zero fresh passes.

[Real-time receipts](../evidence/mining/live-gather--deliver.json) · [Lockstep receipts](../evidence/mining/lock-gather--deliver.json) · [Checksums](../evidence/mining/inputs.json) · [Development history](../development.md)

[Verified digest](../evidence/mining/scope.json) `2c71dbe7a5dd4f3b5449b1b4b0de81dbb31f1a8dc62ef43784c90c0f6c086888`

## short-one

Enter with one iron ore and Mining 1. The bank holds the second ore. Verify both ordered handoffs without mining.

Pass. Real-time reload showed complete, 1 quest point(s), 32,500 Mining XP and tile [2953, 3451, 0]. Counts by ID were bag `{"995": 180}`, bank `{}` and worn `{}`.

[Lockstep seed 215310288998001](../evidence/mining/lock-gather--deliver.json) took 20.276 s. [Real-time seed 193668924265837](../evidence/mining/live-gather--deliver.json) took 87.210 s. [I01](../test-reports/I01.md)

## resume-level-one

Resume from Falador East Bank at (3011, 3355) with Mining 1, an in-progress journal, empty equipment, bag and bank. Acquire a tool, train on copper and finish the quest. At tick 849 the controller recorded Mining 16 with 0 quest points. The adapter requires Mining 15 before the first iron dispatch and both ores before delivery.

Pass. Real-time reload showed complete, 1 quest point(s), 37,187 Mining XP and tile [2952, 3451, 0]. Counts by ID were bag `{"1265": 1, "995": 180}`, bank `{"436": 1}` and worn `{}`.

[Lockstep seed 169857244546110](../evidence/mining/lock-gather--deliver.json) took 40.401 s. [Real-time seed 214549368954505](../evidence/mining/live-gather--deliver.json) took 497.709 s. [I02](../test-reports/I02.md)

## clean

Start with the legal journal state and the full kit. Verify the declared handoff without intervention.

Pass. Real-time reload showed complete, 1 quest point(s), 49,499 Mining XP and tile [2952, 3451, 0]. Counts by ID were bag `{"995": 180}`, bank `{}` and worn `{}`.

[Lockstep seed 206486978422709](../evidence/mining/lock-gather--deliver.json) took 17.142 s. [Real-time seed 221527191360843](../evidence/mining/live-gather--deliver.json) took 29.118 s. [clean](../test-reports/clean.md)

[Controller](../../../../tasks/quests/dorics-quest.ts) · [Game rules](../../../../../server/content/scripts/quests/quest_doric/scripts/quest_doric.rs2) · [Assertions](../adapter.py) · [Faults](../faults.ts)

## Previous qualification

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
