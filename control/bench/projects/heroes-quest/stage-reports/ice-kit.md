# Ice kit

## Main route · post-MVP

[Clean replay](../evidence/ice-kit-mvp.json) passed at 400 ms on [47828f8](https://github.com/notdiogenes/rs-sdk/commit/47828f8f3ad1a3ccc12c1363bd8f389f32add91b). The fresh login retained J1, 55 QP, pickaxe 1265, eight meals and 43 Prayer at (2837, 3517, 0). This single replay earned zero fresh passes. Retain earlier failures and outstanding variants.

From the repository root with a packed engine, use campaign 193 and fixture 103453677386080.

```sh
out=$(mktemp -d ../heroes-stage.XXXXXXXX)
python3 -B control/bench/script-project/main.py run control/bench/projects/heroes-quest/suite.json ice-kit "$out/check" --engine . --jobs 1 --seed 193 --fixture-seed 103453677386080
```

## Scoped meal replays

Each [I02 fixture](../meal_cases.py) started one meal short. The [controller and bench `d750200`](https://github.com/notdiogenes/rs-sdk/commit/d750200a1f8cf1b9dfd62ee3daf34915a97ffcd0) ran on Bun 1.3.14 at 400 ms per tick. Each account reloaded at (2837,3517) with eight meals, bronze pickaxe 1265, cooked lava eel 2149, 43 Prayer, J1 and 55 quest points. These targeted replays earn zero fresh credit.

| Route and receipt | Campaign and fixture seeds | Seconds | Supply and recovery | Eighth meal and handoff |
| --- | --- | ---: | --- | --- |
| [Rellekka lobster](../evidence/ice-kit-viking8.json) | 281430916079261 · 151054111998579 | 139.388 | Used stall 4277 at tick 14. The controlled rolls yielded one raw lobster by tick 17. The combat check deferred logout from tick 319 to 322. | Cooked one lobster at (2817,3444) at tick 236. Reached the slide at tick 315. |
| [Karamja pot](../evidence/ice-kit-pot4.json) | 180486114475335 · 94243606100098 | 217.347 | Waited for the empty shop to restock. Bought one pot for one coin by tick 30, teleported to Lumbridge and milled flour by tick 163. Reload retained the pot. | One range was unreachable. Cooked one cake at (3230,3196) at tick 393. Reached the slide at tick 510. |
| [Entrana egg](../evidence/ice-kit-egg4.json) | 180486114475335 · 62260052496281 | 259.388 | Picked up one egg at (2851,3372) by tick 15. Landed at Port Sarim at tick 109 and mixed the cake by tick 111. Retrieved the banked pickaxe by tick 506. | Two ranges were unreachable. Cooked one cake at (3230,3196) at tick 418. Reached the slide at tick 603. |
| [Cooking Guild hat](../evidence/ice-kit-guild4.json) | 180486114475335 · 80793478349193 | 348.843 | Equipped the carried chef’s hat by tick 15. Took tin 1887 upstairs by tick 28 and left the guild at tick 38. Reload retained the worn hat and the tin. | Three ranges were unreachable. Cooked one cake at (3271,3180) at tick 753. Reached the slide at tick 839. |

The [interrupted pull](../stage-reports/ice-kit.md#interrupted-stall-diagnostic) used a separate guard probe.

## Scoped coin replays

[Coin fixtures](../test_ice_manifest.py) now carry the exact bronze pickaxe exclusions. [The controller and bench](https://github.com/notdiogenes/rs-sdk/commit/ce4ecbed53f3bfe8f2aa3555bbf69abb45b05045) ran on Bun 1.3.14 at 400 ms per tick. Each targeted account bought one bronze pickaxe from Bob for one coin. Each reloaded at (2837,3517) with pickaxe 1265, eight meals, J1 and 55 quest points. These replays earn zero fresh credit.

| Route and receipt | Campaign and fixture seeds | Seconds | Observed funding | Pickaxe confirmed | Return toll and saved balance |
| --- | --- | --- | --- | --- | --- |
| [inventory](../evidence/ice-kit-purse4.json) | 151090084698025 · 226595249551973 | 70.53 | Started with 12 coins in the backpack. | Tick 22 | 11 to 1 at tick 85. Reloaded with 1. |
| [bank](../evidence/ice-kit-bank4.json) | 151090084698025 · 212896606458741 | 230.84 | Withdrew 12 from bank slot 0. Balance 0 to 12 by tick 242. | Tick 421 | 11 to 1 at tick 483. Reloaded with 1. |
| [citizens](../evidence/ice-kit-citizen4.json) | 151090084698025 · 256969555223934 | 105.03 | 4 confirmed gains totaling 12 coins by tick 82. | Tick 104 | 11 to 1 at tick 166. Reloaded with 1. |
| [rogue](../evidence/ice-kit-rogue4.json) | 138362884145047 · 20453459376711 | 269.12 | 1 confirmed gain totaling 28 coins by tick 26. | Tick 527 | 27 to 17 at tick 578. Reloaded with 17. |

The [SDK audit report](https://github.com/notdiogenes/rs-sdk/issues/193#issuecomment-7651948105) explains why slot-based actions can display the wrong backpack item. The receipts retain the original labels. [Verification](../meal_cases.py#L585-L620) uses the opening bank contents, dispatched slot and amount, shop stock, purchase, inventory changes and [return crossings](../coin_proof.py).

## Interrupted stall diagnostic

The [isolated case](../viking_guard.py) starts with seven meals in Rellekka. The [preload](../viking-guard.ts) introduces one guard at the first native check and fixes the reward rolls. Campaign 193, fixture 82430317724914. Both attempts are separate from regular replay and fresh credit.

| Run | What the player did | What the verifier observed |
| --- | --- | --- |
| [First attempt](../evidence/diagnostics/ice-kit-interruption-01.json) | Retreated twice, made three attempts and obtained one lobster. | Failed before reload. The first probe allowed one retreat and stopped recording subsequent guard checks. |
| [Revised probe](../evidence/diagnostics/ice-kit-interruption-02.json) on [ce4ecbe](https://github.com/notdiogenes/rs-sdk/commit/ce4ecbed53f3bfe8f2aa3555bbf69abb45b05045) | Retreated at client tick 18, waited from 30 through 40, returned by 53 and retried at 78. Gained one lobster by 82 and cooked it at 301. | The engine recorded guard 1317 at tick 26, a second attempt at 90 after the guard expired, and reward rolls at 91. The player reloaded at (2837,3517) with eight meals, pickaxe 1265, Prayer 43, Mining 50, J1 and 55 points. |

[Regression tests](../test_viking_guard.py) also check multiple interruptions, missed dispatches, short waits, repeated injection, missing speech and premature rewards.

## Guarded Rellekka stall

Campaign 281430916079261, fixture 151054111998579 starts with seven meals and an empty bank. [Isolate the Viking stall](../meal_cases.py) and require raw lobster 377, cooked lobster 379, the mountain handoff and a saved J1. The [earlier failure](../evidence/ice-kit-viking5.json) stopped on a guarded miss.

[7dbbaad](../evidence/ice-kit-viking6.json) missed at tick 17 and waited for a guard from tick 28. The player stayed at (2637,3672). The controller rejected stale state at tick 547. No checkpoint in 299.937 seconds. The [shared fix](../../../../tasks/food-theft.ts) accounts for the stalls blocking sight and retreats after an empty attempt. [Simulated tests](../../../../tasks/food-raw.test.ts) cover a guard moving during the click and delayed loot.

[0d40166](../evidence/ice-kit-viking7.json) used option 2 on stall 4277 at tick 26. Raw lobster increased from zero to one by tick 30. Cooking at (2817,3444) consumed it and produced one 379 at tick 258. Reached (2837,3517) on plane 0 at tick 338 with 70 HP. Reload verified eight meals, 1265, 2149, 43 Prayer, J1 and 55 points. The 167.664-second replay passed on its first pull. Live retreat after an interrupted pull remains unverified. Zero fresh credit.

<!-- campaign ice-kit-ice8 -->
## Ice kit · ice8

**In progress, zero fresh credit.** Fresh campaign · 8 passed · 0 expected refusals · 1 failed · 472 outstanding.

[Receipts and checksums](../evidence/ice-kit-ice8.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `281430916079261` · Bun 1.3.14 · 400 ms ticks.

Use the candidate revision above and a packed local engine at ENGINE. Replace FIXTURE with the row seed. Use a new output directory for each attempt.

```bash
python3 -B control/bench/script-project/main.py run control/bench/projects/heroes-quest/suite.json ice-kit ../heroes-replay-FIXTURE --engine ENGINE --jobs 1 --seed 281430916079261 --fixture-seed FIXTURE
```

### [I02](../test-reports/I02.md)

| Case and receipt | Seed | Seconds | Result | Checks and observed outcome |
| --- | --- | --- | --- | --- |
| [food-cook-2138](../evidence/ice-kit-ice8/001.json) | 52995730373073 | 58.963 | pass | cook-2138 × 1 of 2140. ice-kit at 102. Confirmed 1 × 2140. Reload in-progress, 55 QP, [2837, 3517, 0], pick 1265, 8 meals. |
| [meal-eel-1925-shop-generalshop2](../evidence/ice-kit-ice8/001.json) | 65960257047478 | 190.542 | pass | shop-generalshop2 × 1 of 1925. ice-kit at 435. Confirmed 1 × 1925. Reload in-progress, 55 QP, [2837, 3517, 0], pick 1265, 8 meals. |
| [i995-ground-local](../evidence/ice-kit-ice8/001.json) | 3599687595329 | 390.314 | pass | ground-local × 12 of 995. ice-kit at 929. Confirmed 14 × 995. Reload in-progress, 55 QP, [2837, 3517, 0], pick 1265, 8 meals. |
| [2132-wydin](../evidence/ice-kit-ice8/001.json) | 251595254353902 | 191.928 | pass | wydin × 1 of 2132. ice-kit at 449. Confirmed 1 × 2132. Reload in-progress, 55 QP, [2837, 3517, 0], pick 1265, 8 meals. |
| [377-stall-viking](../evidence/ice-kit-ice8/001.json) | 151054111998579 | 171.131 | fail | The stall supplied 377. Reached the handoff at 331 with eight meals. The last hit was tick 322. Logout did not finish in 30 seconds. No saved reload or credit. |
| [359-fish](../evidence/ice-kit-ice8/001.json) | 122179677384466 | 65.816 | pass | fish × 1 of 359. ice-kit at 133. Confirmed 1 × 359. Reload in-progress, 55 QP, [2837, 3517, 0], pick 1265, 8 meals. |
| [meal-eel-1925-shop-generalshop3](../evidence/ice-kit-ice8/001.json) | 269799809800611 | 290.878 | pass | shop-generalshop3 × 1 of 1925. ice-kit at 412. Confirmed 1 × 1925. Reload in-progress, 55 QP, [2837, 3517, 0], pick 1265, 8 meals. |
| [i466-pack](../evidence/ice-kit-ice8/001.json) | 257037198243797 | 63.949 | pass | pack × 1 of 466. ice-kit at 128. Confirmed 1 × 466. Reload in-progress, 55 QP, [2837, 3517, 0], pick 1265, 8 meals. |
| [1933-bank](../evidence/ice-kit-ice8/001-2.json) | 42001457323391 | 180.399 | pass | bank × 1 of 1933. ice-kit at 135. Confirmed 1 × 1933. Reload in-progress, 55 QP, [2837, 3517, 0], pick 1265, 8 meals. |
<!-- end ice-kit-ice8 -->

<!-- campaign ice-kit-viking5 -->
## Ice kit · viking5

**Gate reset to 0/10.** 0 passed, 0 expected refusals, 1 failure, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-viking5.json) · candidate `1a59ef2ae1b4bbfa319668471a34b470422e600e` · seed `281430916079261` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| 377-stall-viking · fixed setup | 151054111998579 | 21.05 | Attempted op2 on 4277 from (2637,3672). Missed the requested fish at tick 18. The next scan marked the stall inaccessible. Stopped with seven meals before checkpoint logout. No reload or credit. |
<!-- end ice-kit-viking5 -->



<!-- campaign ice-kit-castle3 -->
## Ice kit · castle3

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-castle3.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `138362884145047` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i1265-castle-wars · fixed setup | 156701043948200 | 1186.11 | The two-player match began at engine tick 540. The player held the only bronze pickaxe by 569. At 2540 both players exited with one ticket each. Reached the slide at client tick 2931. Reload confirmed J1, 55 points, eight meals, pickaxe 1265 and ticket 4067. |
<!-- end ice-kit-castle3 -->

<!-- campaign ice-kit-loss3 -->
## Ice kit · loss3

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-loss3.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `171584770736408` · Bun 1.3.14 · 400 ms ticks.

### [C01](../test-reports/C01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| ice-death-total-empty · phoenix | 209507206275072 | 1404.14 | Death at 113 and respawn at 120 emptied the pack and gear. With no bank stock, took pickaxe 1265 at 657, earned 441 coins and spent 153 on three cakes. Replaced missing food at the bakery stall after healing. At tick 3477 the handoff still credited spawn-2963-3216. Reload verified J1, 55 points, 288 coins, the pickaxe and eight meals. |

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| ice-death-total-empty · phoenix | 209507206275072 | 1404.14 | Death at 113 and respawn at 120 emptied the pack and gear. With no bank stock, took pickaxe 1265 at 657, earned 441 coins and spent 153 on three cakes. Replaced missing food at the bakery stall after healing. At tick 3477 the handoff still credited spawn-2963-3216. Reload verified J1, 55 points, 288 coins, the pickaxe and eight meals. |
<!-- end ice-kit-loss3 -->

<!-- campaign ice-kit-rogue3 -->
## Ice kit · rogue3

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-rogue3.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `138362884145047` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i995-rogue · fixed setup | 20453459376711 | 267.65 | Earned local funds after a missed Rogue. Bob sold the bronze pickaxe for 1 coin at tick 520. Toll debit 10. Reached (2837,3517) P0 at 638. Reload preserved pickaxe 1265, eight meals, 14 coins, Prayer 43, J1 and 55 points. |

### [T01](../test-reports/T01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i995-rogue · fixed setup | 20453459376711 | 267.65 | Earned local funds after a missed Rogue. Bob sold the bronze pickaxe for 1 coin at tick 520. Toll debit 10. Reached (2837,3517) P0 at 638. Reload preserved pickaxe 1265, eight meals, 14 coins, Prayer 43, J1 and 55 points. |
<!-- end ice-kit-rogue3 -->

<!-- campaign ice-kit-guild3 -->
## Ice kit · guild3

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-guild3.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `180486114475335` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| 1949-held · fixed setup | 80793478349193 | 338.33 | Collected tin 1887 upstairs wearing the chef’s hat. Turned the mix into a cake. Reached (2837,3517) at tick 813. Reload confirmed J1, 55 points, eight meals, pickaxe 1265 and 43 Prayer. |
<!-- end ice-kit-guild3 -->

<!-- campaign ice-kit-pot3 -->
## Ice kit · pot3

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-pot3.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `180486114475335` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| 1931-karamja · fixed setup | 94243606100098 | 220.77 | Waited through an empty shop, bought pot 1931 in Karamja, teleported and milled flour. Turned the mix into a cake. Reached (2837,3517) at tick 519. Reload confirmed J1, 55 points, eight meals, pickaxe 1265 and 43 Prayer. |
<!-- end ice-kit-pot3 -->

<!-- campaign ice-kit-egg3 -->
## Ice kit · egg3

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-egg3.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `180486114475335` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| 1944-spawn-2851-3372 · fixed setup | 62260052496281 | 251.07 | Picked up egg 1944 on Entrana at tick 17 and landed with it at (3048,3234) at 109. The first two ranges consumed no mix. The range at (3230,3196) produced one cake at 418. Recovered bronze pickaxe 1265 at the bank. Reached the slide at 594. Reload confirmed eight meals, the cake, 43 Prayer, Mining 50 and J1 with 55 points. |
<!-- end ice-kit-egg3 -->

<!-- campaign ice-kit-iron4 -->
## Ice kit · iron4

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-iron4.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `138362884145047` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i1267-possessed · fixed setup | 56543276241764 | 1040.06 | The rival took the first iron pickaxe at engine tick 261. The player recovered a new 1267 at 436. The controller credited the possessed encounter at client tick 427. Reached (2837,3517) at 2565 retaining that source and eight meals. Reload confirmed the same tool, pack and J1 with 58 points. |
<!-- end ice-kit-iron4 -->

<!-- campaign ice-kit-bank3 -->
## Ice kit · bank3

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-bank3.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `151090084698025` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i995-bank · fixed setup | 212896606458741 | 232.34 | Withdrew banked funds. Bob sold the bronze pickaxe for 1 coin at tick 418. Toll debit 10. Reached (2837,3517) P0 at 548. Reload preserved pickaxe 1265, eight meals, 1 coin, Prayer 43, J1 and 55 points. |
<!-- end ice-kit-bank3 -->

<!-- campaign ice-kit-castle2 -->
## Ice kit · castle2

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-castle2.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `138362884145047` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i1265-castle-wars · fixed setup | 156701043948200 | 1186.48 | The judge started the match at 540. The player reached the table empty at 559 and held the only 1265 by 570. Verified both players through the draw, retained the bronze pickaxe and reached the slide at client tick 2929. Reload confirmed the handoff. |
<!-- end ice-kit-castle2 -->

<!-- campaign ice-kit-citizen3 -->
## Ice kit · citizen3

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-citizen3.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `151090084698025` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i995-citizens · fixed setup | 256969555223934 | 105.08 | Earned local funds from citizens. Bob sold the bronze pickaxe for 1 coin at tick 99. Toll debit 10. Reached (2837,3517) P0 at 228. Reload preserved pickaxe 1265, eight meals, 1 coin, Prayer 43, J1 and 55 points. |

### [T01](../test-reports/T01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i995-citizens · fixed setup | 256969555223934 | 105.08 | Earned local funds from citizens. Bob sold the bronze pickaxe for 1 coin at tick 99. Toll debit 10. Reached (2837,3517) P0 at 228. Reload preserved pickaxe 1265, eight meals, 1 coin, Prayer 43, J1 and 55 points. |
<!-- end ice-kit-citizen3 -->

<!-- campaign ice-kit-purse3 -->
## Ice kit · purse3

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-purse3.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `151090084698025` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i995-inventory · fixed setup | 226595249551973 | 71.78 | Used carried funds. Bob sold the bronze pickaxe for 1 coin at tick 17. Toll debit 10. Reached (2837,3517) P0 at 145. Reload preserved pickaxe 1265, eight meals, 1 coin, Prayer 43, J1 and 55 points. |
<!-- end ice-kit-purse3 -->

<!-- campaign ice-kit-loss2 -->
## Ice kit · loss2

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-loss2.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `171584770736408` · Bun 1.3.14 · 400 ms ticks.

### [C01](../test-reports/C01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| ice-death-total-empty · phoenix | 209507206275072 | 1362.12 | Death at 113, respawn at 120, empty bank, no gear or pack items. Picked up 1265 at 654 and earned 441 coins. The baker sold three cakes for 153. Switched to the stall for the five still missing. Reached eight meals at 3175, then the slide at 3370. One invocation. Reload confirmed J1 with 55 points and unchanged gear and pack. |

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| ice-death-total-empty · phoenix | 209507206275072 | 1362.12 | Death at 113, respawn at 120, empty bank, no gear or pack items. Picked up 1265 at 654 and earned 441 coins. The baker sold three cakes for 153. Switched to the stall for the five still missing. Reached eight meals at 3175, then the slide at 3370. One invocation. Reload confirmed J1 with 55 points and unchanged gear and pack. |
<!-- end ice-kit-loss2 -->





<!-- campaign ice-kit-guild2 -->
## Ice kit · guild2

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-guild2.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `180486114475335` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| 1949-held · fixed setup | 80793478349193 | 338.49 | Used the held chef’s hat to reach tin 1887 upstairs. After mixing, three ranges consumed nothing. The fourth at (3271,3180) took one mix and produced one cake at tick 737. Reached the slide at 811. Reload confirmed J1, 55 points, 8 meals and pickaxe 1265. |
<!-- end ice-kit-guild2 -->

<!-- campaign ice-kit-rogue2 -->
## Ice kit · rogue2

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-rogue2.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `138362884145047` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i995-rogue · fixed setup | 20453459376711 | 267.18 | Earned 38 coins after a missed Rogue. Bob sold the bronze pickaxe for 1 coin at tick 520. Toll debit 10. Reached (2837,3517) P0 at 636. Reload preserved pickaxe 1265, eight meals, 27 coins, Prayer 43, J1 and 55 points. |

### [T01](../test-reports/T01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i995-rogue · fixed setup | 20453459376711 | 267.18 | Earned 38 coins after a missed Rogue. Bob sold the bronze pickaxe for 1 coin at tick 520. Toll debit 10. Reached (2837,3517) P0 at 636. Reload preserved pickaxe 1265, eight meals, 27 coins, Prayer 43, J1 and 55 points. |
<!-- end ice-kit-rogue2 -->

<!-- campaign ice-kit-bank2 -->
## Ice kit · bank2

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-bank2.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `151090084698025` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i995-bank · fixed setup | 212896606458741 | 231.13 | Withdrew banked funds. Bob sold the bronze pickaxe for 1 coin at tick 418. Toll debit 10. Reached (2837,3517) P0 at 549. Reload preserved pickaxe 1265, eight meals, 1 coin, Prayer 43, J1 and 55 points. |
<!-- end ice-kit-bank2 -->

<!-- campaign ice-kit-iron3 -->
## Ice kit · iron3

**Gate reset to 0/10.** 0 passed, 0 expected refusals, 1 failure, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-iron3.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `138362884145047` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i1267-possessed · fixed setup | 56543276241764 | 947.36 | The rival took the first pickaxe. The player won the second at engine tick 295. Healing at 42 HP triggered another kit check. The resolver now reported pack at client tick 293, overwriting possessed. After spoilage, 111 coins funded two cakes for 101 coins. At 2346 the player had pickaxe 1267, eight meals and 43 Prayer at the west tile. The bench rejected the incorrect source before reload. Zero credit. |
<!-- end ice-kit-iron3 -->

<!-- campaign ice-kit-citizen2 -->
## Ice kit · citizen2

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-citizen2.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `151090084698025` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i995-citizens · fixed setup | 256969555223934 | 93.62 | Earned local funds from citizens. Bob sold the bronze pickaxe for 1 coin at tick 79. Toll debit 10. Reached (2837,3517) P0 at 205. Reload preserved pickaxe 1265, eight meals, 1 coin, Prayer 43, J1 and 55 points. |

### [T01](../test-reports/T01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i995-citizens · fixed setup | 256969555223934 | 93.62 | Earned local funds from citizens. Bob sold the bronze pickaxe for 1 coin at tick 79. Toll debit 10. Reached (2837,3517) P0 at 205. Reload preserved pickaxe 1265, eight meals, 1 coin, Prayer 43, J1 and 55 points. |
<!-- end ice-kit-citizen2 -->

<!-- campaign ice-kit-purse2 -->
## Ice kit · purse2

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-purse2.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `151090084698025` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i995-inventory · fixed setup | 226595249551973 | 68.66 | Used carried funds. Bob sold the bronze pickaxe for 1 coin at tick 17. Toll debit 10. Reached (2837,3517) P0 at 144. Reload preserved pickaxe 1265, eight meals, 1 coin, Prayer 43, J1 and 55 points. |
<!-- end ice-kit-purse2 -->





<!-- campaign ice-kit-pot2 -->
## Ice kit · pot2

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-pot2.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `180486114475335` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| 1931-karamja · fixed setup | 94243606100098 | 217.67 | The Karamja shop had no pots when the player first traded with NPC 532. After restock bought one pot 1931 at tick 30 for one coin. Teleported to Lumbridge and ground flour 1933 at tick 163. Mixed a cake two ticks later. The first range was unreachable and consumed nothing. At (3230,3196) the next range produced one cake at 392. Reached the slide at 510. Reload preserved eight meals, 489 coins, pickaxe 1265, 43 Prayer, J1 and 55 points. |
<!-- end ice-kit-pot2 -->

<!-- campaign ice-kit-egg2 -->
## Ice kit · egg2

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-egg2.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `180486114475335` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| 1944-spawn-2851-3372 · fixed setup | 62260052496281 | 253.62 | Picked up egg 1944 at tick 19. Crossed from Entrana with the egg at tick 112 and mixed it at 114. Ranges (3019,3237) and (3188,3352) could not be reached. Neither consumed the mix. At (3230,3196) one mix produced a cake at tick 422. Recovered bronze pickaxe 1265 from the bank. Reached (2837,3517) P0 at 597. Reload confirmed J1, 55 points, Mining 50, Prayer 43, the cake and eight meals. |
<!-- end ice-kit-egg2 -->

## Ice kit · iron2

**Interrupted on d564a86, zero fresh credit.** [Campaign 138362884145047, fixture 56543276241764](../evidence/iron-contested-pickup.json) recorded the rival taking the first drop and the player taking the replacement. The run stopped at user request after leaving the mine while raising funds for another meal. No handoff or reload.

<!-- campaign ice-kit-citizen -->
## Ice kit · citizen

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-citizen.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `151090084698025` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i995-citizens · fixed setup | 256969555223934 | 192.54 | Earned 12 coins from citizens. Paid one for the bronze pickaxe at Bob. No toll was debited. Reached the slide at tick 430. Reload preserved the pickaxe, eight meals, J1, 55 points and 11 coins. |

### [T01](../test-reports/T01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i995-citizens · fixed setup | 256969555223934 | 192.54 | Earned 12 coins from citizens. Paid one for the bronze pickaxe at Bob. No toll was debited. Reached the slide at tick 430. Reload preserved the pickaxe, eight meals, J1, 55 points and 11 coins. |
<!-- end ice-kit-citizen -->

<!-- campaign ice-kit-bank -->
## Ice kit · bank

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-bank.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `151090084698025` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i995-bank · fixed setup | 212896606458741 | 232.09 | Confirmed the isolated funding source, one coin at Bob, then ten at the toll. Verified the bronze pickaxe and eight meals at the slide. Saved J1 with 55 points and 1 coin(s). |
<!-- end ice-kit-bank -->

<!-- campaign ice-kit-purse -->
## Ice kit · purse

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-purse.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `151090084698025` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i995-inventory · fixed setup | 226595249551973 | 75.61 | Confirmed the isolated funding source, one coin at Bob, then ten at the toll. Verified the bronze pickaxe and eight meals at the slide. Saved J1 with 55 points and 1 coin(s). |
<!-- end ice-kit-purse -->

<!-- campaign ice-kit-guild -->
## Ice kit · guild

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-guild.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `180486114475335` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| 1949-held · fixed setup | 80793478349193 | 489.93 | The player arrived wearing a chef’s hat. Took a tin upstairs and mixed the cake. Three ranges could not cook it, leaving the mix intact. At (3271,3180) the fourth consumed one mix and produced one cake. Reached the slide at tick 840. Reload retained the hat in slot 0, tin, cake, eight meals, 43 Prayer and J1 with 55 points. |
<!-- end ice-kit-guild -->

<!-- campaign ice-kit-loss -->
## Ice kit · loss

**Gate reset to 0/10.** 0 passed, 0 expected refusals, 1 failure, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-loss.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `171584770736408` · Bun 1.3.14 · 400 ms ticks.

### [C01](../test-reports/C01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| ice-death-total-empty · phoenix | 209507206275072 | 92.25 | The client never supplied two advancing in-game ticks. No controller invocation or handoff. Replay this setup in isolation. |

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| ice-death-total-empty · phoenix | 209507206275072 | 92.25 | The client never supplied two advancing in-game ticks. No controller invocation or handoff. Replay this setup in isolation. |
<!-- end ice-kit-loss -->

<!-- campaign ice-kit-castle -->
## Ice kit · castle

**Gate reset to 0/10.** 0 passed, 0 expected refusals, 1 failure, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-castle.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `138362884145047` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i1265-castle-wars · fixed setup | 156701043948200 | 89.82 | The client never supplied two advancing in-game ticks. No controller invocation or handoff. Replay this setup in isolation. |
<!-- end ice-kit-castle -->

<!-- campaign ice-kit-pot -->
## Ice kit · pot

**Gate reset to 0/10.** 0 passed, 0 expected refusals, 1 failure, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-pot.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `180486114475335` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| 1931-karamja · fixed setup | 94243606100098 | 64.39 | The engine logged world readiness but the bench failed its startup check. No verified login, pot purchase or reload. |
<!-- end ice-kit-pot -->

<!-- campaign ice-kit-egg -->
## Ice kit · egg

**Gate reset to 0/10.** 0 passed, 0 expected refusals, 1 failure, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-egg.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `180486114475335` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| 1944-spawn-2851-3372 · fixed setup | 62260052496281 | 112.31 | Collected egg 1944 at tick 17. At tick 107 the controller stopped because the living-player state was no longer fresh. No verified meal, handoff or reload. |
<!-- end ice-kit-egg -->

<!-- campaign ice-kit-rogue -->
## Ice kit · rogue

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-rogue.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `138362884145047` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i995-rogue · fixed setup | 20453459376711 | 275.23 | The first Rogue was hidden. A rejected result was followed by an acknowledgement, 35 coins and a Thieving XP increase. Bob sold one bronze pickaxe for one coin. The gate debited ten more, leaving 24. Reached (2837,3517) at tick 643 with eight meals, 43 Prayer and 17 free slots. Reload confirmed J1. |

### [T01](../test-reports/T01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i995-rogue · fixed setup | 20453459376711 | 275.23 | The first Rogue was hidden. A rejected result was followed by an acknowledgement, 35 coins and a Thieving XP increase. Bob sold one bronze pickaxe for one coin. The gate debited ten more, leaving 24. Reached (2837,3517) at tick 643 with eight meals, 43 Prayer and 17 free slots. Reload confirmed J1. |
<!-- end ice-kit-rogue -->

<!-- campaign ice-kit-iron -->
## Ice kit · iron

**Gate reset to 0/10.** 0 passed, 0 expected refusals, 1 failure, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-iron.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `138362884145047` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| i1267-possessed · fixed setup | 56543276241764 | 229.87 | First zero HP at client tick 206 fell between attempts. No pickup was requested. The first drop became public at engine tick 321. The next zero HP came at client tick 525 and the only drop check at 527. The rival could no longer claim the original item. No handoff or reload. |
<!-- end ice-kit-iron -->

## Interrupted iron replay on 9275d58

[Fixture 56543276241764 and checksums](../evidence/ice-kit-interrupted-iron.json) · I02 · exit 130 · no receipt or fresh credit. The rival took the first iron pickaxe at engine tick 362. The player collected the second at 567. The verifier rejected six drop checks for two defeats. Four negative checks followed the creature going dormant. The return journey then recorded three unavailable crossings at 3443,3457. The invalid drop history could no longer pass, so the run was stopped. Replay both the loss and the return after correcting the controller and gate route.

<!-- campaign ice-kit-ice-t18b -->
## Ice kit · ice-t18b

**Diagnostic replay with 1 failed attempt.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · campaign seed `138362884145047` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t18b.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

Failed attempts total 1. First listed failure `i995-rogue`, seed 20453459376711. Rogue yielded 29 coins and the approach was observed at 646. The local dispatch, XP or pre-reward travel check failed. No verified reload.

### [T01 · Missing target](../test-reports/T01.md)

Reacquire a missing target or use a verified alternative before the handoff.

Failed attempts total 1. First listed failure `i995-rogue`, seed 20453459376711. Rogue yielded 29 coins and the approach was observed at 646. The local dispatch, XP or pre-reward travel check failed. No verified reload.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t18b -->

<!-- campaign ice-kit-ice-t20a -->
## Ice kit · ice-t20a

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · campaign seed `171584770736408` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t20a.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [C01 · Death and recovery](../test-reports/C01.md)

Verify life changes, losses and replacement supplies in the original invocation before the next handoff.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. The controller recovered from 1 observed deaths. Engine events and replacement sources are retained in the receipt parts.

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. The controller recovered from 1 observed deaths. Engine events and replacement sources are retained in the receipt parts.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t20a -->

<!-- campaign ice-kit-ice-t22a -->
## Ice kit · ice-t22a

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `9275d582cc7898191d16944aa5dc82a4bdf8543f` · campaign seed `180486114475335` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t22a.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. 1 source receipts include a source tick, an item count and a subsequent handoff.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t22a -->

<!-- campaign ice-kit-ice-t18a -->
## Ice kit · ice-t18a

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · campaign seed `138362884145047` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t18a.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. 1 source receipts include a source tick, an item count and a subsequent handoff.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t18a -->

<!-- campaign ice-kit-ice-t21c -->
## Ice kit · ice-t21c

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t21c.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. 1 source receipts include a source tick, an item count and a subsequent handoff.

### [T01 · Missing target](../test-reports/T01.md)

Reacquire a missing target or use a verified alternative before the handoff.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. 1 source receipts include a source tick, an item count and a subsequent handoff.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t21c -->

<!-- campaign ice-kit-ice-t21b -->
## Ice kit · ice-t21b

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t21b.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. 1 source receipts include a source tick, an item count and a subsequent handoff.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t21b -->

<!-- campaign ice-kit-ice-t21a -->
## Ice kit · ice-t21a

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t21a.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. 1 source receipts include a source tick, an item count and a subsequent handoff.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t21a -->

<!-- campaign ice-kit-ice-t19b -->
## Ice kit · ice-t19b

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · campaign seed `180486114475335` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t19b.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. 1 source receipts include a source tick, an item count and a subsequent handoff.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t19b -->

<!-- campaign ice-kit-ice-t19a -->
## Ice kit · ice-t19a

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · campaign seed `180486114475335` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t19a.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. 1 source receipts include a source tick, an item count and a subsequent handoff.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t19a -->

## Interrupted replays

[Observed gains and checksums](../evidence/ice-kit-interrupted-replays.json) · no fresh credit. Fixture 209507206275072 died at tick 115, respawned at 122, recovered a bronze pickaxe and reached 396 of 440 coins. Fixture 94243606100098 acquired the Karamja pot and reached the hopper. Its last dispatched action was at tick 194. The workspace stopped before final verification. No handoff or reload is credited. Both scenarios require new runs.

<!-- campaign ice-kit-ice-t16a -->
## Ice kit · ice-t16a

**Diagnostic replay with 1 failed attempt.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `31ae200b028e14958d741ea56a79e4c606b6e51c` · campaign seed `180486114475335` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t16a.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

Failed attempts total 1. First listed failure `1949-held`, seed 80793478349193. The guild run crossed each stair and doorway once, reached eight meals at tick 739 and approached the slide. Verification failed on missing slot. No confirmed reload.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t16a -->

## Interrupted mine approach on 31ae200

[Fixture 56543276241764 and checksums](../evidence/ice-kit-interrupted-mine.json) · I02 · 0 fresh credit · exit 130. The controller tried to reach 2770,4591 and stopped at 2789,4594 on all 23 recorded attempts. It gained no tool. The [reward door](../../../../../server/content/scripts/quests/quest_hauntedmine/scripts/hauntedmine_crystals.rs2) requires a key on entry. The isolated fixture had no key or alternative provider. The run was stopped. It has no final receipt, handoff or reload. Verify an accessible encounter on replay.

<!-- campaign ice-kit-ice-t17a -->
## Ice kit · ice-t17a

**Diagnostic replay with 1 failed attempt.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `31ae200b028e14958d741ea56a79e4c606b6e51c` · campaign seed `138362884145047` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t17a.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

Failed attempts total 1. First listed failure `i1265-castle-wars`, seed 156701043948200. Engine startup tried to read itemId from the match setup. No match or controller invocation occurred.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t17a -->

<!-- campaign ice-kit-ice-t14d -->
## Ice kit · ice-t14d

**Diagnostic replay with 1 failed attempt.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `b224c4932ab5a9e0e5f1dc45d27a27a79338ce0f` · campaign seed `180486114475335` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t14d.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

Failed attempts total 1. First listed failure `1931-karamja`, seed 94243606100098. The cake gain reached eight meals at tick 392. Remote merchant, order, floor, debit or inventory verification failed.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t14d -->

<!-- campaign ice-kit-ice-t14c -->
## Ice kit · ice-t14c

**Diagnostic replay with 1 failed attempt.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `b224c4932ab5a9e0e5f1dc45d27a27a79338ce0f` · campaign seed `180486114475335` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t14c.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

Failed attempts total 1. First listed failure `1949-held`, seed 80793478349193. Two guild entries and repeated door interactions invalidated the tin route. The meal count stayed at seven. Two audit prefixes on line 810 also prevented verification.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t14c -->

<!-- campaign ice-kit-ice-t6b -->
## Ice kit · ice-t6b

**Diagnostic replay with 1 failed attempt.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `171584770736408` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t6b.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [C01 · Death and recovery](../test-reports/C01.md)

Verify life changes, losses and replacement supplies in the original invocation before the next handoff.

Failed attempts total 1. First listed failure `ice-death-total-empty`, seed 209507206275072. Two audit records share line 1600. JSON parsing failed at column 338. The tick 4030 approach has no verified reload.

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

Failed attempts total 1. First listed failure `ice-death-total-empty`, seed 209507206275072. Two audit records share line 1600. JSON parsing failed at column 338. The tick 4030 approach has no verified reload.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t6b -->

<!-- campaign ice-kit-ice-t14b -->
## Ice kit · ice-t14b

**Diagnostic replay with 1 failed attempt.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `b224c4932ab5a9e0e5f1dc45d27a27a79338ce0f` · campaign seed `180486114475335` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t14b.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

Failed attempts total 1. First listed failure `1944-spawn-2851-3372`, seed 62260052496281. Two audit records share line 272. JSON parsing failed at column 1656 after the cake gain. No verified reload.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t14b -->

<!-- campaign ice-kit-ice-t14a -->
## Ice kit · ice-t14a

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `b224c4932ab5a9e0e5f1dc45d27a27a79338ce0f` · campaign seed `180486114475335` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t14a.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. 1 source receipts include a source tick, an item count and a subsequent handoff.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t14a -->

<!-- campaign ice-kit-ice-t12b -->
## Ice kit · ice-t12b

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `350d50bdb2eab4de879e2affacd43ace3449f693` · campaign seed `152172039171704` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t12b.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. 1 source receipts include a source tick, an item count and a subsequent handoff.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t12b -->

<!-- campaign ice-kit-ice-t13b -->
## Ice kit · ice-t13b

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `350d50bdb2eab4de879e2affacd43ace3449f693` · campaign seed `195065259953603` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t13b.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. 1 source receipts include a source tick, an item count and a subsequent handoff.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t13b -->

<!-- campaign ice-kit-ice-t13a -->
## Ice kit · ice-t13a

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `350d50bdb2eab4de879e2affacd43ace3449f693` · campaign seed `195065259953603` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t13a.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. 1 source receipts include a source tick, an item count and a subsequent handoff.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t13a -->

<!-- campaign ice-kit-ice-t12a -->
## Ice kit · ice-t12a

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `350d50bdb2eab4de879e2affacd43ace3449f693` · campaign seed `152172039171704` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t12a.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. 1 source receipts include a source tick, an item count and a subsequent handoff.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t12a -->

<!-- campaign ice-kit-ice-t11b -->
## Ice kit · ice-t11b

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `350d50bdb2eab4de879e2affacd43ace3449f693` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t11b.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. 1 source receipts include a source tick, an item count and a subsequent handoff.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t11b -->

<!-- campaign ice-kit-ice-t11c -->
## Ice kit · ice-t11c

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `350d50bdb2eab4de879e2affacd43ace3449f693` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t11c.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. 1 source receipts include a source tick, an item count and a subsequent handoff.

### [T01 · Missing target](../test-reports/T01.md)

Reacquire a missing target or use a verified alternative before the handoff.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. 1 source receipts include a source tick, an item count and a subsequent handoff.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t11c -->

<!-- campaign ice-kit-ice-t11a -->
## Ice kit · ice-t11a

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `350d50bdb2eab4de879e2affacd43ace3449f693` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t11a.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. 1 source receipts include a source tick, an item count and a subsequent handoff.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t11a -->

<!-- campaign ice-kit-ice-t10b -->
## Ice kit · ice-t10b

**Diagnostic replay with 1 failed attempt.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `49e6318901ab398e70d7396e98a2a06817bf1b58` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t10b.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

Failed attempts total 1. First listed failure `i995-bank`, seed 212896606458741. The verifier imported coin_proof after the bench had removed the project path. Load it when the adapter initializes and replay this fixture. No reload credit.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t10b -->

<!-- campaign ice-kit-ice-t10c -->
## Ice kit · ice-t10c

**Diagnostic replay with 1 failed attempt.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `49e6318901ab398e70d7396e98a2a06817bf1b58` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t10c.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

Failed attempts total 1. First listed failure `i995-citizens`, seed 256969555223934. The verifier imported coin_proof after the bench had removed the project path. Load it when the adapter initializes and replay this fixture. No reload credit.

### [T01 · Missing target](../test-reports/T01.md)

Reacquire a missing target or use a verified alternative before the handoff.

Failed attempts total 1. First listed failure `i995-citizens`, seed 256969555223934. The verifier imported coin_proof after the bench had removed the project path. Load it when the adapter initializes and replay this fixture. No reload credit.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t10c -->

<!-- campaign ice-kit-ice-t10a -->
## Ice kit · ice-t10a

**Diagnostic replay with 1 failed attempt.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `49e6318901ab398e70d7396e98a2a06817bf1b58` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t10a.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

Failed attempts total 1. First listed failure `i995-inventory`, seed 226595249551973. The verifier imported coin_proof after the bench had removed the project path. Load it when the adapter initializes and replay this fixture. No reload credit.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t10a -->

<!-- campaign ice-kit-ice-t6a -->
## Ice kit · ice-t6a

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `171584770736408` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t6a.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [C01 · Death and recovery](../test-reports/C01.md)

Verify life changes, losses and replacement supplies in the original invocation before the next handoff.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. The controller recovered from 1 observed deaths. Engine events and replacement sources are retained in the receipt parts.

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. The controller recovered from 1 observed deaths. Engine events and replacement sources are retained in the receipt parts.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t6a -->

<!-- campaign ice-kit-ice-t9c -->
## Ice kit · ice-t9c

**Diagnostic replay with 1 failed attempt.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t9c.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

Failed attempts total 1. First listed failure `i995-citizens`, seed 256969555223934. [Observed balances](../evidence/bob-ice-t9c.json) confirm the Bob purchase and [Al Kharid gate](../../../../../sdk/al-kharid-toll.ts) charge. The verifier omitted the paid crossing. Preserve the original and replay after separately checking this debit.

### [T01 · Missing target](../test-reports/T01.md)

Reacquire a missing target or use a verified alternative before the handoff.

Failed attempts total 1. First listed failure `i995-citizens`, seed 256969555223934. [Observed balances](../evidence/bob-ice-t9c.json) confirm the Bob purchase and [Al Kharid gate](../../../../../sdk/al-kharid-toll.ts) charge. The verifier omitted the paid crossing. Preserve the original and replay after separately checking this debit.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t9c -->

<!-- campaign ice-kit-ice-t9b -->
## Ice kit · ice-t9b

**Diagnostic replay with 1 failed attempt.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t9b.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

Failed attempts total 1. First listed failure `i995-bank`, seed 212896606458741. [Observed balances](../evidence/bob-ice-t9b.json) confirm the Bob purchase and [Al Kharid gate](../../../../../sdk/al-kharid-toll.ts) charge. The verifier omitted the paid crossing. Preserve the original and replay after separately checking this debit.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t9b -->

<!-- campaign ice-kit-ice-t9a -->
## Ice kit · ice-t9a

**Diagnostic replay with 1 failed attempt.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t9a.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

Failed attempts total 1. First listed failure `i995-inventory`, seed 226595249551973. [Observed balances](../evidence/bob-ice-t9a.json) fell from 12 to 11 at Bob’s shop and to 1 across the [Al Kharid gate](../../../../../sdk/al-kharid-toll.ts). The verifier expected 11 at the slide and omitted the toll. Preserve this failure and replay after adding a separate crossing check.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t9a -->

<!-- campaign ice-kit-ice-t8 -->
## Ice kit · ice-t8

**Diagnostic replay, no fresh credit.** 2 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `65483662600539` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t8.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

2 reached the western rockslide tile with a usable pickaxe and at least eight meals. 2 source receipts include a source tick, an item count and a subsequent handoff.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t8 -->

<!-- campaign ice-kit-ice-t5 -->
## Ice kit · ice-t5

**Diagnostic replay, no fresh credit.** 2 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `236793884522804` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t5.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [C01 · Death and recovery](../test-reports/C01.md)

Verify life changes, losses and replacement supplies in the original invocation before the next handoff.

2 reached the western rockslide tile with a usable pickaxe and at least eight meals. The controller recovered from 3 observed deaths. Engine events and replacement sources are retained in the receipt parts.

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

2 reached the western rockslide tile with a usable pickaxe and at least eight meals. The controller recovered from 3 observed deaths. Engine events and replacement sources are retained in the receipt parts.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t5 -->

<!-- campaign ice-kit-ice-t7 -->
## Ice kit · ice-t7

**Diagnostic replay, no fresh credit.** 3 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `43447654438122` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t7.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

3 reached the western rockslide tile with a usable pickaxe and at least eight meals. 3 source receipts include a source tick, an item count and a subsequent handoff.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t7 -->

<!-- campaign ice-kit-ice-t4 -->
## Ice kit · ice-t4

**Diagnostic replay, no fresh credit.** 6 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `87045814292326` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t4.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I01 · Space and retention](../test-reports/I01.md)

Verify inventory space, retained objectives and equipped items before the route handoff.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals.

### [N01 · Approach](../test-reports/N01.md)

Verify the actual location and plane on arrival.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals.

### [N02 · Movement setback](../test-reports/N02.md)

Verify the player reaches the intended tile after movement stalls.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals.

### [R02 · Stale state](../test-reports/R02.md)

Require fresh state before the controller selects a supply or route.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals.

### [clean · Clean controls](../test-reports/clean.md)

Check the selected route on an active quest with the planned supplies.

2 reached the western rockslide tile with a usable pickaxe and at least eight meals. 1 reached the Entrana route with ice gloves.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t4 -->

<!-- campaign ice-kit-ice-t3 -->
## Ice kit · ice-t3

**Diagnostic replay, no fresh credit.** 5 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `62133981428184` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t3.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

5 reached the western rockslide tile with a usable pickaxe and at least eight meals. 5 source receipts include a source tick, an item count and a subsequent handoff.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t3 -->

<!-- campaign ice-kit-ice-t2 -->
## Ice kit · ice-t2

**Diagnostic replay, no fresh credit.** 8 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `160673853399110` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t2.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [A01 · Action without effect](../test-reports/A01.md)

Recheck the actual effect after a rejected or ineffective action.

2 reached the Entrana route with ice gloves.

### [D01 · Dialogue](../test-reports/D01.md)

Verify the intended interaction on a fresh dialogue page.

1 reached the Entrana route with ice gloves.

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

3 reached the Entrana route with ice gloves. 3 source receipts include a source tick, an item count and a subsequent handoff.

### [R01 · Delayed effect](../test-reports/R01.md)

Reconcile a committed effect before retrying. Check the saved inventory for duplicate spending.

1 reached the Entrana route with ice gloves.

### [clean · Clean controls](../test-reports/clean.md)

Check the selected route on an active quest with the planned supplies.

1 reached eel preparation with a fire feather.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t2 -->

<!-- campaign ice-kit-ice-t1 -->
## Ice kit · ice-t1

**Diagnostic replay, no fresh credit.** 4 verified, 2 expected blocks, 0 failures, 0 missing receipts.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `225445259120671` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t1.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [Q01 · Quest progress](../test-reports/Q01.md)

Read the journal and preserve the current stage through preparation and reload.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. The expected `Mining below 50` block occurred 1 time with a verified reload. The expected `Prayer below 43` block occurred 1 time with a verified reload.

### [clean · Clean controls](../test-reports/clean.md)

Check the selected route on an active quest with the planned supplies.

2 reached the Entrana route with ice gloves. 1 reached eel preparation with a fire feather.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t1 -->
