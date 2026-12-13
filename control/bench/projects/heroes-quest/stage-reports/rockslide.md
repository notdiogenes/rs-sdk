# Rockslide

## Main route · post-MVP

[Clean replay](../evidence/rockslide-mvp.json) passed at 400 ms on [47828f8](https://github.com/notdiogenes/rs-sdk/commit/47828f8f3ad1a3ccc12c1363bd8f389f32add91b). The fresh login retained J1, 55 QP, pickaxe 1265, eight meals and 43 Prayer at (2840, 3516, 0). This single replay earned zero fresh passes. Retain earlier failures and outstanding variants.

From the repository root with a packed engine, use campaign 193 and fixture 146472704908631.

```sh
out=$(mktemp -d ../heroes-stage.XXXXXXXX)
python3 -B control/bench/script-project/main.py run control/bench/projects/heroes-quest/suite.json rockslide "$out/check" --engine . --jobs 1 --seed 193 --fixture-seed 146472704908631
```

<!-- campaign rockslide-rs1 -->
## Rockslide · rs1

**In progress, zero fresh credit.** 12 passed, 1 expected refusal, 0 failures, 7 outstanding.

[Receipts and checksums](../evidence/rockslide-rs1.json) · candidate `541ae11d389762d11cb4ff9f60a2c080ffb72217` · seed `75911718789007` · Bun 1.3.14 · 400 ms ticks.

### [A01](../test-reports/A01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| mine-no-effect · phoenix | 119429429951901 | 23.42 | The first acknowledged Mine produced no movement. Rescanned the rock before retrying. Sent Mine on 2634 from (2837,3517) at tick 23. Confirmed the east tile at tick 31. Reloaded (2840,3516) P0 with pickaxe 1273, 8 meals, 43 Prayer, J1 and 55 points. |
| mine-rejected · black-arm | 138403326304328 | 24.65 | The first Mine was rejected. Retried from the west. Sent Mine on 2634 from (2837,3517) at tick 22. Confirmed the east tile at tick 30. Reloaded (2840,3516) P0 with pickaxe 1271, 8 meals, 43 Prayer, J1 and 55 points. |

### [I01](../test-reports/I01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| slide-room-1 · black-arm | 109889974513189 | 20.22 | Kept the last free slot. Sent Mine on 2634 from (2837,3517) at tick 14. Confirmed the east tile at tick 22. Reloaded (2840,3516) P0 with pickaxe 1265, 8 meals, 43 Prayer, J1 and 55 points. |
| slide-room-2 · black-arm | 127873811647407 | 20.43 | Retained two free slots. Sent Mine on 2634 from (2837,3517) at tick 14. Confirmed the east tile at tick 22. Reloaded (2840,3516) P0 with pickaxe 1265, 8 meals, 43 Prayer, J1 and 55 points. |
| slide-protected · phoenix | 45182279763092 | 49.33 | Expected refusal for carried quest items fill the backpack. |
| slide-room-0 · black-arm | 19166102688202 | 88.07 | Started full and made one free slot. Sent Mine on 2634 from (2837,3517) at tick 180. Confirmed the east tile at tick 188. Reloaded (2840,3516) P0 with pickaxe 1265, 8 meals, 43 Prayer, J1 and 55 points. |

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| mine-pack · phoenix | 171298823762447 | 19.89 | Used the only pickaxe from the pack. Sent Mine on 2634 from (2837,3517) at tick 13. Confirmed the east tile at tick 21. Reloaded (2840,3516) P0 with pickaxe 1275, 8 meals, 43 Prayer, J1 and 55 points. |
| mine-bank · phoenix | 72504410243833 | 86.57 | Withdrew the only pickaxe from the bank. Sent Mine on 2634 from (2837,3517) at tick 180. Confirmed the east tile at tick 188. Reloaded (2840,3516) P0 with pickaxe 1275, 8 meals, 43 Prayer, J1 and 55 points. |
| mine-worn · black-arm | 116178514779277 | 21.41 | Used the worn pickaxe without removing it. Sent Mine on 2634 from (2837,3517) at tick 16. Confirmed the east tile at tick 24. Reloaded (2840,3516) P0 with pickaxe 1275, 8 meals, 43 Prayer, J1 and 55 points. |

### [N02](../test-reports/N02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| mine-no-effect · phoenix | 119429429951901 | 23.42 | The first acknowledged Mine produced no movement. Rescanned the rock before retrying. Sent Mine on 2634 from (2837,3517) at tick 23. Confirmed the east tile at tick 31. Reloaded (2840,3516) P0 with pickaxe 1273, 8 meals, 43 Prayer, J1 and 55 points. |

### [Q01](../test-reports/Q01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| mine-pack · phoenix | 171298823762447 | 19.89 | Used the only pickaxe from the pack. Sent Mine on 2634 from (2837,3517) at tick 13. Confirmed the east tile at tick 21. Reloaded (2840,3516) P0 with pickaxe 1275, 8 meals, 43 Prayer, J1 and 55 points. |

### [R01](../test-reports/R01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| restart-on-landing · phoenix | 15400736472763 | 27.26 | Stopped after landing and resumed from the east without another mine action. Sent Mine on 2634 from (2837,3517) at tick 15. Confirmed the east tile at tick 31. Reloaded (2840,3516) P0 with pickaxe 1265, 8 meals, 43 Prayer, J1 and 55 points. |

### [R02](../test-reports/R02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| slide-stale · black-arm | 57636789855302 | 22.36 | Waited for a fresh observation before mining. Sent Mine on 2634 from (2837,3517) at tick 15. Confirmed the east tile at tick 23. Reloaded (2840,3516) P0 with pickaxe 1269, 8 meals, 43 Prayer, J1 and 55 points. |

### [T01](../test-reports/T01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| slide-hidden · phoenix | 211860641027633 | 19.91 | Waited for the missing rock to reappear before mining. Sent Mine on 2634 from (2837,3517) at tick 14. Confirmed the east tile at tick 22. Reloaded (2840,3516) P0 with pickaxe 1267, 8 meals, 43 Prayer, J1 and 55 points. |

### [clean](../test-reports/clean.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · phoenix | 73746489025529 | 19.33 | Sent Mine on 2634 from (2837,3517) at tick 13. Confirmed the east tile at tick 21. Reloaded (2840,3516) P0 with pickaxe 1265, 8 meals, 43 Prayer, J1 and 55 points. |
<!-- end rockslide-rs1 -->

<!-- campaign rockslide-slidevisible -->
## Rockslide · slidevisible

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slidevisible.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.

### [T01](../test-reports/T01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| slide-hidden · phoenix | 163746007710984 | 23.66 | Waited for the missing rock to reappear before mining. Sent Mine on 2634 from (2837,3517) at tick 15. Confirmed the east tile at tick 23. Reloaded (2840,3516) P0 with pickaxe 1267, 8 meals, 43 Prayer, J1 and 55 points. |
<!-- end rockslide-slidevisible -->

<!-- campaign rockslide-slideagain -->
## Rockslide · slideagain

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slideagain.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.

### [R01](../test-reports/R01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| restart-on-landing · phoenix | 121044047488133 | 25.77 | Stopped after landing and resumed from the east without another mine action. Sent Mine on 2634 from (2837,3517) at tick 13. Confirmed the east tile at tick 30. Reloaded (2840,3516) P0 with pickaxe 1265, 8 meals, 43 Prayer, J1 and 55 points. |
<!-- end rockslide-slideagain -->

<!-- campaign rockslide-slideroom0 -->
## Rockslide · slideroom0

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slideroom0.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.

### [I01](../test-reports/I01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| slide-room-0 · black-arm | 237229868452537 | 89.12 | Started full and made one free slot. Sent Mine on 2634 from (2837,3517) at tick 179. Confirmed the east tile at tick 187. Reloaded (2840,3516) P0 with pickaxe 1265, 8 meals, 43 Prayer, J1 and 55 points. |
<!-- end rockslide-slideroom0 -->

<!-- campaign rockslide-slideroom2 -->
## Rockslide · slideroom2

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slideroom2.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.

### [I01](../test-reports/I01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| slide-room-2 · black-arm | 73079799645732 | 21.12 | Retained two free slots. Sent Mine on 2634 from (2837,3517) at tick 14. Confirmed the east tile at tick 22. Reloaded (2840,3516) P0 with pickaxe 1265, 8 meals, 43 Prayer, J1 and 55 points. |
<!-- end rockslide-slideroom2 -->

<!-- campaign rockslide-slideroom1 -->
## Rockslide · slideroom1

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slideroom1.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.

### [I01](../test-reports/I01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| slide-room-1 · black-arm | 205045871907708 | 22.29 | Kept the last free slot. Sent Mine on 2634 from (2837,3517) at tick 15. Confirmed the east tile at tick 23. Reloaded (2840,3516) P0 with pickaxe 1265, 8 meals, 43 Prayer, J1 and 55 points. |
<!-- end rockslide-slideroom1 -->

<!-- campaign rockslide-slidebank -->
## Rockslide · slidebank

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slidebank.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| mine-bank · phoenix | 25386325891887 | 87.92 | Withdrew the only pickaxe from the bank. Sent Mine on 2634 from (2837,3517) at tick 179. Confirmed the east tile at tick 187. Reloaded (2840,3516) P0 with pickaxe 1275, 8 meals, 43 Prayer, J1 and 55 points. |
<!-- end rockslide-slidebank -->

<!-- campaign rockslide-slideworn -->
## Rockslide · slideworn

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slideworn.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| mine-worn · black-arm | 263514953842571 | 21.18 | Used the worn pickaxe without removing it. Sent Mine on 2634 from (2837,3517) at tick 14. Confirmed the east tile at tick 22. Reloaded (2840,3516) P0 with pickaxe 1275, 8 meals, 43 Prayer, J1 and 55 points. |
<!-- end rockslide-slideworn -->

<!-- campaign rockslide-slidepack -->
## Rockslide · slidepack

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slidepack.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.

### [I02](../test-reports/I02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| mine-pack · phoenix | 265301345312085 | 19.99 | Used the only pickaxe from the pack. Sent Mine on 2634 from (2837,3517) at tick 13. Confirmed the east tile at tick 21. Reloaded (2840,3516) P0 with pickaxe 1275, 8 meals, 43 Prayer, J1 and 55 points. |

### [Q01](../test-reports/Q01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| mine-pack · phoenix | 265301345312085 | 19.99 | Used the only pickaxe from the pack. Sent Mine on 2634 from (2837,3517) at tick 13. Confirmed the east tile at tick 21. Reloaded (2840,3516) P0 with pickaxe 1275, 8 meals, 43 Prayer, J1 and 55 points. |
<!-- end rockslide-slidepack -->

<!-- campaign rockslide-slidestale -->
## Rockslide · slidestale

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slidestale.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.

### [R02](../test-reports/R02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| slide-stale · black-arm | 141009404381965 | 20.51 | Waited for a fresh observation before mining. Sent Mine on 2634 from (2837,3517) at tick 16. Confirmed the east tile at tick 24. Reloaded (2840,3516) P0 with pickaxe 1269, 8 meals, 43 Prayer, J1 and 55 points. |
<!-- end rockslide-slidestale -->

<!-- campaign rockslide-slidehidden -->
## Rockslide · slidehidden

**Gate reset to 0/10.** 0 passed, 0 expected refusals, 1 failure, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slidehidden.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.

### [T01](../test-reports/T01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| slide-hidden · phoenix | 163746007710984 | 16.07 | The first scan hid the rock at 14. A second snapshot showed the rock and the player mined during the same tick. Landing at 22 was correct, but the fixture never held the rock back across a tick. Failed before reload. |
<!-- end rockslide-slidehidden -->

<!-- campaign rockslide-slidelate -->
## Rockslide · slidelate

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slidelate.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.

### [Q01](../test-reports/Q01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| late-mine · phoenix | 93548492715892 | 20.46 | A delayed acknowledgement arrived after the landing. No duplicate dispatch. Sent Mine on 2634 from (2837,3517) at tick 15. Confirmed the east tile at tick 23. Reloaded (2840,3516) P0 with pickaxe 1265, 8 meals, 43 Prayer, J1 and 55 points. |
<!-- end rockslide-slidelate -->

<!-- campaign rockslide-slidereject -->
## Rockslide · slidereject

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slidereject.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.

### [A01](../test-reports/A01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| mine-rejected · black-arm | 182939178565827 | 23.74 | The first Mine was rejected. Retried from the west. Sent Mine on 2634 from (2837,3517) at tick 24. Confirmed the east tile at tick 32. Reloaded (2840,3516) P0 with pickaxe 1271, 8 meals, 43 Prayer, J1 and 55 points. |
<!-- end rockslide-slidereject -->

<!-- campaign rockslide-slideprotected -->
## Rockslide · slideprotected

**Diagnostic replay, zero fresh credit.** 0 passed, 1 expected refusal, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slideprotected.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.

### [I01](../test-reports/I01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| slide-protected · phoenix | 153908022364517 | 51.08 | Expected refusal for carried quest items fill the backpack. |
<!-- end rockslide-slideprotected -->

<!-- campaign rockslide-slidelow -->
## Rockslide · slidelow

**Diagnostic replay, zero fresh credit.** 0 passed, 1 expected refusal, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slidelow.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.

### [Q01](../test-reports/Q01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| slide-mining-49 · phoenix | 207718373237089 | 17.96 | Expected refusal for 50 current Mining. |
<!-- end rockslide-slidelow -->

<!-- campaign rockslide-sliderestart -->
## Rockslide · sliderestart

**Gate reset to 0/10.** 0 passed, 0 expected refusals, 1 failure, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-sliderestart.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.

### [R01](../test-reports/R01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| restart-on-landing · phoenix | 121044047488133 | 20.42 | Planned stop after mining. The resumed controller confirmed east at tick 31 without mining again. Identical journal reads at event offsets 8 and 32 both mapped to offset 8 under equality lookup. The bench rejected the order before reload. No credit. |
<!-- end rockslide-sliderestart -->

<!-- campaign rockslide-slidezero -->
## Rockslide · slidezero

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slidezero.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.

### [A01](../test-reports/A01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| mine-no-effect · phoenix | 248063626327690 | 23.6 | The first acknowledged Mine produced no movement. Rescanned the rock before retrying. Sent Mine on 2634 from (2837,3517) at tick 23. Confirmed the east tile at tick 31. Reloaded (2840,3516) P0 with pickaxe 1273, 8 meals, 43 Prayer, J1 and 55 points. |

### [N02](../test-reports/N02.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| mine-no-effect · phoenix | 248063626327690 | 23.6 | The first acknowledged Mine produced no movement. Rescanned the rock before retrying. Sent Mine on 2634 from (2837,3517) at tick 23. Confirmed the east tile at tick 31. Reloaded (2840,3516) P0 with pickaxe 1273, 8 meals, 43 Prayer, J1 and 55 points. |
<!-- end rockslide-slidezero -->

<!-- campaign rockslide-slideeast -->
## Rockslide · slideeast

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slideeast.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.

### [N01](../test-reports/N01.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| saved-east · black-arm | 97068644915083 | 15.58 | Started east. No mining action or duplicate crossing. Confirmed the east tile at tick 12. Reloaded (2840,3516) P0 with pickaxe 1265, 8 meals, 43 Prayer, J1 and 55 points. |
<!-- end rockslide-slideeast -->

<!-- campaign rockslide-slideclean -->
## Rockslide · slideclean

**Diagnostic replay, zero fresh credit.** 1 passed, 0 expected refusals, 0 failures, 0 outstanding.

[Receipts and checksums](../evidence/rockslide-slideclean.json) · candidate `99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90` · seed `193` · Bun 1.3.14 · 400 ms ticks.

### [clean](../test-reports/clean.md)

| Case | Seed | Seconds | Intent and observed result |
| --- | --- | --- | --- |
| clean · phoenix | 146472704908631 | 20.21 | Sent Mine on 2634 from (2837,3517) at tick 14. Confirmed the east tile at tick 22. Reloaded (2840,3516) P0 with pickaxe 1265, 8 meals, 43 Prayer, J1 and 55 points. |
<!-- end rockslide-slideclean -->

## Issue 201 · 30595283597320 restart replay

**Replay.** 1 saved passes, 0 expected refusals, 0 failed, 0 outstanding. [Receipts](../evidence/rockslide-201-30595283597320-restart-replay.json) · [Candidate](https://github.com/notdiogenes/rs-sdk/commit/646612aa9347101173c157abd10e63ce2ae740f7)

| Case | Fixture seed | Result | Live and saved outcome |
| --- | ---: | --- | --- |
| restart-on-landing | 270711022967711 | pass | rockslide at tick 30. Reloaded at [2840, 3516, 0] with 55 quest points. Planned stop and resume {'exit': 143, 'lifeId': 1, 'landing': 22, 'resumed': 26, 'repeatedMine': False}. |

The empty-bank case reached the funded Baker handoff and reloaded alive. The live pickpocket dialogue caused the earlier verifier to reject it before counting the saved result.

## Issue 201 · 176785190513070

**Interrupted.** 8 saved passes, 2 expected refusals, 1 failed, 9 outstanding. [Receipts](../evidence/rockslide-201-176785190513070.json) · [Candidate](https://github.com/notdiogenes/rs-sdk/commit/646612aa9347101173c157abd10e63ce2ae740f7)

| Case | Fixture seed | Result | Live and saved outcome |
| --- | ---: | --- | --- |
| mine-worn | 164479632598138 | pass | rockslide at tick 26. Reloaded at [2840, 3516, 0] with 55 quest points. |
| restart-on-landing | 154592809105894 | pass | rockslide at tick 31. Reloaded at [2840, 3516, 0] with 55 quest points. Planned stop and resume {'exit': 143, 'lifeId': 1, 'landing': 22, 'resumed': 27, 'repeatedMine': False}. |
| late-mine | 163033205492044 | pass | rockslide at tick 21. Reloaded at [2840, 3516, 0] with 55 quest points. |
| saved-east | 204438516386224 | pass | rockslide at tick 14. Reloaded at [2840, 3516, 0] with 55 quest points. |
| clean | 75496199522731 | pass | rockslide at tick 22. Reloaded at [2840, 3516, 0] with 55 quest points. |
| slide-death-total-bank | 198288493430439 | pass | rockslide at tick 701. Reloaded at [2840, 3516, 0] with 55 quest points. |
| slide-mining-49 | 74544385012166 | block | 50 current Mining. Reloaded at [2837, 3517, 0] with 55 quest points. |
| slide-room-0 | 265108690804996 | pass | rockslide at tick 187. Reloaded at [2840, 3516, 0] with 55 quest points. |
| slide-protected | 76997378049543 | block | carried quest items fill the backpack. Reloaded at [2807, 3441, 0] with 55 quest points. |
| mine-no-effect | 174634126594193 | pass | rockslide at tick 32. Reloaded at [2840, 3516, 0] with 55 quest points. |
| slide-death-total-empty | 263831913751771 | fail | AssertionError |

## Issue 201 · 91319868891400

**Pass.** 18 saved passes, 2 expected refusals, 0 failed, 0 outstanding. [Receipts](../evidence/rockslide-201-91319868891400.json) · [Candidate](https://github.com/notdiogenes/rs-sdk/commit/b8c63e1c7fbfcdf6df1633ce698ff324e3935218)

| Case | Fixture seed | Result | Live and saved outcome |
| --- | ---: | --- | --- |
| slide-room-0 | 6579681939666 | pass | rockslide at tick 189. Reloaded at [2840, 3516, 0] with 55 quest points. |
| saved-east | 239582689233345 | pass | rockslide at tick 14. Reloaded at [2840, 3516, 0] with 55 quest points. |
| slide-room-2 | 51499922682409 | pass | rockslide at tick 21. Reloaded at [2840, 3516, 0] with 55 quest points. |
| slide-stale | 237331847791060 | pass | rockslide at tick 25. Reloaded at [2840, 3516, 0] with 55 quest points. |
| slide-room-1 | 209513765299712 | pass | rockslide at tick 22. Reloaded at [2840, 3516, 0] with 55 quest points. |
| mine-no-effect | 114238565320149 | pass | rockslide at tick 33. Reloaded at [2840, 3516, 0] with 55 quest points. |
| mine-pack | 187220843804342 | pass | rockslide at tick 22. Reloaded at [2840, 3516, 0] with 55 quest points. |
| restart-on-landing | 119908402981707 | pass | rockslide at tick 29. Reloaded at [2840, 3516, 0] with 55 quest points. Planned stop and resume {'exit': 143, 'lifeId': 1, 'landing': 21, 'resumed': 25, 'repeatedMine': False}. |
| mine-worn | 182541804398023 | pass | rockslide at tick 22. Reloaded at [2840, 3516, 0] with 55 quest points. |
| slide-death-partial-empty | 258339689239055 | pass | rockslide at tick 275. Reloaded at [3275, 3186, 0] with 55 quest points. Native death 16, respawn 23, and 3 of 330 coins toward the Baker. |
| mine-bank | 89264069250754 | pass | rockslide at tick 189. Reloaded at [2840, 3516, 0] with 55 quest points. |
| slide-death-total-bank | 175461019187689 | pass | rockslide at tick 701. Reloaded at [2840, 3516, 0] with 55 quest points. |
| slide-hidden | 153947430816885 | pass | rockslide at tick 23. Reloaded at [2840, 3516, 0] with 55 quest points. |
| clean | 129698108779919 | pass | rockslide at tick 21. Reloaded at [2840, 3516, 0] with 55 quest points. |
| late-mine | 183742898614796 | pass | rockslide at tick 21. Reloaded at [2840, 3516, 0] with 55 quest points. |
| slide-protected | 216637029617351 | block | carried quest items fill the backpack. Reloaded at [2807, 3441, 0] with 55 quest points. |
| slide-death-total-empty | 159819382449792 | pass | rockslide at tick 726. Reloaded at [3014, 3237, 0] with 55 quest points. Native death 16, respawn 23, and 3 of 440 coins toward the Baker. |
| mine-rejected | 54868590839140 | pass | rockslide at tick 32. Reloaded at [2840, 3516, 0] with 55 quest points. |
| slide-death-partial-bank | 274560007136574 | pass | rockslide at tick 359. Reloaded at [2840, 3516, 0] with 55 quest points. |
| slide-mining-49 | 167640299272015 | block | 50 current Mining. Reloaded at [2837, 3517, 0] with 55 quest points. |
