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

## [77355f07](https://github.com/notdiogenes/rs-sdk/commit/77355f07c792a30002f84caa76e3a577d7eb2229) · pass

[Run 122711073587748](../evidence/deposit--finish-122711073587748.json) recorded 12 passes, 0 expected blocks, 0 failures and 0 incomplete cases. Fresh gate credit 12.

Scope digest `401dc100a3dcad4254778a55af3ccbc10cf25c1bd8bbf3517023e8ca48a4dfdb`.

Parent digests `deposit` `faa6c07165ab019ceb7bc89712521a303347f1c489ddebe3b27b0088390b7977`, `finish` `bd4ae33ef1039973d5c1e5ef11796343f523f461fa938bf98529dea3cf8de99a`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/77355f07c792a30002f84caa76e3a577d7eb2229/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/77355f07c792a30002f84caa76e3a577d7eb2229/control/tasks/falador-steel-cannonballs.ts)

### bars-27 · Fresh pass

[S01](../test-reports/S01.md) · [I01](../test-reports/I01.md) · [Run 122711073587748](../evidence/deposit--finish-122711073587748.json) · Seed `76394533949374` · 25.16 s

Start bank for steel, target 28. Bag 27 × item 2353. Bank 1 × item 2353, 1 × item 440, 2 × item 453. Fixture group/mode `finish-pair`. deposit at tick 14, finish at tick 16; checks handoff-1, handoff-2, terminal-stock. Reloaded bag empty, bank 28 × item 2353, 1 × item 440, 2 × item 453. Fault proof `{"S01":{"item":2353,"target":28,"banked":28,"credits":1,"bank":{"2353":28,"440":1,"453":2},"life":1,"openingStock":1},"I01":{"slots":27,"deposited":{"2353":27}}}`.

### exhausted-balls · Fresh pass

[S01](../test-reports/S01.md) · [Run 122711073587748](../evidence/deposit--finish-122711073587748.json) · Seed `280574015669955` · 26.73 s

Start bank for cannonballs, target untargeted. Bag 4 × item 2, 1 × item 4. Bank empty. Fixture group/mode `finish-pair`. deposit at tick 16, finish at tick 18; checks handoff-1, handoff-2, terminal-stock. Reloaded bag empty, bank 4 × item 2, 1 × item 4. Fault proof `{"S01":{"item":2,"target":null,"banked":4,"credits":0,"bank":{"2":4,"4":1},"life":1,"openingStock":0}}`.

### exhausted-steel · Fresh pass

[S01](../test-reports/S01.md) · [Run 122711073587748](../evidence/deposit--finish-122711073587748.json) · Seed `271224259686924` · 17.53 s

Start bank for steel, target untargeted. Bag 1 × item 2353. Bank empty. Fixture group/mode `finish-pair`. deposit at tick 12, finish at tick 14; checks handoff-1, handoff-2, terminal-stock. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"S01":{"item":2353,"target":null,"banked":1,"credits":0,"bank":{"2353":1},"life":1,"openingStock":0}}`.

### clean · Fresh pass

[clean](../test-reports/clean.md) · [Run 122711073587748](../evidence/deposit--finish-122711073587748.json) · Seed `229690008180743` · 27.34 s

Start furnace for cannonballs, target 4. Bag 4 × item 2, 1 × item 4. Bank empty. Fixture group/mode `clean`. deposit at tick 42, finish at tick 44; checks handoff-1, handoff-2. Reloaded bag empty, bank 4 × item 2, 1 × item 4.

### bars-28 · Fresh pass

[S01](../test-reports/S01.md) · [I01](../test-reports/I01.md) · [Run 122711073587748](../evidence/deposit--finish-122711073587748.json) · Seed `118475844708010` · 19.92 s

Start bank for steel, target 28. Bag 28 × item 2353. Bank 1 × item 2353, 1 × item 440, 2 × item 453. Fixture group/mode `finish-pair`. deposit at tick 13, finish at tick 15; checks handoff-1, handoff-2, terminal-stock. Reloaded bag empty, bank 29 × item 2353, 1 × item 440, 2 × item 453. Fault proof `{"S01":{"item":2353,"target":28,"banked":29,"credits":1,"bank":{"2353":29,"440":1,"453":2},"life":1,"openingStock":1},"I01":{"slots":28,"deposited":{"2353":28}}}`.

### navigation-blocked-walk · Fresh pass

[N02](../test-reports/N02.md) · [Run 122711073587748](../evidence/deposit--finish-122711073587748.json) · Seed `202594128766755` · 33.88 s

Start furnace for cannonballs, target 4. Bag 4 × item 2, 1 × item 4. Bank empty. Fixture group/mode `navigation`. deposit at tick 49, finish at tick 51; checks handoff-1, handoff-2, travel-proof. Reloaded bag empty, bank 4 × item 2, 1 × item 4. Fault proof `{"N02":{"engineStimulus":{"tick":13,"tile":[2974,3368,0],"target":[2974,3373],"result":"interrupted"},"engineRelease":{"tick":20,"tile":[2974,3368,0],"target":[2974,3373],"result":"open"},"observations":[{"tick":8,"x":2974,"z":3368},{"tick":9,"x":2974,"z":3368},{"tick":10,"x":2974,"z":3368},{"tick":11,"x":2974,"z":3368}],"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":2974,"z":3368,"level":0},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":41}}}`.

### navigation-upstairs · Fresh pass

[N01](../test-reports/N01.md) · [Run 122711073587748](../evidence/deposit--finish-122711073587748.json) · Seed `266006539420653` · 33.13 s

Start furnace for cannonballs, target 4. Bag 4 × item 2, 1 × item 4. Bank empty. Fixture group/mode `navigation`. deposit at tick 51, finish at tick 53; checks handoff-1, handoff-2, travel-proof. Reloaded bag empty, bank 4 × item 2, 1 × item 4. Fault proof `{"N01":{"origin":[2971,3373,1],"startTick":3,"stairs":[2971,3371],"descentTick":16,"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":2971,"z":3373,"level":1},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":44}}}`.

### close-death · Fresh pass

[C01](../test-reports/C01.md) · [Run 122711073587748](../evidence/deposit--finish-122711073587748.json) · Seed `171246596402179` · 210.0 s

Start bank for steel, target 2. Bag 1 × item 2353. Bank 1 × item 2353. Fixture group/mode `death`. deposit at tick 17, finish at tick 479; checks handoff-1, handoff-2, terminal-stock. Reloaded bag empty, bank 2 × item 2353. Fault proof `{"C01":{"deaths":[{"tick":23,"attempt":1,"item":"bank-close","skull":false,"tile":[3011,3355,0],"modal":5292},{"tick":258,"attempt":2,"item":"bank-close","skull":false,"tile":[3011,3355,0],"modal":5292}],"firstClose":{"tick":17,"life":1,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{},"worn":{},"bank":{"2353":2},"action":"closeModal"},"recoveries":[{"down":{"tick":19,"life":1,"dead":true,"hp":0,"tile":[3011,3355,0],"bag":{},"worn":{}},"up":{"tick":25,"life":2,"dead":false,"hp":10,"tile":[3222,3217,0],"bag":{},"worn":{}},"nextClose":{"tick":252,"life":2,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{},"worn":{},"bank":{"2353":2},"action":"closeModal"}},{"down":{"tick":254,"life":2,"dead":true,"hp":0,"tile":[3011,3355,0],"bag":{},"worn":{}},"up":{"tick":260,"life":3,"dead":false,"hp":10,"tile":[3222,3219,0],"bag":{},"worn":{}},"nextClose":{"tick":477,"life":3,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{},"worn":{},"bank":{"2353":2},"action":"closeModal"}}]}}`.

### action-retry-deposit · Fresh pass

[A01](../test-reports/A01.md) · [Run 122711073587748](../evidence/deposit--finish-122711073587748.json) · Seed `268714239526643` · 39.44 s

Start furnace for cannonballs, target 4. Bag 4 × item 2, 1 × item 4. Bank empty. Fixture group/mode `action`. deposit at tick 69, finish at tick 71; checks handoff-1, handoff-2, action-recovery. Reloaded bag empty, bank 4 × item 2, 1 × item 4. Fault proof `{"A01":{"schedule":{"mode":"retry","step":"deposit","occurrence":1},"observations":[{"event":"no-effect","tick":39,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":10847,"type":"bankDeposit"},{"event":"rejection","tick":52,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":10847,"type":"bankDeposit"},{"event":"forward","tick":65,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":10847,"type":"bankDeposit","age":2},{"event":"forward","tick":67,"life":1,"tile":[3011,3355,0],"bag":{"4":1},"bank":{"2":4},"xp":10847,"type":"bankDeposit","age":4}]}}`.

### close-accepted · Fresh pass

[A01](../test-reports/A01.md) · [Run 122711073587748](../evidence/deposit--finish-122711073587748.json) · Seed `229328959297908` · 28.75 s

Start bank for steel, target 2. Bag 1 × item 2353. Bank 1 × item 2353. Fixture group/mode `accepted`. deposit at tick 15, finish at tick 29; checks handoff-1, handoff-2, terminal-stock. Reloaded bag empty, bank 2 × item 2353. Fault proof `{"A01":[{"fault":"accepted","label":"injected","tick":15,"open":true,"life":1,"accepted":true},{"fault":"accepted","label":"retry","tick":27,"open":true,"life":1},{"fault":"accepted","label":"dispatch","tick":27,"open":true,"life":1,"action":"closeModal"}]}`.

### close-rejected · Fresh pass

[A01](../test-reports/A01.md) · [Run 122711073587748](../evidence/deposit--finish-122711073587748.json) · Seed `75992471201104` · 25.12 s

Start bank for steel, target 2. Bag 1 × item 2353. Bank 1 × item 2353. Fixture group/mode `rejected`. deposit at tick 13, finish at tick 27; checks handoff-1, handoff-2, terminal-stock. Reloaded bag empty, bank 2 × item 2353. Fault proof `{"A01":[{"fault":"rejected","label":"injected","tick":13,"open":true,"life":1,"accepted":false},{"fault":"rejected","label":"retry","tick":25,"open":true,"life":1},{"fault":"rejected","label":"dispatch","tick":25,"open":true,"life":1,"action":"closeModal"}]}`.

### action-stale-deposit · Fresh pass

[R02](../test-reports/R02.md) · [Run 122711073587748](../evidence/deposit--finish-122711073587748.json) · Seed `161496679441366` · 49.77 s

Start furnace for cannonballs, target 4. Bag 4 × item 2, 1 × item 4. Bank empty. Fixture group/mode `action`. deposit at tick 93, finish at tick 95; checks handoff-1, handoff-2, action-recovery. Reloaded bag empty, bank 4 × item 2, 1 × item 4. Fault proof `{"R02":{"schedule":{"mode":"stale","step":"deposit","occurrence":1},"observations":[{"event":"freeze","tick":37,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":10847,"phase":"before"},{"event":"stale","tick":37,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":10847,"age":10400,"frames":26},{"event":"fresh","tick":64,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":10847,"age":10,"frames":27},{"event":"forward","tick":64,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":10847,"type":"bankDeposit","age":13},{"event":"freeze","tick":64,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":10847,"phase":"during"},{"event":"stale","tick":64,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":10847,"age":10405,"frames":26},{"event":"fresh","tick":91,"life":1,"tile":[3011,3355,0],"bag":{"4":1},"bank":{"2":4},"xp":10847,"age":16,"frames":27},{"event":"forward","tick":91,"life":1,"tile":[3011,3355,0],"bag":{"4":1},"bank":{"2":4},"xp":10847,"type":"bankDeposit","age":16}]}}`.

## [e110c85b](https://github.com/notdiogenes/rs-sdk/commit/e110c85bf00c90b373a1ec2483c08896044a2500) · interrupted-no-summary

[Run 96004885719169-scope-superseded](../evidence/deposit--finish-96004885719169-scope-superseded.json) recorded 1 passes, 0 expected blocks, 0 failures and 11 incomplete cases. Fresh gate credit 0.

Scope digest `2b02c7da7bcde6f2a77891dcec69c7377bfe8340885e7eecf95eec8a63dc44a5`.

Parent digests `deposit` `34364659f8b5d5f26fff863904dd2c58e7bec5c30deec3887e1a510c933fb19e`, `finish` `bd4ae33ef1039973d5c1e5ef11796343f523f461fa938bf98529dea3cf8de99a`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/e110c85bf00c90b373a1ec2483c08896044a2500/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/e110c85bf00c90b373a1ec2483c08896044a2500/control/tasks/falador-steel-cannonballs.ts)

### navigation-upstairs · Diagnostic pass

[N01](../test-reports/N01.md) · [Run 96004885719169-scope-superseded](../evidence/deposit--finish-96004885719169-scope-superseded.json) · Seed `50781244196443` · 37.64 s

Start furnace for cannonballs, target 4. Bag 4 × item 2, 1 × item 4. Bank empty. Fixture group/mode `navigation`. deposit at tick 62, finish at tick 64; checks handoff-1, handoff-2, travel-proof. Reloaded bag empty, bank 4 × item 2, 1 × item 4. Fault proof `{"N01":{"origin":[2971,3373,1],"startTick":3,"stairs":[2971,3371],"descentTick":27,"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":2971,"z":3373,"level":1},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":55}}}`.

## [95f624d2](https://github.com/notdiogenes/rs-sdk/commit/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c) · pass

[Run 34084599758304](../evidence/deposit--finish-34084599758304.json) recorded 12 passes, 0 expected blocks, 0 failures and 0 incomplete cases. Fresh gate credit 12.

Scope digest `5dcfad2e9cdc28a9e33d6e650578cca8448ae4a16a213930c59a0aeb55f31df7`.

Parent digests `deposit` `ac07d52347f7c45762bf884b80cd2f89d1038fe387d7f4657cd4e412385bfc5c`, `finish` `bd4ae33ef1039973d5c1e5ef11796343f523f461fa938bf98529dea3cf8de99a`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/tasks/falador-steel-cannonballs.ts)

### clean · Fresh pass

[clean](../test-reports/clean.md) · [Run 34084599758304](../evidence/deposit--finish-34084599758304.json) · Seed `191947223118433` · 35.65 s

Start furnace for cannonballs, target 4. Bag 4 × item 2, 1 × item 4. Bank empty. Fixture group/mode `clean`. deposit at tick 44, finish at tick 46; checks handoff-1, handoff-2. Reloaded bag empty, bank 4 × item 2, 1 × item 4.

### navigation-blocked-walk · Fresh pass

[N02](../test-reports/N02.md) · [Run 34084599758304](../evidence/deposit--finish-34084599758304.json) · Seed `113192039626065` · 38.94 s

Start furnace for cannonballs, target 4. Bag 4 × item 2, 1 × item 4. Bank empty. Fixture group/mode `navigation`. deposit at tick 50, finish at tick 52; checks handoff-1, handoff-2, travel-proof. Reloaded bag empty, bank 4 × item 2, 1 × item 4. Fault proof `{"N02":{"engineStimulus":{"tick":22,"tile":[2974,3368,0],"target":[2974,3373],"result":"interrupted"},"engineRelease":{"tick":29,"tile":[2974,3368,0],"target":[2974,3373],"result":"open"},"observations":[{"tick":10,"x":2974,"z":3368},{"tick":11,"x":2974,"z":3368},{"tick":12,"x":2974,"z":3368},{"tick":13,"x":2974,"z":3368}],"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":2974,"z":3368,"level":0},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":43}}}`.

### close-accepted · Fresh pass

[A01](../test-reports/A01.md) · [Run 34084599758304](../evidence/deposit--finish-34084599758304.json) · Seed `33933141413722` · 26.34 s

Start bank for steel, target 2. Bag 1 × item 2353. Bank 1 × item 2353. Fixture group/mode `accepted`. deposit at tick 14, finish at tick 28; checks handoff-1, handoff-2, terminal-stock. Reloaded bag empty, bank 2 × item 2353. Fault proof `{"A01":[{"fault":"accepted","label":"injected","tick":14,"open":true,"life":1,"accepted":true},{"fault":"accepted","label":"retry","tick":26,"open":true,"life":1},{"fault":"accepted","label":"dispatch","tick":26,"open":true,"life":1,"action":"closeModal"}]}`.

### bars-28 · Fresh pass

[S01](../test-reports/S01.md) · [I01](../test-reports/I01.md) · [Run 34084599758304](../evidence/deposit--finish-34084599758304.json) · Seed `64822124752811` · 22.82 s

Start bank for steel, target 28. Bag 28 × item 2353. Bank 1 × item 2353, 1 × item 440, 2 × item 453. Fixture group/mode `finish-pair`. deposit at tick 14, finish at tick 16; checks handoff-1, handoff-2, terminal-stock. Reloaded bag empty, bank 29 × item 2353, 1 × item 440, 2 × item 453. Fault proof `{"S01":{"item":2353,"target":28,"banked":29,"credits":1,"bank":{"2353":29,"440":1,"453":2},"life":1,"openingStock":1},"I01":{"slots":28,"deposited":{"2353":28}}}`.

### exhausted-steel · Fresh pass

[S01](../test-reports/S01.md) · [Run 34084599758304](../evidence/deposit--finish-34084599758304.json) · Seed `237387614118596` · 25.97 s

Start bank for steel, target untargeted. Bag 1 × item 2353. Bank empty. Fixture group/mode `finish-pair`. deposit at tick 14, finish at tick 16; checks handoff-1, handoff-2, terminal-stock. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"S01":{"item":2353,"target":null,"banked":1,"credits":0,"bank":{"2353":1},"life":1,"openingStock":0}}`.

### action-stale-deposit · Fresh pass

[R02](../test-reports/R02.md) · [Run 34084599758304](../evidence/deposit--finish-34084599758304.json) · Seed `190966150485429` · 52.92 s

Start furnace for cannonballs, target 4. Bag 4 × item 2, 1 × item 4. Bank empty. Fixture group/mode `action`. deposit at tick 92, finish at tick 94; checks handoff-1, handoff-2, action-recovery. Reloaded bag empty, bank 4 × item 2, 1 × item 4. Fault proof `{"R02":{"schedule":{"mode":"stale","step":"deposit","occurrence":1},"observations":[{"event":"freeze","tick":38,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":10847,"phase":"before"},{"event":"stale","tick":38,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":10847,"age":10021,"frames":25},{"event":"fresh","tick":64,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":10847,"age":19,"frames":26},{"event":"forward","tick":64,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":10847,"type":"bankDeposit","age":22},{"event":"freeze","tick":64,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":10847,"phase":"during"},{"event":"stale","tick":64,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":10847,"age":10024,"frames":25},{"event":"fresh","tick":90,"life":1,"tile":[3011,3355,0],"bag":{"4":1},"bank":{"2":4},"xp":10847,"age":12,"frames":26},{"event":"forward","tick":90,"life":1,"tile":[3011,3355,0],"bag":{"4":1},"bank":{"2":4},"xp":10847,"type":"bankDeposit","age":13}]}}`.

### close-death · Fresh pass

[C01](../test-reports/C01.md) · [Run 34084599758304](../evidence/deposit--finish-34084599758304.json) · Seed `141237108814868` · 207.02 s

Start bank for steel, target 2. Bag 1 × item 2353. Bank 1 × item 2353. Fixture group/mode `death`. deposit at tick 15, finish at tick 477; checks handoff-1, handoff-2, terminal-stock. Reloaded bag empty, bank 2 × item 2353. Fault proof `{"C01":{"deaths":[{"tick":22,"attempt":1,"item":"bank-close","skull":false,"tile":[3011,3355,0],"modal":5292},{"tick":256,"attempt":2,"item":"bank-close","skull":false,"tile":[3011,3355,0],"modal":5292}],"firstClose":{"tick":15,"life":1,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{},"worn":{},"bank":{"2353":2},"action":"closeModal"},"recoveries":[{"down":{"tick":17,"life":1,"dead":true,"hp":0,"tile":[3011,3355,0],"bag":{},"worn":{}},"up":{"tick":23,"life":2,"dead":false,"hp":10,"tile":[3221,3220,0],"bag":{},"worn":{}},"nextClose":{"tick":249,"life":2,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{},"worn":{},"bank":{"2353":2},"action":"closeModal"}},{"down":{"tick":251,"life":2,"dead":true,"hp":0,"tile":[3011,3355,0],"bag":{},"worn":{}},"up":{"tick":257,"life":3,"dead":false,"hp":10,"tile":[3221,3218,0],"bag":{},"worn":{}},"nextClose":{"tick":475,"life":3,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{},"worn":{},"bank":{"2353":2},"action":"closeModal"}}]}}`.

### close-rejected · Fresh pass

[A01](../test-reports/A01.md) · [Run 34084599758304](../evidence/deposit--finish-34084599758304.json) · Seed `229720465286031` · 28.68 s

Start bank for steel, target 2. Bag 1 × item 2353. Bank 1 × item 2353. Fixture group/mode `rejected`. deposit at tick 17, finish at tick 31; checks handoff-1, handoff-2, terminal-stock. Reloaded bag empty, bank 2 × item 2353. Fault proof `{"A01":[{"fault":"rejected","label":"injected","tick":17,"open":true,"life":1,"accepted":false},{"fault":"rejected","label":"retry","tick":29,"open":true,"life":1},{"fault":"rejected","label":"dispatch","tick":29,"open":true,"life":1,"action":"closeModal"}]}`.

### bars-27 · Fresh pass

[S01](../test-reports/S01.md) · [I01](../test-reports/I01.md) · [Run 34084599758304](../evidence/deposit--finish-34084599758304.json) · Seed `74271153332739` · 22.57 s

Start bank for steel, target 28. Bag 27 × item 2353. Bank 1 × item 2353, 1 × item 440, 2 × item 453. Fixture group/mode `finish-pair`. deposit at tick 14, finish at tick 16; checks handoff-1, handoff-2, terminal-stock. Reloaded bag empty, bank 28 × item 2353, 1 × item 440, 2 × item 453. Fault proof `{"S01":{"item":2353,"target":28,"banked":28,"credits":1,"bank":{"2353":28,"440":1,"453":2},"life":1,"openingStock":1},"I01":{"slots":27,"deposited":{"2353":27}}}`.

### action-retry-deposit · Fresh pass

[A01](../test-reports/A01.md) · [Run 34084599758304](../evidence/deposit--finish-34084599758304.json) · Seed `90665003035398` · 40.56 s

Start furnace for cannonballs, target 4. Bag 4 × item 2, 1 × item 4. Bank empty. Fixture group/mode `action`. deposit at tick 68, finish at tick 70; checks handoff-1, handoff-2, action-recovery. Reloaded bag empty, bank 4 × item 2, 1 × item 4. Fault proof `{"A01":{"schedule":{"mode":"retry","step":"deposit","occurrence":1},"observations":[{"event":"no-effect","tick":38,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":10847,"type":"bankDeposit"},{"event":"rejection","tick":51,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":10847,"type":"bankDeposit"},{"event":"forward","tick":64,"life":1,"tile":[3011,3355,0],"bag":{"2":4,"4":1},"bank":{},"xp":10847,"type":"bankDeposit","age":2},{"event":"forward","tick":66,"life":1,"tile":[3011,3355,0],"bag":{"4":1},"bank":{"2":4},"xp":10847,"type":"bankDeposit","age":4}]}}`.

### exhausted-balls · Fresh pass

[S01](../test-reports/S01.md) · [Run 34084599758304](../evidence/deposit--finish-34084599758304.json) · Seed `13801685817764` · 23.21 s

Start bank for cannonballs, target untargeted. Bag 4 × item 2, 1 × item 4. Bank empty. Fixture group/mode `finish-pair`. deposit at tick 16, finish at tick 18; checks handoff-1, handoff-2, terminal-stock. Reloaded bag empty, bank 4 × item 2, 1 × item 4. Fault proof `{"S01":{"item":2,"target":null,"banked":4,"credits":0,"bank":{"2":4,"4":1},"life":1,"openingStock":0}}`.

### navigation-upstairs · Fresh pass

[N01](../test-reports/N01.md) · [Run 34084599758304](../evidence/deposit--finish-34084599758304.json) · Seed `45504510240394` · 36.97 s

Start furnace for cannonballs, target 4. Bag 4 × item 2, 1 × item 4. Bank empty. Fixture group/mode `navigation`. deposit at tick 54, finish at tick 56; checks handoff-1, handoff-2, travel-proof. Reloaded bag empty, bank 4 × item 2, 1 × item 4. Fault proof `{"N01":{"origin":[2971,3373,1],"startTick":3,"stairs":[2971,3371],"descentTick":20,"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":2971,"z":3373,"level":1},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":47}}}`.
