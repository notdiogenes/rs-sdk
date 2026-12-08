# Merlin’s Crystal · Keep landing

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#keep-landing-evidence) · [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/34cd16f87ed794202330547c366e1a75e170cc3c/control/bench/projects/merlins-crystal/land-keep-runs.json) · [Reports grouped by test](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/test-reports/README.md)

Finish the outbound scene and verify Keep landing at (2778, 3401, 0). [Checkpoint contract](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/suite.json)

## Gate result

**10/10 fresh passes, 0 expected blocks, 0 failures.** Candidate [`5a36f8c`](https://github.com/notdiogenes/rs-sdk/commit/5a36f8c7210f7bc453b77f4e0b79301eca35202c), campaign seed `183853510282968`. Every fixture saved the Keep destination and reloaded at `(2778, 3401, 0)` with journal stage 3. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/34cd16f87ed794202330547c366e1a75e170cc3c/control/bench/projects/merlins-crystal/land-keep-runs.json)

## Tests and results

### Clean controls · Ordinary exit and restart after landing

Start one account in the crate at `(2778, 9839, 0)` with the Keep destination and another already on the Keep landing tile. These controls establish the normal exit and check whether a restart can recognize an exit already completed. [Seeded cases](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/suite.json#L2424) · [Crate and landing checks](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/tasks/quests/merlins-crystal.ts#L158)

**Passed (2/2).** The first account opened wall 65, chose the exit and landed at the Keep. The second reported the existing landing without another wall action. Both reloaded at `(2778, 3401, 0)` with journal stage 3. [Fixture 205134208350279](https://github.com/notdiogenes/rs-sdk/blob/34cd16f87ed794202330547c366e1a75e170cc3c/control/bench/projects/merlins-crystal/land-keep-runs.json#L211) · [Fixture 132116877462114](https://github.com/notdiogenes/rs-sdk/blob/34cd16f87ed794202330547c366e1a75e170cc3c/control/bench/projects/merlins-crystal/land-keep-runs.json#L654)

### N01 · The crate wall action is rejected

A client can reject an interaction before the game sees it if it cannot route to the target. The fixture returns `client_rejected` for the first option 1 on wall 65 at `(2778, 9838, 0)` without forwarding it. The controller should verify it is still in the crate and retry the wall. [SDK action behavior](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/AGENTS.md#L487) · [Wall rejection](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/landing-faults.ts#L79) · [Wall retry](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/tasks/quests/merlins-crystal.ts#L158)

**Passed.** A real wall dispatch opened the exit dialogue after the rejection. One valid exit choice led to the saved Keep landing. [Fixture 133493811582442](https://github.com/notdiogenes/rs-sdk/blob/34cd16f87ed794202330547c366e1a75e170cc3c/control/bench/projects/merlins-crystal/land-keep-runs.json#L248)

### N02 · The wall action reports success and the crate stays closed

The SDK documents a dispatch that reports success while the game discards the operation. To reproduce the controller-side result, the fixture returns success for the first wall click without forwarding it. The expected proof is an actual exit prompt or landing before the stage advances. [SDK action behavior](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/AGENTS.md#L487) · [Suppressed wall click](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/landing-faults.ts#L79) · [Observed effects](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/tasks/quests/merlins-crystal.ts#L166)

**Passed.** The first result produced no exit. The controller retried the wall, made one valid exit choice, and verified the Keep landing at tick 29. [Fixture 161923587813330](https://github.com/notdiogenes/rs-sdk/blob/34cd16f87ed794202330547c366e1a75e170cc3c/control/bench/projects/merlins-crystal/land-keep-runs.json#L513)

### T01 · The first scan omits the crate wall

The SDK guide calls out a target leaving view before an action can take effect. The fixture removes wall 65 from the first location scan that contains it. The controller should wait for a scan that finds that wall and reach the exit through the observed object. [SDK action behavior](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/AGENTS.md#L487) · [One-scan omission](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/landing-faults.ts#L11) · [Wall lookup](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/tasks/quests/merlins-crystal.ts#L165)

**Passed.** The next successful lookup supported one real wall dispatch and one valid exit choice. The saved player was outside the crate at the Keep. [Fixture 274595968210747](https://github.com/notdiogenes/rs-sdk/blob/34cd16f87ed794202330547c366e1a75e170cc3c/control/bench/projects/merlins-crystal/land-keep-runs.json#L584)

### D01 · The first Yes refers to an expired page

The SDK binds a dialogue click to its observed page. The fixture replaces the first Yes click’s page ID with `expired-landing-page` and sends it through the real guard. This checks that a stale-page response leads to a fresh choice on the current prompt. [Guarded dialogue behavior](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/sdk/index.ts#L1298) · [Guarded click fixture](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/landing-faults.ts#L88)

**Passed.** The guard returned `stale_dialog`. The controller made one valid Yes choice and reached the Keep at tick 21. [Fixture 192466447432113](https://github.com/notdiogenes/rs-sdk/blob/34cd16f87ed794202330547c366e1a75e170cc3c/control/bench/projects/merlins-crystal/land-keep-runs.json#L42)

### A01 · An empty success response is followed by a rejection

A quest dialogue can remain open after a dispatch that never produces an effect. The fixture intercepts the first two Yes clicks. It returns success for the first and `client_rejected` for the second, forwarding neither. The expected proof is a real exit choice followed by a landing. [SDK action behavior](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/AGENTS.md#L487) · [Two injected Yes results](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/landing-faults.ts#L95) · [Exit verification](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/tasks/quests/merlins-crystal.ts#L169)

**Passed.** After the two simulated responses, one valid Yes was recorded. The controller observed the Keep landing at tick 26 and the reload matched it. [Fixture 58617209845905](https://github.com/notdiogenes/rs-sdk/blob/34cd16f87ed794202330547c366e1a75e170cc3c/control/bench/projects/merlins-crystal/land-keep-runs.json#L421)

### R01 · An interrupted outbound trip returns to Catherby

The game initially records Catherby as the crate’s exit destination and changes it to the Keep after delivery. The fixture loads the crate interior with Catherby still saved, reproducing the state available if the scene stops before that change. It tests whether the controller recognizes the return and reboards the outbound crate. [Game crate destinations](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L12) · [Seeded destination check](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/adapter.py#L461) · [Reboarding recovery](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/tasks/quests/merlins-crystal.ts#L189)

**Passed.** The exit first put the player at `(2802, 3441, 0)` in Catherby. It then recorded one outbound reboard to `(2778, 9839, 0)` and the Keep landing at tick 78. The saved destination was the Keep. [Fixture 140348505768667](https://github.com/notdiogenes/rs-sdk/blob/34cd16f87ed794202330547c366e1a75e170cc3c/control/bench/projects/merlins-crystal/land-keep-runs.json#L365)

### R02 · World state pauses before opening and after the exit

The bench contract requires actions to wait for fresh state when observations stall. The fixture drops new world-state messages for 1.4 seconds before the wall click and again after the final Continue. It fails the run if a wall or dialogue action is sent during a hold. [State and restart cases](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/docs/agents/quest-development.md#L39) · [State hold and dispatch guard](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/landing-faults.ts#L38)

**Passed.** The before-wall feed advanced from tick 12 to 16. The after-Continue feed advanced from tick 20 to 24. The controller had one valid exit choice and saved the exact Keep tile after receiving fresh state. [Fixture 77433919132020](https://github.com/notdiogenes/rs-sdk/blob/34cd16f87ed794202330547c366e1a75e170cc3c/control/bench/projects/merlins-crystal/land-keep-runs.json#L113)

### Q01 · Stop on the first Keep landing

The fixture stops the controller with exit code 75 as soon as it records the Keep landing. This checks which state survives if a script stops at the handoff. The expected proof is the same tile and journal after reload. [Bench test contract](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/docs/agents/fleet-desk-bench-suite.md#L28) · [Handoff stop fixture](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/boundary.ts#L6) · [Saved landing check](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/adapter.py#L599)

**Passed.** The controller stopped at tick 20. Reload returned to `(2778, 3401, 0)` with journal stage 3 and the Keep destination. [Fixture 259720987218420](https://github.com/notdiogenes/rs-sdk/blob/34cd16f87ed794202330547c366e1a75e170cc3c/control/bench/projects/merlins-crystal/land-keep-runs.json#L319)

## Earlier failures and retests

- The initial adapter expected an engine v10 save at the entry check. The fixtures enter with v6 saves, so all ten cases failed before a controller exit was recorded. The updated reader handles both v6 fixtures and v10 checkpoints. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/34cd16f87ed794202330547c366e1a75e170cc3c/control/bench/projects/merlins-crystal/land-keep-runs.json) · [Save format reader](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/adapter.py#L555)
- The next campaign verified nine cases. Its `R02` audit recorded `before-wall` from tick 12 to 16 and lacked the second release. The earlier trigger looked for the narration in the dialogue text. The updated fixture keys the second hold to the Continue option after the confirmed Yes. The final `R02` recorded both releases, and all ten saves were verified. [Earlier R02 failure](https://github.com/notdiogenes/rs-sdk/blob/34cd16f87ed794202330547c366e1a75e170cc3c/control/bench/projects/merlins-crystal/land-keep-runs.json#L1025) · [Revised trigger](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/landing-faults.ts#L88) · [Final R02 evidence](https://github.com/notdiogenes/rs-sdk/blob/34cd16f87ed794202330547c366e1a75e170cc3c/control/bench/projects/merlins-crystal/land-keep-runs.json#L113)

| Earlier candidate | Campaign seed | Passes | Expected blocks | Failures | Fresh passes | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| `f054bce` | `62047133873955` | 0 | 0 | 10 | 0 | [Archived result](https://github.com/notdiogenes/rs-sdk/blob/34cd16f87ed794202330547c366e1a75e170cc3c/control/bench/projects/merlins-crystal/land-keep-runs.json) |
| `df31c42` | `64286239076305` | 9 | 0 | 1 | 0 | [Archived result](https://github.com/notdiogenes/rs-sdk/blob/34cd16f87ed794202330547c366e1a75e170cc3c/control/bench/projects/merlins-crystal/land-keep-runs.json) |
