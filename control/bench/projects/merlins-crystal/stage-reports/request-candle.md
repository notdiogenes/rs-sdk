# Merlin’s Crystal · Requesting the black candle

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#black-candle-request-evidence) · [Run JSON](../request-candle-runs.json) · [Reports by test](../test-reports/README.md)

Ask the Catherby candle maker to make a black candle. Advancing the final wax offer sets bit index 1 (mask 2) in the quest component value. A fresh Talk-to opens the wax reminder when the bit is set. The controller closes that page before advancing the trade branch. [Candle maker dialogue](https://github.com/notdiogenes/rs-sdk/blob/b94d819573c0e3ba81540e79da98e83ab52bdea1/server/content/scripts/areas/area_catherby/scripts/candle_maker.rs2#L1) · [Wax offer and flag](https://github.com/notdiogenes/rs-sdk/blob/b94d819573c0e3ba81540e79da98e83ab52bdea1/server/content/scripts/areas/area_catherby/scripts/candle_maker.rs2#L35) · [Quest bit index](https://github.com/notdiogenes/rs-sdk/blob/b94d819573c0e3ba81540e79da98e83ab52bdea1/server/content/scripts/quests/quest_arthur/configs/quest_arthur.constant#L10) · [Request controller](https://github.com/notdiogenes/rs-sdk/blob/b94d819573c0e3ba81540e79da98e83ab52bdea1/control/tasks/quests/merlins-crystal.ts#L552)

## Gate result

**11/11 fresh passes, 0 expected blocks, 0 failures.** Each save reloaded at the candle shop with journal stage 4 and the wax request recorded. The candidate is `b94d819` and the campaign seed is `114382991583566`. [Run JSON](../request-candle-runs.json)

## Tests and results

### Clean controls · New and resumed requests

Seed accounts in front of the candle maker, on the prior Catherby landing, with the request already recorded, and with other component bits set. The game branches on the wax request flag and can exchange carried wax after the reminder. The checks require the reminder, its closure, and the original inventory. [Candle maker dialogue](https://github.com/notdiogenes/rs-sdk/blob/b94d819573c0e3ba81540e79da98e83ab52bdea1/server/content/scripts/areas/area_catherby/scripts/candle_maker.rs2#L1) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/b94d819573c0e3ba81540e79da98e83ab52bdea1/control/bench/projects/merlins-crystal/adapter.py#L659)

- **Pass.** Selected the black candle option once, completed the wax offer, and confirmed the reminder on a second Talk-to. [25.206 s · seed 93592579731875](../request-candle-runs.json#L3040)
- **Pass.** Walked from `(2802, 3441, 0)` to the shop and verified the request while preserving the saved Catherby crate destination. [29.234 s · seed 153558192969978](../request-candle-runs.json#L1739)
- **Pass.** Opened the wax reminder on the first Talk-to, then closed it without a dialogue click or a second request. [15.559 s · seed 271518836325382](../request-candle-runs.json#L2255)
- **Pass.** Closed the wax reminder on the first Talk-to. The original bucket of wax remained in the account after reload. [16.329 s · seed 272955416565545](../request-candle-runs.json#L2820)
- **Pass.** Finished with an empty backpack and changed the component value from 5 to 7, preserving the unrelated bits. [24.400 s · seed 248073322719264](../request-candle-runs.json#L2031)

### T01 · The candle maker is unavailable on the first Talk-to

The engine rejects an interaction if an NPC has disappeared or is no longer visible. Return `target_not_found` on the first Talk-to without forwarding it. The controller should reacquire the candle maker and continue through the actual quest dialogue. [NPC lookup](https://github.com/notdiogenes/rs-sdk/blob/b94d819573c0e3ba81540e79da98e83ab52bdea1/server/engine/src/network/game/client/handler/OpNpcHandler.ts#L22) · [Unavailable target](https://github.com/notdiogenes/rs-sdk/blob/b94d819573c0e3ba81540e79da98e83ab52bdea1/control/bench/projects/merlins-crystal/candle-faults.ts#L73) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/b94d819573c0e3ba81540e79da98e83ab52bdea1/control/bench/projects/merlins-crystal/adapter.py#L659)

**Passed.** The fixture withheld Talk-to for NPC type 562 at index 4690. The retry opened the quest dialogue and the later Talk-to verified the wax reminder. [24.822 s · seed 126755421990888](../request-candle-runs.json#L753)

### D01 · The black candle choice has an expired page ID

A guarded click can become invalid between reading and acting on a menu. Replace the first quest choice’s page ID with `expired-candle-choice` and let the real guard evaluate it. Require a fresh matching choice before the request advances. [Guarded dialogue](https://github.com/notdiogenes/rs-sdk/blob/b94d819573c0e3ba81540e79da98e83ab52bdea1/sdk/index.ts#L1306) · [Expired choice guard](https://github.com/notdiogenes/rs-sdk/blob/b94d819573c0e3ba81540e79da98e83ab52bdea1/control/bench/projects/merlins-crystal/candle-faults.ts#L81)

**Passed.** The guard returned `stale_dialog`. The controller sent the exact valid black candle choice once and verified the reminder and save. [25.442 s · seed 183497344725533](../request-candle-runs.json#L1077)

### A01 · The black candle choice reports success without progress

Intercept two clicks on the exact quest option. The first returns success without sending anything. The second returns `client_rejected` without sending. This exercises both ways a click can leave the same menu active. [SDK dispatch semantics](https://github.com/notdiogenes/rs-sdk/blob/b94d819573c0e3ba81540e79da98e83ab52bdea1/AGENTS.md#L489) · [No-effect and rejected clicks](https://github.com/notdiogenes/rs-sdk/blob/b94d819573c0e3ba81540e79da98e83ab52bdea1/control/bench/projects/merlins-crystal/candle-faults.ts#L87)

**Passed.** The successful response left the menu unchanged and the next click was rejected. A later valid click completed the wax offer, and the reminder confirmed the request. [32.396 s · seed 237755889949561](../request-candle-runs.json#L402)

### R01 · The final wax offer finishes before the action times out

Forward Continue on the final wax offer. Wait for that game dialogue to close and then return a synthetic timeout. The controller should reconcile the new state through Talk-to and verify the reminder without repeating the request choice. [Wax offer and flag](https://github.com/notdiogenes/rs-sdk/blob/b94d819573c0e3ba81540e79da98e83ab52bdea1/server/content/scripts/areas/area_catherby/scripts/candle_maker.rs2#L35) · [Timeout after the game effect](https://github.com/notdiogenes/rs-sdk/blob/b94d819573c0e3ba81540e79da98e83ab52bdea1/control/bench/projects/merlins-crystal/candle-faults.ts#L99)

**Passed.** The final Continue was sent at tick 32, and the scene was closed at tick 34 before the synthetic timeout. The next conversation showed the reminder and the save retained the flag. [24.978 s · seed 186427172628242](../request-candle-runs.json#L1401)

### R02 · The request menu and wax reminder arrive late

Hold incoming state for 1.4 seconds on the first frame carrying the choice menu and again on the first frame carrying the wax reminder. The fixture fails a Talk-to, dialogue click, or close action while a hold is active. [State timing recovery](https://github.com/notdiogenes/rs-sdk/blob/b94d819573c0e3ba81540e79da98e83ab52bdea1/docs/agents/quest-development.md#L42) · [State-frame holds](https://github.com/notdiogenes/rs-sdk/blob/b94d819573c0e3ba81540e79da98e83ab52bdea1/control/bench/projects/merlins-crystal/candle-faults.ts#L44)

**Passed.** The menu hold released 4 frames at tick 21. The reminder hold released 4 frames at tick 45. The controller used the visible choice and closed the observed reminder after release. [31.536 s · seed 223729483773882](../request-candle-runs.json#L56)

### Q01 · Stop at the verified wax request

Stop the controller as soon as it records the confirmed wax request. Require the handoff to be the final audit event and reload to confirm the component bit. [Stage boundary](https://github.com/notdiogenes/rs-sdk/blob/b94d819573c0e3ba81540e79da98e83ab52bdea1/control/bench/projects/merlins-crystal/boundary.ts#L14) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/b94d819573c0e3ba81540e79da98e83ab52bdea1/control/bench/projects/merlins-crystal/adapter.py#L659)

**Passed.** The controller exited with code 75 at tick 37. Reload restored journal stage 4 and component mask 2 at the candle shop. [25.128 s · seed 45821127139030](../request-candle-runs.json#L2527)

## Failures and verification

The gameplay gate recorded zero failures. [Run JSON](../request-candle-runs.json)

All 168 quest unit tests and seven bench unit tests passed. Two opt-in bench tests were skipped. The root typecheck reported the same 32 diagnostics on the published baseline and the candle candidate. [Check results](../request-candle-runs.json)
