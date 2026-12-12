# Ice gloves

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

The [stage manifest](../suite.json) also requires `N01`, `N02`, `T01`, `I01`, `I02`, `A01`, `R01`, `R02`, `C01`, `Q01`. The [clean replay](../evidence/ice-gloves-glove02.json) covers none of those scenarios. In particular, the [43 Prayer case](../ice_gloves_cases.py#L41) still needs its own run.

## Minimum Prayer · two interrupted encounters

The [minimum Prayer replay](../evidence/diagnostics/prayer1.json) on [e87f077](https://github.com/notdiogenes/rs-sdk/commit/e87f077c2ef4d10dc4217eebcaa23266c017df2f) used campaign 193 and seed 265301345312085. After the first retreat at tick 49, the altar restored Prayer from 0 to 43 at ticks 1007 and 2496. Both departures had eight meals and full Prayer. [Kit and altar observations](../evidence/diagnostics/prayer1.json)

| Attack tick | Prayer at attack | Credited damage | Protect from Melee lost | Prayer remaining | Queen HP |
| ---: | ---: | ---: | ---: | ---: | ---: |
| [1330](../evidence/diagnostics/prayer1.json) | 10 | 1 | 1379 | 1 | 103 |
| [2815](../evidence/diagnostics/prayer1.json) | 11 | 7 + 1 | 2865 | 1 | 97 |

The controller returned west at tick 3104 and began another resupply. The run was stopped manually after the repeated loss of protection. No Queen defeat, glove pickup, handoff or reload was verified. This diagnostic has no receipt and contributes zero fresh passes. [Observations and source log SHA-256 digests](../evidence/diagnostics/prayer1.json)
