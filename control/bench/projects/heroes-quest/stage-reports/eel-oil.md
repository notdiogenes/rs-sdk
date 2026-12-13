# Eel Oil

The checkpoint requires one blamish oil (1582), the `eel-rod` handoff, and the verified saved state after reload. [Source selection and earlier diagnostics](201-eel-oil-source-review.md)

## Stale food-state recovery

The [original empty-bank partial-loss receipt](../evidence/eel-oil-201-campaign-239622659381195.json) records a state-observation timeout and the food helper's fresh-state exit at living-player tick 832. The controlled 400 ms replay starts at the citizen-house tile `(3017,3237,0)` in J1 with three retained lobsters, the earned bronze pickaxe, and an empty bank. The seed has 272 coins, three below the Baker funding target for five missing meals. It uses a native citizen pickpocket, then withholds the SDK's fresh view and injects the expired observation locally. [Replay fixture](../stale_food_replay.py)

| Case | Observed result |
| --- | --- |
| Baseline `4bf0ae6` | The native pickpocket credited three coins at tick 146. The original food helper exited with the same fresh-state error before buying food. |
| Fixed `5a0a4bd` | The helper resumed on the same life at advancing tick 146, reconciled the 275 coins, and selected the Baker with five meals still required. Zero actions dispatched during the gap and zero further pickpockets occurred before the handoff. Reload preserved the coin balance, three lobsters, bronze pickaxe, location, active journal and 55 quest points. |
| Extended purchase check `5657066` | The controller bought three cakes, item 1891, from the Baker for 153 coins. The helper kept the cakes and selected the bakery stall for the two missing meals. The diagnostic stopped after observing this verified transition. |

The fix keeps same-life and live-player safeguards and recounts coins before deciding whether to fund again. The saved replay stops at the funded Baker handoff. The extended diagnostic records the actual purchase separately. These scoped checks earn zero fresh Eel Oil cohort qualification credit. [Receipts](../evidence/eel-oil-201-stale-food-state.json)

## Seeded empty-bank recovery handoff

The two 400 ms replays passed on the funded-recovery boundary. Each case forced a native death during brewing, verified that the original invocation resumed on a fresh life with the expected losses, and confirmed that the normal controller obtained a bronze pickaxe and earned the first coins toward the Baker. The saved reload preserved the observed inventory, location, active journal and 55 quest points. These replays cover the recovery boundary and earn zero fresh full-cohort qualification credit. [Focused receipts](../evidence/eel-oil-201-focused-recovery.json)

| Fixture | Seed | Death → respawn | Retained | Verified funding handoff and saved stock |
| --- | ---: | --- | --- | --- |
| `oil-death-partial-empty` | `109608843926391` | 81 → 88 | Three lobsters | Bronze pickaxe 1265 and 3 of 275 coins at tick 787. |
| `oil-death-total-empty` | `177509115731145` | 83 → 90 | Empty pack and equipment | Bronze pickaxe 1265 and 3 of 440 coins at tick 791. |

The first two attempts reached the coin gain. Their verifier omitted the earned pickaxe from the expected stock, so both stopped before save verification. The corrected receipt includes the pickaxe gain between the empty-bank check and food funding. The earlier full campaign remains below, including the earlier stale food-state failure. The focused death replay ends at the first coin gain. The [stale food-state replay](#stale-food-state-recovery) covers the later observation gap.

Use the [ice-kit acquisition replay](ice-kit.md#ice-kit--loss3) for the previously observed transition from funding to food. The original plan also verified isolated druid and man herb pickups and recipe conversions. Use the [source review](201-eel-oil-source-review.md) for the selected acquisition cases. The recovery replays seed no supplies after death.

## Final campaign status

All **37 cases finished at 400 ms** on [`2d7d4ac`](https://github.com/notdiogenes/rs-sdk/commit/2d7d4acc87e6ff9231744af584403407fad41aed), with **33 passes and four failures**. The [full receipt](../evidence/eel-oil-201-campaign-239622659381195.json) retains the pinned revision, fixture seeds, outcomes and save proof. The later first-pile ferry and glider replays passed separately. Fresh qualification credit is zero.

| Failed fixture | Observed outcome |
| --- | --- |
| `eel-229-spawn-m43-52-0-56-15` | Acquired the exact first Entrana vial. The mainland route search then exhausted its fixed-transition budget. The [ferry replay](#first-pile-ferry-replay) verified the repair through save reload. |
| `oil-death-partial-empty` | Stopped on fresh-state validation while acquiring food after the native death. |
| `oil-death-total-empty` | Recovered ice gloves, the Fire Feather and blamish snail slime after the native death. Twenty herb-source attempts and 16 server-credited source kills yielded no verified Harralander. The pilot interaction began at `(2847,3498,0)` at tick 10480. The unconfirmed glider departure became terminal at `(2846,3498,0)` at tick 10555. This death-recovery fixture has no passing replay on the later candidate. |
| `eel-227-fill` | The forced unconfirmed departure stopped the original run after a one-tile shift. The [glider replay](#verified-glider-replay) walked to the fountain, brewed the oil and verified the save. |

The focused Eel Oil, Port Sarim return and toolkit travel unit run on the repaired branch passed all 50 tests.

## Initial campaign checkpoint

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

## Campaign 239622659381195

[`2d7d4ac`](https://github.com/notdiogenes/rs-sdk/commit/2d7d4acc87e6ff9231744af584403407fad41aed) ran the 37-case plan at 400 ms. 33 passes, 0 expected refusals, 4 failures, 0 incomplete. Fresh qualification credit is 0. Gate `fail`. [Campaign receipt](../evidence/eel-oil-201-campaign-239622659381195.json)

[A01](../test-reports/A01.md) · [C01](../test-reports/C01.md) · [I01](../test-reports/I01.md) · [I02](../test-reports/I02.md) · [N01](../test-reports/N01.md) · [N02](../test-reports/N02.md) · [Q01](../test-reports/Q01.md) · [R01](../test-reports/R01.md) · [R02](../test-reports/R02.md) · [T01](../test-reports/T01.md) · [clean](../test-reports/clean.md)

| Fixture | Fixture seed | Result | Observation | Seconds |
| --- | ---: | --- | --- | ---: |
| `eel-255-identify` | `67348821103574` | Pass | Observed 1 of item 1582 at tick 94. Reloaded at [3092, 3245, 0] with 55 quest points. | 53.888 |
| `eel-255-bank` | `50096258100951` | Pass | Observed 1 of item 1582 at tick 96. Reloaded at [3092, 3245, 0] with 55 quest points. | 55.166 |
| `eel-227-held` | `224873622126119` | Pass | Observed 1 of item 1582 at tick 95. Reloaded at [3092, 3245, 0] with 55 quest points. | 55.615 |
| `eel-97-bank` | `226747056535226` | Pass | Observed 1 of item 1582 at tick 99. Reloaded at [3092, 3245, 0] with 55 quest points. | 57.834 |
| `eel-97-mix` | `11939706083125` | Pass | Observed 1 of item 1582 at tick 92. Reloaded at [3092, 3245, 0] with 55 quest points. | 53.036 |
| `eel-1582-bank` | `247363490977296` | Pass | Observed 1 of item 1582 at tick 83. Reloaded at [3092, 3245, 0] with 55 quest points. | 48.455 |
| `eel-229-spawn-m43-52-0-56-15` | `78473575683653` | Failed | Could not travel to 3221, 3226 on floor 0: The fixed-transition route search reached its budget. | 123.328 |
| `eel-1582-canifis` | `65209781867445` | Pass | Observed 1 of item 1582 at tick 91. Reloaded at [3498, 3498, 0] with 55 quest points. | 53.967 |
| `eel-97-held` | `193671537499738` | Pass | Observed 1 of item 1582 at tick 85. Reloaded at [3092, 3245, 0] with 55 quest points. | 48.627 |
| `oil-rejected` | `4154289888674` | Pass | Observed 1 of item 1582 at tick 96. Reloaded at [3092, 3245, 0] with 55 quest points. | 51.151 |
| `eel-227-bank` | `258629510495125` | Pass | Observed 1 of item 1582 at tick 100. Reloaded at [3092, 3245, 0] with 55 quest points. | 52.305 |
| `oil-death-partial-empty` | `109608843926391` | Failed | Food acquisition requires fresh state from the same living player. | 1024.861 |
| `oil-stale` | `260172169760109` | Pass | Observed 1 of item 1582 at tick 92. Reloaded at [3092, 3245, 0] with 55 quest points. | 53.003 |
| `clean` | `94052437915055` | Pass | Observed 1 of item 1582 at tick 94. Reloaded at [3092, 3245, 0] with 55 quest points. | 54.049 |
| `oil-death-total-bank` | `73821984823586` | Pass | Observed 1 of item 1582 at tick 1415. Reloaded at [3092, 3245, 0] with 55 quest points. | 1265.215 |
| `oil-death-total-empty` | `177509115731145` | Failed | Could not travel to 3221, 3219 on floor 0: Could not confirm Gnome glider Sindarpos (White Wolf Mountain) -> Ta Quir Priw landed at (2465, 3501) on floor 3. | 4914.745 |
| `eel-227-shop-adventurershop` | `185799038608031` | Pass | Observed 1 of item 1582 at tick 534. Reloaded at [2614, 3295, 0] with 55 quest points. | 653.731 |
| `eel-229-held` | `45062860335886` | Pass | Observed 1 of item 1582 at tick 208. Reloaded at [3221, 3225, 0] with 55 quest points. | 351.255 |
| `eel-205-drop-druid` | `219449274183974` | Pass | Observed 1 of item 1582 at tick 300. Reloaded at [2895, 3429, 0] with 55 quest points. | 135.246 |
| `eel-229-bank` | `9938359171839` | Pass | Observed 1 of item 1582 at tick 208. Reloaded at [3221, 3225, 0] with 55 quest points. | 96.105 |
| `eel-1582-held` | `108302116040069` | Pass | Observed 1 of item 1582 at tick 21. Reloaded at [3048, 3234, 0] with 55 quest points. | 22.887 |
| `oil-priority` | `79936018349346` | Pass | Observed 1 of item 1582 at tick 91. Reloaded at [3092, 3245, 0] with 55 quest points. | 50.115 |
| `eel-room-0` | `163801025444058` | Pass | Observed 1 of item 1582 at tick 92. Reloaded at [3092, 3245, 0] with 55 quest points. | 49.708 |
| `eel-205-held` | `18116435220742` | Pass | Observed 1 of item 1582 at tick 93. Reloaded at [3092, 3245, 0] with 55 quest points. | 49.33 |
| `eel-room-1` | `87919641040409` | Pass | Observed 1 of item 1582 at tick 90. Reloaded at [3092, 3245, 0] with 55 quest points. | 47.168 |
| `oil-walk` | `68565766736482` | Pass | Observed 1 of item 1582 at tick 91. Reloaded at [3092, 3245, 0] with 55 quest points. | 48.579 |
| `eel-255-held` | `186177022512544` | Pass | Observed 1 of item 1582 at tick 90. Reloaded at [3092, 3245, 0] with 55 quest points. | 49.62 |
| `eel-room-2` | `18555578889425` | Pass | Observed 1 of item 1582 at tick 92. Reloaded at [3092, 3245, 0] with 55 quest points. | 49.649 |
| `eel-229-shop-herbloreshop` | `165311715915554` | Pass | Observed 1 of item 1582 at tick 787. Reloaded at [3221, 3225, 0] with 55 quest points. | 328.982 |
| `oil-zero` | `228280477398727` | Pass | Observed 1 of item 1582 at tick 96. Reloaded at [3092, 3245, 0] with 55 quest points. | 51.094 |
| `eel-229-spawn-m43-52-0-57-14` | `95377674821433` | Pass | Observed 1 of item 1582 at tick 506. Reloaded at [3221, 3225, 0] with 55 quest points. | 216.207 |
| `eel-1582-brew` | `137973943478101` | Pass | Observed 1 of item 1582 at tick 84. Reloaded at [3092, 3245, 0] with 55 quest points. | 50.209 |
| `oil-restart` | `179832082108108` | Pass | Observed 1 of item 1582 at tick 113. Reloaded at [3092, 3245, 0] with 55 quest points. | 66.358 |
| `oil-death-partial-bank` | `91742798832170` | Pass | Observed 1 of item 1582 at tick 665. Reloaded at [3092, 3245, 0] with 55 quest points. | 282.542 |
| `eel-205-drop-man` | `253732657084205` | Pass | Observed 1 of item 1582 at tick 596. Reloaded at [3219, 3219, 0] with 55 quest points. | 252.889 |
| `eel-205-bank` | `76080415230138` | Pass | Observed 1 of item 1582 at tick 96. Reloaded at [3092, 3245, 0] with 55 quest points. | 53.264 |
| `eel-227-fill` | `44485835809531` | Failed | Could not travel to 3221, 3226 on floor 0: Could not confirm Gnome glider Sindarpos (White Wolf Mountain) -> Ta Quir Priw landed at (2465, 3501) on floor 3. | 125.109 |
