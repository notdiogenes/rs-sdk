# Doric’s Quest · accept--gather

Doric accepts the agreement and the journal is in progress and Carry six clay, four copper ore and two iron ore.

25 December 2026 · [Candidate](https://github.com/notdiogenes/rs-sdk/commit/525b8f4d988c93e3545acd417d3041e70f97d098) · 2/2 outcomes matched the fresh 400 ms campaign. The runner credited 2 fresh passes. Lockstep earned zero fresh passes.

[Real-time receipts](../evidence/mining/live-accept--gather.json) · [Lockstep receipts](../evidence/mining/lock-accept--gather.json) · [Checksums](../evidence/mining/inputs.json) · [Development history](../development.md)

[Verified digest](../evidence/mining/scope.json) `2b97989e2537b43edd70321a241b3fa0523788fcab68dde9a14fae9f54c1171e`

## clean

Start with the legal journal state and the full kit. Verify the declared handoff without intervention.

Pass. Real-time reload showed in-progress, 0 quest point(s), 16,999 Mining XP and tile [2953, 3451, 0]. Counts by ID were bag `{"434": 6, "436": 4, "440": 2}`, bank `{}` and worn `{}`.

[Lockstep seed 278193727337643](../evidence/mining/lock-accept--gather.json) took 17.276 s. [Real-time seed 198727358984237](../evidence/mining/live-accept--gather.json) took 32.486 s. [clean](../test-reports/clean.md)

## short-one

Enter with one iron ore and Mining 1. The bank holds the second ore. Verify both ordered handoffs without mining.

Pass. Real-time reload showed in-progress, 0 quest point(s), 0 Mining XP and tile [3011, 3355, 0]. Counts by ID were bag `{"434": 6, "436": 4, "440": 2}`, bank `{}` and worn `{}`.

[Lockstep seed 189795608089033](../evidence/mining/lock-accept--gather.json) took 20.444 s. [Real-time seed 281129991532613](../evidence/mining/live-accept--gather.json) took 61.256 s. [I01](../test-reports/I01.md)

[Controller](../../../../tasks/quests/dorics-quest.ts) · [Game rules](../../../../../server/content/scripts/quests/quest_doric/scripts/quest_doric.rs2) · [Assertions](../adapter.py) · [Faults](../faults.ts)

## Previous qualification

# Doric’s Quest · accept--gather

Doric accepts the agreement and the journal is in progress and Carry six clay, four copper ore and two iron ore.

[fc7443f6](https://github.com/notdiogenes/rs-sdk/commit/fc7443f654abf152605997bf855be4074141d620) passed the fresh 400 ms campaign. All 2 outcomes matched the plan. The bench credited 2 fresh passes. The [lockstep revision](https://github.com/notdiogenes/rs-sdk/commit/fc7443f654abf152605997bf855be4074141d620) earned zero fresh passes.

[Real-time receipts](../evidence/live-accept--gather.json) · [Lockstep receipts](../evidence/flight-accept--gather.json) · [Checksums](../evidence/inputs.json) · [Earlier attempts](../development.md)

Dependency digest `6842b790baa2e823467eab8bedcb4530353bb6e3c167f2f09eb3dd480cf2c0c5`. [Input verification](../evidence/scope.json) covers each stage and its reachable pairs.

[Prior lockstep](../evidence/previous/sim-accept--gather.json) · [Prior real time](../evidence/previous/rt-accept--gather.json) · [Reason for requalification](../development.md#fleet-desk-adapter)

## clean

Start with the legal journal state and the full kit. Verify the declared handoff without intervention.

Passed. Reload showed in-progress, 0 quest points, Mining XP 16,999 and tile [2951, 3451, 0]. Backpack by item ID — 6 × 434, 4 × 436, 2 × 440. Bank — empty. Worn — empty.

Lockstep [201489099873215](../evidence/flight-accept--gather.json) took 16.34 s. Real time [83178399993578](../evidence/live-accept--gather.json) took 29.10 s. [clean](../test-reports/clean.md)

## short-one

Enter with one iron ore and Mining 1. The bank holds the second ore. Verify both ordered handoffs without mining.

Passed. Reload showed in-progress, 0 quest points, Mining XP 0 and tile [3011, 3355, 0]. Backpack by item ID — 6 × 434, 4 × 436, 2 × 440. Bank — empty. Worn — empty.

Lockstep [160224419236829](../evidence/flight-accept--gather.json) took 19.09 s. Real time [102973409208569](../evidence/live-accept--gather.json) took 60.26 s. [I01](../test-reports/I01.md)

[Quest script](../../../../tasks/quests/dorics-quest.ts) · [Game rules](../../../../../server/content/scripts/quests/quest_doric/scripts/quest_doric.rs2) · [Fault triggers](../faults.ts) · [Assertions](../adapter.py)
