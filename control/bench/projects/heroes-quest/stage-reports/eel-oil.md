# Eel Oil

The checkpoint requires one blamish oil (1582), the `eel-rod` handoff, and the verified saved state after reload. [Source selection and earlier diagnostics](201-eel-oil-source-review.md)

## Campaign 239622659381195 progress

The 37-case run at 400 ms started on [`2d7d4ac`](https://github.com/notdiogenes/rs-sdk/commit/2d7d4acc87e6ff9231744af584403407fad41aed). The last confirmed checkpoint has **12 passes and one failure**. Qualification is pending the full result.

| Observation | Result |
| --- | --- |
| Clean control, held supplies, bank withdrawals, ingredient conversion and the Canifis oil drop | Verified live effects and saved reloads. |
| First Entrana pile, fixture `78473575683653` | The arrival at `(2808,3344,0)` was followed by a suppressed cast at tick 238 and one vial acquired from the exact pile at tick 244. The subsequent generic route from Entrana to the fountain exhausted the fixed-transition search at tick 287 near `(2878,3332,0)`. |
| Ferry follow-up | [`eb83fd5`](https://github.com/notdiogenes/rs-sdk/commit/eb83fd561a4462b983e7fe9c36b8e87cbacd2ba4) routes through the existing Port Sarim ferry before mainland water and shop travel. The first-pile diagnostic was started on the follow-up candidate. The first switch diagnostic stopped while attaching its local client. |
| Glider recovery | The SDK regression verifies walking after an unconfirmed glider departure from the unchanged approach. A separate targeted world was started for the local gameplay check. |

The original campaign is pinned to its original inputs. Keep the follow-up receipts separate.

## First-pile ferry replay

[`aba6760`](https://github.com/notdiogenes/rs-sdk/commit/aba6760f720914f969922b7bb99dd76f5e41b71c) ran the 1-case plan at 400 ms. 1 pass, 0 expected refusals, 0 failures, 0 incomplete. Fresh qualification credit is 0. Gate `replay`. [Campaign receipt](../evidence/eel-oil-201-campaign-239622659381195-eel-229-spawn-m43-52-0-56-15-aba6760.json)

[I02](../test-reports/I02.md)

The controller retried Telekinetic Grab after the injected miss and acquired the original ground vial. It then completed the dedicated Port Sarim ferry return, filled the vial, brewed one oil and verified the save through reload. The separate [position-seeded spell probe](../evidence/eel-oil-201-entrana-stand-probe.json) established pickup behavior at both piles.

| Fixture | Fixture seed | Result | Observation | Seconds |
| --- | ---: | --- | --- | ---: |
| `eel-229-spawn-m43-52-0-56-15` | `78473575683653` | Pass | Observed 1 of item 1582 at tick 454. Reloaded at [3221, 3225, 0] with 55 quest points. | 194.873 |

## Replay of eel-227-fill on 015fa3a

[`015fa3a`](https://github.com/notdiogenes/rs-sdk/commit/015fa3ab6014b89252b0b4f368feb039a46fa180) ran the 1-case plan at 400 ms. 0 passes, 0 expected refusals, 1 failure, 0 incomplete. Fresh qualification credit is 0. Gate `fail`. [Campaign receipt](../evidence/eel-oil-201-campaign-239622659381195-eel-227-fill-015fa3a.json)

[I02](../test-reports/I02.md)

| Fixture | Fixture seed | Result | Observation | Seconds |
| --- | ---: | --- | --- | ---: |
| `eel-227-fill` | `44485835809531` | Failed | not enough values to unpack (expected 1, got 0) | 253.498 |

## Verified glider replay

[`8ddaa82`](https://github.com/notdiogenes/rs-sdk/commit/8ddaa8276246f6dba23c051b5a9b30e8d96a9bdb) ran the 1-case plan at 400 ms. 1 pass, 0 expected refusals, 0 failures, 0 incomplete. Fresh qualification credit is 0. Gate `replay`. [Campaign receipt](../evidence/eel-oil-201-campaign-239622659381195-eel-227-fill-8ddaa82.json)

[I02](../test-reports/I02.md)

The fixture suppressed the departure on the White Wolf Mountain approach. The controller recorded the unconfirmed landing and continued from its observed tile on foot. It filled the exact vial, brewed one oil, reached the rod handoff, and verified the saved state after reload. The earlier walking replay on `015fa3a` reached the oil handoff after a native no-departure result. The original verifier required an injected event, so that replay stopped before reload.

| Fixture | Fixture seed | Result | Observation | Seconds |
| --- | ---: | --- | --- | ---: |
| `eel-227-fill` | `44485835809531` | Pass | Observed 1 of item 1582 at tick 617. Reloaded at [3221, 3225, 0] with 55 quest points. | 265.986 |
