# Merlin’s Crystal · Climbing the Port Sarim jeweller’s ladder

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#jeweller-ladder-evidence) · [Run JSON](../climb-jeweller-runs.json) · [Reports by test](../test-reports/README.md)

Climb ladder 60 from inside the shop at `(3013, 3244, 0)`. The game lands the player at `(3013, 3245, 1)` and starts the Lady’s upstairs refusal while the test is active. The stage completes after her three dialogue pages close. [Jeweller ladder and upstairs scene](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L225) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/control/bench/projects/merlins-crystal/adapter.py#L825)

## Gate result

**11/11 fresh passes, 0 expected blocks, 0 failures.** Each save reloaded at the exact upstairs landing with journal stage 4, the same component flags and the same inventory. Candidate `521ce1f`, campaign seed `103599724840223`. [Run JSON](../climb-jeweller-runs.json)

## Tests and results

### Clean controls · Ground-floor climb and upstairs restart

Use an inside ground-floor save, an upstairs save in a fresh world where the Lady has not spawned, and a ground-floor save with other component bits set. The upstairs recovery descends through ladder 1746 and climbs through ladder 60 to start the scene. [Jeweller ladder and upstairs scene](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L225) · [Downstairs ladder behavior](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/server/content/scripts/ladders+stairs/scripts/ladders.rs2#L42) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/control/bench/projects/merlins-crystal/adapter.py#L825)

- **Pass.** Climbed once from inside the shop and completed the three upstairs dialogue pages. The original bread remained in the backpack. [19.796 s · seed 9986837965157](../climb-jeweller-runs.json#L1052)
- **Pass.** Descended once to `(3013, 3245, 0)` and climbed once to `(3013, 3245, 1)`. The Lady was visible upstairs and the save reloaded there after the dialogue. [24.819 s · seed 98716846562207](../climb-jeweller-runs.json#L519)
- **Pass.** Climbed and finished the refusal with component value 7 and the saved Catherby destination preserved. [19.877 s · seed 175188390299389](../climb-jeweller-runs.json#L939)

### N01 · The first Climb-up is rejected

Intercept the first requested Climb-up from `(3014, 3244, 0)`. Return `client_rejected` before sending the action. Require the controller to verify the landing from a reachable interior approach. [SDK dispatch semantics](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/AGENTS.md#L489) · [Intercepted ladder action](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/control/bench/projects/merlins-crystal/jeweller-faults.ts#L92) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/control/bench/projects/merlins-crystal/adapter.py#L825)

**Passed.** A retry climbed from `(3013, 3245, 0)` to `(3013, 3245, 1)`. The Lady’s scene finished and the save reloaded upstairs. [21.762 s · seed 74693651480426](../climb-jeweller-runs.json#L2036)

### N02 · Climb-up reports success and the player stays downstairs

Intercept the first requested Climb-up from `(3014, 3244, 0)`. Return success without forwarding the action to the game. Require the controller to verify the landing from a reachable interior approach. [SDK dispatch semantics](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/AGENTS.md#L489) · [Intercepted ladder action](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/control/bench/projects/merlins-crystal/jeweller-faults.ts#L92) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/control/bench/projects/merlins-crystal/adapter.py#L825)

**Passed.** A retry climbed from `(3013, 3245, 0)` to `(3013, 3245, 1)`. The Lady’s scene finished and the save reloaded upstairs. [30.544 s · seed 161417521538666](../climb-jeweller-runs.json#L58)

### T01 · The ladder is missing from the first scan

A target may be absent from a client scan before the next lookup. Filter ladder 60 from the first scan that contains it and leave the game object in place. Require the controller to rescan and use the correct ladder. [Filtered scan](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/control/bench/projects/merlins-crystal/jeweller-faults.ts#L24) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/control/bench/projects/merlins-crystal/adapter.py#L825)

**Passed.** The next approach found ladder 60 and reached plane 1 with one dispatched Climb-up. [24.559 s · seed 170357623891472](../climb-jeweller-runs.json#L643)

### D01 · The first upstairs Continue has an expired guard

A page change invalidates a guarded click. Replace the first upstairs Continue page ID with `expired-jeweller-page` and pass it through the real guard. [Guarded dialogue](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/sdk/index.ts#L1306) · [Expired upstairs page](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/control/bench/projects/merlins-crystal/jeweller-faults.ts#L109)

**Passed.** The guard returned `stale_dialog`. Three valid Continue clicks completed the Lady’s refusal at the upstairs tile. [19.783 s · seed 19399403074328](../climb-jeweller-runs.json#L1165)

### A01 · Continue reports success without changing the page

Intercept the first upstairs Continue and report success without forwarding it. Reject the second attempt with `client_rejected`. The controller should recover the current page and continue the scene. [SDK dispatch semantics](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/AGENTS.md#L489) · [Injected Continue results](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/control/bench/projects/merlins-crystal/jeweller-faults.ts#L115)

**Passed.** Both intercepted responses left the page in place. Three valid Continue clicks completed the dialogue before reload. [23.692 s · seed 189193238724133](../climb-jeweller-runs.json#L1457)

### R01 · The ladder moves the player before the result times out

Forward Climb-up, wait for the actual plane-1 tile, and return a synthetic timeout. The controller should reconcile the fresh tile and avoid a duplicate ladder dispatch. [Jeweller ladder and upstairs scene](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L225) · [Timeout after the plane change](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/control/bench/projects/merlins-crystal/jeweller-faults.ts#L100)

**Passed.** Climb-up left `(3014, 3244, 0)` at tick 13. The upstairs state was observed at tick 15 before the timeout returned. The controller used one Climb-up and completed the upstairs scene. [21.092 s · seed 86314454188992](../climb-jeweller-runs.json#L2332)

### R02 · State stalls before the climb and on the first upstairs frame

Hold incoming state for 1.4 seconds before interaction with the ladder and again on the first frame that shows the upstairs tile. The fixture fails movement, ladder actions, and dialogue clicks while a hold is active. [State timing recovery](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/docs/agents/quest-development.md#L42) · [Frame holds](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/control/bench/projects/merlins-crystal/jeweller-faults.ts#L56)

**Passed.** The ground hold released 3 frames at tick 16. The upstairs hold released 4 frames at tick 23. After the releases, the controller completed the scene and reload verified plane 1. [27.053 s · seed 177111938058809](../climb-jeweller-runs.json#L354)

### Q01 · Stop at the verified upstairs checkpoint

Instrument the final handoff as the stop point. Require it to be the final audit event, then inspect the reloaded save for the plane and test flag. [Stage boundary](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/control/bench/projects/merlins-crystal/boundary.ts#L14) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/control/bench/projects/merlins-crystal/adapter.py#L825)

**Passed.** Exited with code 75 at tick 22. The reloaded account was at `(3013, 3245, 1)` with the Lady’s test active. [18.255 s · seed 77356600173156](../climb-jeweller-runs.json#L1922)

## Failures and verification

The original fixture started at `(3013, 3243, 0)` on the south side of a brick wall. Ladder 60 was visible in the scan with reachability false and the click produced no plane change. The mapped interior starts in the passing run use the east approach `(3014, 3244, 0)`, with the north tile `(3013, 3245, 0)` for ladder retries. [Map wall beside the first fixture](https://github.com/notdiogenes/rs-sdk/blob/521ce1f679ef49374a6072fac886683314fd336f/server/content/maps/m47_50.jm2#L6779) · [Initial clean failure](../climb-jeweller-runs.json#L4203)

The original N01 eventually climbed from the north tile and completed the dialogue. It failed the proof because the fixture rejection occurred from the east tile after the first approach timed out. The corrected N01 proves rejection from the east tile and retry from the north. [Initial N01 failure](../climb-jeweller-runs.json#L3230) · [Fresh N01](../climb-jeweller-runs.json#L2036)

The original upstairs restart descended through ladder 1746, then timed out when it tried to walk to the south approach. The corrected restart descends and climbs again from inside the shop. [Initial upstairs restart](../climb-jeweller-runs.json#L6254) · [Fresh upstairs restart](../climb-jeweller-runs.json#L519)

| Earlier case | Result | Evidence |
| --- | --- | --- |
| `d01-climb-jeweller` | Unexpected controller exit 1 | [Fixture receipt](../climb-jeweller-runs.json#L2538) |
| `n01-climb-jeweller` | The controller did not recover through the other ladder approach | [Fixture receipt](../climb-jeweller-runs.json#L3230) |
| `clean` | Unexpected controller exit 1 | [Fixture receipt](../climb-jeweller-runs.json#L4203) |
| `a01-climb-jeweller` | Unexpected controller exit 1 | [Fixture receipt](../climb-jeweller-runs.json#L4895) |
| `t01-climb-jeweller` | Unexpected controller exit 1 | [Fixture receipt](../climb-jeweller-runs.json#L5587) |
| `restart-upstairs-without-lady` | Unexpected controller exit 1 | [Fixture receipt](../climb-jeweller-runs.json#L6254) |
| `r01-climb-jeweller` | Unexpected controller exit 1 | [Fixture receipt](../climb-jeweller-runs.json#L6541) |
| `n02-climb-jeweller` | Unexpected controller exit 1 | [Fixture receipt](../climb-jeweller-runs.json#L7233) |
| `q01-climb-jeweller` | Unexpected controller exit 1 | [Fixture receipt](../climb-jeweller-runs.json#L7900) |
| `climb-preserving-other-components` | Unexpected controller exit 1 | [Fixture receipt](../climb-jeweller-runs.json#L8592) |
| `r02-climb-jeweller` | Unexpected controller exit 1 | [Fixture receipt](../climb-jeweller-runs.json#L9284) |

All 168 quest unit tests and seven bench unit tests passed. Two opt-in bench tests were skipped. The root typecheck reported the same 32 diagnostics on the published baseline and the ladder candidate. [Check results](../climb-jeweller-runs.json)
