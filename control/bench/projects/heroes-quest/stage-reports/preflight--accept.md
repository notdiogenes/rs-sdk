# Preflight → acceptance

<!-- campaign preflight--accept-pa11 -->
## Preflight through acceptance · PA11

**Fresh pair passed · 13/13.** Each applicant passed eligibility at J0 and completed the conversation in one controller invocation. Every new save passed its CRC check and reloaded at J1 with 55 points, the original inventory and closed interfaces. No refusals, failures or incomplete attempts.

[PA11 receipts](../evidence/preflight--accept-pa11.json) · [controller and engine `cea7495d`](https://github.com/notdiogenes/rs-sdk/commit/cea7495d8c9d946b9b40d667688979291b66f3cf) · campaign `18224187589136` · Bun 1.3.14 · 400 ms ticks.

Pair checksum `cd21641cfd0b6f74fea20e9f9f8777f09921675cd68984f85270f737dc6ea6d4`. Each account used 27 to 37 distinct SDK methods.

Both parent checksums match [P17](../evidence/preflight-p17.json) and [A11](../evidence/accept-a11.json). All 42 fixture seeds across the three campaigns were distinct. [PA10](../evidence/preflight--accept-pa10.json) retains its earlier results.

Start at J0 with 55 points. The [controller](https://github.com/notdiogenes/rs-sdk/blob/cea7495d8c9d946b9b40d667688979291b66f3cf/control/tasks/quests/heroes-quest.ts#L99-L162) must select both [Achietties dialogue choices](https://github.com/notdiogenes/rs-sdk/blob/cea7495d8c9d946b9b40d667688979291b66f3cf/server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) in order. The [verifier](https://github.com/notdiogenes/rs-sdk/blob/cea7495d8c9d946b9b40d667688979291b66f3cf/control/bench/projects/heroes-quest/adapter.py#L192-L312) checks the firebird feather, cooked lava eel, master thief’s armband and gang hint. The tick columns show the first eligibility decision and the confirmed journal read. Times include startup and reload.

### [clean](../test-reports/clean.md) — Both gangs

Start at the guild with an empty backpack. Apply to Achietties and read all three objectives, including the hint for the applicant’s own gang. [Application checks](https://github.com/notdiogenes/rs-sdk/blob/cea7495d8c9d946b9b40d667688979291b66f3cf/control/bench/projects/heroes-quest/adapter.py#L192-L312)

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Observed effect | Reload |
| --- | --- | ---: | --- | --- | --- |
| clean · Black Arm | [128104355081716](../evidence/preflight--accept-pa11.json#L80) | 25.713 | 8 → 34 | Spoke to Achietties at tick 8. Both choices and the gang hint matched. | J1, 55 QP, (2904,3509) |
| clean · Phoenix | [217301657370026](../evidence/preflight--accept-pa11.json#L1244) | 24.885 | 8 → 34 | Spoke to Achietties at tick 8. Both choices and the gang hint matched. | J1, 55 QP, (2904,3510) |

### [I01](../test-reports/I01.md) · [Q01](../test-reports/Q01.md) — A full backpack

Fill all 28 slots with buckets. Verify that the application advances the journal with every bucket in place and the four prerequisites still complete. [Application checks](https://github.com/notdiogenes/rs-sdk/blob/cea7495d8c9d946b9b40d667688979291b66f3cf/control/bench/projects/heroes-quest/adapter.py#L192-L312)

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Observed effect | Reload |
| --- | --- | ---: | --- | --- | --- |
| full-pack · Black Arm | [105103100535163](../evidence/preflight--accept-pa11.json#L1178) | 29.591 | 10 → 36 | The journal advanced with all four prerequisites complete. | J1, 55 QP, (2903,3511), 28 buckets |

### [T01](../test-reports/T01.md) — A missing target

Hide Achietties for the first lookup tick. The controller must find NPC 796 again before starting the application. [Injected interruption](https://github.com/notdiogenes/rs-sdk/blob/cea7495d8c9d946b9b40d667688979291b66f3cf/control/bench/projects/heroes-quest/accept-faults.ts)

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Observed effect | Reload |
| --- | --- | ---: | --- | --- | --- |
| reacquire · Phoenix | [77239010267375](../evidence/preflight--accept-pa11.json#L1537) | 27.821 | 10 → 38 | Achietties was hidden at tick 10. The controller found her and sent the talk action at 12. | J1, 55 QP, (2903,3510) |

### [A01](../test-reports/A01.md) — Talk without a dispatch

Suppress the first conversation request and return either success or rejection. Require a later talk action and both application choices before crediting the journal change. [Injected interruption](https://github.com/notdiogenes/rs-sdk/blob/cea7495d8c9d946b9b40d667688979291b66f3cf/control/bench/projects/heroes-quest/accept-faults.ts)

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Observed effect | Reload |
| --- | --- | ---: | --- | --- | --- |
| talk-zero · Black Arm | [138855483625920](../evidence/preflight--accept-pa11.json#L1107) | 26.568 | 8 → 38 | The first request returned success without a dispatch at 8. The controller sent a new request at 12. | J1, 55 QP, (2904,3510) |
| talk-rejection · Phoenix | [37180312892824](../evidence/preflight--accept-pa11.json#L9) | 28.435 | 11 → 41 | The first request returned rejection without a dispatch at 11. The controller sent a new request at 15. | J1, 55 QP, (2903,3511) |

### [N01](../test-reports/N01.md) · [N02](../test-reports/N02.md) — A blocked approach

Start ten tiles south at (2904,3500). Report a successful first walk without moving the character. The controller must observe the unchanged tile and complete the approach before talking. [Injected interruption](https://github.com/notdiogenes/rs-sdk/blob/cea7495d8c9d946b9b40d667688979291b66f3cf/control/bench/projects/heroes-quest/accept-faults.ts)

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Observed effect | Reload |
| --- | --- | ---: | --- | --- | --- |
| approach · Phoenix | [67931719468652](../evidence/preflight--accept-pa11.json#L1307) | 27.877 | 8 → 40 | The walk at tick 8 left the player at (2904,3500). The controller approached again and spoke to Achietties at 14. | J1, 55 QP, (2903,3510) |

### [D01](../test-reports/D01.md) — Interrupted dialogue

Reject a stale choice, delay acknowledgement of a real choice or interrupt observation after J1 with the dialogue open or closed. Require both choices in order without a duplicate. During an observation gap, require a fresh frame before any further action. [Injected interruption](https://github.com/notdiogenes/rs-sdk/blob/cea7495d8c9d946b9b40d667688979291b66f3cf/control/bench/projects/heroes-quest/accept-faults.ts)

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Observed effect | Reload |
| --- | --- | ---: | --- | --- | --- |
| late-choice · Phoenix | [276673947741464](../evidence/preflight--accept-pa11.json#L143) | 25.943 | 9 → 37 | The first choice advanced the page from tick 15 to 17. The controller continued without repeating it. | J1, 55 QP, (2904,3510) |
| gap-open · Phoenix | [109531598994554](../evidence/preflight--accept-pa11.json#L1033) | 25.853 | 9 → 35 | Observation failed at 25 with the dialogue open. A fresh frame arrived at 26. Observation resumed at 27 without a duplicate click. | J1, 55 QP, (2904,3510) |
| gap-closed · Black Arm | [105222428446257](../evidence/preflight--accept-pa11.json#L1389) | 25.825 | 8 → 34 | Observation failed at 28 with the dialogue closed. A fresh frame arrived at 29. Observation resumed at 30 without a duplicate click. | J1, 55 QP, (2903,3510) |
| stale-choice · Black Arm | [82666651142463](../evidence/preflight--accept-pa11.json#L1463) | 28.763 | 11 → 38 | Ignored the stale frame at 10 and spoke to Achietties at 11. Recovered from a stale application choice at 17. | J1, 55 QP, (2904,3510), 28 buckets |

`stale-choice` also covers [I01](../test-reports/I01.md) · [R02](../test-reports/R02.md).

### [R02](../test-reports/R02.md) — A stale entry frame

Make the first advancing frame appear three seconds old. Require a fresh eligibility decision before the first conversation. [Stale frame](https://github.com/notdiogenes/rs-sdk/blob/cea7495d8c9d946b9b40d667688979291b66f3cf/control/bench/projects/heroes-quest/stale.ts)

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Observed effect | Reload |
| --- | --- | ---: | --- | --- | --- |
| stale-frame · Black Arm | [235982984887553](../evidence/preflight--accept-pa11.json#L1608) | 27.629 | 11 → 37 | Ignored the stale frame at 10 and spoke to Achietties at 11. | J1, 55 QP, (2903,3511) |

### [C01](../test-reports/C01.md) — Two deaths during the application

Trigger two deaths while Achietties is speaking. The same controller must wait for a new life after each death, return from Lumbridge and complete the application without acting while dead. [Death trigger](https://github.com/notdiogenes/rs-sdk/blob/cea7495d8c9d946b9b40d667688979291b66f3cf/control/bench/projects/heroes-quest/heroes-death.ts)

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Observed effect | Reload |
| --- | --- | ---: | --- | --- | --- |
| repeat-death · Phoenix | [230279718734536](../evidence/preflight--accept-pa11.json#L212) | 253.231 | 9 → 599 | No dispatch while dead at client ticks 11–19 and 296–304. Death → respawn → return took place at engine ticks 23 → 30 → 308 and 308 → 315 → 587. The engine recorded J1 at 599. | J1, 55 QP, (2904,3511) |
<!-- end preflight--accept-pa11 -->

<!-- campaign preflight--accept-pa10 -->
## Preflight through acceptance · PA10

**Fresh pair passed · 13/13.** Each applicant passed eligibility at J0 and completed the conversation in one controller invocation. Every new save passed its CRC check and reloaded at J1 with 55 points, the original inventory and closed interfaces. No refusals, failures or incomplete attempts.

[PA10 receipts](../evidence/preflight--accept-pa10.json) · [controller and engine `dcf0a65d`](https://github.com/notdiogenes/rs-sdk/commit/dcf0a65d6321bfe019f678d99469b027dd5c7935) · campaign `93576369974381` · Bun 1.3.14 · 400 ms ticks.

Pair checksum `66d930b60c24e3971feb84bf857debeef948383aade701c0ccd895ab05c772cc`. Each account used 27 to 37 distinct SDK methods.

Both parent checksums match [P16](../evidence/preflight-p16.json) and [A10](../evidence/accept-a10.json). All 42 fixture seeds across the three campaigns were distinct. [PA9](../evidence/preflight--accept-pa9.json) retains its earlier results.

Start at J0 with 55 points. The [controller](https://github.com/notdiogenes/rs-sdk/blob/dcf0a65d6321bfe019f678d99469b027dd5c7935/control/tasks/quests/heroes-quest.ts#L99-L162) must select both [Achietties dialogue choices](https://github.com/notdiogenes/rs-sdk/blob/dcf0a65d6321bfe019f678d99469b027dd5c7935/server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) in order. The [verifier](https://github.com/notdiogenes/rs-sdk/blob/dcf0a65d6321bfe019f678d99469b027dd5c7935/control/bench/projects/heroes-quest/adapter.py#L192-L312) checks the firebird feather, cooked lava eel, master thief’s armband and gang hint. The tick columns show the first eligibility decision and the confirmed journal read. Times include startup and reload.

### [clean](../test-reports/clean.md) — Both gangs

Start at the guild with an empty backpack. Apply to Achietties and read all three objectives, including the hint for the applicant’s own gang. [Application checks](https://github.com/notdiogenes/rs-sdk/blob/dcf0a65d6321bfe019f678d99469b027dd5c7935/control/bench/projects/heroes-quest/adapter.py#L192-L312)

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Observed effect | Reload |
| --- | --- | ---: | --- | --- | --- |
| clean · Black Arm | [190878264593570](../evidence/preflight--accept-pa10.json#L832) | 29.625 | 10 → 36 | Spoke to Achietties at tick 10. Both choices and the gang hint matched. | J1, 55 QP, (2904,3510) |
| clean · Phoenix | [25433658375311](../evidence/preflight--accept-pa10.json#L1114) | 24.502 | 8 → 34 | Spoke to Achietties at tick 8. Both choices and the gang hint matched. | J1, 55 QP, (2903,3510) |

### [I01](../test-reports/I01.md) · [Q01](../test-reports/Q01.md) — A full backpack

Fill all 28 slots with buckets. Verify that the application advances the journal with every bucket in place and the four prerequisites still complete. [Application checks](https://github.com/notdiogenes/rs-sdk/blob/dcf0a65d6321bfe019f678d99469b027dd5c7935/control/bench/projects/heroes-quest/adapter.py#L192-L312)

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Observed effect | Reload |
| --- | --- | ---: | --- | --- | --- |
| full-pack · Black Arm | [45732535247624](../evidence/preflight--accept-pa10.json#L1395) | 27.039 | 9 → 35 | The journal advanced with all four prerequisites complete. | J1, 55 QP, (2904,3509), 28 buckets |

### [T01](../test-reports/T01.md) — A missing target

Hide Achietties for the first lookup tick. The controller must find NPC 796 again before starting the application. [Injected interruption](https://github.com/notdiogenes/rs-sdk/blob/dcf0a65d6321bfe019f678d99469b027dd5c7935/control/bench/projects/heroes-quest/accept-faults.ts)

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Observed effect | Reload |
| --- | --- | ---: | --- | --- | --- |
| reacquire · Phoenix | [9324972514031](../evidence/preflight--accept-pa10.json#L1043) | 26.981 | 9 → 37 | Achietties was hidden at tick 9. The controller found her and sent the talk action at 11. | J1, 55 QP, (2904,3510) |

### [A01](../test-reports/A01.md) — Talk without a dispatch

Suppress the first conversation request and return either success or rejection. Require a later talk action and both application choices before crediting the journal change. [Injected interruption](https://github.com/notdiogenes/rs-sdk/blob/dcf0a65d6321bfe019f678d99469b027dd5c7935/control/bench/projects/heroes-quest/accept-faults.ts)

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Observed effect | Reload |
| --- | --- | ---: | --- | --- | --- |
| talk-zero · Black Arm | [264649272393092](../evidence/preflight--accept-pa10.json#L1461) | 27.867 | 8 → 38 | The first request returned success without a dispatch at 8. The controller sent a new request at 12. | J1, 55 QP, (2903,3510) |
| talk-rejection · Phoenix | [94323409087583](../evidence/preflight--accept-pa10.json#L1324) | 27.558 | 9 → 39 | The first request returned rejection without a dispatch at 9. The controller sent a new request at 13. | J1, 55 QP, (2904,3509) |

### [N01](../test-reports/N01.md) · [N02](../test-reports/N02.md) — A blocked approach

Start ten tiles south at (2904,3500). Report a successful first walk without moving the character. The controller must observe the unchanged tile and complete the approach before talking. [Injected interruption](https://github.com/notdiogenes/rs-sdk/blob/dcf0a65d6321bfe019f678d99469b027dd5c7935/control/bench/projects/heroes-quest/accept-faults.ts)

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Observed effect | Reload |
| --- | --- | ---: | --- | --- | --- |
| approach · Phoenix | [92190282742629](../evidence/preflight--accept-pa10.json#L1242) | 26.831 | 8 → 40 | The walk at tick 8 left the player at (2904,3500). The controller approached again and spoke to Achietties at 14. | J1, 55 QP, (2904,3510) |

### [D01](../test-reports/D01.md) — Interrupted dialogue

Reject a stale choice, delay acknowledgement of a real choice or interrupt observation after J1 with the dialogue open or closed. Require both choices in order without a duplicate. During an observation gap, require a fresh frame before any further action. [Injected interruption](https://github.com/notdiogenes/rs-sdk/blob/dcf0a65d6321bfe019f678d99469b027dd5c7935/control/bench/projects/heroes-quest/accept-faults.ts)

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Observed effect | Reload |
| --- | --- | ---: | --- | --- | --- |
| late-choice · Phoenix | [98890691628362](../evidence/preflight--accept-pa10.json#L1606) | 27.381 | 8 → 36 | The first choice advanced the page from tick 14 to 16. The controller continued without repeating it. | J1, 55 QP, (2903,3510) |
| gap-open · Phoenix | [32229253763348](../evidence/preflight--accept-pa10.json#L969) | 27.750 | 10 → 36 | Observation failed at 26 with the dialogue open. A fresh frame arrived at 27. Observation resumed at 28 without a duplicate click. | J1, 55 QP, (2904,3510) |
| gap-closed · Black Arm | [243197419118727](../evidence/preflight--accept-pa10.json#L1532) | 27.065 | 9 → 35 | Observation failed at 29 with the dialogue closed. A fresh frame arrived at 30. Observation resumed at 31 without a duplicate click. | J1, 55 QP, (2904,3511) |
| stale-choice · Black Arm | [281214543037838](../evidence/preflight--accept-pa10.json#L895) | 29.490 | 16 → 43 | Ignored the stale frame at 15 and spoke to Achietties at 16. Recovered from a stale application choice at 22. | J1, 55 QP, (2904,3511), 28 buckets |

`stale-choice` also covers [I01](../test-reports/I01.md) · [R02](../test-reports/R02.md).

### [R02](../test-reports/R02.md) — A stale entry frame

Make the first advancing frame appear three seconds old. Require a fresh eligibility decision before the first conversation. [Stale frame](https://github.com/notdiogenes/rs-sdk/blob/dcf0a65d6321bfe019f678d99469b027dd5c7935/control/bench/projects/heroes-quest/stale.ts)

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Observed effect | Reload |
| --- | --- | ---: | --- | --- | --- |
| stale-frame · Black Arm | [75029718752242](../evidence/preflight--accept-pa10.json#L1177) | 26.245 | 10 → 36 | Ignored the stale frame at 9 and spoke to Achietties at 10. | J1, 55 QP, (2903,3511) |

### [C01](../test-reports/C01.md) — Two deaths during the application

Trigger two deaths while Achietties is speaking. The same controller must wait for a new life after each death, return from Lumbridge and complete the application without acting while dead. [Death trigger](https://github.com/notdiogenes/rs-sdk/blob/dcf0a65d6321bfe019f678d99469b027dd5c7935/control/bench/projects/heroes-quest/heroes-death.ts)

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Observed effect | Reload |
| --- | --- | ---: | --- | --- | --- |
| repeat-death · Phoenix | [199919692022834](../evidence/preflight--accept-pa10.json#L9) | 254.702 | 9 → 599 | No dispatch while dead at client ticks 11–19 and 298–306. Death → respawn → return took place at engine ticks 24 → 31 → 311 and 311 → 318 → 588. The engine recorded J1 at 600. | J1, 55 QP, (2904,3510) |
<!-- end preflight--accept-pa10 -->

<!-- campaign preflight--accept-pa9 -->
## Preflight through acceptance · pa9

**Fresh pair passed.** 13 verified, 0 expected refusals, 0 failed, 0 incomplete.

[PA9 receipts](../evidence/preflight--accept-pa9.json) · [controller and bench `c211d1f`](https://github.com/notdiogenes/rs-sdk/commit/c211d1f0979ad9785db799b2525c1710f37c790e) · campaign `48894799489845` · Bun 1.3.14 · 400 ms ticks.

Pair checksum `58795e2babdb0391bda3cbc8ddfc56703b4478b677c33cfa7ff5756d6202cf8a`. Both parent checksums match [preflight-p14](../evidence/preflight-p14.json) and [accept-a9](../evidence/accept-a9.json).

**Why repeat the pair?** The [scope comparison](../accept-scope-impact.json) flagged the change to acceptance while preflight stayed unchanged. This run checks the handoff in a single [controller](../../../../tasks/quests/heroes-quest.ts) invocation per account. The [prior result](../evidence/preflight--accept-pa8.json) remains historical.

The first tick records eligibility at J0 and 55 points before any action. The second records the journal check after applying to [Achietties](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2). The [bench](../adapter.py) checks both choices in order, the gang and all three objectives. Each verified account reloaded at J1 with 55 points, unchanged inventory and closed interfaces.

The tables show each account once. Shared cases also appear under each applicable test. [Fault injection](../accept-faults.ts) · [Stale frame](../stale.ts) · [Repeated death](../heroes-death.ts)

### [clean](../test-reports/clean.md) — Both gangs

Start both gangs at 55 points. Eligibility must precede the first action, and the journal must name the correct gang after the application.

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Recovery and saved state |
| --- | --- | ---: | --- | --- |
| clean · phoenix | 183375629427332 | 25.471 | 8 → 34 | The journal named the Phoenix Gang and listed all three objectives. Reloaded at (2904,3510) with J1 and 55 points. |
| clean · black-arm | 274977689708849 | 24.726 | 9 → 35 | The journal named the Black Arm Gang and listed all three objectives. Reloaded at (2904,3510) with J1 and 55 points. |

### [I01](../test-reports/I01.md) — Full backpack

Start with all 28 inventory slots occupied by buckets. Check that the application and reload leave every bucket in place.

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Recovery and saved state |
| --- | --- | ---: | --- | --- |
| full-pack · black-arm | 37605737106967 | 24.589 | 8 → 34 | Kept all 28 buckets and completed both dialogue choices. Reloaded at (2904,3510) with J1 and 55 points. |

full-pack · black-arm also covers [Q01](../test-reports/Q01.md).

### [T01](../test-reports/T01.md) — Missing contact

Hide Achietties for one observation after eligibility. Wait for her to reappear before starting the conversation.

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Recovery and saved state |
| --- | --- | ---: | --- | --- |
| reacquire · phoenix | 64778478379571 | 26.907 | 9 → 37 | Achietties was hidden at tick 9. The controller spoke to her at tick 11. Reloaded at (2904,3510) with J1 and 55 points. |

### [A01](../test-reports/A01.md) — Talk attempts

Suppress the first talk request and return either a false success or a rejection. Retry only after verifying the dialogue did not open.

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Recovery and saved state |
| --- | --- | ---: | --- | --- |
| talk-zero · black-arm | 70127184734684 | 28.414 | 10 → 40 | The first talk request at tick 10 reported success without opening dialogue. The controller dispatched a new talk request at tick 14. Reloaded at (2903,3511) with J1 and 55 points. |
| talk-rejection · phoenix | 183141474510591 | 28.886 | 10 → 41 | The first talk request at tick 10 was rejected. The controller dispatched a new talk request at tick 14. Reloaded at (2902,3511) with J1 and 55 points. |

### [D01](../test-reports/D01.md) — Interrupted dialogue

Reject a stale page, delay an acknowledgement or interrupt observation after the journal advances. Check the order of the two application choices and read the three objectives once.

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Recovery and saved state |
| --- | --- | ---: | --- | --- |
| late-choice · phoenix | 83944935349605 | 25.006 | 8 → 36 | The dialogue advanced between ticks 14 and 16. The controller did not repeat the choice. Reloaded at (2903,3510) with J1 and 55 points. |
| gap-open · phoenix | 257354479233165 | 24.342 | 8 → 34 | After J1, the observation failed at tick 24 with dialogue open. Resumed at tick 26 without repeating a click. Reloaded at (2904,3510) with J1 and 55 points. |
| gap-closed · black-arm | 46170546656979 | 24.896 | 8 → 34 | After J1, the observation failed at tick 28 with dialogue closed. Resumed at tick 30 without repeating a click. Reloaded at (2903,3510) with J1 and 55 points. |
| stale-choice · black-arm | 247572755893590 | 27.175 | 10 → 37 | Ignored the stale frame at tick 9. Recovered from a stale choice at tick 16 with 28 buckets intact. Reloaded at (2903,3510) with J1 and 55 points. |

stale-choice · black-arm also covers [I01](../test-reports/I01.md) and [R02](../test-reports/R02.md).

### [N01](../test-reports/N01.md) — Approach from the south

Start ten tiles south of the guild and suppress the first travel request. Use the player’s tile to decide whether to keep walking.

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Recovery and saved state |
| --- | --- | ---: | --- | --- |
| approach · phoenix | 263179099341438 | 27.394 | 7 → 39 | The first walk at tick 7 left the player at (2904,3500). After moving again, the controller spoke to Achietties at tick 13. Reloaded at (2903,3510) with J1 and 55 points. |

approach · phoenix also covers [N02](../test-reports/N02.md).

### [R02](../test-reports/R02.md) — Stale entry

Return a stale frame at the first advancing tick. Wait for a fresh eligibility decision before sending a gameplay action.

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Recovery and saved state |
| --- | --- | ---: | --- | --- |
| stale-frame · black-arm | 97325119376678 | 26.607 | 9 → 35 | Ignored a 3,000 ms frame at tick 8. No action preceded the fresh decision. Reloaded at (2903,3510) with J1 and 55 points. |

### [C01](../test-reports/C01.md) — Two deaths during dialogue

Trigger two deaths while Achietties is speaking. The original controller must recover after each death, return from Lumbridge and finish the application without acting while dead.

| Case and gang | Fixture seed | Seconds | Eligible → accepted ticks | Recovery and saved state |
| --- | --- | ---: | --- | --- |
| repeat-death · phoenix | 112431940158390 | 252.424 | 8 → 597 | No actions while dead at client ticks 10–18 and 295–303. Engine ticks for death → respawn → return were 21 → 28 → 306 and 306 → 313 → 584. The journal advanced at engine tick 596. Reloaded at (2904,3510) with J1 and 55 points. |
<!-- end preflight--accept-pa9 -->

<!-- campaign preflight--accept-pa8 -->
## Preflight through acceptance · pa8

**Fresh gate passed.** 13 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight--accept-pa8.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `199097133885749` · Bun 1.3.14 · 400 ms ticks.

Start at J0 with 55 points. The [controller](../../../../tasks/quests/heroes-quest.ts) must apply to [Achietties](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) once. The [bench](../adapter.py) checks the dialogue choices, gang and objectives in the journal, closed interfaces, unchanged points and J1 on reload. In a pair, the first tick shows eligibility and the second shows acceptance in the same invocation.

### [A01](../test-reports/A01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| talk-zero · black-arm | 46729787775498 | 28.64 | A successful talk opened nothing. Retried and opened the conversation. Talk ticks 10, 16. Confirmed at tick 10 → 40. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| talk-rejection · phoenix | 4704050897976 | 27.07 | The first talk was rejected. Retried and opened dialogue. Confirmed at tick 9 → 39. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [C01](../test-reports/C01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| repeat-death · phoenix | 159096540573723 | 251.83 | Recovered twice in one invocation, returned to the guild and applied. Engine ticks death 19, respawn 26, return 307, death 307, respawn 314, return 584, accepted 596. No actions while dead on client ticks 9–17 and 297–305. Confirmed at tick 7 → 598. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [D01](../test-reports/D01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| gap-open · phoenix | 56952575351296 | 25.69 | Lost an observation with dialogue open after J1. Resumed without repeating a click. Confirmed at tick 8 → 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| gap-closed · black-arm | 210048522266801 | 24.37 | Lost an observation after dialogue closed. Resumed without repeating the application. Confirmed at tick 9 → 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| stale-choice · black-arm | 281460228350034 | 25.73 | A stale choice appeared with a full pack. Recovered the application dialogue. Confirmed at tick 9 → 36. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| late-choice · phoenix | 228710555287955 | 28.82 | The application click took effect before its acknowledgement. No repeat click. Confirmed at tick 9 → 37. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [I01](../test-reports/I01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| full-pack · black-arm | 30876889001229 | 24.93 | Applied with all 28 slots occupied. Confirmed at tick 9 → 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| stale-choice · black-arm | 281460228350034 | 25.73 | A stale choice appeared with a full pack. Recovered the application dialogue. Confirmed at tick 9 → 36. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [N01](../test-reports/N01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| approach · phoenix | 43620694034698 | 28.66 | Recovered from movement without arrival and reached Achietties. Confirmed at tick 9 → 41. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [N02](../test-reports/N02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| approach · phoenix | 43620694034698 | 28.66 | Recovered from movement without arrival and reached Achietties. Confirmed at tick 9 → 41. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [Q01](../test-reports/Q01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| full-pack · black-arm | 30876889001229 | 24.93 | Applied with all 28 slots occupied. Confirmed at tick 9 → 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [R02](../test-reports/R02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| stale-frame · black-arm | 255258673439652 | 24.96 | Waited for a new observation before acting. Confirmed at tick 9 → 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| stale-choice · black-arm | 281460228350034 | 25.73 | A stale choice appeared with a full pack. Recovered the application dialogue. Confirmed at tick 9 → 36. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [T01](../test-reports/T01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| reacquire · phoenix | 223907340265209 | 27.39 | Achietties was temporarily missing. Found her again and applied. Confirmed at tick 10 → 38. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [clean](../test-reports/clean.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · black-arm | 4490895064561 | 26.02 | Applied from a fresh journal. Confirmed at tick 9 → 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| clean · phoenix | 9525195331623 | 24.87 | Applied from a fresh journal. Confirmed at tick 9 → 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
<!-- end preflight--accept-pa8 -->

<!-- campaign preflight--accept-rp8277472082445944 -->
## Preflight through acceptance · rp8277472082445944

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight--accept-rp8277472082445944.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `155616524585165` · Bun 1.3.14 · 400 ms ticks.

Start at J0 with 55 points. The [controller](../../../../tasks/quests/heroes-quest.ts) must apply to [Achietties](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) once. The [bench](../adapter.py) checks the dialogue choices, gang and objectives in the journal, closed interfaces, unchanged points and J1 on reload. In a pair, the first tick shows eligibility and the second shows acceptance in the same invocation.

### [clean](../test-reports/clean.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · black-arm | 277472082445944 | 25.25 | Applied from a fresh journal. Confirmed at tick 8 → 34. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
<!-- end preflight--accept-rp8277472082445944 -->

<!-- campaign preflight--accept-rp852887566430338 -->
## Preflight through acceptance · rp852887566430338

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight--accept-rp852887566430338.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `155616524585165` · Bun 1.3.14 · 400 ms ticks.

Start at J0 with 55 points. The [controller](../../../../tasks/quests/heroes-quest.ts) must apply to [Achietties](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) once. The [bench](../adapter.py) checks the dialogue choices, gang and objectives in the journal, closed interfaces, unchanged points and J1 on reload. In a pair, the first tick shows eligibility and the second shows acceptance in the same invocation.

### [A01](../test-reports/A01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| talk-zero · black-arm | 52887566430338 | 29.56 | A successful talk opened nothing. Retried and opened the conversation. Talk ticks 9, 15. Confirmed at tick 9 → 39. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
<!-- end preflight--accept-rp852887566430338 -->

<!-- campaign preflight--accept-pa7 -->
## Preflight through acceptance · pa7

**Fresh gate passed.** 13 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight--accept-pa7.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `40322611248505` · Bun 1.3.14 · 400 ms ticks.

Start at J0 with 55 points. The [controller](../../../../tasks/quests/heroes-quest.ts) must apply to [Achietties](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) once. The [bench](../adapter.py) checks the dialogue choices, gang and objectives in the journal, closed interfaces, unchanged points and J1 on reload. In a pair, the first tick shows eligibility and the second shows acceptance in the same invocation.

### [A01](../test-reports/A01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| talk-zero · black-arm | 80920256475758 | 27.61 | A successful talk opened nothing. Retried and opened the conversation. Talk ticks 9, 15. Confirmed at tick 9 → 39. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| talk-rejection · phoenix | 116832373561773 | 26.31 | The first talk was rejected. Retried and opened dialogue. Confirmed at tick 8 → 38. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [C01](../test-reports/C01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| repeat-death · phoenix | 83226958509318 | 253.05 | Recovered twice in one invocation, returned to the guild and applied. Engine ticks death 23, respawn 30, return 310, death 310, respawn 317, return 588, accepted 600. No actions while dead on client ticks 11–19 and 298–306. Confirmed at tick 9 → 600. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [D01](../test-reports/D01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| gap-open · phoenix | 163225650321110 | 26.15 | Lost an observation with dialogue open after J1. Resumed without repeating a click. Confirmed at tick 9 → 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| gap-closed · black-arm | 141744320508300 | 25.02 | Lost an observation after dialogue closed. Resumed without repeating the application. Confirmed at tick 8 → 34. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| late-choice · phoenix | 252347920878427 | 25.53 | The application click took effect before its acknowledgement. No repeat click. Confirmed at tick 8 → 36. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| stale-choice · black-arm | 35257231360764 | 25.51 | A stale choice appeared with a full pack. Recovered the application dialogue. Confirmed at tick 10 → 37. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [I01](../test-reports/I01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| full-pack · black-arm | 270299517088498 | 25.61 | Applied with all 28 slots occupied. Confirmed at tick 9 → 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| stale-choice · black-arm | 35257231360764 | 25.51 | A stale choice appeared with a full pack. Recovered the application dialogue. Confirmed at tick 10 → 37. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [N01](../test-reports/N01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| approach · phoenix | 106567303017499 | 28.74 | Recovered from movement without arrival and reached Achietties. Confirmed at tick 8 → 40. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [N02](../test-reports/N02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| approach · phoenix | 106567303017499 | 28.74 | Recovered from movement without arrival and reached Achietties. Confirmed at tick 8 → 40. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [Q01](../test-reports/Q01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| full-pack · black-arm | 270299517088498 | 25.61 | Applied with all 28 slots occupied. Confirmed at tick 9 → 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [R02](../test-reports/R02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| stale-frame · black-arm | 163454762481884 | 27.43 | Waited for a new observation before acting. Confirmed at tick 11 → 37. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| stale-choice · black-arm | 35257231360764 | 25.51 | A stale choice appeared with a full pack. Recovered the application dialogue. Confirmed at tick 10 → 37. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [T01](../test-reports/T01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| reacquire · phoenix | 21084309278365 | 27.4 | Achietties was temporarily missing. Found her again and applied. Confirmed at tick 10 → 38. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [clean](../test-reports/clean.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · phoenix | 262163137643119 | 27.05 | Applied from a fresh journal. Confirmed at tick 10 → 36. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| clean · black-arm | 253136808162536 | 26.31 | Applied from a fresh journal. Confirmed at tick 8 → 34. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
<!-- end preflight--accept-pa7 -->

<!-- campaign preflight--accept-r7277472082445944 -->
## Preflight through acceptance · r7277472082445944

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight--accept-r7277472082445944.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `155616524585165` · Bun 1.3.14 · 400 ms ticks.

Start at J0 with 55 points. The [controller](../../../../tasks/quests/heroes-quest.ts) must apply to [Achietties](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) once. The [bench](../adapter.py) checks the dialogue choices, gang and objectives in the journal, closed interfaces, unchanged points and J1 on reload. In a pair, the first tick shows eligibility and the second shows acceptance in the same invocation.

### [clean](../test-reports/clean.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · black-arm | 277472082445944 | 25.99 | Applied from a fresh journal. Confirmed at tick 9 → 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
<!-- end preflight--accept-r7277472082445944 -->

<!-- campaign preflight--accept-r752887566430338 -->
## Preflight through acceptance · r752887566430338

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight--accept-r752887566430338.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `155616524585165` · Bun 1.3.14 · 400 ms ticks.

Start at J0 with 55 points. The [controller](../../../../tasks/quests/heroes-quest.ts) must apply to [Achietties](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) once. The [bench](../adapter.py) checks the dialogue choices, gang and objectives in the journal, closed interfaces, unchanged points and J1 on reload. In a pair, the first tick shows eligibility and the second shows acceptance in the same invocation.

### [A01](../test-reports/A01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| talk-zero · black-arm | 52887566430338 | 28.65 | A successful talk opened nothing. Retried and opened the conversation. Talk ticks 7, 13. Confirmed at tick 7 → 38. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
<!-- end preflight--accept-r752887566430338 -->

<!-- campaign preflight--accept-pa4 -->
## Preflight through acceptance · pa4

**Fresh gate passed.** 13 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight--accept-pa4.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `194877394333019` · Bun 1.3.14 · 400 ms ticks.

Start at J0 with 55 points. The [controller](../../../../tasks/quests/heroes-quest.ts) must apply to [Achietties](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) once. The [bench](../adapter.py) checks the dialogue choices, gang and objectives in the journal, closed interfaces, unchanged points and J1 on reload. In a pair, the first tick shows eligibility and the second shows acceptance in the same invocation.

### [A01](../test-reports/A01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| talk-zero · black-arm | 56470206541959 | 26.13 | A successful talk opened nothing. Retried and opened the conversation. Talk ticks 8, 14. Confirmed at tick 8 → 38. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| talk-rejection · phoenix | 157626710980354 | 31.84 | The first talk was rejected. Retried and opened dialogue. Confirmed at tick 13 → 44. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [C01](../test-reports/C01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| repeat-death · phoenix | 102435615862029 | 258.69 | Recovered twice in one invocation, returned to the guild and applied. Engine ticks death 21, respawn 28, return 309, death 309, respawn 316, return 588, accepted 600. No actions while dead on client ticks 11–19 and 299–307. Confirmed at tick 9 → 602. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [D01](../test-reports/D01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| stale-choice · black-arm | 279458271168244 | 31.35 | A stale choice appeared with a full pack. Recovered the application dialogue. Confirmed at tick 10 → 37. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| gap-open · phoenix | 195031039731538 | 30.97 | Lost an observation with dialogue open after J1. Resumed without repeating a click. Confirmed at tick 10 → 36. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| gap-closed · black-arm | 83452414800980 | 26.56 | Lost an observation after dialogue closed. Resumed without repeating the application. Confirmed at tick 10 → 36. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| late-choice · phoenix | 87642749836691 | 31.24 | The application click took effect before its acknowledgement. No repeat click. Confirmed at tick 16 → 44. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [I01](../test-reports/I01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| stale-choice · black-arm | 279458271168244 | 31.35 | A stale choice appeared with a full pack. Recovered the application dialogue. Confirmed at tick 10 → 37. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| full-pack · black-arm | 280608955115442 | 27.18 | Applied with all 28 slots occupied. Confirmed at tick 9 → 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [N01](../test-reports/N01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| approach · phoenix | 159260221415152 | 27.78 | Recovered from movement without arrival and reached Achietties. Confirmed at tick 8 → 40. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [N02](../test-reports/N02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| approach · phoenix | 159260221415152 | 27.78 | Recovered from movement without arrival and reached Achietties. Confirmed at tick 8 → 40. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [Q01](../test-reports/Q01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| full-pack · black-arm | 280608955115442 | 27.18 | Applied with all 28 slots occupied. Confirmed at tick 9 → 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [R02](../test-reports/R02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| stale-choice · black-arm | 279458271168244 | 31.35 | A stale choice appeared with a full pack. Recovered the application dialogue. Confirmed at tick 10 → 37. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| stale-frame · black-arm | 266977680950549 | 27.96 | Waited for a new observation before acting. Confirmed at tick 9 → 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [T01](../test-reports/T01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| reacquire · phoenix | 228427128860018 | 26.75 | Achietties was temporarily missing. Found her again and applied. Confirmed at tick 8 → 36. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |

### [clean](../test-reports/clean.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · black-arm | 266928335465300 | 27.34 | Applied from a fresh journal. Confirmed at tick 9 → 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
| clean · phoenix | 212092773003023 | 26.87 | Applied from a fresh journal. Confirmed at tick 8 → 34. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
<!-- end preflight--accept-pa4 -->

<!-- campaign preflight--accept-rp277472082445944 -->
## Preflight through acceptance · rp277472082445944

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight--accept-rp277472082445944.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `155616524585165` · Bun 1.3.14 · 400 ms ticks.

Start at J0 with 55 points. The [controller](../../../../tasks/quests/heroes-quest.ts) must apply to [Achietties](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) once. The [bench](../adapter.py) checks the dialogue choices, gang and objectives in the journal, closed interfaces, unchanged points and J1 on reload. In a pair, the first tick shows eligibility and the second shows acceptance in the same invocation.

### [clean](../test-reports/clean.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · black-arm | 277472082445944 | 24.46 | Applied from a fresh journal. Confirmed at tick 9 → 35. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
<!-- end preflight--accept-rp277472082445944 -->

<!-- campaign preflight--accept-rp52887566430338 -->
## Preflight through acceptance · rp52887566430338

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight--accept-rp52887566430338.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `155616524585165` · Bun 1.3.14 · 400 ms ticks.

Start at J0 with 55 points. The [controller](../../../../tasks/quests/heroes-quest.ts) must apply to [Achietties](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) once. The [bench](../adapter.py) checks the dialogue choices, gang and objectives in the journal, closed interfaces, unchanged points and J1 on reload. In a pair, the first tick shows eligibility and the second shows acceptance in the same invocation.

### [A01](../test-reports/A01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| talk-zero · black-arm | 52887566430338 | 28.51 | A successful talk opened nothing. Retried and opened the conversation. Talk ticks 10, 16. Confirmed at tick 10 → 40. Read all three objectives, closed the UI and reloaded at J1 with 55 points. |
<!-- end preflight--accept-rp52887566430338 -->

<!-- campaign preflight--accept-pa3 -->
## Preflight → acceptance · pa3

**10/10 fresh passes.** 13 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Observe eligibility and then accept the quest in one controller invocation. Verify the journal and points after reload.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · [Run evidence and SHA-256 checksums](../evidence/preflight--accept-pa3.json) · campaign seed `41384389290112` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

The [controller](../../../../tasks/quests/heroes-quest.ts) used [seeded accounts](../heroes_seeds.py) and the [bench checks](../adapter.py). See [Achietties’ dialogue](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) and the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2).

### [A01 · Talk without effect](../test-reports/A01.md)

Return success without dispatch or reject the first attempt. A talk result cannot establish progress. The controller must retry and verify the new journal.

The first talk attempt was rejected. The controller reopened the conversation and advanced the journal. A synthetic success opened no conversation. The controller observed the unchanged journal and tried again. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [C01 · Death during application](../test-reports/C01.md)

The [local engine probe](../heroes-death.ts) interrupts the conversation. Require a fresh life, reconciliation and return to Achietties in the original invocation. Verify progress after reload.

2 respawns were observed. The most in one invocation was 2. The engine recorded death at tick 23, zero-hp at tick 23, respawn at tick 30, return at tick 308, death at tick 308, zero-hp at tick 308, respawn at tick 315, return at tick 586, accepted at tick 598. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [D01 · Stale application choice](../test-reports/D01.md)

Reject a guarded application choice as stale or delay its response until the next page. Re-read the page and submit the intended answer without selecting another option.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The closed dialogue was confirmed after the interrupted wait. The open dialogue was read again after the interrupted wait. The application acknowledgement was held until the next actionable page. The controller continued from that page. The controller waited for a later tick in 1 case with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 4 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 4 application clicks. The reloaded journal read `in-progress`.

### [I01 · Backpack capacity](../test-reports/I01.md)

Fill the pack with buckets (1925). The controller must preserve their counts while completing this checkpoint without making room for new items.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The controller waited for a later tick in 1 case with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [N01 · Approach to the guild](../test-reports/N01.md)

Begin away from the intended speaking position. Verify the actual landing on the guild plane before applying.

The player stayed put after a reported success. The controller detected the missing arrival, travelled again and reached the guild. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [N02 · Travel without arrival](../test-reports/N02.md)

Report travel success while keeping the character in place. A fresh position check must trigger another approach before dialogue.

The player stayed put after a reported success. The controller detected the missing arrival, travelled again and reached the guild. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [Q01 · Journal handoff](../test-reports/Q01.md)

Verify the journal changes from untouched to in progress. Check the three requested items, unchanged points and closed interfaces after acceptance.

All full-pack fixtures in this group retained the 28 buckets after reload. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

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
<!-- end preflight--accept-pa3 -->

<!-- campaign preflight--accept-r3clean -->
## Preflight → acceptance · r3clean

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Observe eligibility and then accept the quest in one controller invocation. Verify the journal and points after reload.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · [Run evidence and SHA-256 checksums](../evidence/preflight--accept-r3clean.json) · campaign seed `155616524585165` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

The [controller](../../../../tasks/quests/heroes-quest.ts) used [seeded accounts](../heroes_seeds.py) and the [bench checks](../adapter.py). See [Achietties’ dialogue](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) and the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2).

### [clean · Clean controls](../test-reports/clean.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

This run covers only the stated checkpoint and its recorded fixtures. See the [suite](../suite.json) for remaining work.
<!-- end preflight--accept-r3clean -->

<!-- campaign preflight--accept-r3talk -->
## Preflight → acceptance · r3talk

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Observe eligibility and then accept the quest in one controller invocation. Verify the journal and points after reload.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · [Run evidence and SHA-256 checksums](../evidence/preflight--accept-r3talk.json) · campaign seed `155616524585165` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

The [controller](../../../../tasks/quests/heroes-quest.ts) used [seeded accounts](../heroes_seeds.py) and the [bench checks](../adapter.py). See [Achietties’ dialogue](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) and the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2).

### [A01 · Talk without effect](../test-reports/A01.md)

Return success without dispatch or reject the first attempt. A talk result cannot establish progress. The controller must retry and verify the new journal.

A synthetic success opened no conversation. The controller observed the unchanged journal and tried again. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

This run covers only the stated checkpoint and its recorded fixtures. See the [suite](../suite.json) for remaining work.
<!-- end preflight--accept-r3talk -->

<!-- campaign preflight--accept-pa2 -->
## Preflight → acceptance · pa2

**10/10 fresh passes.** 13 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Observe eligibility and then accept the quest in one controller invocation. Verify the journal and points after reload.

Candidate `3cfbd5b08a7d09a226a9484dcca328093a66ed66` · [Run evidence and SHA-256 checksums](../evidence/preflight--accept-pa2.json) · campaign seed `191852362211680` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

The [controller](../../../../tasks/quests/heroes-quest.ts) used [seeded accounts](../heroes_seeds.py) and the [bench checks](../adapter.py). See [Achietties’ dialogue](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) and the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2).

### [A01 · Talk without effect](../test-reports/A01.md)

Return success without dispatch or reject the first attempt. A talk result cannot establish progress. The controller must retry and verify the new journal.

The first talk attempt was rejected. The controller reopened the conversation and advanced the journal. A synthetic success opened no conversation. The controller observed the unchanged journal and tried again. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [C01 · Death during application](../test-reports/C01.md)

The [local engine probe](../heroes-death.ts) interrupts the conversation. Require a fresh life, reconciliation and return to Achietties in the original invocation. Verify progress after reload.

2 respawns were observed. The most in one invocation was 2. The engine recorded death at tick 21, zero-hp at tick 21, respawn at tick 28, return at tick 307, death at tick 307, zero-hp at tick 307, respawn at tick 314, return at tick 585, accepted at tick 597. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [D01 · Stale application choice](../test-reports/D01.md)

Reject a guarded application choice as stale or delay its response until the next page. Re-read the page and submit the intended answer without selecting another option.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The closed dialogue was confirmed after the interrupted wait. The open dialogue was read again after the interrupted wait. The application acknowledgement was held until the next actionable page. The controller continued from that page. The controller waited for a later tick in 1 case with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 4 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 4 application clicks. The reloaded journal read `in-progress`.

### [I01 · Backpack capacity](../test-reports/I01.md)

Fill the pack with buckets (1925). The controller must preserve their counts while completing this checkpoint without making room for new items.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The controller waited for a later tick in 1 case with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [N01 · Approach to the guild](../test-reports/N01.md)

Begin away from the intended speaking position. Verify the actual landing on the guild plane before applying.

The player stayed put after a reported success. The controller detected the missing arrival, travelled again and reached the guild. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [N02 · Travel without arrival](../test-reports/N02.md)

Report travel success while keeping the character in place. A fresh position check must trigger another approach before dialogue.

The player stayed put after a reported success. The controller detected the missing arrival, travelled again and reached the guild. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [Q01 · Journal handoff](../test-reports/Q01.md)

Verify the journal changes from untouched to in progress. Check the three requested items, unchanged points and closed interfaces after acceptance.

All full-pack fixtures in this group retained the 28 buckets after reload. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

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
<!-- end preflight--accept-pa2 -->

<!-- campaign preflight--accept-retry-clean -->
## Preflight → acceptance · retry-clean

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Observe eligibility and then accept the quest in one controller invocation. Verify the journal and points after reload.

Candidate `3cfbd5b08a7d09a226a9484dcca328093a66ed66` · [Run evidence and SHA-256 checksums](../evidence/preflight--accept-retry-clean.json) · campaign seed `155616524585165` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

The [controller](../../../../tasks/quests/heroes-quest.ts) used [seeded accounts](../heroes_seeds.py) and the [bench checks](../adapter.py). See [Achietties’ dialogue](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) and the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2).

### [clean · Clean controls](../test-reports/clean.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

This run covers only the stated checkpoint and its recorded fixtures. See the [suite](../suite.json) for remaining work.
<!-- end preflight--accept-retry-clean -->

<!-- campaign preflight--accept-retry-zero -->
## Preflight → acceptance · retry-zero

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Observe eligibility and then accept the quest in one controller invocation. Verify the journal and points after reload.

Candidate `3cfbd5b08a7d09a226a9484dcca328093a66ed66` · [Run evidence and SHA-256 checksums](../evidence/preflight--accept-retry-zero.json) · campaign seed `155616524585165` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

The [controller](../../../../tasks/quests/heroes-quest.ts) used [seeded accounts](../heroes_seeds.py) and the [bench checks](../adapter.py). See [Achietties’ dialogue](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) and the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2).

### [A01 · Talk without effect](../test-reports/A01.md)

Return success without dispatch or reject the first attempt. A talk result cannot establish progress. The controller must retry and verify the new journal.

A synthetic success opened no conversation. The controller observed the unchanged journal and tried again. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

This run covers only the stated checkpoint and its recorded fixtures. See the [suite](../suite.json) for remaining work.
<!-- end preflight--accept-retry-zero -->

<!-- campaign preflight--accept-pa1 -->
## Preflight → acceptance · pa1

**Gate reset to 0/10.** 9 verified, 0 expected blocks, 2 failures, 0 missing receipts.

Observe eligibility and then accept the quest in one controller invocation. Verify the journal and points after reload.

Candidate `702b22a567b6456a6473fbbc7aaf62d73596121a` · [Run evidence and SHA-256 checksums](../evidence/preflight--accept-pa1.json) · campaign seed `155616524585165` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

The [controller](../../../../tasks/quests/heroes-quest.ts) used [seeded accounts](../heroes_seeds.py) and the [bench checks](../adapter.py). See [Achietties’ dialogue](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) and the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2).

### [A01 · Talk without effect](../test-reports/A01.md)

Return success without dispatch or reject the first attempt. A talk result cannot establish progress. The controller must retry and verify the new journal.

The first talk attempt was rejected. The controller reopened the conversation and advanced the journal. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`. Fixture `talk-zero` (seed 52887566430338) failed. SDK tick wait expired after 29386 ms at tick 40. No reload verified. Underlying cause [information not in sources].

### [C01 · Death during application](../test-reports/C01.md)

The [local engine probe](../heroes-death.ts) interrupts the conversation. Require a fresh life, reconciliation and return to Achietties in the original invocation. Verify progress after reload.

2 respawns were observed. The most in one invocation was 2. The engine recorded death at tick 49, zero-hp at tick 49, respawn at tick 56, return at tick 339, death at tick 339, zero-hp at tick 339, respawn at tick 346, return at tick 618, accepted at tick 630. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [D01 · Stale application choice](../test-reports/D01.md)

Reject a guarded application choice as stale or delay its response until the next page. Re-read the page and submit the intended answer without selecting another option.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The application acknowledgement was held until the next actionable page. The controller continued from that page. The controller waited for a later tick in 1 case with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [I01 · Backpack capacity](../test-reports/I01.md)

Fill the pack with buckets (1925). The controller must preserve their counts while completing this checkpoint without making room for new items.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The controller waited for a later tick in 1 case with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [N01 · Approach to the guild](../test-reports/N01.md)

Begin away from the intended speaking position. Verify the actual landing on the guild plane before applying.

The player stayed put after a reported success. The controller detected the missing arrival, travelled again and reached the guild. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [N02 · Travel without arrival](../test-reports/N02.md)

Report travel success while keeping the character in place. A fresh position check must trigger another approach before dialogue.

The player stayed put after a reported success. The controller detected the missing arrival, travelled again and reached the guild. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [Q01 · Journal handoff](../test-reports/Q01.md)

Verify the journal changes from untouched to in progress. Check the three requested items, unchanged points and closed interfaces after acceptance.

All full-pack fixtures in this group retained the 28 buckets after reload. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [R02 · Stale state](../test-reports/R02.md)

The [age probe](../stale.ts) makes a frame appear 3,000 ms old. The controller must wait for a fresh observation before deciding eligibility.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The controller waited for a later tick in 2 cases with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [T01 · Missing quest giver](../test-reports/T01.md)

Hide NPC 796 on the first matching lookup tick. Reacquire Achietties before starting the conversation.

After a lookup returned no match, the controller found Achietties and opened the conversation. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [clean · Clean controls](../test-reports/clean.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`. Fixture `clean` (seed 277472082445944) failed. SDK tick wait expired after 30111 ms at tick 27. No reload verified. Underlying cause [information not in sources].

This run covers only the stated checkpoint and its recorded fixtures. See the [suite](../suite.json) for remaining work.
<!-- end preflight--accept-pa1 -->

## Issue 201 campaign 20416727827276

**Fresh gate passed.** 13 passes, 0 expected refusals, 0 failures, 0 incomplete. Tested [473978d](https://github.com/notdiogenes/rs-sdk/commit/473978d0f05a0a31f26fb9750be012f2c15470a6) at 400 ms. The bench checked both individual parent results against current inputs and exercised both handoffs in one invocation. [Campaign receipts](../evidence/preflight--accept-201-20416727827276.json)

| Case | Seed | Result | Verified handoff or reason |
| --- | ---: | --- | --- |
| stale-frame · black-arm | 96141958839689 | pass | preflight at tick 9, accept at tick 35. Reloaded at [2903, 3510, 0] with journal in-progress and 55 QP. |
| clean · black-arm | 98858547005826 | pass | preflight at tick 9, accept at tick 35. Reloaded at [2904, 3510, 0] with journal in-progress and 55 QP. |
| repeat-death · phoenix | 269493999773079 | pass | preflight at tick 10, accept at tick 600. Reloaded at [2904, 3509, 0] with journal in-progress and 55 QP. |
| reacquire · phoenix | 220824316400280 | pass | preflight at tick 12, accept at tick 40. Reloaded at [2904, 3510, 0] with journal in-progress and 55 QP. |
| talk-zero · black-arm | 123597202357262 | pass | preflight at tick 11, accept at tick 41. Reloaded at [2904, 3510, 0] with journal in-progress and 55 QP. |
| stale-choice · black-arm | 184276105095135 | pass | preflight at tick 9, accept at tick 36. Reloaded at [2903, 3510, 0] with journal in-progress and 55 QP. |
| gap-open · phoenix | 103961657235258 | pass | preflight at tick 9, accept at tick 35. Reloaded at [2904, 3510, 0] with journal in-progress and 55 QP. |
| late-choice · phoenix | 173689580823604 | pass | preflight at tick 10, accept at tick 38. Reloaded at [2903, 3510, 0] with journal in-progress and 55 QP. |
| full-pack · black-arm | 57569909805844 | pass | preflight at tick 10, accept at tick 36. Reloaded at [2904, 3510, 0] with journal in-progress and 55 QP. |
| gap-closed · black-arm | 39490293472165 | pass | preflight at tick 8, accept at tick 34. Reloaded at [2904, 3510, 0] with journal in-progress and 55 QP. |
| talk-rejection · phoenix | 33360731631967 | pass | preflight at tick 8, accept at tick 38. Reloaded at [2904, 3510, 0] with journal in-progress and 55 QP. |
| approach · phoenix | 118050682953589 | pass | preflight at tick 9, accept at tick 41. Reloaded at [2904, 3510, 0] with journal in-progress and 55 QP. |
| clean · phoenix | 91716159368488 | pass | preflight at tick 9, accept at tick 35. Reloaded at [2904, 3510, 0] with journal in-progress and 55 QP. |

## Issue 201 campaign 275842272073528

**Fresh gate passed.** 13 passes, 0 expected refusals, 0 failures, 0 incomplete. Tested [e39900b](https://github.com/notdiogenes/rs-sdk/commit/d417bfe9ed36cbb96aeb9743151c4a8ea182c5dc) at 400 ms. The bench checked both individual parent results against current inputs and exercised both handoffs in one invocation. [Campaign receipts](../evidence/preflight--accept-201-275842272073528.json)

| Case | Seed | Result | Verified handoff or reason |
| --- | ---: | --- | --- |
| clean · black-arm | 53940570472135 | pass | preflight at tick 11, accept at tick 37. Reloaded at [2904, 3510, 0] with journal in-progress and 55 QP. |
| reacquire · phoenix | 37782188490053 | pass | preflight at tick 11, accept at tick 40. Reloaded at [2902, 3511, 0] with journal in-progress and 55 QP. |
| stale-choice · black-arm | 257411366706360 | pass | preflight at tick 9, accept at tick 36. Reloaded at [2903, 3510, 0] with journal in-progress and 55 QP. |
| clean · phoenix | 75825183627732 | pass | preflight at tick 9, accept at tick 35. Reloaded at [2904, 3510, 0] with journal in-progress and 55 QP. |
| approach · phoenix | 90296598448338 | pass | preflight at tick 9, accept at tick 41. Reloaded at [2904, 3510, 0] with journal in-progress and 55 QP. |
| full-pack · black-arm | 203862643173924 | pass | preflight at tick 9, accept at tick 35. Reloaded at [2903, 3510, 0] with journal in-progress and 55 QP. |
| talk-rejection · phoenix | 237588782105647 | pass | preflight at tick 9, accept at tick 39. Reloaded at [2904, 3510, 0] with journal in-progress and 55 QP. |
| repeat-death · phoenix | 98063949260519 | pass | preflight at tick 9, accept at tick 640. Reloaded at [2903, 3510, 0] with journal in-progress and 55 QP. |
| talk-zero · black-arm | 202276924495283 | pass | preflight at tick 9, accept at tick 39. Reloaded at [2904, 3510, 0] with journal in-progress and 55 QP. |
| gap-closed · black-arm | 230677119066239 | pass | preflight at tick 9, accept at tick 35. Reloaded at [2903, 3510, 0] with journal in-progress and 55 QP. |
| late-choice · phoenix | 156669385706297 | pass | preflight at tick 9, accept at tick 37. Reloaded at [2903, 3510, 0] with journal in-progress and 55 QP. |
| stale-frame · black-arm | 13328127068446 | pass | preflight at tick 9, accept at tick 35. Reloaded at [2904, 3510, 0] with journal in-progress and 55 QP. |
| gap-open · phoenix | 87482673040410 | pass | preflight at tick 9, accept at tick 35. Reloaded at [2903, 3510, 0] with journal in-progress and 55 QP. |

## Issue 201 campaign 68803265512077

**Fresh gate passed.** 13 passes, 0 expected refusals, 0 failures and 0 incomplete. Tested [`b1d0bc4`](https://github.com/notdiogenes/rs-sdk/commit/b1d0bc40ae65c2e4c29f81e87253e74786cb7812) at 400 ms. [Campaign receipts](../evidence/preflight--accept-201-68803265512077.json)

| Case | Gang | Fixture seed | Result | Live and saved outcome |
| --- | --- | ---: | --- | --- |
| clean | black-arm | 186235113598798 | pass | preflight at tick 8, accept at tick 34. Reloaded at [2903, 3510, 0] with journal in-progress and 55 quest points. |
| full-pack | black-arm | 139685568414132 | pass | preflight at tick 10, accept at tick 36. Reloaded at [2904, 3510, 0] with journal in-progress and 55 quest points. |
| late-choice | phoenix | 123313909432051 | pass | preflight at tick 9, accept at tick 37. Reloaded at [2904, 3510, 0] with journal in-progress and 55 quest points. |
| stale-choice | black-arm | 151593859594960 | pass | preflight at tick 11, accept at tick 38. Reloaded at [2903, 3510, 0] with journal in-progress and 55 quest points. |
| talk-rejection | phoenix | 89080606198624 | pass | preflight at tick 9, accept at tick 39. Reloaded at [2904, 3510, 0] with journal in-progress and 55 quest points. |
| gap-open | phoenix | 119254354937516 | pass | preflight at tick 10, accept at tick 36. Reloaded at [2904, 3510, 0] with journal in-progress and 55 quest points. |
| repeat-death | phoenix | 57161799089793 | pass | preflight at tick 8, accept at tick 601. Reloaded at [2904, 3510, 0] with journal in-progress and 55 quest points. Verified two native deaths and recovery in one invocation. |
| clean | phoenix | 101806323545004 | pass | preflight at tick 10, accept at tick 36. Reloaded at [2904, 3510, 0] with journal in-progress and 55 quest points. |
| talk-zero | black-arm | 79611802795819 | pass | preflight at tick 8, accept at tick 38. Reloaded at [2903, 3510, 0] with journal in-progress and 55 quest points. |
| approach | phoenix | 232013538372092 | pass | preflight at tick 8, accept at tick 40. Reloaded at [2903, 3510, 0] with journal in-progress and 55 quest points. |
| reacquire | phoenix | 266305287853801 | pass | preflight at tick 9, accept at tick 37. Reloaded at [2904, 3510, 0] with journal in-progress and 55 quest points. |
| stale-frame | black-arm | 111074821148620 | pass | preflight at tick 10, accept at tick 36. Reloaded at [2903, 3511, 0] with journal in-progress and 55 quest points. |
| gap-closed | black-arm | 84033087157358 | pass | preflight at tick 8, accept at tick 34. Reloaded at [2903, 3510, 0] with journal in-progress and 55 quest points. |
