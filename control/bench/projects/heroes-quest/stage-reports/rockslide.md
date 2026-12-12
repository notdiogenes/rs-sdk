# Rockslide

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
