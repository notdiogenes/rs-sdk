# Doric’s Quest · deliver

Doric consumes the kit, journal completes, reward closes.

25 December 2026 · [Candidate](https://github.com/notdiogenes/rs-sdk/commit/525b8f4d988c93e3545acd417d3041e70f97d098) · 5/5 outcomes matched the fresh 400 ms campaign. The runner credited 5 fresh passes. Lockstep earned zero fresh passes.

[Real-time receipts](../evidence/mining/live-deliver.json) · [Lockstep receipts](../evidence/mining/lock-deliver.json) · [Checksums](../evidence/mining/inputs.json) · [Development history](../development.md)

[Verified digest](../evidence/mining/scope.json) `77f55e69930187114022dc464c3fa117c6e9e4a5acb152dfd1a8f33a2925cced`

## post-credit

Trigger native death after the engine records stage 100 and 180 coins. Verify three retained coins after death, one point and no second payment.

Pass. Real-time reload showed complete, 1 quest point(s), 49,499 Mining XP and tile [3223, 3218, 0]. Counts by ID were bag `{"995": 3}`, bank `{}` and worn `{}`.

[Lockstep seed 163049219947529](../evidence/mining/lock-deliver.json) took 18.978 s. [Real-time seed 30619730494814](../evidence/mining/live-deliver.json) took 32.344 s. [C01](../test-reports/C01.md)

## already-done

Seed the completed journal and 180 coins. Require unchanged inventory, points and Mining XP, with no action dispatches.

Pass. Real-time reload showed complete, 1 quest point(s), 16,999 Mining XP and tile [2953, 3451, 0]. Counts by ID were bag `{"995": 180}`, bank `{}` and worn `{}`.

[Lockstep seed 51319894880207](../evidence/mining/lock-deliver.json) took 12.013 s. [Real-time seed 36928503512656](../evidence/mining/live-deliver.json) took 16.540 s. [Q01](../test-reports/Q01.md)

## clean

Start with the legal journal state and the full kit. Verify the declared handoff without intervention.

Pass. Real-time reload showed complete, 1 quest point(s), 49,499 Mining XP and tile [2951, 3450, 0]. Counts by ID were bag `{"995": 180}`, bank `{}` and worn `{}`.

[Lockstep seed 9091808066412](../evidence/mining/lock-deliver.json) took 18.366 s. [Real-time seed 81965891420578](../evidence/mining/live-deliver.json) took 29.355 s. [clean](../test-reports/clean.md)

## pre-credit

Force death in the delivery conversation before handing anything over. Verify complete kit loss, banked replacement and exactly one completion.

Pass. Real-time reload showed complete, 1 quest point(s), 49,499 Mining XP and tile [2952, 3451, 0]. Counts by ID were bag `{"995": 180}`, bank `{}` and worn `{}`.

[Lockstep seed 5088759121800](../evidence/mining/lock-deliver.json) took 31.195 s. [Real-time seed 140668537514423](../evidence/mining/live-deliver.json) took 161.114 s. [C01](../test-reports/C01.md)

## lost-receipt

Disconnect after the engine pays. Reattach, read the completed journal and exit once without a second debit or credit.

Pass. Real-time reload showed complete, 1 quest point(s), 49,499 Mining XP and tile [2953, 3450, 0]. Counts by ID were bag `{"995": 180}`, bank `{}` and worn `{}`.

[Lockstep seed 145025127337457](../evidence/mining/lock-deliver.json) took 19.151 s. [Real-time seed 127345915209382](../evidence/mining/live-deliver.json) took 30.902 s. [R01](../test-reports/R01.md) · [R02](../test-reports/R02.md)

[Controller](../../../../tasks/quests/dorics-quest.ts) · [Game rules](../../../../../server/content/scripts/quests/quest_doric/scripts/quest_doric.rs2) · [Assertions](../adapter.py) · [Faults](../faults.ts)

## Previous qualification

# Doric’s Quest · deliver

Doric consumes the kit, journal completes, reward closes.

[fc7443f6](https://github.com/notdiogenes/rs-sdk/commit/fc7443f654abf152605997bf855be4074141d620) passed the fresh 400 ms campaign. All 5 outcomes matched the plan. The bench credited 5 fresh passes. The [lockstep revision](https://github.com/notdiogenes/rs-sdk/commit/fc7443f654abf152605997bf855be4074141d620) earned zero fresh passes.

[Real-time receipts](../evidence/live-deliver.json) · [Lockstep receipts](../evidence/flight-deliver.json) · [Checksums](../evidence/inputs.json) · [Earlier attempts](../development.md)

Dependency digest `f8b033997143e67acefbe1aa62a5b966e7f6f8490c08b6f3df8ac654be259080`. [Input verification](../evidence/scope.json) covers each stage and its reachable pairs.

[Prior lockstep](../evidence/previous/sim-deliver.json) · [Prior real time](../evidence/previous/rt-deliver.json) · [Reason for requalification](../development.md#fleet-desk-adapter)

## post-credit

Trigger native death after the engine records stage 100 and 180 coins. Verify three retained coins after death, one point and no second payment.

Passed. Reload showed complete, 1 quest point, Mining XP 49,499 and tile [3222, 3219, 0]. Backpack by item ID — 3 × 995. Bank — empty. Worn — empty.

Lockstep [196551957198298](../evidence/flight-deliver.json) took 15.92 s. Real time [260912474278572](../evidence/live-deliver.json) took 33.96 s. [C01](../test-reports/C01.md)

## lost-receipt

Disconnect after the engine pays. Reattach, read the completed journal and exit once without a second debit or credit.

Passed. Reload showed complete, 1 quest point, Mining XP 49,499 and tile [2953, 3451, 0]. Backpack by item ID — 180 × 995. Bank — empty. Worn — empty.

Lockstep [186665713085750](../evidence/flight-deliver.json) took 20.21 s. Real time [268427286344906](../evidence/live-deliver.json) took 33.89 s. [R01](../test-reports/R01.md) · [R02](../test-reports/R02.md)

## already-done

Seed the completed journal and 180 coins. Require unchanged inventory, points and Mining XP, with no action dispatches.

Passed. Reload showed complete, 1 quest point, Mining XP 16,999 and tile [2953, 3451, 0]. Backpack by item ID — 180 × 995. Bank — empty. Worn — empty.

Lockstep [34352646413197](../evidence/flight-deliver.json) took 10.70 s. Real time [100765281579439](../evidence/live-deliver.json) took 15.33 s. [Q01](../test-reports/Q01.md)

## clean

Start with the legal journal state and the full kit. Verify the declared handoff without intervention.

Passed. Reload showed complete, 1 quest point, Mining XP 49,499 and tile [2952, 3451, 0]. Backpack by item ID — 180 × 995. Bank — empty. Worn — empty.

Lockstep [152371482380606](../evidence/flight-deliver.json) took 15.52 s. Real time [87960836951884](../evidence/live-deliver.json) took 28.38 s. [clean](../test-reports/clean.md)

## pre-credit

Force death in the delivery conversation before handing anything over. Verify complete kit loss, banked replacement and exactly one completion.

Passed. Reload showed complete, 1 quest point, Mining XP 49,499 and tile [2953, 3450, 0]. Backpack by item ID — 180 × 995. Bank — empty. Worn — empty.

Lockstep [205167798686394](../evidence/flight-deliver.json) took 43.55 s. Real time [82166945563321](../evidence/live-deliver.json) took 163.73 s. [C01](../test-reports/C01.md)

[Quest script](../../../../tasks/quests/dorics-quest.ts) · [Game rules](../../../../../server/content/scripts/quests/quest_doric/scripts/quest_doric.rs2) · [Fault triggers](../faults.ts) · [Assertions](../adapter.py)
