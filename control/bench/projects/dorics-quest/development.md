# Development record

## Mining 1 · 25 December 2026

The previous [no-iron test](https://github.com/notdiogenes/rs-sdk/blob/a52ef678d70e63f477b089ec42953fccf2b4b69d/control/bench/projects/dorics-quest/stage-reports/gather.md#no-iron) required the controller to stop. The [controller change](https://github.com/notdiogenes/rs-sdk/commit/aec2b4f5ca5729e52d284dfe7fa3d4a9abffbd7a) replaces that early exit with a call to the shared resolver. The initial [incident](https://github.com/notdiogenes/rs-sdk/issues/224) covered three failed attempts on two characters with no iron at Mining 1.

### What to carry into future quests

1. Check carried and banked stock before asking for a skill. The [stocked control](stage-reports/gather--deliver.md#short-one) needs no training at Mining 1. A [partial deficit](stage-reports/gather.md#train-iron) still requires training.
2. Require the [shared stock resolver](../../../tasks/resolve-activity.ts) to advance the prerequisite. Training can bank the kit and supply another ingredient. Re-read the journal, equipment and stock and finish in the same controller. Verify the saved counts to catch lost supplies and unnecessary gathering.
3. Assert the base level before the first dependent action. The [real-time restart](stage-reports/gather--deliver.md#resume-level-one) recorded Mining 16 with zero points. Doric awards Mining XP, so final XP alone cannot establish when training occurred.
4. Keep the [field restart](stage-reports/gather--deliver.md#resume-level-one) alongside the [fresh start](stage-reports/end-to-end.md#level-one). Test the prior journal, location and missing supplies. Classify a supported training path as a required pass under [I02](test-reports/I02.md). [Agent guidance](../../../../docs/agents/script-project.md#trainable-prerequisites)

### Campaign history

On the [first candidate](https://github.com/notdiogenes/rs-sdk/commit/aec2b4f5ca5729e52d284dfe7fa3d4a9abffbd7a), two cases saved successfully and the [incomplete campaign](evidence/mining/interrupted.json) had no restart receipt. The world watchdog reported tick 476 stalled for 63,234 ms. The cause is unknown. The [single-worker rerun](evidence/mining/sim-gather--deliver.json) of seed 195358252989139 finished all three. Neither attempt earned credit.

[Earlier results](evidence/mining/results.json) stay separate. After merging upstream changes the [dependency review](evidence/mining/dependency-review.json) marked all five scopes for recheck. The [new candidate](https://github.com/notdiogenes/rs-sdk/commit/525b8f4d988c93e3545acd417d3041e70f97d098) ran every group on both clocks. [Verified scopes](evidence/mining/scope.json) · [Results through reload](README.md)

### Repository checks

[Results](evidence/mining/results.json) include the broader `bun run check`. Progression and both type checks passed. The test phase had 1,992 passes, one skip and three failures.

- The [planner](../../../dashboard-revisions.test.ts) and [web listener](../../../dashboard-audit.test.ts) both failed again in isolation. Unix listeners returned `EPERM` on `toolkit.sock` and `worker.sock`. Both TCP equivalents passed.
- The [Lite packet tests](../../../../server/webclient/src/lite/packet-errors.test.ts) timed out in setup at the default origin, including on isolated retry. With `LITE_TEST_ORIGIN` pointing to a local HTTP server serving the config, interface and wordenc archives from the real-time clean acceptance fixture, both tests ran and all nine assertions passed.

### Hosted outcomes

The [first completion](https://35-174-14-23.sslip.io/bots/activity?view=audit&format=json&run=a17cf69f-8482-477b-bb59-80d4820aaa3e) and [second completion](https://35-174-14-23.sslip.io/bots/activity?view=audit&format=json&run=2da77407-83f8-4a62-8538-ee51a0f1c89c) each recorded one `quest-complete` milestone during delivery and exit 0 on [9c0c31c3](https://github.com/notdiogenes/rs-sdk/commit/9c0c31c36cb0bb6ad98195580bf0eb1bc17a45d6). By the time of the release check both characters were running 99 Melee. No additional resume was issued. Neither run exercised this change. Keep an untouched-journal hosted qualification on the new code open in [#224](https://github.com/notdiogenes/rs-sdk/issues/224).

## Earlier development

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
