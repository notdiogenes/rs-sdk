# Merlin’s Crystal · Qualification for preparation and acceptance

[Candidate](https://github.com/notdiogenes/rs-sdk/commit/b29b101c3b78b7efa8140b12e0612ad972de1f2f) · [Run JSON](../prepare--start-qualification-runs.json)

These standalone runs preceded the overlapping pair. Both matrices passed on the candidate and suite checksums recorded in the run JSON. Elapsed time includes world startup, the controller, and saved reload.

## `prepare`

**14/14 fresh passes, 0 failures.** Campaign seed `6994443759251`. [Standalone test intent and prior runs](prepare.md)

| Case | Observed outcome | Verified reload | Elapsed | Receipt |
| --- | --- | --- | --- | --- |
| `h02-prepare` | Prepared with mace 1430 and 0 starting free slots. Cleared the prior menu at tick 18. | Journal 0 at `(2807, 3441, 0)` | 41.144 s | [Run record](../prepare--start-qualification-runs.json#L92) |
| `a01-prepare` | Prepared with mace 1430 and 28 starting free slots. Observed bucket-acknowledged-without-effect, bucket-rejected, bucket-forwarded. | Journal 0 at `(2807, 3441, 0)` | 56.195 s | [Run record](../prepare--start-qualification-runs.json#L664) |
| `clean-bank-only` | Prepared with mace 1430 and 28 starting free slots. | Journal 0 at `(2807, 3441, 0)` | 44.308 s | [Run record](../prepare--start-qualification-runs.json#L1087) |
| `i01-prepare-one-free` | Prepared with mace 1420 and 1 starting free slots. | Journal 0 at `(2807, 3441, 0)` | 25.502 s | [Run record](../prepare--start-qualification-runs.json#L1448) |
| `h01-prepare` | Prepared with mace 1430 and 0 starting free slots. Cleared the prior menu at tick 12. | Journal 0 at `(2807, 3441, 0)` | 27.529 s | [Run record](../prepare--start-qualification-runs.json#L1860) |
| `clean-production-pack` | Prepared with mace 1430 and 0 starting free slots. | Journal 0 at `(2807, 3441, 0)` | 23.490 s | [Run record](../prepare--start-qualification-runs.json#L2411) |
| `r01-prepare` | Prepared with mace 1430 and 28 starting free slots. Observed bucket-received-before-acknowledgment. | Journal 0 at `(2807, 3441, 0)` | 31.272 s | [Run record](../prepare--start-qualification-runs.json#L2842) |
| `r02-prepare` | Prepared with mace 1430 and 28 starting free slots. Observed state-released, bucket-forwarded, state-released. | Journal 0 at `(2807, 3441, 0)` | 35.828 s | [Run record](../prepare--start-qualification-runs.json#L3214) |
| `c01-prepare` | Prepared with mace 1430 and 26 starting free slots. | Journal 0 at `(2807, 3441, 0)` | 30.350 s | [Run record](../prepare--start-qualification-runs.json#L3638) |
| `t01-prepare` | Prepared with mace 1430 and 28 starting free slots. Observed booth-unavailable, booth-restored, bucket-forwarded. | Journal 0 at `(2807, 3441, 0)` | 42.642 s | [Run record](../prepare--start-qualification-runs.json#L3973) |
| `i01-prepare-full` | Prepared with mace 1420 and 0 starting free slots. | Journal 0 at `(2807, 3441, 0)` | 24.594 s | [Run record](../prepare--start-qualification-runs.json#L4424) |
| `i01-prepare-two-free` | Prepared with mace 1420 and 2 starting free slots. | Journal 0 at `(2807, 3441, 0)` | 23.300 s | [Run record](../prepare--start-qualification-runs.json#L4864) |
| `q01-prepare` | Prepared with mace 1430 and 28 starting free slots. | Journal 0 at `(2807, 3441, 0)` | 32.977 s | [Run record](../prepare--start-qualification-runs.json#L5275) |
| `i02-prepare` | Prepared with mace 1420 and 28 starting free slots. Earned 249 coins and verified all four purchases. | Journal 0 at `(2655, 3314, 0)` | 724.089 s | [Run record](../prepare--start-qualification-runs.json#L5615) |

## `start`

**10/10 fresh passes, 0 failures.** Campaign seed `20487720630222`. [Standalone test intent and prior runs](start.md)

| Case | Observed outcome | Verified reload | Elapsed | Receipt |
| --- | --- | --- | --- | --- |
| `clean-mapped` | One Talk-to from (2764, 3515, 0) and one stage 1 handoff at tick 40. | Journal 1 at `(2764, 3515, 0)` | 35.135 s | [Run record](../prepare--start-qualification-runs.json#L5995) |
| `n01-start` | One Talk-to from (2764, 3515, 0) and one stage 1 handoff at tick 61. Observed walk-rejected. | Journal 1 at `(2764, 3511, 0)` | 37.000 s | [Run record](../prepare--start-qualification-runs.json#L7889) |
| `d01-start` | One Talk-to from (2764, 3515, 0) and one stage 1 handoff at tick 41. Observed state-released, stale-accept-choice. | Journal 1 at `(2764, 3515, 0)` | 28.401 s | [Run record](../prepare--start-qualification-runs.json#L10277) |
| `n02-start` | One Talk-to from (2764, 3515, 0) and one stage 1 handoff at tick 60. Observed walk-acknowledged-without-effect. | Journal 1 at `(2765, 3513, 0)` | 36.180 s | [Run record](../prepare--start-qualification-runs.json#L12350) |
| `r02-start` | One Talk-to from (2764, 3515, 0) and one stage 1 handoff at tick 42. Observed state-released, state-released. | Journal 1 at `(2762, 3515, 0)` | 28.446 s | [Run record](../prepare--start-qualification-runs.json#L14738) |
| `r01-start` | One Talk-to from (2764, 3515, 0) and one stage 1 handoff at tick 38. Observed journal-before-acknowledgment. | Journal 1 at `(2764, 3514, 0)` | 26.015 s | [Run record](../prepare--start-qualification-runs.json#L16679) |
| `t01-start` | One Talk-to from (2764, 3514, 0) and one stage 1 handoff at tick 41. Observed arthur-hidden, arthur-restored. | Journal 1 at `(2763, 3514, 0)` | 27.193 s | [Run record](../prepare--start-qualification-runs.json#L18605) |
| `q01-start` | One Talk-to from (2764, 3515, 0) and one stage 1 handoff at tick 37. | Journal 1 at `(2766, 3513, 0)` | 25.384 s | [Run record](../prepare--start-qualification-runs.json#L20538) |
| `a01-start` | One Talk-to from (2764, 3515, 0) and one stage 1 handoff at tick 46. Observed accept-acknowledged-without-effect, accept-rejected. | Journal 1 at `(2764, 3515, 0)` | 28.787 s | [Run record](../prepare--start-qualification-runs.json#L22423) |
| `clean-alternate` | One Talk-to from (2764, 3515, 0) and one stage 1 handoff at tick 38. | Journal 1 at `(2762, 3516, 0)` | 25.996 s | [Run record](../prepare--start-qualification-runs.json#L24613) |

## Superseded qualification

The first candidate’s new observation preload failed type checking because the SDK player field is nullable. The fix changed a suite checksum and reset qualification. The earlier receipts carry zero fresh credit. [Earlier receipts](../prepare--start-qualification-runs.json)

| Stage | Campaign seed | Observed passes | Receipt failures | Gate credit |
| --- | --- | --- | --- | --- |
| `prepare` | `224283349044373` | 14 | 0 | 0 |
| `start` | `134465434952779` | 6 | 0 | 0 |
