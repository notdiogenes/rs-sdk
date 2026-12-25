# Development record

Local lockstep investigations. All entries earn zero qualification credit. Checkout revisions are the starting points. File hashes record any edits under test.

| Run | What happened |
| --- | --- |
| [base-drop](evidence/base-drop.json) | The original session ended at the recorded drop. The controller saw no further state and did not reattach. |
| [base-restart](evidence/base-restart.json) | The original temporary login outage also left the controller without updates. |
| [probe1-drop](evidence/probe1-drop.json) | The replacement Lite client logged in but its first frames waited for the old client acknowledgement. The controller exited and attachment failed. |
| [probe2-drop](evidence/probe2-drop.json) | Clearing the old acknowledgement allowed the replacement client to send new frames. One quest invocation finished and reloaded. |
| [probe3-restart](evidence/probe3-restart.json) | The same controller observed the replacement client after the temporary login outage and finished once. |
| [devA](evidence/devA.json) | First clean acceptance and reload. The stock of twelve materials remained untouched. |
| [la1](evidence/la1.json) | Three cases passed including two deaths in one invocation. The chosen Falador upper tile had no route. It is retained as a block with a separate legal staircase case. |
| [ld1](evidence/ld1.json) | The post-credit test incorrectly expected all 180 coins after death. The native loss rule preserves three. Before credit the controller tried to bank while the combat flag was still active. |
| [ld2](evidence/ld2.json) | All five delivery cases passed after waiting for combat to clear and verifying the full payment before death and three protected coins afterwards. |
| [lg1](evidence/lg1.json) | Two gathering cases passed before the runner stopped scheduling because a recovery fix changed the input checksums. Eight cases did not run. |
| [lg2](evidence/lg2.json) | Seven passes and one expected block. One Lite client exited during setup. After a death the quest picked up a replacement tool on floor 2 but tried to walk to the mine on that floor. |
| [tool1](evidence/tool1.json) | The banked tool passed in isolation. A setup failure and a monitoring gap do not establish the cause of the earlier failed connection. |
| [replace2](evidence/replace2.json) | The controller returned to the surface and gathered the kit. The final audit showed no open dialogue but a later live observation found an open interface. The candidate now waits and checks again before handing off. |
| [old](evidence/old.json) | Seed 102 forced a live iron rock depletion. The retry happened 27 ticks after dispatch, before the first iron. The checkpoint survived reload. |

[Original probes](../../script-project/reports/doric.md#what-the-seeds-proved) · [Native inventory loss](../../../../server/content/scripts/player/scripts/death.rs2#L77-L110) · [Staircase graph](../../../../sdk/travel-portals.ts) · [Handoff](https://github.com/notdiogenes/rs-sdk/issues/224)

## Fleet Desk adapter

The [incoming adapter contract](https://github.com/notdiogenes/rs-sdk/commit/7712efbd6fa9b374b477c517ea7aee3cf3d6b3dc) changed Doric’s entry point, the SDK runner and account context. The [combined controller](https://github.com/notdiogenes/rs-sdk/commit/fc7443f654abf152605997bf855be4074141d620) uses the supplied connection and reads the stop setting with `taskEnv()`. The [catalog test](../../../shared-catalog.test.ts) verifies safe import and connection reuse. The live game tests launch the standalone entry on disposable accounts.

[All five prior dependency digests](evidence/previous/scope.json) changed on the [new inputs](evidence/scope.json). I ran all six groups again on each clock. The [earlier results](evidence/previous/results.json) include 24 successes and two expected stops in real time. Each stage report links the original records. [Original checksums](evidence/previous/inputs.json) · [Seed-102 comparison](evidence/previous/iron-replay.json)

The earlier [lockstep account](evidence/previous/sim-end-to-end.json) mined an [uncut ruby](../../../../server/content/pack/obj.pack#L1620) and kept it through reload. Its [real-time counterpart](evidence/previous/rt-end-to-end.json) finished with no gem. The two campaigns used different seeds. The completed journal, one quest point and final Mining XP agreed.

The [earlier repository check](evidence/previous/results.json) had 1,963 passes, one skip and two failures. The isolated rerun reproduced `EPERM` on Unix listeners `toolkit.sock` and `worker.sock`. The corresponding TCP cases passed. The [planner](../../../dashboard-revisions.test.ts) and [web supervisor](../../../dashboard-audit.test.ts) cases are separate from the gameplay checks.
