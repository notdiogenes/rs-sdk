# Falador · deposit--finish

Move carried output into Falador East Bank and verify both sides of each transfer. Confirm stock at an open Falador East Bank, close it and signal the target once without starting another batch. Observe both handoffs in order in one invocation.

## [0c1c644f](https://github.com/notdiogenes/rs-sdk/commit/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb) · fail

[Run 99974426871958](../evidence/deposit--finish-99974426871958.json) recorded 11 passes, 0 expected blocks, 1 failures and 0 incomplete cases. The fresh gate credited 0 passes.

Scope digest `f84d3ea4cfa626762275aee46d5a863ebacba52e8fe7ca9b64682a59b306f32e`.

Parent digests — [deposit](../evidence/deposit-152754759853577.json) `a53a264b87c619674efae8cd2a27ed31aba9efca6c537856deec6d3b5a49fd64`, [finish](../evidence/finish-210056332721520.json) `5fa26fd7a0b15d1ef7e830064bc98c975dad0459dfc66423639cd1fbac94a708`.

The tests use seeded gameplay. Injected faults are synthetic. The checks and recorded events below refer to the normal controller.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/tasks/falador-steel-cannonballs.ts) · [action_faults.py](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/action_faults.py) · [finish_pairs.py](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/finish_pairs.py) · [navigation.py](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/navigation.py) · [standard.py](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/standard.py)

### close-death · Diagnostic pass

[C01](../test-reports/C01.md) · [Run 99974426871958](../evidence/deposit--finish-99974426871958.json) · Seed `206077860884138` · 243.69 s

The bank fixture used steel target 2. Bank contents — 1 steel bar. Bag contents — 1 steel bar. Trigger native death during two successive bank closures. Require two new lives, returns to the bank in one invocation and no dispatch while dead. Observed deposit at tick 30, finish at tick 509. The controller confirmed 2 steel bars against a target of 2 and issued 1 credit. No withdrawal or conversion occurred. Close attempts on lives 1, 2, 3. Death and respawn ticks were 32 → 38 and 272 → 278. Reload verified 2 steel bars in the bank and an empty bag. Reopened at tick 28.

### bars-28 · Diagnostic pass

[S01](../test-reports/S01.md) · [I01](../test-reports/I01.md) · [Run 99974426871958](../evidence/deposit--finish-99974426871958.json) · Seed `104626120985568` · 38.18 s

The bank fixture used steel target 28. Bank contents — 1 steel bar, 1 iron ore, 2 coal. Bag contents — 28 steel bars. Fill 28 slots and transfer the whole bag. Require one confirmation at or above the target without starting another batch. Observed deposit at tick 22, finish at tick 24. The controller confirmed 29 steel bars against a target of 28 and issued 1 credit. No withdrawal or conversion occurred. Reload verified 29 steel bars, 1 iron ore, 2 coal in the bank and an empty bag. Reopened at tick 16.

### close-accepted · Failed attempt

[A01](../test-reports/A01.md) · [Run 99974426871958](../evidence/deposit--finish-99974426871958.json) · Seed `205559833689544` · 24.72 s

The bank fixture used steel target 2. Bank contents — 1 steel bar. Bag contents — 1 steel bar. The first close reports success without closing the bank. Confirm the modal remains open until a real retry succeeds. Failed check — Failed terminal pair. The controller confirmed two banked steel bars at tick 16. After a close timeout at tick 29, tick 30 revision 33 still showed modal 5292 but the planner reported `exhausted`. Revision 34 showed modal -1. The script exited with “Insufficient supplies for steel with 0 banked.” No reload was verified. Recorded interactLoc at tick 11, bankDeposit at tick 14, injected at tick 16, retry at tick 28, closeModal at tick 28, closeModal at tick 30. No fresh credit.

### action-retry-deposit · Diagnostic pass

[A01](../test-reports/A01.md) · [Run 99974426871958](../evidence/deposit--finish-99974426871958.json) · Seed `109275836608676` · 61.75 s

The furnace fixture used cannonballs target 4. Bank contents — empty. Bag contents — 4 cannonballs, 1 ammo mould. Exercise deposit action 1. Accept one action without applying it, then reject the next attempt. Require advancing ticks and unchanged stock until a real dispatch. Observed deposit at tick 75, finish at tick 77. The bank received 4 cannonballs. The action log recorded no-effect at tick 45, rejection at tick 58, forward at tick 71, forward at tick 73. Reload verified 4 cannonballs, 1 ammo mould in the bank and an empty bag.

### exhausted-steel · Diagnostic pass

[S01](../test-reports/S01.md) · [Run 99974426871958](../evidence/deposit--finish-99974426871958.json) · Seed `154718124103036` · 67.6 s

The bank fixture used steel with no numeric target. Bank contents — empty. Bag contents — 1 steel bar. Deposit the carried output with no remaining recipe. Verify exhaustion and finish without emitting a numeric target credit. Observed deposit at tick 39, finish at tick 41. Supplies were exhausted after banking. The controller finished with 1 steel bar banked and no numeric target credit. No withdrawal or conversion occurred. Reload verified 1 steel bar in the bank and an empty bag. Reopened at tick 13.

### action-stale-deposit · Diagnostic pass

[R02](../test-reports/R02.md) · [Run 99974426871958](../evidence/deposit--finish-99974426871958.json) · Seed `55690299447819` · 66.72 s

The furnace fixture used cannonballs target 4. Bank contents — empty. Bag contents — 4 cannonballs, 1 ammo mould. Exercise deposit action 1. Hold a frame before the action and again in flight. Verify that no dispatch uses stale information. Observed deposit at tick 102, finish at tick 105. The bank received 4 cannonballs. The action log recorded freeze at tick 50, stale at tick 50, fresh at tick 76, forward at tick 76, freeze at tick 76, stale at tick 76, fresh at tick 99, forward at tick 99. Reload verified 4 cannonballs, 1 ammo mould in the bank and an empty bag.

### exhausted-balls · Diagnostic pass

[S01](../test-reports/S01.md) · [Run 99974426871958](../evidence/deposit--finish-99974426871958.json) · Seed `114072627851564` · 47.68 s

The bank fixture used cannonballs with no numeric target. Bank contents — empty. Bag contents — 4 cannonballs, 1 ammo mould. Deposit the carried output with no remaining recipe. Verify exhaustion and finish without emitting a numeric target credit. Observed deposit at tick 34, finish at tick 36. Supplies were exhausted after banking. The controller finished with 4 cannonballs banked and no numeric target credit. No withdrawal or conversion occurred. Reload verified 4 cannonballs, 1 ammo mould in the bank and an empty bag. Reopened at tick 21.

### navigation-blocked-walk · Diagnostic pass

[N02](../test-reports/N02.md) · [Run 99974426871958](../evidence/deposit--finish-99974426871958.json) · Seed `162089613330510` · 49.8 s

The furnace fixture used cannonballs target 4. Bank contents — empty. Bag contents — 4 cannonballs, 1 ammo mould. Interrupt an accepted walk. Require a stationary interval, fresh movement and a verified landing. Observed deposit at tick 49, finish at tick 51. The bank received 4 cannonballs. The engine interrupted movement at tick 31 and released it at tick 37. The route ended at [3012, 3357, 0] at tick 42. Reload verified 4 cannonballs, 1 ammo mould in the bank and an empty bag.

### bars-27 · Diagnostic pass

[S01](../test-reports/S01.md) · [I01](../test-reports/I01.md) · [Run 99974426871958](../evidence/deposit--finish-99974426871958.json) · Seed `77226483944578` · 38.55 s

The bank fixture used steel target 28. Bank contents — 1 steel bar, 1 iron ore, 2 coal. Bag contents — 27 steel bars. Fill 27 slots and transfer the whole bag. Require one confirmation at or above the target without starting another batch. Observed deposit at tick 17, finish at tick 19. The controller confirmed 28 steel bars against a target of 28 and issued 1 credit. No withdrawal or conversion occurred. Reload verified 28 steel bars, 1 iron ore, 2 coal in the bank and an empty bag. Reopened at tick 18.

### navigation-upstairs · Diagnostic pass

[N01](../test-reports/N01.md) · [Run 99974426871958](../evidence/deposit--finish-99974426871958.json) · Seed `94305050160279` · 62.41 s

The furnace fixture used cannonballs target 4. Bank contents — empty. Bag contents — 4 cannonballs, 1 ammo mould. Starting tile — [2971, 3373, 1]. Start on the declared upper floor and verify the route back to the bank. Observed deposit at tick 77, finish at tick 79. The bank received 4 cannonballs. The descent from [2971, 3373, 1] began at tick 40. The route ended at [3012, 3357, 0] at tick 70. Reload verified 4 cannonballs, 1 ammo mould in the bank and an empty bag.

### clean · Diagnostic pass

[clean](../test-reports/clean.md) · [Run 99974426871958](../evidence/deposit--finish-99974426871958.json) · Seed `106293414803207` · 37.47 s

The furnace fixture used cannonballs target 4. Bank contents — empty. Bag contents — 4 cannonballs, 1 ammo mould. Verify deposit → finish against the declared inventory and bank changes, then check persistence. Observed deposit at tick 43, finish at tick 46. The bank received 4 cannonballs. Reload verified 4 cannonballs, 1 ammo mould in the bank and an empty bag.

### close-rejected · Diagnostic pass

[A01](../test-reports/A01.md) · [Run 99974426871958](../evidence/deposit--finish-99974426871958.json) · Seed `183036361624161` · 51.2 s

The bank fixture used steel target 2. Bank contents — 1 steel bar. Bag contents — 1 steel bar. The first close is rejected. Require a real retry before crediting the target. Observed deposit at tick 24, finish at tick 42. The controller confirmed 2 steel bars against a target of 2 and issued 1 credit. No withdrawal or conversion occurred. The recorded actions were injected at tick 24, retry at tick 36, closeModal at tick 36, interactLoc at tick 38, closeModal at tick 40. Reload verified 2 steel bars in the bank and an empty bag. Reopened at tick 12.

## [e29a0a43](https://github.com/notdiogenes/rs-sdk/commit/e29a0a43fd7a3514ede78a74fab3109cf1327c10) · replay

[Replay 205559833689544](../evidence/deposit--finish-99974426871958-replay-205559833689544.json) recorded 1 passes, 0 expected blocks, 0 failures and 0 incomplete cases. The fresh gate credited 0 passes.

Scope digest `401dc100a3dcad4254778a55af3ccbc10cf25c1bd8bbf3517023e8ca48a4dfdb`.

The fixture definition and individual seed match [Run 99974426871958](../evidence/deposit--finish-99974426871958.json). This diagnostic replay contributes zero fresh passes.

This candidate includes the [bank-close fix](https://github.com/notdiogenes/rs-sdk/commit/e29a0a43fd7a3514ede78a74fab3109cf1327c10). Both the initial dispatch and its retry must observe a closed bank and a closed interface. [Regression tests](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/sdk/test/bank-close.test.ts) exercise those checks.

Parent digests — [deposit](../evidence/deposit-44477881339922.json) `faa6c07165ab019ceb7bc89712521a303347f1c489ddebe3b27b0088390b7977`, [finish](../evidence/finish-266101103130891.json) `bd4ae33ef1039973d5c1e5ef11796343f523f461fa938bf98529dea3cf8de99a`.

Dependency changes since [Run 99974426871958](../evidence/deposit--finish-99974426871958.json) include `parent/deposit`, `parent/finish`, `sdk/actions.ts#BotActions.closeBank`.

The tests use seeded gameplay. Injected faults are synthetic. The checks and recorded events below refer to the normal controller.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/tasks/falador-steel-cannonballs.ts) · [finish_pairs.py](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/bench/projects/falador-steel-cannonballs/finish_pairs.py)

### close-accepted · Diagnostic replay

[A01](../test-reports/A01.md) · [Replay 205559833689544](../evidence/deposit--finish-99974426871958-replay-205559833689544.json) · Seed `205559833689544` · 50.46 s

The bank fixture used steel target 2. Bank contents — 1 steel bar. Bag contents — 1 steel bar. The first close reports success without closing the bank. Confirm the modal remains open until a real retry succeeds. Observed deposit at tick 35, finish at tick 49. The controller confirmed 2 steel bars against a target of 2 and issued 1 credit. No withdrawal or conversion occurred. The recorded actions were injected at tick 35, retry at tick 47, closeModal at tick 47. Reload verified 2 steel bars in the bank and an empty bag. Reopened at tick 21. Earlier failure in [Run 99974426871958](../evidence/deposit--finish-99974426871958.json). The [revised close routine](https://github.com/notdiogenes/rs-sdk/commit/e29a0a43fd7a3514ede78a74fab3109cf1327c10) waited for both interface flags after the retry.

## Applicability

| Scenario | Applicability |
| --- | --- |
| A01 | Required |
| C01 | Required |
| D01 | Opening a bank booth, banking stock and closing the modal involve no dialogue choice. |
| H01 | This edge resumes an existing production cycle, not a task switch at initial load. |
| H02 | The same controller owns the final output and closure. No prior task is replaced here. |
| I01 | Required |
| I02 | The terminal target is already in the bank or the bag. This edge must never acquire supplies. |
| N01 | Required |
| N02 | Required |
| Q01 | This activity has no journal transition or quest reward. |
| R01 | A stop and second controller would invalidate a single-invocation pair. Use both qualified parent restart cases, and delay observations in flight here. |
| R02 | Required |
| S01 | Required |
| T01 | No consumable world target. Falador booths are shared and the final stock is personal. |
| V01 | No pinned asset is loaded at the finish transition. Worker asset coverage belongs at startup. |
