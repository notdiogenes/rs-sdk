# Ice gloves

## Normal route and recovery

The [400 ms Phoenix control](../evidence/ice-gloves-route193.json) passed on [47828f8](https://github.com/notdiogenes/rs-sdk/commit/47828f8f3ad1a3ccc12c1363bd8f389f32add91b). Campaign 193, fixture 146472704908631, one verified replay and zero fresh passes. The player stayed on life 1 throughout the 891.624-second run.

| Tick | Observed effect |
| ---: | --- |
| 16 | Started the fight protected with 98 Prayer. |
| 505 | Lost protection and withdrew with one Prayer left. |
| 1232 | Replaced the missing meal at the baker, restoring the reserve to eight. |
| 1518 | Refilled Prayer from 0 to 99 at the altar. |
| 1843 | Reached the cavern and attacked again with protection and 69 Prayer. |
| 1981–1986 | Observed defeat, drop and pickup of exactly one pair of gloves. |
| 2195 | Reached the west side of the rockslide with the glove journal line. |

The [saved checkpoint](../evidence/ice-gloves-route193.json) reloaded at (2837, 3518, 0) with J1, 55 QP, one pair of gloves, pickaxe 1265, eight meals and 16 Prayer. The separate minimum-Prayer variant below remains open.

## Minimum Prayer resupply timeout

**Q01 failed with zero fresh passes.** [Campaign 193](../evidence/ice-gloves-prayer2.json#L1-L10) replayed Black Arm fixture `265301345312085` on [c30b2c49](https://github.com/notdiogenes/rs-sdk/commit/c30b2c49a2783842b1a965090f5ee5e331ea9085) in 740.581 seconds. The [initial frame](../evidence/ice-gloves-prayer2.json#L10) shows life 1 at (2866, 9954, 0), 70/70 HP, J1, 55 points and no equipment. Eight lobsters, 2149, 1584 and pickaxe 1265 occupied 11 slots. [Protect from Melee was active before the journal read](../evidence/ice-gloves-prayer2.json#L18-L30), with 43 Prayer, 67 HP and 17 free slots.

| Protected attack tick | Prayer at attack | Last observed Queen HP (tick) | Protection lost (tick) | Prayer left | West return (tick) | HP west |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [16](../evidence/ice-gloves-prayer2.json#L36) | 43 | [63 (208)](../evidence/ice-gloves-prayer2.json#L66) | [226](../evidence/ice-gloves-prayer2.json#L68) | 1 | [433](../evidence/ice-gloves-prayer2.json#L325) | 59 |
| [885](../evidence/ice-gloves-prayer2.json#L850-L853) | 18 | [46 (957)](../evidence/ice-gloves-prayer2.json#L873) | [974](../evidence/ice-gloves-prayer2.json#L874) | 1 | [1184](../evidence/ice-gloves-prayer2.json#L1144) | 54 |

Both retreats reached (2837, 3518, 0) on life 1 and [the first](../evidence/ice-gloves-prayer2.json#L325-L334) and [second](../evidence/ice-gloves-prayer2.json#L1144-L1152) journal reads there completed. After the first return, [altar 410](../evidence/ice-gloves-prayer2.json#L431-L433) restored Prayer from 0 to 43 at tick 548. The [kit check at tick 659](../evidence/ice-gloves-prayer2.json#L531) recorded 61 HP, eight meals and 17 free slots.

On the second retreat, [eating from slot 0](../evidence/ice-gloves-prayer2.json#L982-L985) raised HP from 49 to 59 at tick 1059. The [bank supplied neither the missing eighth meal nor the 55 coins requested for the baker](../evidence/ice-gloves-prayer2.json#L1236-L1253). The pack had seven meals and 18 free slots. At tick 1393 the player had [30 coins, 25 short](../evidence/ice-gloves-prayer2.json#L1387). A [state observation timed out](../evidence/ice-gloves-prayer2.json#L1390-L1393) and food acquisition stopped at tick 1395 at (2803, 3431, 0) with 53 HP in combat. The script [exited 1 before the checkpoint](../evidence/ice-gloves-prayer2.json#L10-L11).

The [kit check](https://github.com/notdiogenes/rs-sdk/blob/c30b2c49a2783842b1a965090f5ee5e331ea9085/control/tasks/quests/heroes-quest/ice-kit.ts#L205-L208) requires a usable pickaxe, eight meals, at least one free slot, full Prayer and HP above 70%. [Robe recovery](https://github.com/notdiogenes/rs-sdk/blob/c30b2c49a2783842b1a965090f5ee5e331ea9085/control/tasks/quests/heroes-quest-gloves.ts#L197-L218) follows kit preparation and checks for an empty weapon slot and an open clothing slot (4 or 7). This replay left monastery access, the Queen defeat, glove pickup and reload unverified. [Q01](../test-reports/Q01.md#ice-gloves-resupply-timeout)

## Minimum Prayer · altar

[Replay 265301345312085](../evidence/ice-gloves-prayer43c.json) on [87e43ac](https://github.com/notdiogenes/rs-sdk/commit/87e43ac08182086c0ffb8f1e3860ef868e5a8879) completed the retreat west at tick 442 and returned to eight meals. At tick 1265 the altar interaction at (2932, 3513) targeted an unreachable location and opened [interface 1908](../../../../../server/content/pack/interface.pack). The controller reported zero Prayer before and after, then exited at tick 1285. The encounter remains unqualified. The [revised approach](../../../../tasks/quests/heroes-quest/ice-kit.ts) uses the Guthix altar on [map 45,54](../../../../../server/content/maps/m45_54.jm2#L5892) and checks for full Prayer before continuing.

## Minimum Prayer · retreat

[Replay 265301345312085](../evidence/ice-gloves-prayer43b.json) on [d4f6b63](https://github.com/notdiogenes/rs-sdk/commit/d4f6b63910cad35555994dcbdcf6d1d62c96d7e3) read the journal, then exited at tick 244 after an unconfirmed protection request during retreat. The previous attempt failed at the journal. The [retreat checks](../../../../tasks/quests/heroes-quest/ice-lair.ts) now check for a depleted point before retrying and again after the request. The same fixture must reach the west side and reload before it can be marked as a successful replay.

## Minimum Prayer · first attempt

[Fixture 265301345312085](../evidence/ice-gloves-prayer43.json) in campaign 193 on [d750200](https://github.com/notdiogenes/rs-sdk/commit/d750200a1f8cf1b9dfd62ee3daf34915a97ffcd0) starts at J1 with 43 Prayer inside the cavern. The [controller](../../../../tasks/quests/heroes-quest.ts) requested journal 7363 at tick 10 in combat. The SDK timed out at 27. The verifier tried to read a missing `status` field from the failed event. The run ended before the Queen encounter, with no checkpoint or fresh credit. Repeat on the same seed after repairing the journal retry and diagnostic.

**Fresh gate 0/10.** Diagnostic replay passed on [ce4ecbe](https://github.com/notdiogenes/rs-sdk/commit/ce4ecbed53f3bfe8f2aa3555bbf69abb45b05045). Verify the credited Ice Queen drop, a single pair of gloves through five return ladders and the west rockslide, then reload at (2837, 3518, 0) with J1 and 55 quest points. [glove02](../evidence/ice-gloves-glove02.json) · [Scope](../suite.json) · [Counting rule](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)

## [Clean encounter](../test-reports/clean.md#ice-gloves)

[glove02](../evidence/ice-gloves-glove02.json) · [ce4ecbe](https://github.com/notdiogenes/rs-sdk/commit/ce4ecbed53f3bfe8f2aa3555bbf69abb45b05045) · `clean` seed `146472704908631` · campaign `193` · 253.295 seconds · Bun 1.3.14 · 400 ms ticks

The [Phoenix control](../ice_gloves_cases.py) starts in the cavern at (2866, 9954, 0) with no injected fault. The [seed](../ice_gloves.py#L25-L46) supplies eight lobsters, pickaxe 1265 and 99 Prayer. The [controller](../../../../tasks/quests/heroes-quest-gloves.ts) must distinguish its own drop from a pre-existing pile. The [verifier](../ice_gloves.py#L73-L186) matches the Queen, tile and item against the [engine trace](../gloves-engine.ts) and checks each return landing.

On life 1, the player reached the cavern checkpoint with Protect from Melee active and 99 Prayer. The controller recorded attacks on Ice Queen 795, index 4123, at client ticks 18 and 367. Defeat followed at 387. The pickup at (2865, 9955, 0) was dispatched at 388. Item 1580 rose from zero to one at 392. [glove02](../evidence/ice-gloves-glove02.json)

On the engine clock, kill credit and the drop were recorded at 397 and pickup at 400. The [combat check](../ice_gloves.py#L73-L141) matches the index and tile across the two clocks. [glove02](../evidence/ice-gloves-glove02.json)

The five return landings were observed at client ticks 421, 426, 545, 552, 584. The player mined the rockslide at 590, reached the west side at 598 and handed off to `entrana` at 602. [glove02](../evidence/ice-gloves-glove02.json)

After [reload](../ice_gloves.py#L345-L354) at (2837, 3518, 0), the player held one pair of gloves, pickaxe 1265 and 8 meals, with 55/70 HP, 0 Prayer, J1, 55 quest points and no feather. [glove02](../evidence/ice-gloves-glove02.json)

## Pending coverage

The [stage manifest](../suite.json) also requires `N01`, `N02`, `T01`, `I01`, `I02`, `A01`, `R01`, `R02`, `C01`, `Q01`. The [clean replay](../evidence/ice-gloves-glove02.json) covers none of those scenarios. The [43 Prayer case](../ice_gloves_cases.py#L41) still needs a [verified handoff and reload](../evidence/ice-gloves-prayer2.json#L8-L10).

## Minimum Prayer · two interrupted encounters

The [minimum Prayer replay](../evidence/diagnostics/prayer1.json) on [e87f077](https://github.com/notdiogenes/rs-sdk/commit/e87f077c2ef4d10dc4217eebcaa23266c017df2f) used campaign 193 and seed 265301345312085. After the first retreat at tick 49, the altar restored Prayer from 0 to 43 at ticks 1007 and 2496. Both departures had eight meals and full Prayer. [Kit and altar observations](../evidence/diagnostics/prayer1.json)

| Attack tick | Prayer at attack | Credited damage | Protect from Melee lost | Prayer remaining | Queen HP |
| ---: | ---: | ---: | ---: | ---: | ---: |
| [1330](../evidence/diagnostics/prayer1.json) | 10 | 1 | 1379 | 1 | 103 |
| [2815](../evidence/diagnostics/prayer1.json) | 11 | 7 + 1 | 2865 | 1 | 97 |

The controller returned west at tick 3104 and began another resupply. The run was stopped manually after the repeated loss of protection. No Queen defeat, glove pickup, handoff or reload was verified. This diagnostic has no receipt and contributes zero fresh passes. [Observations and source log SHA-256 digests](../evidence/diagnostics/prayer1.json)
