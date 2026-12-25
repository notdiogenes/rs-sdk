# Doric’s Quest · accept

Doric accepts the agreement and the journal is in progress.

25 December 2026 · [Candidate](https://github.com/notdiogenes/rs-sdk/commit/525b8f4d988c93e3545acd417d3041e70f97d098) · 5/5 outcomes matched the fresh 400 ms campaign. One expected stop on the isolated upper floor. The runner credited 4 fresh passes. Lockstep earned zero fresh passes.

[Real-time receipts](../evidence/mining/live-accept.json) · [Lockstep receipts](../evidence/mining/lock-accept.json) · [Checksums](../evidence/mining/inputs.json) · [Development history](../development.md)

[Verified digest](../evidence/mining/scope.json) `6716e23c0acfc4caff8383138fdbfd38341e7782f4f6c5502cda32247e0c6ba5`

## accept-twice

Inflict lethal damage twice during the initial conversation. Observe two new lives and a single accepted agreement after returning from Lumbridge.

Pass. Real-time reload showed in-progress, 0 quest point(s), 16,999 Mining XP and tile [2952, 3451, 0]. Counts by ID were bag `{"440": 2, "436": 1}`, bank `{}` and worn `{}`.

[Lockstep seed 264085276632928](../evidence/mining/lock-accept.json) took 31.798 s. [Real-time seed 137311738015794](../evidence/mining/live-accept.json) took 227.925 s. [C01](../test-reports/C01.md)

## clean

Start with the legal journal state and the full kit. Verify the declared handoff without intervention.

Pass. Real-time reload showed in-progress, 0 quest point(s), 16,999 Mining XP and tile [2951, 3451, 0]. Counts by ID were bag `{"434": 6, "436": 4, "440": 2}`, bank `{}` and worn `{}`.

[Lockstep seed 57774204038965](../evidence/mining/lock-accept.json) took 14.290 s. [Real-time seed 238122154264219](../evidence/mining/live-accept.json) took 29.480 s. [clean](../test-reports/clean.md)

## unreachable

Start on the isolated upper tile from the failed route test. Require a no-route diagnosis, unchanged tile, untouched journal and intact materials.

Safe stop. Real-time reload showed not-started, 0 quest point(s), 16,999 Mining XP and tile [2948, 3370, 1]. Counts by ID were bag `{"434": 6, "436": 4, "440": 2}`, bank `{}` and worn `{}`.

[Lockstep seed 222578412938032](../evidence/mining/lock-accept.json) took 19.945 s. [Real-time seed 203016597978783](../evidence/mining/live-accept.json) took 19.548 s. [N01](../test-reports/N01.md)

## lost-dialogue

Terminate the game socket with the first conversation open. Replace Lite once, rediscover the journal and agree to collect supplies.

Pass. Real-time reload showed in-progress, 0 quest point(s), 16,999 Mining XP and tile [2951, 3450, 0]. Counts by ID were bag `{"434": 6, "436": 4, "440": 2}`, bank `{}` and worn `{}`.

[Lockstep seed 240759265778218](../evidence/mining/lock-accept.json) took 17.993 s. [Real-time seed 12854293405196](../evidence/mining/live-accept.json) took 30.291 s. [D01](../test-reports/D01.md) · [R02](../test-reports/R02.md)

## second-floor

Start on the documented staircase landing above Falador. Descend to the surface and accept the quest.

Pass. Real-time reload showed in-progress, 0 quest point(s), 16,999 Mining XP and tile [2952, 3451, 0]. Counts by ID were bag `{"434": 6, "436": 4, "440": 2}`, bank `{}` and worn `{}`.

[Lockstep seed 205442205655657](../evidence/mining/lock-accept.json) took 16.446 s. [Real-time seed 170006893159696](../evidence/mining/live-accept.json) took 44.797 s. [N01](../test-reports/N01.md)

[Controller](../../../../tasks/quests/dorics-quest.ts) · [Game rules](../../../../../server/content/scripts/quests/quest_doric/scripts/quest_doric.rs2) · [Assertions](../adapter.py) · [Faults](../faults.ts)

## Previous qualification

# Doric’s Quest · accept

Doric accepts the agreement and the journal is in progress.

[fc7443f6](https://github.com/notdiogenes/rs-sdk/commit/fc7443f654abf152605997bf855be4074141d620) passed the fresh 400 ms campaign. All 5 outcomes matched the plan. This includes 1 expected safe stop. The bench credited 4 fresh passes. The [lockstep revision](https://github.com/notdiogenes/rs-sdk/commit/fc7443f654abf152605997bf855be4074141d620) earned zero fresh passes.

[Real-time receipts](../evidence/live-accept.json) · [Lockstep receipts](../evidence/flight-accept.json) · [Checksums](../evidence/inputs.json) · [Earlier attempts](../development.md)

Dependency digest `54927c16257a20066cad7c39f681acf794ad8399ebb90961e5311cbd4a14bae3`. [Input verification](../evidence/scope.json) covers each stage and its reachable pairs.

[Prior lockstep](../evidence/previous/sim-accept.json) · [Prior real time](../evidence/previous/rt-accept.json) · [Reason for requalification](../development.md#fleet-desk-adapter)

## accept-twice

Inflict lethal damage twice during the initial conversation. Observe two new lives and a single accepted agreement after returning from Lumbridge.

Passed. Reload showed in-progress, 0 quest points, Mining XP 16,999 and tile [2951, 3451, 0]. Backpack by item ID — 1 × 436, 2 × 440. Bank — empty. Worn — empty.

Lockstep [173235288928031](../evidence/flight-accept.json) took 44.59 s. Real time [146718894213127](../evidence/live-accept.json) took 225.34 s. [C01](../test-reports/C01.md)

## lost-dialogue

Terminate the game socket with the first conversation open. Replace Lite once, rediscover the journal and agree to collect supplies.

Passed. Reload showed in-progress, 0 quest points, Mining XP 16,999 and tile [2951, 3450, 0]. Backpack by item ID — 6 × 434, 4 × 436, 2 × 440. Bank — empty. Worn — empty.

Lockstep [197688538727256](../evidence/flight-accept.json) took 17.78 s. Real time [201083380004208](../evidence/live-accept.json) took 33.02 s. [D01](../test-reports/D01.md) · [R02](../test-reports/R02.md)

## unreachable

Start on the isolated upper tile from the failed route test. Require a no-route diagnosis, unchanged tile, untouched journal and intact materials.

Expected safe stop. Reload showed not-started, 0 quest points, Mining XP 16,999 and tile [2948, 3370, 1]. Backpack by item ID — 6 × 434, 4 × 436, 2 × 440. Bank — empty. Worn — empty.

Lockstep [246194940943978](../evidence/flight-accept.json) took 17.01 s. Real time [61924559674767](../evidence/live-accept.json) took 18.68 s. [N01](../test-reports/N01.md)

## second-floor

Start on the documented staircase landing above Falador. Descend to the surface and accept the quest.

Passed. Reload showed in-progress, 0 quest points, Mining XP 16,999 and tile [2952, 3451, 0]. Backpack by item ID — 6 × 434, 4 × 436, 2 × 440. Bank — empty. Worn — empty.

Lockstep [250319836634007](../evidence/flight-accept.json) took 18.01 s. Real time [33684917473531](../evidence/live-accept.json) took 43.11 s. [N01](../test-reports/N01.md)

## clean

Start with the legal journal state and the full kit. Verify the declared handoff without intervention.

Passed. Reload showed in-progress, 0 quest points, Mining XP 16,999 and tile [2951, 3450, 0]. Backpack by item ID — 6 × 434, 4 × 436, 2 × 440. Bank — empty. Worn — empty.

Lockstep [184890595176324](../evidence/flight-accept.json) took 15.93 s. Real time [52556419438401](../evidence/live-accept.json) took 25.22 s. [clean](../test-reports/clean.md)

[Quest script](../../../../tasks/quests/dorics-quest.ts) · [Game rules](../../../../../server/content/scripts/quests/quest_doric/scripts/quest_doric.rs2) · [Fault triggers](../faults.ts) · [Assertions](../adapter.py)
