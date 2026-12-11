# Merlin’s Crystal recovery after death

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184) · [Controller revision](https://github.com/notdiogenes/rs-sdk/commit/bcaca4f4f2bb2a603ef4254851d950fb77dd8862) · [Checksums and run records](../death-recovery-runs.json) · [Test reports](../test-reports/README.md)

Ten targeted local runs recovered from eleven deaths. Each used one controller invocation. Seven reached a completed journal with six points and closed interfaces. The other three stopped at the declared Gawain or Lancelot handoff. These are live observations on disposable accounts. No save reload, fresh 10/10 qualification per checkpoint or VPS verification is claimed. [Run records](../death-recovery-runs.json) · [Qualification rules](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)

| Seeded entry | Tick | Elapsed | Verified outcome | Evidence |
| --- | ---: | ---: | --- | --- |
| 0 · Before acceptance | 120 ms | 304.90 s | Lost 21 items, prepared again, accepted the quest and finished with six points. | [Run](../death-recovery-runs.json#L15) |
| 1 · Gawain | 120 ms | 63.65 s | Lost 21 items and reached stage 2. Planned stop. | [Run](../death-recovery-runs.json#L404) |
| 1 · Gawain, partial loss | 120 ms | 61.80 s | Lost 18 items, retained three and reached stage 2. Planned stop. | [Run](../death-recovery-runs.json#L675) |
| 2 · Lancelot | 120 ms | 65.67 s | Lost 21 items and reached stage 3. Planned stop. | [Run](../death-recovery-runs.json#L951) |
| 3 · Mordred’s floor | 120 ms | 267.74 s | Returned by crate, reached Mordred again, advanced to stage 4 and finished with six points. | [Run](../death-recovery-runs.json#L1222) |
| 4 · Altar, stocked bank | 400 ms | 471.00 s | Withdrew the lit candle and bones, verified the inscription, recovered Excalibur from the bank and finished with six points. | [Run](../death-recovery-runs.json#L1592) |
| 4 · Altar, empty bank | 120 ms | 487.25 s | Earned 249 coins, rebuilt the ritual kit, exchanged bread for Excalibur and finished with six points. | [Run](../death-recovery-runs.json#L1819) |
| 5 · Crystal floor | 120 ms | 142.51 s | Used the only banked loaf to replace Excalibur, freed Merlin and finished with six points. | [Run](../death-recovery-runs.json#L2037) |
| 6 · Before Arthur’s reward | 400 ms | 189.37 s | Died twice at stage 6. The third life claimed six points once. | [Run](../death-recovery-runs.json#L2201) |
| 7 · Credit already observed | 400 ms | 11.29 s | Died after credit. The completed-journal check preserved six points. | [Run](../death-recovery-runs.json#L2392) |

## Reproduce the probes

Use the [local setup](../../../../../docs/agents/quest-development.md#bring-up-a-playable-local-account) and an isolated [LocalGame](../../../script-project/local_game.py) for each run. The records contain the exact save-generator config derived from the [Merlin fixture entries](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/suite.json). Use 400 ms for normal verification. The 120 ms runs are accelerated diagnostics. Start [the normal controller](../../../../tasks/quests/merlins-crystal.ts) once with audit enabled and no route override. [Environment and cases](../death-recovery-runs.json)

Trigger the local engine’s [death procedure](../../../../../server/content/scripts/_test/scripts/cheats/cheat_other.rs2#L25) at the recorded audit event. Verify the engine stage before each trigger. Set the disposable player's skull before the trigger for total loss, or leave normal protection in place for partial loss. For the two-death case, trigger again after the controller reselects stage 6. For the post-credit case, start at 6 and trigger only on the reward observation at stage 7. [Death rules](../../../../../server/content/scripts/player/scripts/death.rs2#L81) · [Triggers](../death-recovery-runs.json)

Compare inventory and equipment together by ID and count. Verify the next living player has a different life ID and a later tick. Both altar cases closed panel 8134 while at zero HP. The audits recorded no other actions between the death and respawn events. Compare engine ticks within the engine trace and client ticks within the controller trace. The three planned stops sent SIGTERM after the target handoff and returned 143. All seven completion checks returned 0. [Run records](../death-recovery-runs.json)

## Supporting checks

| Local check | Result |
| --- | --- |
| `bun run typecheck` and webclient typecheck | Passed. |
| `bun test control/tasks/quests sdk/test/execution-cancellation.test.ts sdk/test/runner-lifecycle.test.ts` | 193 passed. |
| `python3 -m unittest discover -s control/bench/script-project -v` with local engine enabled | Eight passed, including ten Tutorial Island accounts and Doric’s reward after reload. An earlier tutorial campaign verified ten accounts but rejected its gate because the checkout revision changed. The fresh campaign passed on a fixed revision. |
| `bun run check` | 811 passed and two failed. The Lite action-encoding hook timed out. The isolated file passed all 12 tests with 109 assertions. The Fleet Desk web listener failed to bind its local Unix socket with `EPERM` in both the full and isolated runs. |

[Quest regressions](../../../../tasks/quests) · [Bench smoke tests](../../../script-project/test_live.py) · [Action encoding](../../../../../server/webclient/src/lite/action-encoding.test.ts) · [Listener test](../../../../dashboard-audit.test.ts#L167)
