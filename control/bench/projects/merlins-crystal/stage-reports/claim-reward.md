# Merlin’s Crystal · Claiming King Arthur’s reward

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#king-arthur-reward-evidence) · [Run JSON](../claim-reward-runs.json) · [Reports by test](../test-reports/README.md)

Start with Merlin freed at journal stage 6. Continue King Arthur’s two reward pages, wait for the completion queue, then close quest scroll 297. Verify journal stage 7 and a gain of six quest points. [King Arthur’s reward and follow-on dialogue](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/server/content/scripts/areas/area_camelot/scripts/king_arthur.rs2#L48) · [Completion queue](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L273) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/control/bench/projects/merlins-crystal/adapter.py#L1172)

## Gate result

**11/11 fresh passes, 0 failures, 0 expected blocks.** Each account reloaded after the local world restarted with journal stage 7, six additional quest points, and Holy Grail at stage 0. Candidate `61bbe42` and campaign seed `166031041265169`. [Run JSON](../claim-reward-runs.json)

Elapsed time includes world startup, the controller run, and the saved checkpoint reload.

## Tests and results

### Clean controls · Report to Arthur from both approaches and the tower

Seed journal 6 at two positions in Arthur’s court and at the actual crystal handoff. The latter exercises both ladders before the reward conversation. [King Arthur’s reward and follow-on dialogue](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/server/content/scripts/areas/area_camelot/scripts/king_arthur.rs2#L48) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/control/bench/projects/merlins-crystal/adapter.py#L1172)

**Passed.** Started at the mapped court approach and received six points after one Talk-to and two Continue clicks. Reloaded at `(2763, 3515, 0)`. [22.827 s · seed 264498945207692](../claim-reward-runs.json#L2115)

**Passed.** Started one tile south and confirmed the same reward, with Holy Grail still untouched. Reloaded at `(2764, 3515, 0)`. [22.919 s · seed 15767360114937](../claim-reward-runs.json#L2479)

**Passed.** Descended both tower ladders from `(2767, 3492, 2)` before receiving the reward in Arthur’s court. Reloaded at `(2763, 3516, 0)`. [37.060 s · seed 131696076384621](../claim-reward-runs.json#L602)

### N01 · The first lower-ladder operation is rejected

Seed journal 6 on plane 1 and return `client_rejected` for the first lower-ladder operation. The client can reject an interaction during its own path and target checks. Require a verified descent before opening the reward conversation. [SDK action results](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/AGENTS.md#L489) · [Intercepted descent](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/control/bench/projects/merlins-crystal/reward-faults.ts#L99) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/control/bench/projects/merlins-crystal/adapter.py#L1172)

**Passed.** The first attempt was from `(2769, 3492, 1)`. The retry from `(2768, 3493, 1)` landed at `(2768, 3493, 0)` before the controller found Arthur. Reloaded at `(2763, 3512, 0)`. [38.633 s · seed 63042834801220](../claim-reward-runs.json#L1160)

### N02 · The lower ladder reports success with no floor change

Return success for the first lower-ladder request without sending it to the game. An SDK dispatch result can arrive before an observable floor change. Require a verified descent before opening the reward conversation. [SDK action results](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/AGENTS.md#L489) · [Intercepted descent](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/control/bench/projects/merlins-crystal/reward-faults.ts#L99) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/control/bench/projects/merlins-crystal/adapter.py#L1172)

**Passed.** The first attempt was from `(2769, 3492, 1)`. The retry from `(2768, 3493, 1)` landed at `(2768, 3493, 0)` before the controller found Arthur. Reloaded at `(2764, 3515, 0)`. [40.853 s · seed 43178371550127](../claim-reward-runs.json#L66)

### T01 · The first nearby-NPC lookup omits King Arthur

Remove King Arthur from the first SDK lookup that sees him, then return him on the next lookup. This exercises a missing target observation while the actor remains in the game. [Filtered NPC lookup](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/control/bench/projects/merlins-crystal/reward-faults.ts#L48) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/control/bench/projects/merlins-crystal/adapter.py#L1172)

**Passed.** The controller reacquired King Arthur 251 at the same NPC index 4708. The omitted lookup was at tick 12 and the next sighting was at tick 16. One Talk-to reached the reward. Reloaded at `(2765, 3514, 0)`. [22.230 s · seed 243218628972768](../claim-reward-runs.json#L4125)

### D01 · Arthur’s opening page is delayed and the first Continue goes stale

Hold the first reward page for 1.4 seconds and send the first Continue with an expired page ID. This exercises a click made from a prior dialogue observation. [Page hold and stale guard](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/control/bench/projects/merlins-crystal/reward-faults.ts#L112) · [King Arthur’s reward and follow-on dialogue](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/server/content/scripts/areas/area_camelot/scripts/king_arthur.rs2#L48)

**Passed.** The hold released 4 frames at tick 18. The client returned `stale_dialog` and two valid Continue clicks completed the reward. Reloaded at `(2764, 3515, 0)`. [23.150 s · seed 125705762228748](../claim-reward-runs.json#L2841)

### A01 · Arthur’s Talk-to is acknowledged and then rejected

Return success on the first Talk-to without forwarding it. Return `client_rejected` on the second. Require the controller to verify a real page before advancing. [SDK action results](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/AGENTS.md#L489) · [Intercepted Talk-to results](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/control/bench/projects/merlins-crystal/reward-faults.ts#L104) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/control/bench/projects/merlins-crystal/adapter.py#L1172)

**Passed.** The requests at ticks 13 and 28 left the conversation unopened. The single game dispatch at tick 34 opened Arthur’s reward scene. Reloaded at `(2763, 3516, 0)`. [29.768 s · seed 61518929973019](../claim-reward-runs.json#L3624)

### R01 · The reward commits before the final Continue response times out

Forward Continue on Arthur’s last page. Wait for the real completed journal, points, and reward scroll before returning a synthetic timeout. Then start the normal controller again on the same account to check that the committed reward is left intact. [King Arthur’s reward and follow-on dialogue](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/server/content/scripts/areas/area_camelot/scripts/king_arthur.rs2#L48) · [Completion queue](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L273) · [Reward before the withheld result](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/control/bench/projects/merlins-crystal/reward-faults.ts#L121)

**Passed.** The final Continue was sent at tick 17 and the 6-point reward state with scroll 297 appeared at tick 19. The same-account repeat exited 0 with 0 SDK actions and the same point total and Grail status. Reloaded at `(2764, 3515, 0)`. [20.948 s · seed 50218290810125](../claim-reward-runs.json#L4536)

### R02 · State stalls before Talk-to and when the reward scroll opens

Hold SDK frames for 1.4 seconds at the target lookup and again when the committed reward scroll first appears. Reject movement, interactions, Continue, or modal closure during either hold. [State hold and dispatch checks](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/control/bench/projects/merlins-crystal/reward-faults.ts#L90) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/control/bench/projects/merlins-crystal/adapter.py#L1172)

**Passed.** The pre-talk hold released 3 frames at tick 15. The reward hold released 4 frames at tick 25. The controller waited through both holds. Reloaded at `(2763, 3516, 0)`. [25.685 s · seed 50738757519986](../claim-reward-runs.json#L1697)

### Q01 · Stop after awarding six points on top of an existing point

Seed Imp Catcher complete. Read the new point total after Merlin’s reward and check that the reward UI closes before the controller exits normally. [Imp Catcher completion and points](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/server/content/scripts/general/configs/quest.constant#L104) · [Completion queue](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L273) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/61bbe42cd093b29974441b75db19be0fcd2da797/control/bench/projects/merlins-crystal/adapter.py#L1172)

**Passed.** The account went from 1 to 7 quest points. The final handoff was at tick 23, and the controller exited 0 with Holy Grail still at stage 0. Reloaded at `(2762, 3515, 0)`. [21.465 s · seed 23884349995176](../claim-reward-runs.json#L3254)

## Earlier attempts and verification

| Earlier fixture | Result | Evidence |
| --- | --- | --- |
| `clean-mapped` | Replay pass | [Fixture receipt](../claim-reward-runs.json#L5007) |
| `from-crystal-handoff` | Replay pass | [Fixture receipt](../claim-reward-runs.json#L5150) |

These diagnostic campaigns contributed zero fresh gate credit. [Run JSON](../claim-reward-runs.json)

All 168 quest unit tests and seven bench unit tests passed. Two opt-in bench tests were skipped. The root typecheck produced the same 32 diagnostics on the baseline and reward candidate. [Check results](../claim-reward-runs.json)
