# Accept the quest

<!-- campaign accept-a9 -->
## Apply to Achietties · a9

**Fresh gate passed.** All 14 independently seeded accounts reached J1. Each reloaded from a new save with 55 quest points and the same inventory. No failures, refusals or incomplete cases.

[A9 receipts](../evidence/accept-a9.json) · [controller and bench `77a34e3`](https://github.com/notdiogenes/rs-sdk/commit/77a34e3a910be37539cbfcd95befc6c3e54e927e) · campaign `134872294101030` · Bun 1.3.14 · 400 ms ticks.

Stage checksum `25e9d0b8c021ba18853c2964432375269aa4e354066727f02a17451d4ab60d45`. Individual controllers used 27 to 37 distinct SDK methods.

**Why repeat acceptance?** The [scope comparison](../accept-scope-impact.json) identified `bench/stale.ts` as the first change for acceptance. The [regression](../test_admission_scope.py) checks that the stale-frame probe is declared for every case that uses it. The [earlier 14/14](../evidence/accept-a8.json) remains historical. [P14 preflight](preflight.md) retained its result. Both adjacent pairs require a separate check.

Each account starts at J0 with 55 quest points. The [controller](../../../../tasks/quests/heroes-quest.ts) must [apply to Achietties](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2), commit to the three objectives, and read the journal. The [verifier](../adapter.py) checks both choices in order, the correct gang, the firebird feather, lava eel and armband, then verifies J1, points, inventory and closed interfaces after reload. Times include world startup and the reload check.

### [clean](../test-reports/clean.md) — Both gangs

Speak to Achietties from the guild entrance with an empty pack. Each applicant should see the correct gang in the journal and the same three objectives.

| Case and gang | Fixture seed | Seconds | Recovery and saved state |
| --- | --- | ---: | --- |
| clean · phoenix | 110785076345405 | 24.728 | Both application choices and the gang-specific objectives matched. Verified the objectives at tick 34. Reloaded at J1 with 55 points. |
| clean · black-arm | 59156363370501 | 24.674 | Both application choices and the gang-specific objectives matched. Verified the objectives at tick 34. Reloaded at J1 with 55 points. |

### [I01](../test-reports/I01.md) · [Q01](../test-reports/Q01.md) — Full backpack

Fill all 28 slots with buckets. Applying should leave all of them in place, including when a dialogue choice or journal read is interrupted.

| Case and gang | Fixture seed | Seconds | Recovery and saved state |
| --- | --- | ---: | --- |
| full-pack · black-arm | 231419547571190 | 24.767 | Made both choices with no free slot. Verified the objectives at tick 35. Reloaded at J1 with 55 points and all 28 buckets. |

### [T01](../test-reports/T01.md) — Missing contact

The [target probe](../accept-faults.ts) hides Achietties for a tick. The controller must find NPC 796 again before speaking.

| Case and gang | Fixture seed | Seconds | Recovery and saved state |
| --- | --- | ---: | --- |
| reacquire · phoenix | 257640487007475 | 25.745 | Achietties was hidden at tick 9. Found her and sent the talk request at 11. Verified the objectives at tick 37. Reloaded at J1 with 55 points. |

### [A01](../test-reports/A01.md) — Talk attempts

The [talk probe](../accept-faults.ts) suppresses the first request and reports either success or rejection. The controller must detect the missing dialogue and try again.

| Case and gang | Fixture seed | Seconds | Recovery and saved state |
| --- | --- | ---: | --- |
| talk-zero · black-arm | 135396584427151 | 26.880 | The first request reported success without opening dialogue at tick 8. Sent the retry at 12. Verified the objectives at tick 38. Reloaded at J1 with 55 points. |
| talk-rejection · phoenix | 217724715531554 | 26.988 | The first request was rejected at tick 10. Sent the retry at 14. Verified the objectives at tick 40. Reloaded at J1 with 55 points. |

### [D01](../test-reports/D01.md) · [I01](../test-reports/I01.md) · [R02](../test-reports/R02.md) — Interrupted dialogue

The [dialogue probe](../accept-faults.ts) makes a choice stale, delays acknowledgement or interrupts observation at J1. A stale choice requires a fresh page. A committed choice should never be sent twice.

| Case and gang | Fixture seed | Seconds | Recovery and saved state |
| --- | --- | ---: | --- |
| late-choice · phoenix | 208682801568004 | 27.370 | The click at tick 16 advanced the page before acknowledgement at 18. The controller avoided a duplicate. Verified the objectives at tick 38. Reloaded at J1 with 55 points. |
| gap-open · phoenix | 44395954643585 | 24.688 | Lost an observation at tick 24 with dialogue open after J1. Resumed at 26 without repeating a click. Verified the objectives at tick 34. Reloaded at J1 with 55 points. |
| gap-closed · black-arm | 124067988574038 | 23.656 | Lost an observation at tick 28 with dialogue closed after J1. Resumed at 30 without repeating a click. Verified the objectives at tick 34. Reloaded at J1 with 55 points. |
| stale-choice · black-arm | 18576588940764 | 25.145 | Skipped the stale frame at tick 9. Confirmed eligibility at 10. Rejected a stale option at tick 16. Recovered the application and made both choices once. Verified the objectives at tick 37. Reloaded at J1 with 55 points and all 28 buckets. |

### [R02](../test-reports/R02.md) — Stale entry

The [stale-frame probe](../stale.ts) marks the first advancing frame as three seconds old. The controller must wait for a fresh decision before applying.

| Case and gang | Fixture seed | Seconds | Recovery and saved state |
| --- | --- | ---: | --- |
| stale-frame · black-arm | 30995463619809 | 24.346 | Skipped the stale frame at tick 9. Confirmed eligibility at 10. Verified the objectives at tick 36. Reloaded at J1 with 55 points. |

### [N01](../test-reports/N01.md) · [N02](../test-reports/N02.md) — Guild approach

Begin ten tiles south of the guild. The [approach probe](../accept-faults.ts) reports success without moving the player. The controller must notice the unchanged tile and walk back into range.

| Case and gang | Fixture seed | Seconds | Recovery and saved state |
| --- | --- | ---: | --- |
| approach · phoenix | 85743610876472 | 26.609 | The first walk left the player at (2904,3500). Detected the miss at tick 8 and tried again. Reload location (2903,3510). Verified the objectives at tick 40. Reloaded at J1 with 55 points. |

### [R01](../test-reports/R01.md) · [I01](../test-reports/I01.md) · [Q01](../test-reports/Q01.md) — Restart after commitment

The [restart probe](../accept-faults.ts) stops the controller after the server has accepted the application but before the journal read is confirmed. The restarted controller must resume from J1 on the same attached account without speaking to Achietties again.

| Case and gang | Fixture seed | Seconds | Recovery and saved state |
| --- | --- | ---: | --- |
| restart-after-acceptance · phoenix | 165927680087897 | 27.622 | Planned exit 143 with J1 visible at tick 33. Resumed at 37 without repeating the dialogue. Verified the objectives at tick 43. Reloaded at J1 with 55 points and all 28 buckets. |

### [C01](../test-reports/C01.md) — Two deaths before acceptance

The [engine probe](../heroes-death.ts) interrupts the first dialogue twice. After each death the original controller must wait for a new life, return from Lumbridge and start the conversation again. No action may be dispatched while dead.

| Case and gang | Fixture seed | Seconds | Recovery and saved state |
| --- | --- | ---: | --- |
| repeat-death · phoenix | 196593503348926 | 270.456 | One run recovered twice. Died at engine tick 23, respawned at 30, then returned to Achietties at 309. Died again at 309, respawned at 316 and returned at 589. No actions during the two dead intervals at client ticks 12–20 and 298–306. Verified the objectives at tick 642. Reloaded at J1 with 55 points. |
<!-- end accept-a9 -->

<!-- campaign accept-a8 -->
## Apply to Achietties · a8

**Fresh gate passed.** 14 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/accept-a8.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `69413635007103` · Bun 1.3.14 · 400 ms ticks.

Start at J0 with 55 points. The [controller](../../../../tasks/quests/heroes-quest.ts) must apply to [Achietties](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) once. The [bench](../adapter.py) checks the dialogue choices, gang and objectives in the journal, closed interfaces, unchanged points and J1 on reload. In a pair, the first tick shows eligibility and the second shows acceptance in the same invocation.

### [A01](../test-reports/A01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| talk-zero · black-arm | 2990293969338 | 28.25 | A successful talk opened nothing. Retried and opened the conversation. Talk ticks 9, 15. Confirmed at tick 39. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| talk-rejection · phoenix | 129527544672172 | 26.15 | The first talk was rejected. Retried and opened dialogue. Confirmed at tick 38. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [C01](../test-reports/C01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| repeat-death · phoenix | 57171453238199 | 252.83 | Recovered twice in one invocation, returned to the guild and applied. Engine ticks death 22, respawn 29, return 312, death 312, respawn 319, return 589, accepted 601. No actions while dead on client ticks 11–19 and 302–309. Confirmed at tick 602. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [D01](../test-reports/D01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| gap-open · phoenix | 56875281454372 | 26.26 | Lost an observation with dialogue open after J1. Resumed without repeating a click. Confirmed at tick 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| stale-choice · black-arm | 259777599126931 | 28.93 | A stale choice appeared with a full pack. Recovered the application dialogue. Confirmed at tick 37. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| late-choice · phoenix | 199788741131765 | 26.58 | The application click took effect before its acknowledgement. No repeat click. Confirmed at tick 37. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| gap-closed · black-arm | 204018763597810 | 26.57 | Lost an observation after dialogue closed. Resumed without repeating the application. Confirmed at tick 34. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [I01](../test-reports/I01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| restart-after-acceptance · phoenix | 71142032514984 | 29.31 | Stopped after the application took effect. Resumed from J1 without repeating the conversation. Confirmed at tick 42. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| stale-choice · black-arm | 259777599126931 | 28.93 | A stale choice appeared with a full pack. Recovered the application dialogue. Confirmed at tick 37. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| full-pack · black-arm | 207725156802259 | 25.71 | Applied with all 28 slots occupied. Confirmed at tick 34. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [N01](../test-reports/N01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| approach · phoenix | 95186002067969 | 28.29 | Recovered from movement without arrival and reached Achietties. Confirmed at tick 41. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [N02](../test-reports/N02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| approach · phoenix | 95186002067969 | 28.29 | Recovered from movement without arrival and reached Achietties. Confirmed at tick 41. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [Q01](../test-reports/Q01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| restart-after-acceptance · phoenix | 71142032514984 | 29.31 | Stopped after the application took effect. Resumed from J1 without repeating the conversation. Confirmed at tick 42. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| full-pack · black-arm | 207725156802259 | 25.71 | Applied with all 28 slots occupied. Confirmed at tick 34. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [R01](../test-reports/R01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| restart-after-acceptance · phoenix | 71142032514984 | 29.31 | Stopped after the application took effect. Resumed from J1 without repeating the conversation. Confirmed at tick 42. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [R02](../test-reports/R02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| stale-choice · black-arm | 259777599126931 | 28.93 | A stale choice appeared with a full pack. Recovered the application dialogue. Confirmed at tick 37. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| stale-frame · black-arm | 99122951580900 | 26.33 | Waited for a new observation before acting. Confirmed at tick 36. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [T01](../test-reports/T01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| reacquire · phoenix | 67685966101595 | 27.22 | Achietties was temporarily missing. Found her again and applied. Confirmed at tick 37. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [clean](../test-reports/clean.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · black-arm | 85727653915051 | 28.12 | Applied from a fresh journal. Confirmed at tick 34. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| clean · phoenix | 98724435192417 | 27.01 | Applied from a fresh journal. Confirmed at tick 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
<!-- end accept-a8 -->

<!-- campaign accept-a7 -->
## Apply to Achietties · a7

**Fresh gate passed.** 14 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/accept-a7.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `221449615879511` · Bun 1.3.14 · 400 ms ticks.

Start at J0 with 55 points. The [controller](../../../../tasks/quests/heroes-quest.ts) must apply to [Achietties](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) once. The [bench](../adapter.py) checks the dialogue choices, gang and objectives in the journal, closed interfaces, unchanged points and J1 on reload. In a pair, the first tick shows eligibility and the second shows acceptance in the same invocation.

### [A01](../test-reports/A01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| talk-zero · black-arm | 170222531935367 | 27.2 | A successful talk opened nothing. Retried and opened the conversation. Talk ticks 9, 15. Confirmed at tick 39. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| talk-rejection · phoenix | 162466043024855 | 26.33 | The first talk was rejected. Retried and opened dialogue. Confirmed at tick 39. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [C01](../test-reports/C01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| repeat-death · phoenix | 10986392619204 | 270.9 | Recovered twice in one invocation, returned to the guild and applied. Engine ticks death 23, respawn 30, return 310, death 310, respawn 317, return 590, accepted 642. No actions while dead on client ticks 11–19 and 298–306. Confirmed at tick 642. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [D01](../test-reports/D01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| gap-closed · black-arm | 195262740998300 | 27.71 | Lost an observation after dialogue closed. Resumed without repeating the application. Confirmed at tick 36. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| gap-open · phoenix | 10732686687118 | 26.4 | Lost an observation with dialogue open after J1. Resumed without repeating a click. Confirmed at tick 34. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| stale-choice · black-arm | 232536495303356 | 26.85 | A stale choice appeared with a full pack. Recovered the application dialogue. Confirmed at tick 38. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| late-choice · phoenix | 141428302800090 | 25.72 | The application click took effect before its acknowledgement. No repeat click. Confirmed at tick 36. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [I01](../test-reports/I01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| restart-after-acceptance · phoenix | 122921168886844 | 28.94 | Stopped after the application took effect. Resumed from J1 without repeating the conversation. Confirmed at tick 44. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| stale-choice · black-arm | 232536495303356 | 26.85 | A stale choice appeared with a full pack. Recovered the application dialogue. Confirmed at tick 38. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| full-pack · black-arm | 279230856283911 | 25.77 | Applied with all 28 slots occupied. Confirmed at tick 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [N01](../test-reports/N01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| approach · phoenix | 12922723539894 | 29.45 | Recovered from movement without arrival and reached Achietties. Confirmed at tick 41. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [N02](../test-reports/N02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| approach · phoenix | 12922723539894 | 29.45 | Recovered from movement without arrival and reached Achietties. Confirmed at tick 41. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [Q01](../test-reports/Q01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| restart-after-acceptance · phoenix | 122921168886844 | 28.94 | Stopped after the application took effect. Resumed from J1 without repeating the conversation. Confirmed at tick 44. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| full-pack · black-arm | 279230856283911 | 25.77 | Applied with all 28 slots occupied. Confirmed at tick 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [R01](../test-reports/R01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| restart-after-acceptance · phoenix | 122921168886844 | 28.94 | Stopped after the application took effect. Resumed from J1 without repeating the conversation. Confirmed at tick 44. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [R02](../test-reports/R02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| stale-frame · black-arm | 10906606131015 | 24.87 | Waited for a new observation before acting. Confirmed at tick 36. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| stale-choice · black-arm | 232536495303356 | 26.85 | A stale choice appeared with a full pack. Recovered the application dialogue. Confirmed at tick 38. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [T01](../test-reports/T01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| reacquire · phoenix | 188439163968 | 27.36 | Achietties was temporarily missing. Found her again and applied. Confirmed at tick 37. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [clean](../test-reports/clean.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · phoenix | 246466857698156 | 26.28 | Applied from a fresh journal. Confirmed at tick 36. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| clean · black-arm | 79792841227420 | 26.59 | Applied from a fresh journal. Confirmed at tick 34. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
<!-- end accept-a7 -->

<!-- campaign accept-a4 -->
## Apply to Achietties · a4

**Fresh gate passed.** 14 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/accept-a4.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `2407564110997` · Bun 1.3.14 · 400 ms ticks.

Start at J0 with 55 points. The [controller](../../../../tasks/quests/heroes-quest.ts) must apply to [Achietties](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) once. The [bench](../adapter.py) checks the dialogue choices, gang and objectives in the journal, closed interfaces, unchanged points and J1 on reload. In a pair, the first tick shows eligibility and the second shows acceptance in the same invocation.

### [A01](../test-reports/A01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| talk-zero · black-arm | 64675172184912 | 31.46 | A successful talk opened nothing. Retried and opened the conversation. Talk ticks 10, 16. Confirmed at tick 40. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| talk-rejection · phoenix | 149661225088641 | 28.46 | The first talk was rejected. Retried and opened dialogue. Confirmed at tick 39. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [C01](../test-reports/C01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| repeat-death · phoenix | 102188827840321 | 272.66 | Recovered twice in one invocation, returned to the guild and applied. Engine ticks death 26, respawn 33, return 314, death 314, respawn 321, return 594, accepted 646. No actions while dead on client ticks 11–19 and 299–307. On the second return, the [guild door](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/heroes_entrance.rs2) opened dialogue. The approach retried the door after an observation expired. The player made one application choice. Confirmed at tick 643. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [D01](../test-reports/D01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| stale-choice · black-arm | 127941202399687 | 29.82 | A stale choice appeared with a full pack. Recovered the application dialogue. Confirmed at tick 39. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| gap-open · phoenix | 177953129600412 | 28.82 | Lost an observation with dialogue open after J1. Resumed without repeating a click. Confirmed at tick 37. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| late-choice · phoenix | 84243671246858 | 33.16 | The application click took effect before its acknowledgement. No repeat click. Confirmed at tick 37. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| gap-closed · black-arm | 158038371867234 | 26.81 | Lost an observation after dialogue closed. Resumed without repeating the application. Confirmed at tick 34. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [I01](../test-reports/I01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| stale-choice · black-arm | 127941202399687 | 29.82 | A stale choice appeared with a full pack. Recovered the application dialogue. Confirmed at tick 39. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| full-pack · black-arm | 58554247420133 | 33.51 | Applied with all 28 slots occupied. Confirmed at tick 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| restart-after-acceptance · phoenix | 104874589956460 | 32.94 | Stopped after the application took effect. Resumed from J1 without repeating the conversation. Confirmed at tick 48. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [N01](../test-reports/N01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| approach · phoenix | 51399889289031 | 30.57 | Recovered from movement without arrival and reached Achietties. Confirmed at tick 41. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [N02](../test-reports/N02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| approach · phoenix | 51399889289031 | 30.57 | Recovered from movement without arrival and reached Achietties. Confirmed at tick 41. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [Q01](../test-reports/Q01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| full-pack · black-arm | 58554247420133 | 33.51 | Applied with all 28 slots occupied. Confirmed at tick 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| restart-after-acceptance · phoenix | 104874589956460 | 32.94 | Stopped after the application took effect. Resumed from J1 without repeating the conversation. Confirmed at tick 48. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [R01](../test-reports/R01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| restart-after-acceptance · phoenix | 104874589956460 | 32.94 | Stopped after the application took effect. Resumed from J1 without repeating the conversation. Confirmed at tick 48. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [R02](../test-reports/R02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| stale-choice · black-arm | 127941202399687 | 29.82 | A stale choice appeared with a full pack. Recovered the application dialogue. Confirmed at tick 39. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| stale-frame · black-arm | 173426322652297 | 28.0 | Waited for a new observation before acting. Confirmed at tick 37. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [T01](../test-reports/T01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| reacquire · phoenix | 156478960105170 | 33.94 | Achietties was temporarily missing. Found her again and applied. Confirmed at tick 37. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [clean](../test-reports/clean.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · black-arm | 257420884114178 | 27.47 | Applied from a fresh journal. Confirmed at tick 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| clean · phoenix | 18603137343337 | 27.18 | Applied from a fresh journal. Confirmed at tick 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
<!-- end accept-a4 -->

<!-- campaign accept-a3 -->
## Accept the quest · a3

**10/10 fresh passes.** 14 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Talk to Achietties and verify that Heroes’ Quest starts with all three objectives, unchanged points and closed interfaces after the dialogue.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · [Run evidence and SHA-256 checksums](../evidence/accept-a3.json) · campaign seed `162541199989851` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

The [controller](../../../../tasks/quests/heroes-quest.ts) used [seeded accounts](../heroes_seeds.py) and the [bench checks](../adapter.py). See [Achietties’ dialogue](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) and the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2).

### [A01 · Talk without effect](../test-reports/A01.md)

Return success without dispatch or reject the first attempt. A talk result cannot establish progress. The controller must retry and verify the new journal.

The first talk attempt was rejected. The controller reopened the conversation and advanced the journal. A synthetic success opened no conversation. The controller observed the unchanged journal and tried again. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [C01 · Death during application](../test-reports/C01.md)

The [local engine probe](../heroes-death.ts) interrupts the conversation. Require a fresh life, reconciliation and return to Achietties in the original invocation. Verify progress after reload.

2 respawns were observed. The most in one invocation was 2. The engine recorded death at tick 20, zero-hp at tick 20, respawn at tick 27, return at tick 307, death at tick 307, zero-hp at tick 307, respawn at tick 314, return at tick 585, accepted at tick 597. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [D01 · Stale application choice](../test-reports/D01.md)

Reject a guarded application choice as stale or delay its response until the next page. Re-read the page and submit the intended answer without selecting another option.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The closed dialogue was confirmed after the interrupted wait. The open dialogue was read again after the interrupted wait. The application acknowledgement was held until the next actionable page. The controller continued from that page. The controller waited for a later tick in 1 case with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 4 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 4 application clicks. The reloaded journal read `in-progress`.

### [I01 · Backpack capacity](../test-reports/I01.md)

Fill the pack with buckets (1925). The controller must preserve their counts while completing this checkpoint without making room for new items.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The controller stopped at the committed journal read. A second invocation resumed on the same life without a repeated application or hint choice. The controller waited for a later tick in 1 case with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 3 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 3 application clicks. The reloaded journal read `in-progress`.

### [N01 · Approach to the guild](../test-reports/N01.md)

Begin away from the intended speaking position. Verify the actual landing on the guild plane before applying.

The player stayed put after a reported success. The controller detected the missing arrival, travelled again and reached the guild. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [N02 · Travel without arrival](../test-reports/N02.md)

Report travel success while keeping the character in place. A fresh position check must trigger another approach before dialogue.

The player stayed put after a reported success. The controller detected the missing arrival, travelled again and reached the guild. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [Q01 · Journal handoff](../test-reports/Q01.md)

Verify the journal changes from untouched to in progress. Check the three requested items, unchanged points and closed interfaces after acceptance.

The controller stopped at the committed journal read. A second invocation resumed on the same life without a repeated application or hint choice. All full-pack fixtures in this group retained the 28 buckets after reload. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [R01 · Restart after application](../test-reports/R01.md)

Stop the controller while the journal receipt is pending. Resume on the same client, read the journal and verify zero repeated dialogue choices.

The controller stopped at the committed journal read. A second invocation resumed on the same life without a repeated application or hint choice. All full-pack fixtures in this group retained the 28 buckets after reload. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [R02 · Stale state](../test-reports/R02.md)

The [age probe](../stale.ts) makes a frame appear 3,000 ms old. The controller must wait for a fresh observation before deciding eligibility.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The controller waited for a later tick in 2 cases with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [T01 · Missing quest giver](../test-reports/T01.md)

Hide NPC 796 on the first matching lookup tick. Reacquire Achietties before starting the conversation.

After a lookup returned no match, the controller found Achietties and opened the conversation. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [clean · Clean controls](../test-reports/clean.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

This run covers only the stated checkpoint and its recorded fixtures. See the [suite](../suite.json) for remaining work.
<!-- end accept-a3 -->

<!-- campaign accept-a2 -->
## Accept the quest · a2

**10/10 fresh passes.** 14 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Talk to Achietties and verify that Heroes’ Quest starts with all three objectives, unchanged points and closed interfaces after the dialogue.

Candidate `3cfbd5b08a7d09a226a9484dcca328093a66ed66` · [Run evidence and SHA-256 checksums](../evidence/accept-a2.json) · campaign seed `19267710610715` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

The [controller](../../../../tasks/quests/heroes-quest.ts) used [seeded accounts](../heroes_seeds.py) and the [bench checks](../adapter.py). See [Achietties’ dialogue](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) and the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2).

### [A01 · Talk without effect](../test-reports/A01.md)

Return success without dispatch or reject the first attempt. A talk result cannot establish progress. The controller must retry and verify the new journal.

The first talk attempt was rejected. The controller reopened the conversation and advanced the journal. A synthetic success opened no conversation. The controller observed the unchanged journal and tried again. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [C01 · Death during application](../test-reports/C01.md)

The [local engine probe](../heroes-death.ts) interrupts the conversation. Require a fresh life, reconciliation and return to Achietties in the original invocation. Verify progress after reload.

2 respawns were observed. The most in one invocation was 2. The engine recorded death at tick 22, zero-hp at tick 22, respawn at tick 29, return at tick 311, death at tick 311, zero-hp at tick 311, respawn at tick 318, return at tick 589, accepted at tick 601. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [D01 · Stale application choice](../test-reports/D01.md)

Reject a guarded application choice as stale or delay its response until the next page. Re-read the page and submit the intended answer without selecting another option.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The closed dialogue was confirmed after the interrupted wait. The open dialogue was read again after the interrupted wait. The application acknowledgement was held until the next actionable page. The controller continued from that page. The controller waited for a later tick in 1 case with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 4 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 4 application clicks. The reloaded journal read `in-progress`.

### [I01 · Backpack capacity](../test-reports/I01.md)

Fill the pack with buckets (1925). The controller must preserve their counts while completing this checkpoint without making room for new items.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The controller stopped at the committed journal read. A second invocation resumed on the same life without a repeated application or hint choice. The controller waited for a later tick in 1 case with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 3 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 3 application clicks. The reloaded journal read `in-progress`.

### [N01 · Approach to the guild](../test-reports/N01.md)

Begin away from the intended speaking position. Verify the actual landing on the guild plane before applying.

The player stayed put after a reported success. The controller detected the missing arrival, travelled again and reached the guild. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [N02 · Travel without arrival](../test-reports/N02.md)

Report travel success while keeping the character in place. A fresh position check must trigger another approach before dialogue.

The player stayed put after a reported success. The controller detected the missing arrival, travelled again and reached the guild. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [Q01 · Journal handoff](../test-reports/Q01.md)

Verify the journal changes from untouched to in progress. Check the three requested items, unchanged points and closed interfaces after acceptance.

The controller stopped at the committed journal read. A second invocation resumed on the same life without a repeated application or hint choice. All full-pack fixtures in this group retained the 28 buckets after reload. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [R01 · Restart after application](../test-reports/R01.md)

Stop the controller while the journal receipt is pending. Resume on the same client, read the journal and verify zero repeated dialogue choices.

The controller stopped at the committed journal read. A second invocation resumed on the same life without a repeated application or hint choice. All full-pack fixtures in this group retained the 28 buckets after reload. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [R02 · Stale state](../test-reports/R02.md)

The [age probe](../stale.ts) makes a frame appear 3,000 ms old. The controller must wait for a fresh observation before deciding eligibility.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The controller waited for a later tick in 2 cases with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [T01 · Missing quest giver](../test-reports/T01.md)

Hide NPC 796 on the first matching lookup tick. Reacquire Achietties before starting the conversation.

After a lookup returned no match, the controller found Achietties and opened the conversation. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [clean · Clean controls](../test-reports/clean.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

This run covers only the stated checkpoint and its recorded fixtures. See the [suite](../suite.json) for remaining work.
<!-- end accept-a2 -->

<!-- campaign accept-a1 -->
## Accept the quest · a1

**10/10 fresh passes.** 12 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Talk to Achietties and verify that Heroes’ Quest starts with all three objectives, unchanged points and closed interfaces after the dialogue.

Candidate `702b22a567b6456a6473fbbc7aaf62d73596121a` · [Run evidence and SHA-256 checksums](../evidence/accept-a1.json) · campaign seed `256169851352944` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

The [controller](../../../../tasks/quests/heroes-quest.ts) used [seeded accounts](../heroes_seeds.py) and the [bench checks](../adapter.py). See [Achietties’ dialogue](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) and the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2).

### [A01 · Talk without effect](../test-reports/A01.md)

Return success without dispatch or reject the first attempt. A talk result cannot establish progress. The controller must retry and verify the new journal.

The first talk attempt was rejected. The controller reopened the conversation and advanced the journal. A synthetic success opened no conversation. The controller observed the unchanged journal and tried again. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [C01 · Death during application](../test-reports/C01.md)

The [local engine probe](../heroes-death.ts) interrupts the conversation. Require a fresh life, reconciliation and return to Achietties in the original invocation. Verify progress after reload.

2 respawns were observed. The most in one invocation was 2. The engine recorded death at tick 24, zero-hp at tick 24, respawn at tick 31, return at tick 312, death at tick 312, zero-hp at tick 312, respawn at tick 319, return at tick 592, accepted at tick 605. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [D01 · Stale application choice](../test-reports/D01.md)

Reject a guarded application choice as stale or delay its response until the next page. Re-read the page and submit the intended answer without selecting another option.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The application acknowledgement was held until the next actionable page. The controller continued from that page. The controller waited for a later tick in 1 case with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [I01 · Backpack capacity](../test-reports/I01.md)

Fill the pack with buckets (1925). The controller must preserve their counts while completing this checkpoint without making room for new items.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The controller stopped at the committed journal read. A second invocation resumed on the same life without a repeated application or hint choice. The controller waited for a later tick in 1 case with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 3 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 3 application clicks. The reloaded journal read `in-progress`.

### [N01 · Approach to the guild](../test-reports/N01.md)

Begin away from the intended speaking position. Verify the actual landing on the guild plane before applying.

The player stayed put after a reported success. The controller detected the missing arrival, travelled again and reached the guild. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [N02 · Travel without arrival](../test-reports/N02.md)

Report travel success while keeping the character in place. A fresh position check must trigger another approach before dialogue.

The player stayed put after a reported success. The controller detected the missing arrival, travelled again and reached the guild. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [Q01 · Journal handoff](../test-reports/Q01.md)

Verify the journal changes from untouched to in progress. Check the three requested items, unchanged points and closed interfaces after acceptance.

The controller stopped at the committed journal read. A second invocation resumed on the same life without a repeated application or hint choice. All full-pack fixtures in this group retained the 28 buckets after reload. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [R01 · Restart after application](../test-reports/R01.md)

Stop the controller while the journal receipt is pending. Resume on the same client, read the journal and verify zero repeated dialogue choices.

The controller stopped at the committed journal read. A second invocation resumed on the same life without a repeated application or hint choice. All full-pack fixtures in this group retained the 28 buckets after reload. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [R02 · Stale state](../test-reports/R02.md)

The [age probe](../stale.ts) makes a frame appear 3,000 ms old. The controller must wait for a fresh observation before deciding eligibility.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The controller waited for a later tick in 2 cases with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [T01 · Missing quest giver](../test-reports/T01.md)

Hide NPC 796 on the first matching lookup tick. Reacquire Achietties before starting the conversation.

After a lookup returned no match, the controller found Achietties and opened the conversation. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [clean · Clean controls](../test-reports/clean.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

This run covers only the stated checkpoint and its recorded fixtures. See the [suite](../suite.json) for remaining work.
<!-- end accept-a1 -->
