# Merlin’s Crystal · Reading the Chaos altar

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#altar-inscription-evidence) · [Run JSON](../read-altar-runs.json) · [Reports by test](../test-reports/README.md)

At journal stage 4, select Check on Chaos altar 61 at `(3239, 3608, 0)`. The game sets the learned-words bit before showing “Snarthon Candtrick Termanto.” Close the inscription and read Merlin’s Crystal journal to confirm the words are memorised. [Mapped altar](https://github.com/notdiogenes/rs-sdk/blob/66d1202bd82e06f9851b6d58e3f62effc5834c81/server/content/maps/m50_56.jm2#L5343) · [Inscription script](https://github.com/notdiogenes/rs-sdk/blob/66d1202bd82e06f9851b6d58e3f62effc5834c81/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L142-L148) · [Quest journal](https://github.com/notdiogenes/rs-sdk/blob/66d1202bd82e06f9851b6d58e3f62effc5834c81/server/content/scripts/quests/quest_arthur/scripts/arthur_journal.rs2#L35-L49) · [Altar controller](https://github.com/notdiogenes/rs-sdk/blob/3e95bb625c8f7e3465a65caecb236929de286506/control/tasks/quests/merlins-crystal.ts#L1079)

## Gate result

**10/10 fresh passes, zero failures, zero expected blocks.** Every independently seeded account reloaded with journal stage 4, the learned-words flag, and its other saved flags and inventory intact. Candidate `3e95bb6` and campaign seed `59576105315652`. Elapsed times include startup and reload (23.979–34.407 seconds). [Save assertions](https://github.com/notdiogenes/rs-sdk/blob/3e95bb625c8f7e3465a65caecb236929de286506/control/bench/projects/merlins-crystal/adapter.py#L3147) · [Run JSON](../read-altar-runs.json)

## Tests and results

### Clean · Unread altar and a saved memorised journal

Start one account with an unread inscription and one with the learned-words bit already saved. A new reading should use Check once and verify the changed journal. The saved account should recognise the learned words without another altar interaction. [Inscription script](https://github.com/notdiogenes/rs-sdk/blob/66d1202bd82e06f9851b6d58e3f62effc5834c81/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L142-L148) · [Quest journal](https://github.com/notdiogenes/rs-sdk/blob/66d1202bd82e06f9851b6d58e3f62effc5834c81/server/content/scripts/quests/quest_arthur/scripts/arthur_journal.rs2#L35-L49) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/3e95bb625c8f7e3465a65caecb236929de286506/control/bench/projects/merlins-crystal/adapter.py#L1064)

**Passed.** One Check at tick 18 showed the inscription. The controller used one Continue and verified the memorised entry by tick 28. The saved component value changed 16→17. Reloaded at `(3239, 3607, 0)` with component value 17 and the words memorised. [29.106 s · seed 180735567905693](../read-altar-runs.json#L77)

**Passed.** Read the saved journal and verified the learned-words entry with zero walks, altar Checks, or inscription clicks. The component value stayed 17. Reloaded at `(3239, 3607, 0)` with component value 17 and the words memorised. [24.162 s · seed 75083610171947](../read-altar-runs.json#L1777)

### N01 · Primary approach refused

Reject the walk to the primary altar approach before sending it to the game. The attempt starts at `(3240, 3606, 0)`. The controller should establish a different live approach before selecting Check. [Intercepted walk](https://github.com/notdiogenes/rs-sdk/blob/3e95bb625c8f7e3465a65caecb236929de286506/control/bench/projects/merlins-crystal/altar-faults.ts#L94) · [SDK dispatch notes](https://github.com/notdiogenes/rs-sdk/blob/66d1202bd82e06f9851b6d58e3f62effc5834c81/AGENTS.md#L493)

**Passed.** The primary walk to `(3239, 3607, 0)` left the player at the seeded tile. One recovery walk reached `(3240, 3607, 0)`. The real Check dispatched there at tick 22. Reloaded at `(3240, 3607, 0)` with component value 17 and the words memorised. [27.564 s · seed 83102228945911](../read-altar-runs.json#L1980)

### N02 · Primary walk acknowledged without movement

Return success for the first walk to the primary approach without sending it to the game. The attempt starts at `(3240, 3606, 0)`. The controller should establish a different live approach before selecting Check. [Intercepted walk](https://github.com/notdiogenes/rs-sdk/blob/3e95bb625c8f7e3465a65caecb236929de286506/control/bench/projects/merlins-crystal/altar-faults.ts#L94) · [SDK dispatch notes](https://github.com/notdiogenes/rs-sdk/blob/66d1202bd82e06f9851b6d58e3f62effc5834c81/AGENTS.md#L493)

**Passed.** The primary walk to `(3239, 3607, 0)` left the player at the seeded tile. One recovery walk reached `(3240, 3607, 0)`. The real Check dispatched there at tick 28. Reloaded at `(3240, 3607, 0)` with component value 17 and the words memorised. [27.768 s · seed 67764470995062](../read-altar-runs.json#L3629)

### T01 · Altar missing from the first scan

Remove only ground-floor altar 61 at the mapped tile from the first nearby-location scan. Return the ordinary scan the next time. This tests reacquiring an unavailable target before sending Check. [Scan filtering](https://github.com/notdiogenes/rs-sdk/blob/3e95bb625c8f7e3465a65caecb236929de286506/control/bench/projects/merlins-crystal/altar-faults.ts#L30) · [Mapped altar](https://github.com/notdiogenes/rs-sdk/blob/66d1202bd82e06f9851b6d58e3f62effc5834c81/server/content/maps/m50_56.jm2#L5343)

**Passed.** The scan hid the altar at tick 18 and restored it at tick 19. The retry issued one real Check on the mapped altar. Reloaded at `(3239, 3607, 0)` with component value 17 and the words memorised. [25.659 s · seed 208744047494697](../read-altar-runs.json#L3080)

### D01 · Expired guard on the inscription Continue

Replace the first Continue guard’s page ID with an expired ID while the inscription remains open. The SDK should reject the stale action before dispatch. The controller should read the active page and dismiss it once. [Expired inscription guard](https://github.com/notdiogenes/rs-sdk/blob/3e95bb625c8f7e3465a65caecb236929de286506/control/bench/projects/merlins-crystal/altar-faults.ts#L117) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/3e95bb625c8f7e3465a65caecb236929de286506/control/bench/projects/merlins-crystal/adapter.py#L1064)

**Passed.** The first click returned `stale_dialog` at tick 21. The controller retried against the live page at tick 22. One real Continue closed the inscription. Reloaded at `(3239, 3607, 0)` with component value 17 and the words memorised. [30.192 s · seed 224850241649930](../read-altar-runs.json#L1212)

### A01 · Ineffective Check followed by rejection

Intercept the first two Check requests before sending them to the game. Acknowledge the first without an effect and return `client_rejected` for the second. The controller should wait for the actual inscription before finishing. [Intercepted altar Checks](https://github.com/notdiogenes/rs-sdk/blob/3e95bb625c8f7e3465a65caecb236929de286506/control/bench/projects/merlins-crystal/altar-faults.ts#L101) · [SDK dispatch notes](https://github.com/notdiogenes/rs-sdk/blob/66d1202bd82e06f9851b6d58e3f62effc5834c81/AGENTS.md#L493)

**Passed.** Neither interception opened the inscription, at ticks 19 and 30. The third attempt was the only real Check, and the journal confirmation followed at tick 41. Reloaded at `(3239, 3607, 0)` with component value 17 and the words memorised. [34.407 s · seed 74317971564661](../read-altar-runs.json#L525)

### R01 · Inscription appears before its Check result

Forward the real Check, wait for the inscription, and substitute `timeout` for the logged success. The game sets the learned bit before showing the inscription. The controller should use the observed page instead of repeating Check. [Check result withheld after the inscription](https://github.com/notdiogenes/rs-sdk/blob/3e95bb625c8f7e3465a65caecb236929de286506/control/bench/projects/merlins-crystal/altar-faults.ts#L110) · [Inscription script](https://github.com/notdiogenes/rs-sdk/blob/66d1202bd82e06f9851b6d58e3f62effc5834c81/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L142-L148)

**Passed.** The inscription was visible at tick 19. The controller recorded the timeout, closed that page, and confirmed the journal at tick 27 with one actual Check. Reloaded at `(3239, 3607, 0)` with component value 17 and the words memorised. [24.934 s · seed 142761196457736](../read-altar-runs.json#L2586)

### R02 · Delayed inscription and journal snapshots

Hold incoming state for 1.4 seconds when the inscription first appears and again when the journal first shows the words are memorised. Suppress new snapshots during each hold. The controller needs the actual inscription before Continue and the learned journal before the checkpoint. [State holds and releases](https://github.com/notdiogenes/rs-sdk/blob/3e95bb625c8f7e3465a65caecb236929de286506/control/bench/projects/merlins-crystal/altar-faults.ts#L63) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/3e95bb625c8f7e3465a65caecb236929de286506/control/bench/projects/merlins-crystal/adapter.py#L1064)

**Passed.** The inscription release advanced tick 18→23 and held 4 frames. Continue followed that release. The learned-journal release advanced tick 27→32 and held 4 frames. The controller handed off at tick 35 after the second release. Reloaded at `(3239, 3607, 0)` with component value 17 and the words memorised. [26.686 s · seed 227233863175792](../read-altar-runs.json#L4747)

### Q01 · Save the inscription before the ritual return

Seed an unread altar, Magic 45, one law rune, and five air runes. The ritual’s longer route can use Camelot Teleport after learning the words. Stop the standalone controller at the altar and restart the world from that save. [Boundary stop](https://github.com/notdiogenes/rs-sdk/blob/3e95bb625c8f7e3465a65caecb236929de286506/control/bench/projects/merlins-crystal/boundary.ts#L14) · [Optional ritual return](https://github.com/notdiogenes/rs-sdk/blob/3e95bb625c8f7e3465a65caecb236929de286506/control/tasks/quests/merlins-crystal.ts#L1162) · [Save assertions](https://github.com/notdiogenes/rs-sdk/blob/3e95bb625c8f7e3465a65caecb236929de286506/control/bench/projects/merlins-crystal/adapter.py#L3147)

**Passed.** The controller emitted only `read-altar` at tick 28 and exited with code 75. The saved account reloaded at the altar with one law rune and five air runes, the original quest points, and the learned-words flag. Reloaded at `(3239, 3607, 0)` with component value 17 and the words memorised. [23.979 s · seed 189264003788211](../read-altar-runs.json#L4235)

## Earlier runs and verification

| Earlier fixture | Outcome | Observation | Elapsed | Evidence |
| --- | --- | --- | --- | --- |
| `clean` | Failed | The prior controller read the journal and exited at stage 4 without checking the altar. | 11.784 s | [Run record](../read-altar-runs.json#L5313) |
| `clean` | Replay pass | The account reloaded at the altar with the learned-words flag and unchanged inventory. | 21.743 s | [Run record](../read-altar-runs.json#L5479) |
| `a01-read-altar` | Pass in failed campaign | The account reloaded at the altar with the learned-words flag and unchanged inventory. | 31.680 s | [Run record](../read-altar-runs.json#L5668) |
| `n02-read-altar` | Pass in failed campaign | The account reloaded at the altar with the learned-words flag and unchanged inventory. | 31.148 s | [Run record](../read-altar-runs.json#L6355) |
| `clean` | Pass in failed campaign | The account reloaded at the altar with the learned-words flag and unchanged inventory. | 26.780 s | [Run record](../read-altar-runs.json#L6961) |
| `resume-words-memorised` | Failed | The saved journal already showed the words and the controller handed off without a Check. The earlier assertion selected the first of two identical journal events. The corrected assertion uses the last log position. | 17.438 s | [Run record](../read-altar-runs.json#L7409) |
| `t01-read-altar` | Pass in failed campaign | The account reloaded at the altar with the learned-words flag and unchanged inventory. | 22.881 s | [Run record](../read-altar-runs.json#L7569) |
| `n01-read-altar` | Pass in failed campaign | The account reloaded at the altar with the learned-words flag and unchanged inventory. | 25.174 s | [Run record](../read-altar-runs.json#L8118) |
| `r02-read-altar` | Pass in failed campaign | The account reloaded at the altar with the learned-words flag and unchanged inventory. | 26.926 s | [Run record](../read-altar-runs.json#L8724) |
| `q01-read-altar` | Pass in failed campaign | The account reloaded at the altar with the learned-words flag and unchanged inventory. | 23.019 s | [Run record](../read-altar-runs.json#L9227) |
| `d01-read-altar` | Pass in failed campaign | The account reloaded at the altar with the learned-words flag and unchanged inventory. | 21.654 s | [Run record](../read-altar-runs.json#L9739) |
| `r01-read-altar` | Pass in failed campaign | The account reloaded at the altar with the learned-words flag and unchanged inventory. | 22.696 s | [Run record](../read-altar-runs.json#L10304) |

Earlier attempts contributed zero fresh gate credit. All 168 quest unit tests passed in the isolated rerun. The parallel unit-test attempt hit the five-second timeout in the Underground Pass swamp-restocking test. All seven bench unit tests passed. Two opt-in bench tests were skipped. The root typecheck reported the same 21 diagnostics as the prior checkpoint. [Checks and earlier receipts](../read-altar-runs.json)
