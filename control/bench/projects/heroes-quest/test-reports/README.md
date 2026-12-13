# Heroes’ Quest test results

## [Ice gloves resupply timeout](../stage-reports/ice-gloves.md#minimum-prayer-resupply-timeout)

[Q01](Q01.md#ice-gloves-resupply-timeout) · [Black Arm seed 265301345312085](../evidence/ice-gloves-prayer2.json#L3-L10). Both retreats reached the west side. The [second resupply stopped while waiting for fresh state](../evidence/ice-gloves-prayer2.json#L1387-L1393). Zero fresh passes.

## Minimum Prayer · first attempt

[Fixture 265301345312085](../evidence/ice-gloves-prayer43.json) in campaign 193 on [d750200](https://github.com/notdiogenes/rs-sdk/commit/d750200a1f8cf1b9dfd62ee3daf34915a97ffcd0) starts at J1 with 43 Prayer inside the cavern. The [controller](../../../../tasks/quests/heroes-quest.ts) requested journal 7363 at tick 10 in combat. The SDK timed out at 27. The verifier tried to read a missing `status` field from the failed event. The run ended before the Queen encounter, with no checkpoint or fresh credit. Repeat on the same seed after repairing the journal retry and diagnostic.

## [Scoped meal replays](../stage-reports/ice-kit.md#scoped-meal-replays)

[I02 results](I02.md#scoped-meal-replays) for Rellekka lobster, Karamja pot, Entrana egg, and Cooking Guild hat. Each replay used its original campaign and fixture seeds and verified the eighth meal after reload. Zero fresh credit.

## [Four coin replays](../stage-reports/ice-kit.md#scoped-coin-replays)

[Inventory, bank, citizens and Rogue](I02.md#scoped-coin-replays) · [NPC timing](T01.md#scoped-coin-replays). All four earlier cases passed on their original seeds. [The audit label defect](https://github.com/notdiogenes/rs-sdk/issues/193#issuecomment-7651948105) affects the item name attached to a slot. The bank contents, purchase, travel cost and saved balances reconcile.

## [Ice gloves · clean replay](../stage-reports/ice-gloves.md)

[Clean case](clean.md#ice-gloves) · [Receipt](../evidence/ice-gloves-glove02.json). One credited pickup, five return landings and a west-side reload with one pair of gloves and zero Prayer. The clean case started at 99 Prayer. Full qualification remains pending.

## [Interrupted stall diagnostic](../stage-reports/ice-kit.md#interrupted-stall-diagnostic)

[I02](I02.md#interrupted-stall-diagnostic) · [Initial verifier failure](../evidence/diagnostics/ice-kit-interruption-01.json) · [Revised probe passed](../evidence/diagnostics/ice-kit-interruption-02.json). One guard interrupted the first attempt. After the retreat and wait, the player obtained and cooked one lobster. All eight meals survived reload. Zero fresh credit.

## [Preflight through acceptance · PA9](../stage-reports/preflight--accept.md)

[13 fresh passes](../evidence/preflight--accept-pa9.json) on `c211d1f`. Each account passed preflight and applied in one invocation, then reloaded at J1 with 55 points. [Repeated death](C01.md) · [Stale choice](D01.md) · [Full pack](I01.md).

## [Apply to Achietties · A9](../stage-reports/accept.md)

[14 fresh passes](../evidence/accept-a9.json) on `77a34e3`. Both gangs reached J1 with 55 points. [Two deaths](C01.md), [stale dialogue](D01.md), [a full pack](I01.md) and [a restart](R01.md) all preserved the required outcome on reload. [Scope comparison](../accept-scope-impact.json).

## [Guarded Rellekka stall](../stage-reports/ice-kit.md#guarded-rellekka-stall)

[I02](../test-reports/I02.md#guarded-rellekka-stall) · [Failure](../evidence/ice-kit-viking6.json) · [Targeted pass](../evidence/ice-kit-viking7.json). Seven meals became eight through theft and cooking. The full ice kit survived reload. Fresh campaign pending.

## [Ice lair · campaign seed 193](../stage-reports/ice-lair.md)

Three diagnostic passes on `4991e13`. Three earlier failures retained. No expected refusals or fresh credit in these replays.

| Test | What happened | Receipts |
| --- | --- | --- |
| [Clean traversal](clean.md#ice-lair) | One missing module and two logout failures preceded a verified reload after all five crossings. | [01](../evidence/ice-lair-lair01.json) · [02](../evidence/ice-lair-lair02.json) · [03](../evidence/ice-lair-lair03.json) · [04](../evidence/ice-lair-lair04.json) |
| [N01](N01.md#ice-lair) · [Q01](Q01.md#ice-lair) | Resumed on the last landing. No duplicated crossing. J1 and 55 quest points survived reload. | [05](../evidence/ice-lair-lair05.json) |
| [N01](N01.md#ice-lair) · [N02](N02.md#ice-lair) | Recovered after a walk produced no movement and verified the saved cavern position. | [06](../evidence/ice-lair-lair06.json) |

<!-- campaign ice-kit-ice8 -->
## [Ice kit · ice8](../stage-reports/ice-kit.md)

**In progress, zero fresh credit.** Fresh campaign · 8 passed · 0 expected refusals · 1 failed · 472 outstanding.

[Receipts and checksums](../evidence/ice-kit-ice8.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `281430916079261` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-ice8 -->

<!-- campaign rockslide-rs1 -->
## [Rockslide · rs1](../stage-reports/rockslide.md)

**In progress, zero fresh credit.** 12 passed, 1 expected refusal, 0 failures, 7 outstanding.

[Receipts and checksums](../evidence/rockslide-rs1.json) · candidate `541ae11d389762d11cb4ff9f60a2c080ffb72217` · seed `75911718789007` · Bun 1.3.14 · 400 ms ticks.
<!-- end rockslide-rs1 -->

<!-- campaign ice-kit-viking5 -->
## [Ice kit · viking5](../stage-reports/ice-kit.md)

**Gate reset to 0/10.** 0 passed, 0 expected refusals, 1 failure, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-viking5.json) · candidate `1a59ef2ae1b4bbfa319668471a34b470422e600e` · seed `281430916079261` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-viking5 -->













<!-- campaign ice-kit-castle3 -->
## [Ice kit · castle3](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-castle3.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `138362884145047` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-castle3 -->

<!-- campaign rockslide-slidevisible -->
## [Rockslide · slidevisible](../stage-reports/rockslide.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slidevisible.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.
<!-- end rockslide-slidevisible -->

<!-- campaign rockslide-slideagain -->
## [Rockslide · slideagain](../stage-reports/rockslide.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slideagain.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.
<!-- end rockslide-slideagain -->

<!-- campaign rockslide-slideroom0 -->
## [Rockslide · slideroom0](../stage-reports/rockslide.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slideroom0.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.
<!-- end rockslide-slideroom0 -->

<!-- campaign rockslide-slideroom2 -->
## [Rockslide · slideroom2](../stage-reports/rockslide.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slideroom2.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.
<!-- end rockslide-slideroom2 -->

<!-- campaign rockslide-slideroom1 -->
## [Rockslide · slideroom1](../stage-reports/rockslide.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slideroom1.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.
<!-- end rockslide-slideroom1 -->

<!-- campaign rockslide-slidebank -->
## [Rockslide · slidebank](../stage-reports/rockslide.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slidebank.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.
<!-- end rockslide-slidebank -->

<!-- campaign ice-kit-loss3 -->
## [Ice kit · loss3](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-loss3.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `171584770736408` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-loss3 -->

<!-- campaign ice-kit-rogue3 -->
## [Ice kit · rogue3](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-rogue3.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `138362884145047` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-rogue3 -->

<!-- campaign rockslide-slideworn -->
## [Rockslide · slideworn](../stage-reports/rockslide.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slideworn.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.
<!-- end rockslide-slideworn -->

<!-- campaign rockslide-slidepack -->
## [Rockslide · slidepack](../stage-reports/rockslide.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slidepack.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.
<!-- end rockslide-slidepack -->

<!-- campaign rockslide-slidestale -->
## [Rockslide · slidestale](../stage-reports/rockslide.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slidestale.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.
<!-- end rockslide-slidestale -->

<!-- campaign rockslide-slidehidden -->
## [Rockslide · slidehidden](../stage-reports/rockslide.md)

**Gate reset to 0/10.** 0 passed, 0 expected refusals, 1 failure, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slidehidden.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.
<!-- end rockslide-slidehidden -->

<!-- campaign rockslide-slidelate -->
## [Rockslide · slidelate](../stage-reports/rockslide.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slidelate.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.
<!-- end rockslide-slidelate -->

<!-- campaign rockslide-slidereject -->
## [Rockslide · slidereject](../stage-reports/rockslide.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slidereject.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.
<!-- end rockslide-slidereject -->

<!-- campaign rockslide-slideprotected -->
## [Rockslide · slideprotected](../stage-reports/rockslide.md)

**Diagnostic replay, zero fresh credit.** 0 passed, 1 expected refusal, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slideprotected.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.
<!-- end rockslide-slideprotected -->

<!-- campaign rockslide-slidelow -->
## [Rockslide · slidelow](../stage-reports/rockslide.md)

**Diagnostic replay, zero fresh credit.** 0 passed, 1 expected refusal, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slidelow.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.
<!-- end rockslide-slidelow -->

<!-- campaign rockslide-sliderestart -->
## [Rockslide · sliderestart](../stage-reports/rockslide.md)

**Gate reset to 0/10.** 0 passed, 0 expected refusals, 1 failure, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-sliderestart.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.
<!-- end rockslide-sliderestart -->

<!-- campaign ice-kit-guild3 -->
## [Ice kit · guild3](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-guild3.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `180486114475335` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-guild3 -->

<!-- campaign rockslide-slidezero -->
## [Rockslide · slidezero](../stage-reports/rockslide.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slidezero.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.
<!-- end rockslide-slidezero -->

<!-- campaign rockslide-slideeast -->
## [Rockslide · slideeast](../stage-reports/rockslide.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slideeast.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.
<!-- end rockslide-slideeast -->

<!-- campaign rockslide-slideclean -->
## [Rockslide · slideclean](../stage-reports/rockslide.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slideclean.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.
<!-- end rockslide-slideclean -->

<!-- campaign ice-kit-pot3 -->
## [Ice kit · pot3](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-pot3.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `180486114475335` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-pot3 -->

<!-- campaign ice-kit-egg3 -->
## [Ice kit · egg3](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-egg3.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `180486114475335` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-egg3 -->

<!-- campaign preflight--accept-pa8 -->
## [Preflight through acceptance · pa8](../stage-reports/preflight--accept.md)

**Fresh gate passed.** 13 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight--accept-pa8.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `199097133885749` · Bun 1.3.14 · 400 ms ticks.
<!-- end preflight--accept-pa8 -->

<!-- campaign ice-kit-iron4 -->
## [Ice kit · iron4](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-iron4.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `138362884145047` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-iron4 -->



<!-- campaign ice-kit-bank3 -->
## [Ice kit · bank3](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-bank3.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `151090084698025` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-bank3 -->

<!-- campaign ice-kit-castle2 -->
## [Ice kit · castle2](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-castle2.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `138362884145047` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-castle2 -->

<!-- campaign preflight--accept-rp8277472082445944 -->
## [Preflight through acceptance · rp8277472082445944](../stage-reports/preflight--accept.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight--accept-rp8277472082445944.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `155616524585165` · Bun 1.3.14 · 400 ms ticks.
<!-- end preflight--accept-rp8277472082445944 -->

<!-- campaign preflight--accept-rp852887566430338 -->
## [Preflight through acceptance · rp852887566430338](../stage-reports/preflight--accept.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight--accept-rp852887566430338.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `155616524585165` · Bun 1.3.14 · 400 ms ticks.
<!-- end preflight--accept-rp852887566430338 -->

<!-- campaign accept-a8 -->
## [Apply to Achietties · a8](../stage-reports/accept.md)

**Fresh gate passed.** 14 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/accept-a8.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `69413635007103` · Bun 1.3.14 · 400 ms ticks.
<!-- end accept-a8 -->

<!-- campaign ice-kit-citizen3 -->
## [Ice kit · citizen3](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-citizen3.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `151090084698025` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-citizen3 -->

<!-- campaign ice-kit-purse3 -->
## [Ice kit · purse3](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-purse3.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `151090084698025` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-purse3 -->



<!-- campaign ice-kit-loss2 -->
## [Ice kit · loss2](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-loss2.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `171584770736408` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-loss2 -->









<!-- campaign preflight-p12 -->
## [Preflight · p12](../stage-reports/preflight.md)

**Fresh gate passed.** 10 passed, 5 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight-p12.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `159662795222871` · Bun 1.3.14 · 400 ms ticks.
<!-- end preflight-p12 -->

<!-- campaign ice-kit-guild2 -->
## [Ice kit · guild2](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-guild2.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `180486114475335` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-guild2 -->

<!-- campaign ice-kit-rogue2 -->
## [Ice kit · rogue2](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-rogue2.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `138362884145047` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-rogue2 -->

<!-- campaign ice-kit-bank2 -->
## [Ice kit · bank2](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-bank2.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `151090084698025` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-bank2 -->

<!-- campaign ice-kit-iron3 -->
## [Ice kit · iron3](../stage-reports/ice-kit.md)

**Gate reset to 0/10.** 0 passed, 0 expected refusals, 1 failure, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-iron3.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `138362884145047` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-iron3 -->

<!-- campaign ice-kit-citizen2 -->
## [Ice kit · citizen2](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-citizen2.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `151090084698025` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-citizen2 -->

<!-- campaign ice-kit-purse2 -->
## [Ice kit · purse2](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-purse2.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `151090084698025` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-purse2 -->





<!-- campaign preflight--accept-pa7 -->
## [Preflight through acceptance · pa7](../stage-reports/preflight--accept.md)

**Fresh gate passed.** 13 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight--accept-pa7.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `40322611248505` · Bun 1.3.14 · 400 ms ticks.
<!-- end preflight--accept-pa7 -->

<!-- campaign preflight--accept-r7277472082445944 -->
## [Preflight through acceptance · r7277472082445944](../stage-reports/preflight--accept.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight--accept-r7277472082445944.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `155616524585165` · Bun 1.3.14 · 400 ms ticks.
<!-- end preflight--accept-r7277472082445944 -->

<!-- campaign preflight--accept-r752887566430338 -->
## [Preflight through acceptance · r752887566430338](../stage-reports/preflight--accept.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight--accept-r752887566430338.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `155616524585165` · Bun 1.3.14 · 400 ms ticks.
<!-- end preflight--accept-r752887566430338 -->

<!-- campaign ice-kit-pot2 -->
## [Ice kit · pot2](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-pot2.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `180486114475335` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-pot2 -->

<!-- campaign accept-a7 -->
## [Apply to Achietties · a7](../stage-reports/accept.md)

**Fresh gate passed.** 14 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/accept-a7.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `221449615879511` · Bun 1.3.14 · 400 ms ticks.
<!-- end accept-a7 -->

<!-- campaign ice-kit-egg2 -->
## [Ice kit · egg2](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-egg2.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `180486114475335` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-egg2 -->

## Ice kit · iron2

**Interrupted on d564a86, zero fresh credit.** [Campaign 138362884145047, fixture 56543276241764](../evidence/iron-contested-pickup.json) recorded the rival taking the first drop and the player taking the replacement. The run stopped at user request after leaving the mine while raising funds for another meal. No handoff or reload.

<!-- campaign preflight-p11 -->
## [Preflight · p11](../stage-reports/preflight.md)

**Fresh gate passed.** 10 passed, 5 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight-p11.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `75128878244938` · Bun 1.3.14 · 400 ms ticks.
<!-- end preflight-p11 -->

<!-- campaign preflight-p10 -->
## [Preflight · p10](../stage-reports/preflight.md)

**Interrupted by user, zero fresh credit.** 9 passed, 5 expected refusals, 0 failures, 1 outstanding.

[Receipts and checksums](../evidence/preflight-p10.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `63375245918904` · Bun 1.3.14 · 400 ms ticks.
<!-- end preflight-p10 -->

<!-- campaign preflight-r9 -->
## [Preflight · r9](../stage-reports/preflight.md)

**Diagnostic replay, zero fresh credit.** 0 passed, 1 expected refusal, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight-r9.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `132364182464834` · Bun 1.3.14 · 400 ms ticks.
<!-- end preflight-r9 -->

<!-- campaign preflight-r9263538120439463 -->
## [Preflight · r9263538120439463](../stage-reports/preflight.md)

**Diagnostic replay, zero fresh credit.** 0 passed, 1 expected refusal, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight-r9263538120439463.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `260913981217417` · Bun 1.3.14 · 400 ms ticks.
<!-- end preflight-r9263538120439463 -->

<!-- campaign preflight-r974177953260155 -->
## [Preflight · r974177953260155](../stage-reports/preflight.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight-r974177953260155.json) · candidate `a192f5748509e0238e08b857d65416f7636b80a5` · seed `260913981217417` · Bun 1.3.14 · 400 ms ticks.
<!-- end preflight-r974177953260155 -->

<!-- campaign ice-kit-citizen -->
## [Ice kit · citizen](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-citizen.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `151090084698025` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-citizen -->

<!-- campaign preflight-p9 -->
## [Preflight · p9](../stage-reports/preflight.md)

**Gate reset to 0/10.** 9 passed, 4 expected refusals, 2 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight-p9.json) · candidate `d564a86b0d651857997de030a8254b6f4d62d56a` · seed `260913981217417` · Bun 1.3.14 · 400 ms ticks.
<!-- end preflight-p9 -->

<!-- campaign ice-kit-bank -->
## [Ice kit · bank](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-bank.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `151090084698025` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-bank -->



<!-- campaign preflight-r8 -->
## [Preflight · r8](../stage-reports/preflight.md)

**Diagnostic replay, zero fresh credit.** 0 passed, 1 expected refusal, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight-r8.json) · candidate `d564a86b0d651857997de030a8254b6f4d62d56a` · seed `132364182464834` · Bun 1.3.14 · 400 ms ticks.
<!-- end preflight-r8 -->

<!-- campaign ice-kit-purse -->
## [Ice kit · purse](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-purse.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `151090084698025` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-purse -->

<!-- campaign ice-kit-guild -->
## [Ice kit · guild](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-guild.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `180486114475335` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-guild -->

<!-- campaign ice-kit-loss -->
## [Ice kit · loss](../stage-reports/ice-kit.md)

**Gate reset to 0/10.** 0 passed, 0 expected refusals, 1 failure, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-loss.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `171584770736408` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-loss -->

<!-- campaign ice-kit-castle -->
## [Ice kit · castle](../stage-reports/ice-kit.md)

**Gate reset to 0/10.** 0 passed, 0 expected refusals, 1 failure, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-castle.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `138362884145047` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-castle -->

<!-- campaign ice-kit-pot -->
## [Ice kit · pot](../stage-reports/ice-kit.md)

**Gate reset to 0/10.** 0 passed, 0 expected refusals, 1 failure, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-pot.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `180486114475335` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-pot -->

<!-- campaign ice-kit-egg -->
## [Ice kit · egg](../stage-reports/ice-kit.md)

**Gate reset to 0/10.** 0 passed, 0 expected refusals, 1 failure, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-egg.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `180486114475335` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-egg -->

<!-- campaign ice-kit-rogue -->
## [Ice kit · rogue](../stage-reports/ice-kit.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-rogue.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `138362884145047` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-rogue -->

<!-- campaign ice-kit-iron -->
## [Ice kit · iron](../stage-reports/ice-kit.md)

**Gate reset to 0/10.** 0 passed, 0 expected refusals, 1 failure, 0 outstanding.

[Receipts and checksums](../evidence/ice-kit-iron.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `138362884145047` · Bun 1.3.14 · 400 ms ticks.
<!-- end ice-kit-iron -->

<!-- campaign preflight--accept-pa4 -->
## [Preflight through acceptance · pa4](../stage-reports/preflight--accept.md)

**Fresh gate passed.** 13 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight--accept-pa4.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `194877394333019` · Bun 1.3.14 · 400 ms ticks.
<!-- end preflight--accept-pa4 -->

<!-- campaign preflight--accept-rp277472082445944 -->
## [Preflight through acceptance · rp277472082445944](../stage-reports/preflight--accept.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight--accept-rp277472082445944.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `155616524585165` · Bun 1.3.14 · 400 ms ticks.
<!-- end preflight--accept-rp277472082445944 -->

<!-- campaign preflight--accept-rp52887566430338 -->
## [Preflight through acceptance · rp52887566430338](../stage-reports/preflight--accept.md)

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight--accept-rp52887566430338.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `155616524585165` · Bun 1.3.14 · 400 ms ticks.
<!-- end preflight--accept-rp52887566430338 -->

<!-- campaign accept-a4 -->
## [Apply to Achietties · a4](../stage-reports/accept.md)

**Fresh gate passed.** 14 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/accept-a4.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `2407564110997` · Bun 1.3.14 · 400 ms ticks.
<!-- end accept-a4 -->

<!-- campaign preflight-p8 -->
## [Preflight · p8](../stage-reports/preflight.md)

**Fresh gate passed.** 10 passed, 5 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight-p8.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `89696702193458` · Bun 1.3.14 · 400 ms ticks.
<!-- end preflight-p8 -->

<!-- campaign preflight-r7 -->
## [Preflight · r7](../stage-reports/preflight.md)

**Diagnostic replay, zero fresh credit.** 0 passed, 1 expected refusal, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/preflight-r7.json) · candidate `e111c59fd8cadbc1b22fa6af98da70dfe7bb415d` · seed `132364182464834` · Bun 1.3.14 · 400 ms ticks.
<!-- end preflight-r7 -->

## Interrupted iron replay on 9275d58

[Fixture 56543276241764 and checksums](../evidence/ice-kit-interrupted-iron.json) · I02 · exit 130 · no receipt or fresh credit. The rival took the first iron pickaxe at engine tick 362. The player collected the second at 567. The verifier rejected six drop checks for two defeats. Four negative checks followed the creature going dormant. The return journey then recorded three unavailable crossings at 3443,3457. The invalid drop history could no longer pass, so the run was stopped. Replay both the loss and the return after correcting the controller and gate route.

## Interrupted replays

[Observed gains and checksums](../evidence/ice-kit-interrupted-replays.json) · no fresh credit. Fixture 209507206275072 died at tick 115, respawned at 122, recovered a bronze pickaxe and reached 396 of 440 coins. Fixture 94243606100098 acquired the Karamja pot and reached the hopper. Its last dispatched action was at tick 194. The workspace stopped before final verification. No handoff or reload is credited. Both scenarios require new runs.

## Interrupted mine approach on 31ae200

[Fixture 56543276241764 and checksums](../evidence/ice-kit-interrupted-mine.json) · I02 · 0 fresh credit · exit 130. The controller tried to reach 2770,4591 and stopped at 2789,4594 on all 23 recorded attempts. It gained no tool. The [reward door](../../../../../server/content/scripts/quests/quest_hauntedmine/scripts/hauntedmine_crystals.rs2) requires a key on entry. The isolated fixture had no key or alternative provider. The run was stopped. It has no final receipt, handoff or reload. Verify an accessible encounter on replay.

[Preflight](../stage-reports/preflight.md) · [Run evidence](../evidence/preflight.json) · [Pending cases](../suite.json)

- [clean · Clean controls](clean.md)
- [I01 · Full backpack](I01.md)
- [R02 · Stale reading](R02.md)
- [Q01 · Quest prerequisites](Q01.md)

<!-- campaign preflight-p2 -->
## [Preflight · p2](../stage-reports/preflight.md)

**10/10 fresh passes.** 10 verified, 5 expected blocks, 0 failures, 0 missing receipts. [Evidence](../evidence/preflight-p2.json) · [Coverage](../suite.json)

- [I01 · Backpack capacity](I01.md)
- [Q01 · Quest prerequisites and journal](Q01.md)
- [R02 · Stale state](R02.md)
- [clean · Clean controls](clean.md)
<!-- end preflight-p2 -->

- [C01 · Acceptance diagnostics](C01.md)

<!-- campaign preflight-p3 -->
## [Preflight · p3](../stage-reports/preflight.md)

**10/10 fresh passes.** 10 verified, 5 expected blocks, 0 failures, 0 missing receipts. [Evidence](../evidence/preflight-p3.json) · [Coverage](../suite.json)

- [I01 · Backpack capacity](I01.md)
- [Q01 · Quest prerequisites and journal](Q01.md)
- [R02 · Stale state](R02.md)
- [clean · Clean controls](clean.md)
<!-- end preflight-p3 -->

<!-- campaign accept-a1 -->
## [Accept the quest · a1](../stage-reports/accept.md)

**10/10 fresh passes.** 12 verified, 0 expected blocks, 0 failures, 0 missing receipts. [Evidence](../evidence/accept-a1.json) · [Coverage](../suite.json)

- [A01 · Talk without effect](A01.md)
- [C01 · Death during application](C01.md)
- [D01 · Stale application choice](D01.md)
- [I01 · Backpack capacity](I01.md)
- [N01 · Approach to the guild](N01.md)
- [N02 · Travel without arrival](N02.md)
- [Q01 · Journal handoff](Q01.md)
- [R01 · Restart after application](R01.md)
- [R02 · Stale state](R02.md)
- [T01 · Missing quest giver](T01.md)
- [clean · Clean controls](clean.md)
<!-- end accept-a1 -->

<!-- campaign preflight--accept-pa1 -->
## [Preflight → acceptance · pa1](../stage-reports/preflight--accept.md)

**Gate reset to 0/10.** 9 verified, 0 expected blocks, 2 failures, 0 missing receipts. [Evidence](../evidence/preflight--accept-pa1.json) · [Coverage](../suite.json)

- [A01 · Talk without effect](A01.md)
- [C01 · Death during application](C01.md)
- [D01 · Stale application choice](D01.md)
- [I01 · Backpack capacity](I01.md)
- [N01 · Approach to the guild](N01.md)
- [N02 · Travel without arrival](N02.md)
- [Q01 · Journal handoff](Q01.md)
- [R02 · Stale state](R02.md)
- [T01 · Missing quest giver](T01.md)
- [clean · Clean controls](clean.md)
<!-- end preflight--accept-pa1 -->

<!-- campaign preflight-p4 -->
## [Preflight · p4](../stage-reports/preflight.md)

**10/10 fresh passes.** 10 verified, 5 expected blocks, 0 failures, 0 missing receipts. [Evidence](../evidence/preflight-p4.json) · [Coverage](../suite.json)

- [I01 · Backpack capacity](I01.md)
- [Q01 · Quest prerequisites and journal](Q01.md)
- [R02 · Stale state](R02.md)
- [clean · Clean controls](clean.md)
<!-- end preflight-p4 -->

<!-- campaign accept-a2 -->
## [Accept the quest · a2](../stage-reports/accept.md)

**10/10 fresh passes.** 14 verified, 0 expected blocks, 0 failures, 0 missing receipts. [Evidence](../evidence/accept-a2.json) · [Coverage](../suite.json)

- [A01 · Talk without effect](A01.md)
- [C01 · Death during application](C01.md)
- [D01 · Stale application choice](D01.md)
- [I01 · Backpack capacity](I01.md)
- [N01 · Approach to the guild](N01.md)
- [N02 · Travel without arrival](N02.md)
- [Q01 · Journal handoff](Q01.md)
- [R01 · Restart after application](R01.md)
- [R02 · Stale state](R02.md)
- [T01 · Missing quest giver](T01.md)
- [clean · Clean controls](clean.md)
<!-- end accept-a2 -->

<!-- campaign preflight--accept-retry-zero -->
## [Preflight → acceptance · retry-zero](../stage-reports/preflight--accept.md)

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts. [Evidence](../evidence/preflight--accept-retry-zero.json) · [Coverage](../suite.json)

- [A01 · Talk without effect](A01.md)
<!-- end preflight--accept-retry-zero -->

<!-- campaign preflight--accept-retry-clean -->
## [Preflight → acceptance · retry-clean](../stage-reports/preflight--accept.md)

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts. [Evidence](../evidence/preflight--accept-retry-clean.json) · [Coverage](../suite.json)

- [clean · Clean controls](clean.md)
<!-- end preflight--accept-retry-clean -->

<!-- campaign preflight--accept-pa2 -->
## [Preflight → acceptance · pa2](../stage-reports/preflight--accept.md)

**10/10 fresh passes.** 13 verified, 0 expected blocks, 0 failures, 0 missing receipts. [Evidence](../evidence/preflight--accept-pa2.json) · [Coverage](../suite.json)

- [A01 · Talk without effect](A01.md)
- [C01 · Death during application](C01.md)
- [D01 · Stale application choice](D01.md)
- [I01 · Backpack capacity](I01.md)
- [N01 · Approach to the guild](N01.md)
- [N02 · Travel without arrival](N02.md)
- [Q01 · Journal handoff](Q01.md)
- [R02 · Stale state](R02.md)
- [T01 · Missing quest giver](T01.md)
- [clean · Clean controls](clean.md)
<!-- end preflight--accept-pa2 -->

<!-- campaign ice-kit-ice-t1 -->
## [Ice kit · ice-t1](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 4 verified, 2 expected blocks, 0 failures, 0 missing receipts.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `225445259120671` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t1.json)

- [Q01 · Quest progress](Q01.md)
- [clean · Clean controls](clean.md)
<!-- end ice-kit-ice-t1 -->

<!-- campaign ice-kit-ice-t2 -->
## [Ice kit · ice-t2](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 8 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `160673853399110` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t2.json)

- [A01 · Action without effect](A01.md)
- [D01 · Dialogue](D01.md)
- [I02 · Supply fallback](I02.md)
- [R01 · Delayed effect](R01.md)
- [clean · Clean controls](clean.md)
<!-- end ice-kit-ice-t2 -->

<!-- campaign ice-kit-ice-t3 -->
## [Ice kit · ice-t3](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 5 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `62133981428184` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t3.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t3 -->

<!-- campaign ice-kit-ice-t4 -->
## [Ice kit · ice-t4](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 6 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `87045814292326` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t4.json)

- [I01 · Space and retention](I01.md)
- [N01 · Approach](N01.md)
- [N02 · Movement setback](N02.md)
- [R02 · Stale state](R02.md)
- [clean · Clean controls](clean.md)
<!-- end ice-kit-ice-t4 -->

<!-- campaign ice-kit-ice-t7 -->
## [Ice kit · ice-t7](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 3 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `43447654438122` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t7.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t7 -->

<!-- campaign ice-kit-ice-t5 -->
## [Ice kit · ice-t5](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 2 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `236793884522804` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t5.json)

- [C01 · Death and recovery](C01.md)
- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t5 -->

<!-- campaign ice-kit-ice-t8 -->
## [Ice kit · ice-t8](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 2 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `65483662600539` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t8.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t8 -->

<!-- campaign ice-kit-ice-t9a -->
## [Ice kit · ice-t9a](../stage-reports/ice-kit.md)

**Diagnostic replay with 1 failed attempt.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t9a.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t9a -->

<!-- campaign ice-kit-ice-t9b -->
## [Ice kit · ice-t9b](../stage-reports/ice-kit.md)

**Diagnostic replay with 1 failed attempt.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t9b.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t9b -->

<!-- campaign ice-kit-ice-t9c -->
## [Ice kit · ice-t9c](../stage-reports/ice-kit.md)

**Diagnostic replay with 1 failed attempt.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t9c.json)

- [I02 · Supply fallback](I02.md)
- [T01 · Missing target](T01.md)
<!-- end ice-kit-ice-t9c -->

<!-- campaign ice-kit-ice-t6a -->
## [Ice kit · ice-t6a](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `171584770736408` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t6a.json)

- [C01 · Death and recovery](C01.md)
- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t6a -->

<!-- campaign ice-kit-ice-t10a -->
## [Ice kit · ice-t10a](../stage-reports/ice-kit.md)

**Diagnostic replay with 1 failed attempt.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `49e6318901ab398e70d7396e98a2a06817bf1b58` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t10a.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t10a -->

<!-- campaign ice-kit-ice-t10c -->
## [Ice kit · ice-t10c](../stage-reports/ice-kit.md)

**Diagnostic replay with 1 failed attempt.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `49e6318901ab398e70d7396e98a2a06817bf1b58` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t10c.json)

- [I02 · Supply fallback](I02.md)
- [T01 · Missing target](T01.md)
<!-- end ice-kit-ice-t10c -->

<!-- campaign ice-kit-ice-t10b -->
## [Ice kit · ice-t10b](../stage-reports/ice-kit.md)

**Diagnostic replay with 1 failed attempt.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `49e6318901ab398e70d7396e98a2a06817bf1b58` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t10b.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t10b -->

<!-- campaign ice-kit-ice-t11a -->
## [Ice kit · ice-t11a](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `350d50bdb2eab4de879e2affacd43ace3449f693` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t11a.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t11a -->

<!-- campaign ice-kit-ice-t11c -->
## [Ice kit · ice-t11c](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `350d50bdb2eab4de879e2affacd43ace3449f693` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t11c.json)

- [I02 · Supply fallback](I02.md)
- [T01 · Missing target](T01.md)
<!-- end ice-kit-ice-t11c -->

<!-- campaign ice-kit-ice-t11b -->
## [Ice kit · ice-t11b](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `350d50bdb2eab4de879e2affacd43ace3449f693` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t11b.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t11b -->

<!-- campaign ice-kit-ice-t12a -->
## [Ice kit · ice-t12a](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `350d50bdb2eab4de879e2affacd43ace3449f693` · campaign seed `152172039171704` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t12a.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t12a -->

<!-- campaign ice-kit-ice-t13a -->
## [Ice kit · ice-t13a](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `350d50bdb2eab4de879e2affacd43ace3449f693` · campaign seed `195065259953603` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t13a.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t13a -->

<!-- campaign ice-kit-ice-t13b -->
## [Ice kit · ice-t13b](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `350d50bdb2eab4de879e2affacd43ace3449f693` · campaign seed `195065259953603` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t13b.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t13b -->

<!-- campaign ice-kit-ice-t12b -->
## [Ice kit · ice-t12b](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `350d50bdb2eab4de879e2affacd43ace3449f693` · campaign seed `152172039171704` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t12b.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t12b -->

<!-- campaign ice-kit-ice-t14a -->
## [Ice kit · ice-t14a](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `b224c4932ab5a9e0e5f1dc45d27a27a79338ce0f` · campaign seed `180486114475335` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t14a.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t14a -->

<!-- campaign ice-kit-ice-t14b -->
## [Ice kit · ice-t14b](../stage-reports/ice-kit.md)

**Diagnostic replay with 1 failed attempts.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `b224c4932ab5a9e0e5f1dc45d27a27a79338ce0f` · campaign seed `180486114475335` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t14b.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t14b -->

<!-- campaign ice-kit-ice-t6b -->
## [Ice kit · ice-t6b](../stage-reports/ice-kit.md)

**Diagnostic replay with 1 failed attempts.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `171584770736408` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t6b.json)

- [C01 · Death and recovery](C01.md)
- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t6b -->

<!-- campaign ice-kit-ice-t14c -->
## [Ice kit · ice-t14c](../stage-reports/ice-kit.md)

**Diagnostic replay with 1 failed attempts.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `b224c4932ab5a9e0e5f1dc45d27a27a79338ce0f` · campaign seed `180486114475335` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t14c.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t14c -->

<!-- campaign ice-kit-ice-t14d -->
## [Ice kit · ice-t14d](../stage-reports/ice-kit.md)

**Diagnostic replay with 1 failed attempts.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `b224c4932ab5a9e0e5f1dc45d27a27a79338ce0f` · campaign seed `180486114475335` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t14d.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t14d -->

<!-- campaign ice-kit-ice-t17a -->
## [Ice kit · ice-t17a](../stage-reports/ice-kit.md)

**Diagnostic replay with 1 failed attempts.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `31ae200b028e14958d741ea56a79e4c606b6e51c` · campaign seed `138362884145047` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t17a.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t17a -->

<!-- campaign preflight-p5 -->
## [Preflight · p5](../stage-reports/preflight.md)

**Provisional receipts, no fresh credit.** 9 verified, 5 expected blocks, 0 failures, 1 missing receipt. [Evidence](../evidence/preflight-p5.json) · [Coverage](../suite.json)

- [I01 · Backpack capacity](I01.md)
- [Q01 · Quest prerequisites and journal](Q01.md)
- [R02 · Stale state](R02.md)
- [clean · Clean controls](clean.md)
<!-- end preflight-p5 -->

<!-- campaign ice-kit-ice-t16a -->
## [Ice kit · ice-t16a](../stage-reports/ice-kit.md)

**Diagnostic replay with 1 failed attempts.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `31ae200b028e14958d741ea56a79e4c606b6e51c` · campaign seed `180486114475335` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t16a.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t16a -->

<!-- campaign preflight-p6 -->
## [Preflight · p6](../stage-reports/preflight.md)

**10/10 fresh passes.** 10 verified, 5 expected blocks, 0 failures, 0 missing receipts. [Evidence](../evidence/preflight-p6.json) · [Coverage](../suite.json)

- [I01 · Backpack capacity](I01.md)
- [Q01 · Quest prerequisites and journal](Q01.md)
- [R02 · Stale state](R02.md)
- [clean · Clean controls](clean.md)
<!-- end preflight-p6 -->

<!-- campaign accept-a3 -->
## [Accept the quest · a3](../stage-reports/accept.md)

**10/10 fresh passes.** 14 verified, 0 expected blocks, 0 failures, 0 missing receipts. [Evidence](../evidence/accept-a3.json) · [Coverage](../suite.json)

- [A01 · Talk without effect](A01.md)
- [C01 · Death during application](C01.md)
- [D01 · Stale application choice](D01.md)
- [I01 · Backpack capacity](I01.md)
- [N01 · Approach to the guild](N01.md)
- [N02 · Travel without arrival](N02.md)
- [Q01 · Journal handoff](Q01.md)
- [R01 · Restart after application](R01.md)
- [R02 · Stale state](R02.md)
- [T01 · Missing quest giver](T01.md)
- [clean · Clean controls](clean.md)
<!-- end accept-a3 -->

<!-- campaign preflight--accept-r3talk -->
## [Preflight → acceptance · r3talk](../stage-reports/preflight--accept.md)

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts. [Evidence](../evidence/preflight--accept-r3talk.json) · [Coverage](../suite.json)

- [A01 · Talk without effect](A01.md)
<!-- end preflight--accept-r3talk -->

<!-- campaign preflight--accept-r3clean -->
## [Preflight → acceptance · r3clean](../stage-reports/preflight--accept.md)

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts. [Evidence](../evidence/preflight--accept-r3clean.json) · [Coverage](../suite.json)

- [clean · Clean controls](clean.md)
<!-- end preflight--accept-r3clean -->

<!-- campaign preflight--accept-pa3 -->
## [Preflight → acceptance · pa3](../stage-reports/preflight--accept.md)

**10/10 fresh passes.** 13 verified, 0 expected blocks, 0 failures, 0 missing receipts. [Evidence](../evidence/preflight--accept-pa3.json) · [Coverage](../suite.json)

- [A01 · Talk without effect](A01.md)
- [C01 · Death during application](C01.md)
- [D01 · Stale application choice](D01.md)
- [I01 · Backpack capacity](I01.md)
- [N01 · Approach to the guild](N01.md)
- [N02 · Travel without arrival](N02.md)
- [Q01 · Journal handoff](Q01.md)
- [R02 · Stale state](R02.md)
- [T01 · Missing quest giver](T01.md)
- [clean · Clean controls](clean.md)
<!-- end preflight--accept-pa3 -->

<!-- campaign ice-kit-ice-t19a -->
## [Ice kit · ice-t19a](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · campaign seed `180486114475335` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t19a.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t19a -->

<!-- campaign ice-kit-ice-t19b -->
## [Ice kit · ice-t19b](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · campaign seed `180486114475335` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t19b.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t19b -->

<!-- campaign ice-kit-ice-t21a -->
## [Ice kit · ice-t21a](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t21a.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t21a -->

<!-- campaign ice-kit-ice-t21b -->
## [Ice kit · ice-t21b](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t21b.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t21b -->

<!-- campaign ice-kit-ice-t21c -->
## [Ice kit · ice-t21c](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · campaign seed `151090084698025` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t21c.json)

- [I02 · Supply fallback](I02.md)
- [T01 · Missing target](T01.md)
<!-- end ice-kit-ice-t21c -->

<!-- campaign ice-kit-ice-t18a -->
## [Ice kit · ice-t18a](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · campaign seed `138362884145047` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t18a.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t18a -->

<!-- campaign ice-kit-ice-t22a -->
## [Ice kit · ice-t22a](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `9275d582cc7898191d16944aa5dc82a4bdf8543f` · campaign seed `180486114475335` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t22a.json)

- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t22a -->

<!-- campaign ice-kit-ice-t20a -->
## [Ice kit · ice-t20a](../stage-reports/ice-kit.md)

**Diagnostic replay, no fresh credit.** 1 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · campaign seed `171584770736408` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t20a.json)

- [C01 · Death and recovery](C01.md)
- [I02 · Supply fallback](I02.md)
<!-- end ice-kit-ice-t20a -->

<!-- campaign ice-kit-ice-t18b -->
## [Ice kit · ice-t18b](../stage-reports/ice-kit.md)

**Diagnostic replay with 1 failed attempts.** 0 verified, 0 expected blocks. No fresh credit.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · campaign seed `138362884145047` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t18b.json)

- [I02 · Supply fallback](I02.md)
- [T01 · Missing target](T01.md)
<!-- end ice-kit-ice-t18b -->

<!-- campaign preflight-p7 -->
## [Preflight · p7](../stage-reports/preflight.md)

**Gate reset to 0/10.** 10 verified, 4 expected blocks, 1 failure, 0 missing receipts. [Evidence](../evidence/preflight-p7.json) · [Coverage](../suite.json)

- [I01 · Backpack capacity](I01.md)
- [Q01 · Quest prerequisites and journal](Q01.md)
- [R02 · Stale state](R02.md)
- [clean · Clean controls](clean.md)
<!-- end preflight-p7 -->

## Fire feather · 219570054184939

**Fresh campaign passed.** 15 fresh passes, 3 expected refusals, 0 failures and 0 incomplete cases.

[Stage report](../stage-reports/fire-feather.md#fresh-campaign-219570054184939) · [A01](A01.md#fire-feather-campaign-219570054184939) · [C01](C01.md#fire-feather-campaign-219570054184939) · [I01](I01.md#fire-feather-campaign-219570054184939) · [I02](I02.md#fire-feather-campaign-219570054184939) · [N01](N01.md#fire-feather-campaign-219570054184939) · [N02](N02.md#fire-feather-campaign-219570054184939) · [Q01](Q01.md#fire-feather-campaign-219570054184939) · [R01](R01.md#fire-feather-campaign-219570054184939) · [R02](R02.md#fire-feather-campaign-219570054184939) · [T01](T01.md#fire-feather-campaign-219570054184939) · [clean](clean.md#fire-feather-campaign-219570054184939)
