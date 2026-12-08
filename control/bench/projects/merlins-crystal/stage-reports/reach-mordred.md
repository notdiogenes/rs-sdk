# Merlin’s Crystal · Reaching Sir Mordred

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#reaching-sir-mordred-evidence) · [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json)

**Required checkpoint**. Reach Sir Mordred's room on plane 2 through the Keep stairs. [Fixture coverage](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/suite.json)

## Gate result

**12/12 fresh passes, 0 expected blocks, 0 failures.** Candidate [`a4ffe98`](https://github.com/notdiogenes/rs-sdk/commit/a4ffe985f476140efe3a89ee5bee56ad6d88deae) and campaign seed `259331122195087`. All twelve saves reloaded in Sir Mordred’s room at `(2769, 3403, 2)` with journal stage 3. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json)

## Test outcomes on the passing candidate

| Test | Case | Result | Observation | Verified reload | Elapsed | Fixture seed | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [Clean](../test-reports/clean.md) | `clean` | Pass | Climbed the required staircases from the seeded floor and entered Mordred’s room. | Journal 3 at `(2769, 3403, 2)` | — | `55873310304733` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L622) |
| [Clean](../test-reports/clean.md) | `room-restart` | Pass | Resumed in Mordred’s room and recorded that handoff. | Journal 3 at `(2769, 3403, 2)` | — | `22171179721661` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L1054) |
| [Clean](../test-reports/clean.md) | `upper-floor-restart` | Pass | Resumed on the upper floor and walked the remaining route to Mordred’s room. | Journal 3 at `(2769, 3403, 2)` | — | `82609980645544` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L1107) |
| [Clean](../test-reports/clean.md) | `clean` | Pass | Climbed the required staircases from the seeded floor and entered Mordred’s room. | Journal 3 at `(2769, 3403, 2)` | — | `48221540981745` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L1263) |
| [A01](../test-reports/A01.md) | `a01-reach-mordred` | Pass | An acknowledged Climb-up did nothing and the next was rejected. Both climbs were then observed. | Journal 3 at `(2769, 3403, 2)` | — | `165566227044523` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L462) |
| [C01](../test-reports/C01.md) | `c01-reach-mordred` | Pass | Ate food and healed from 12 to 24 Hitpoints before climbing to Mordred’s room. | Journal 3 at `(2769, 3403, 2)` | — | `7710072518752` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L345) |
| [N01](../test-reports/N01.md) | `n01-reach-mordred` | Pass | The first middle-floor Climb-up was rejected. A retry reached Mordred’s room. | Journal 3 at `(2769, 3403, 2)` | — | `174621281867535` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L941) |
| [N02](../test-reports/N02.md) | `n02-reach-mordred` | Pass | The first Climb-up was acknowledged with no change. Retrying verified both staircase landings. | Journal 3 at `(2769, 3403, 2)` | — | `225188249477492` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L683) |
| [Q01](../test-reports/Q01.md) | `q01-reach-mordred` | Pass | Stopped at the first recorded handoff inside Mordred’s room. The handoff was at tick 36. | Journal 3 at `(2769, 3403, 2)` | — | `173434607319778` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L1160) |
| [R01](../test-reports/R01.md) | `r01-reach-mordred` | Pass | The first climb landed before acknowledgment. The controller recorded one dispatch per staircase and reached Mordred’s room. | Journal 3 at `(2769, 3403, 2)` | — | `197197930995764` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L200) |
| [R02](../test-reports/R02.md) | `r02-reach-mordred` | Pass | State froze before the approach and after the second climb. Both resumed and the room handoff was observed. | Journal 3 at `(2769, 3403, 2)` | — | `216135899552044` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L48) |
| [T01](../test-reports/T01.md) | `t01-reach-mordred` | Pass | The first staircase was hidden. The controller found it again, climbed both stairs, and entered Mordred’s room. | Journal 3 at `(2769, 3403, 2)` | — | `241560290469791` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L813) |

## Earlier case outcomes

| Test | Case | Result | Observation | Verified reload | Elapsed | Candidate · fixture seed | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [Clean](../test-reports/clean.md) | `mapped probe` | Failed probe | The first logout dispatch did not disconnect the client within the 30-second save wait. | — | — | `228660763511580` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L1332) |
| [Clean](../test-reports/clean.md) | `alternate probe` | Failed probe | The first logout dispatch did not disconnect the client within the 30-second save wait. | — | — | `277893405026912` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L1349) |

## Failure analysis and follow-up

- Both route probes reached the room. Their first logout dispatch timed out during the combat logout lock. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json) · [Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#reaching-sir-mordred-evidence)
- The passing campaign waited for the lock to clear before checking the saved checkpoint. All twelve accounts reloaded in the room. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json) · [Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#reaching-sir-mordred-evidence)

A dash in the reload or elapsed column indicates [information not in sources].
