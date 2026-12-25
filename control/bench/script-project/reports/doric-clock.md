# Doric’s Quest recovers after the first iron rock depletes

**Both clocks passed.** The [SDK fix](https://github.com/notdiogenes/rs-sdk/commit/489ca581dc0c1dfa281d2f226251a10a9b20a86a) closes the [earlier iron-loss failure](doric-verdicts.md#iron-loss-exposed-a-clock-difference). The [quest](../../../tasks/quests/dorics-quest.ts#L51-L71) still allows 8,500 ms per swing and 150 ticks without new ore. The [sanitized receipts](doric-clock.json) include the failing control, the recovery runs and the ordinary mining checks.

| Run | Interrupted wait in client ticks | Wall time in wait | First retry after dispatch | Fixture time | Outcome |
| --- | ---: | ---: | ---: | ---: | --- |
| Original SDK, lockstep | 299 | 8.492 s | None | 31.151 s | Failed with zero iron |
| Final SDK, lockstep | 22 | 0.598 s | 27 ticks | 29.219 s | Completed and reloaded |
| Final SDK, 400 ms | 21 | 8.515 s | 26 ticks | 186.979 s | Completed and reloaded |

The two successful [fixture times](../main.py#L68-L137) include setup, the controller, logout, save verification, reattachment and teardown. Lockstep was **6.40× faster** in this single pair. The two runs overlapped in separate local worlds. The earlier successful pair on the first fix took 38.546 s and 187.305 s respectively. These seeded diagnostics earned zero fresh qualification passes.

## What changed

With the [original SDK](https://github.com/notdiogenes/rs-sdk/tree/8c10701a996d100a58d3cae11925345d9fb974ca/sdk) and the regression fixture under development, the interrupted wait ran from client tick 258 to 557. The quest’s 150-tick limit had already elapsed when control returned. It stopped with six clay, four copper and no iron. The failed attempt has no successful checkpoint.

The [lockstep controller](../lockstep/controller.mjs) registers a [gameplay clock](../../../../sdk/execution-context.ts) for its SDK client. An 8,500 ms budget at 400 ms per tick rounds up to 22 ticks. Both the outer action and nested observations count advances. A final-tick result can still succeed. A 15-second wall-clock watchdog handles stalled updates. The [clock tests](../../../../sdk/test/game-clock.test.ts) cover skipped and repeated frames, cancellation, the deadline boundary and isolation from live clients.

## What the permanent test proves

[Run both tests](../../../../docs/agents/lockstep.md#doric-mining-regression) on a prepared local engine. Campaign seed 102 selects fixture 190357881916493. Both runs used the same planned case, candidate files, adapter and [one-shot engine intervention](doric-iron-loss.ts). The starting saves matched after excluding the [last-login time and checksum](../../../../sdk/test/utils/save-generator.ts#L450-L458). Each began with 41 Mining, one rune pickaxe and an empty bank.

The [adapter](../doric_mining.py#L109-L161) matched the engine event to the first iron dispatch, rock 2093 at (2971, 3237) in both runs. Engine and client ticks have different origins. The table measures the retry from the first dispatch using client ticks only. Each retry occurred before the first iron entered inventory.

The [I02 test](../test_doric_mining.py#L31-L72) verified all three supply targets in one invocation. Both runs delivered six clay, four copper and two iron. Each checkpoint reloaded with the quest complete, one quest point, 180 coins, the rune pickaxe, 53,749 Mining XP and zero ore. The checkpoint checksums and saved inventories were verified separately.

## Why the fixture matters

The ordinary seed 101 mining regression also passed. A separate [bounded search](../doric_seeds.py) screened 1,024 seeds and ran 101 and 102 with competition enabled on 102. Both passed and demonstrated delivery on the first attempt. The [competition trace](doric-clock.json) recorded 202 rolls and eight depletions, with zero active targets depleted. The search reported a coverage gap. Use the forced case to verify the specific failure even when the exploratory run succeeds.

## Other local checks and failed attempts

- On the [final SDK](https://github.com/notdiogenes/rs-sdk/commit/3b63d6806991cb0e0f4dfbf76c7e04f542b399b8), all 456 SDK tests, 335 quest and supply tests and 70 Lite tests passed in separate runs. Root type checking and the generated API check passed. The shared bench passed 65 offline tests. Its six opt-in game tests passed in separate invocations on the first fix. The three mining cases also passed on the final SDK.
- Three additional starts on the final SDK failed before mining while the compiler and several suites ran concurrently. Each reported a planner request timeout. The [receipts](doric-clock.json) preserve them under `guard-lock`, `guard-real` and `guard-clean`. Fresh worlds with the original timeouts supplied the final results. Failed starts are excluded from the speed ratio.
- The full Bun run spanned the stall-guard edit and reported 1,947 passes, five failures and one skipped full-disk test. The new stall test passed in a fresh SDK process. The Slayer drop test passed separately and the Lite packet hook passed against the prepared local engine. Two Unix socket tests still hit `EPERM` on both the parent and the final SDK. The [planner](../../../dashboard-revisions.test.ts#L506-L507) and [supervisor](../../../dashboard-audit.test.ts#L261-L262) TCP variants passed.
