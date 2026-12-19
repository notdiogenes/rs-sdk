# Falador · deposit

Move carried output into Falador East Bank and verify both sides of each transfer.

Dependent pairs include `steel--deposit`, `cast--deposit`, `deposit--load`, `deposit--finish`. Each pair requires current qualification of its parent checkpoints.

## [e29a0a43](https://github.com/notdiogenes/rs-sdk/commit/e29a0a43fd7a3514ede78a74fab3109cf1327c10) · pass

[Run 44477881339922](../evidence/deposit-44477881339922.json) recorded 9 passes, 0 expected blocks, 0 failures and 0 incomplete cases. The fresh gate credited 9 passes.

Scope digest `faa6c07165ab019ceb7bc89712521a303347f1c489ddebe3b27b0088390b7977`.

Dependency changes since [Run 152754759853577](../evidence/deposit-152754759853577.json) include `sdk/actions.ts#BotActions.closeBank`.

The tests use seeded gameplay. Injected faults are synthetic. The checks and recorded events below refer to the normal controller.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/tasks/falador-steel-cannonballs.ts) · [action_faults.py](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/bench/projects/falador-steel-cannonballs/action_faults.py) · [faults.py](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/bench/projects/falador-steel-cannonballs/faults.py) · [navigation.py](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/bench/projects/falador-steel-cannonballs/navigation.py) · [standard.py](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/bench/projects/falador-steel-cannonballs/standard.py) · [stock_cases.py](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/bench/projects/falador-steel-cannonballs/stock_cases.py)

### death-twice · Fresh pass

[C01](../test-reports/C01.md) · [Run 44477881339922](../evidence/deposit-44477881339922.json) · Seed `62477048337182` · 233.68 s

The bank fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Trigger two successive deaths during dispatch. Require two respawns and recovery in the original invocation. Observed deposit at tick 503. Death at tick 18 preceded respawn at tick 24. Death at tick 259 preceded respawn at tick 265. Reload verified 1 steel bar in the bank and an empty bag.

### action-retry-deposit · Fresh pass

[A01](../test-reports/A01.md) · [Run 44477881339922](../evidence/deposit-44477881339922.json) · Seed `4316900060865` · 70.7 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Exercise deposit action 1. Accept one action without applying it, then reject the next attempt. Require advancing ticks and unchanged stock until a real dispatch. Observed deposit at tick 69. The bank received 1 steel bar. The action log recorded no-effect at tick 41, rejection at tick 54, forward at tick 67. Reload verified 1 steel bar in the bank and an empty bag.

### navigation-blocked-walk · Fresh pass

[N02](../test-reports/N02.md) · [Run 44477881339922](../evidence/deposit-44477881339922.json) · Seed `230090430134870` · 60.65 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Interrupt an accepted walk. Require a stationary interval, fresh movement and a verified landing. Observed deposit at tick 53. The bank received 1 steel bar. The engine interrupted movement at tick 35 and released it at tick 40. The route ended at [3012, 3357, 0] at tick 48. Reload verified 1 steel bar in the bank and an empty bag.

### clean · Fresh pass

[clean](../test-reports/clean.md) · [Run 44477881339922](../evidence/deposit-44477881339922.json) · Seed `215248112977619` · 58.29 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Verify deposit against the declared inventory and bank changes, then check persistence. Observed deposit at tick 67. The bank received 1 steel bar. Reload verified 1 steel bar in the bank and an empty bag.

### action-interrupt-deposit · Fresh pass

[R01](../test-reports/R01.md) · [R02](../test-reports/R02.md) · [Run 44477881339922](../evidence/deposit-44477881339922.json) · Seed `61604068340230` · 76.91 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Exercise deposit action 1. Stop after the real action commits. Restart from saved state and check that the effect is counted once. Observed deposit at tick 57. The intermediate save held empty in the bag. The first controller log recorded forward at tick 55, committed at tick 57. Reload verified 1 steel bar in the bank and an empty bag.

### bank-stack-1-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 44477881339922](../evidence/deposit-44477881339922.json) · Seed `220094999854005` · 69.78 s

The furnace fixture used cannonballs target 20. Bank contents — 4 cannonballs. Bag contents — 16 cannonballs, 1 ammo mould, 25 bronze pickaxes. Start with 1 free slot and verify the planned stock and capacity after deposit. Observed deposit at tick 68. The bank received 16 cannonballs. Free slots changed from 1 to 28. Smithing XP stayed at 10847. Reload verified 20 cannonballs, 1 ammo mould, 25 bronze pickaxes in the bank and an empty bag. Reloaded Smithing XP was 10847.

### bank-stack-0-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 44477881339922](../evidence/deposit-44477881339922.json) · Seed `239521897417137` · 58.01 s

The furnace fixture used cannonballs target 20. Bank contents — 4 cannonballs. Bag contents — 16 cannonballs, 1 ammo mould, 26 bronze pickaxes. Start with 0 free slots and verify the planned stock and capacity after deposit. Observed deposit at tick 69. The bank received 16 cannonballs. Free slots changed from 0 to 28. Smithing XP stayed at 10847. Reload verified 20 cannonballs, 1 ammo mould, 26 bronze pickaxes in the bank and an empty bag. Reloaded Smithing XP was 10847.

### action-stale-deposit · Fresh pass

[R02](../test-reports/R02.md) · [Run 44477881339922](../evidence/deposit-44477881339922.json) · Seed `222093854167426` · 66.93 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Exercise deposit action 1. Hold a frame before the action and again in flight. Verify that no dispatch uses stale information. Observed deposit at tick 97. The bank received 1 steel bar. The action log recorded freeze at tick 45, stale at tick 45, fresh at tick 71, forward at tick 71, freeze at tick 71, stale at tick 71, fresh at tick 97. Reload verified 1 steel bar in the bank and an empty bag.

### navigation-upstairs · Fresh pass

[N01](../test-reports/N01.md) · [Run 44477881339922](../evidence/deposit-44477881339922.json) · Seed `147069353076947` · 59.56 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Starting tile — [2971, 3373, 1]. Start on the declared upper floor and verify the route back to the bank. Observed deposit at tick 83. The bank received 1 steel bar. The descent from [2971, 3373, 1] began at tick 48. The route ended at [3012, 3357, 0] at tick 77. Reload verified 1 steel bar in the bank and an empty bag.

## [0c1c644f](https://github.com/notdiogenes/rs-sdk/commit/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb) · pass

[Run 152754759853577](../evidence/deposit-152754759853577.json) recorded 9 passes, 0 expected blocks, 0 failures and 0 incomplete cases. The fresh gate credited 9 passes.

Scope digest `a53a264b87c619674efae8cd2a27ed31aba9efca6c537856deec6d3b5a49fd64`.

Dependency changes since [Run 156314836816996](../evidence/deposit-156314836816996.json) include `bench/navigation-engine.ts`, `bench/navigation-stairs.ts`.

The tests use seeded gameplay. Injected faults are synthetic. The checks and recorded events below refer to the normal controller.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/tasks/falador-steel-cannonballs.ts) · [action_faults.py](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/action_faults.py) · [faults.py](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/faults.py) · [navigation.py](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/navigation.py) · [standard.py](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/standard.py) · [stock_cases.py](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/stock_cases.py)

### navigation-blocked-walk · Fresh pass

[N02](../test-reports/N02.md) · [Run 152754759853577](../evidence/deposit-152754759853577.json) · Seed `48693892097283` · 63.35 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Interrupt an accepted walk. Require a stationary interval, fresh movement and a verified landing. Observed deposit at tick 71. The bank received 1 steel bar. The engine interrupted movement at tick 45 and released it at tick 52. The route ended at [3012, 3357, 0] at tick 65. Reload verified 1 steel bar in the bank and an empty bag.

### death-twice · Fresh pass

[C01](../test-reports/C01.md) · [Run 152754759853577](../evidence/deposit-152754759853577.json) · Seed `65578286267689` · 255.2 s

The bank fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Trigger two successive deaths during dispatch. Require two respawns and recovery in the original invocation. Observed deposit at tick 506. Death at tick 26 preceded respawn at tick 32. Death at tick 270 preceded respawn at tick 276. Reload verified 1 steel bar in the bank and an empty bag.

### clean · Fresh pass

[clean](../test-reports/clean.md) · [Run 152754759853577](../evidence/deposit-152754759853577.json) · Seed `271925722524933` · 46.28 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Verify deposit against the declared inventory and bank changes, then check persistence. Observed deposit at tick 50. The bank received 1 steel bar. Reload verified 1 steel bar in the bank and an empty bag.

### navigation-upstairs · Fresh pass

[N01](../test-reports/N01.md) · [Run 152754759853577](../evidence/deposit-152754759853577.json) · Seed `215248171307653` · 80.71 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Starting tile — [2971, 3373, 1]. Start on the declared upper floor and verify the route back to the bank. Observed deposit at tick 108. The bank received 1 steel bar. The descent from [2971, 3373, 1] began at tick 75. The route ended at [3012, 3357, 0] at tick 102. Reload verified 1 steel bar in the bank and an empty bag.

### bank-stack-1-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 152754759853577](../evidence/deposit-152754759853577.json) · Seed `87209905810545` · 64.28 s

The furnace fixture used cannonballs target 20. Bank contents — 4 cannonballs. Bag contents — 16 cannonballs, 1 ammo mould, 25 bronze pickaxes. Start with 1 free slot and verify the planned stock and capacity after deposit. Observed deposit at tick 48. The bank received 16 cannonballs. Free slots changed from 1 to 28. Smithing XP stayed at 10847. Reload verified 20 cannonballs, 1 ammo mould, 25 bronze pickaxes in the bank and an empty bag. Reloaded Smithing XP was 10847.

### action-retry-deposit · Fresh pass

[A01](../test-reports/A01.md) · [Run 152754759853577](../evidence/deposit-152754759853577.json) · Seed `11027701519207` · 51.97 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Exercise deposit action 1. Accept one action without applying it, then reject the next attempt. Require advancing ticks and unchanged stock until a real dispatch. Observed deposit at tick 73. The bank received 1 steel bar. The action log recorded no-effect at tick 45, rejection at tick 58, forward at tick 71. Reload verified 1 steel bar in the bank and an empty bag.

### bank-stack-0-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 152754759853577](../evidence/deposit-152754759853577.json) · Seed `268491168627182` · 67.23 s

The furnace fixture used cannonballs target 20. Bank contents — 4 cannonballs. Bag contents — 16 cannonballs, 1 ammo mould, 26 bronze pickaxes. Start with 0 free slots and verify the planned stock and capacity after deposit. Observed deposit at tick 67. The bank received 16 cannonballs. Free slots changed from 0 to 28. Smithing XP stayed at 10847. Reload verified 20 cannonballs, 1 ammo mould, 26 bronze pickaxes in the bank and an empty bag. Reloaded Smithing XP was 10847.

### action-interrupt-deposit · Fresh pass

[R01](../test-reports/R01.md) · [R02](../test-reports/R02.md) · [Run 152754759853577](../evidence/deposit-152754759853577.json) · Seed `154261861041012` · 63.31 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Exercise deposit action 1. Stop after the real action commits. Restart from saved state and check that the effect is counted once. Observed deposit at tick 44. The intermediate save held empty in the bag. The first controller log recorded forward at tick 42, committed at tick 44. Reload verified 1 steel bar in the bank and an empty bag.

### action-stale-deposit · Fresh pass

[R02](../test-reports/R02.md) · [Run 152754759853577](../evidence/deposit-152754759853577.json) · Seed `105336286160435` · 73.13 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Exercise deposit action 1. Hold a frame before the action and again in flight. Verify that no dispatch uses stale information. Observed deposit at tick 94. The bank received 1 steel bar. The action log recorded freeze at tick 41, stale at tick 41, fresh at tick 67, forward at tick 67, freeze at tick 67, stale at tick 67, fresh at tick 94. Reload verified 1 steel bar in the bank and an empty bag.

## [0124adda](https://github.com/notdiogenes/rs-sdk/commit/0124adda2365ca07b0153139f9272c05e4f39cb8) · pass

[Run 156314836816996](../evidence/deposit-156314836816996.json) recorded 9 passes, 0 expected blocks, 0 failures and 0 incomplete cases. The fresh gate credited 9 passes.

Scope digest `a2da819061e84de85bf88f54fb575668fa6e7b6e4b40c55db5d56544670e36fb`.

Dependency changes since [Run 133492804247321](../evidence/deposit-133492804247321.json) include `control/tasks/gather-ore.ts#gatherOre`, `control/tasks/supply-requirements.ts#gatherSteelDeficit`, `package.json`, `sdk/actions-helpers.ts#ActionHelpers.tryOpenBlockingDoor`, `sdk/actions-helpers.ts#ActionHelpers.walkStepToward`, `sdk/actions.ts#BotActions._mineRockOnce`, `sdk/actions.ts#BotActions._walkToRoute`.

The tests use seeded gameplay. Injected faults are synthetic. The checks and recorded events below refer to the normal controller.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/0124adda2365ca07b0153139f9272c05e4f39cb8/control/tasks/falador-steel-cannonballs.ts) · [action_faults.py](https://github.com/notdiogenes/rs-sdk/blob/0124adda2365ca07b0153139f9272c05e4f39cb8/control/bench/projects/falador-steel-cannonballs/action_faults.py) · [faults.py](https://github.com/notdiogenes/rs-sdk/blob/0124adda2365ca07b0153139f9272c05e4f39cb8/control/bench/projects/falador-steel-cannonballs/faults.py) · [navigation.py](https://github.com/notdiogenes/rs-sdk/blob/0124adda2365ca07b0153139f9272c05e4f39cb8/control/bench/projects/falador-steel-cannonballs/navigation.py) · [standard.py](https://github.com/notdiogenes/rs-sdk/blob/0124adda2365ca07b0153139f9272c05e4f39cb8/control/bench/projects/falador-steel-cannonballs/standard.py) · [stock_cases.py](https://github.com/notdiogenes/rs-sdk/blob/0124adda2365ca07b0153139f9272c05e4f39cb8/control/bench/projects/falador-steel-cannonballs/stock_cases.py)

### action-stale-deposit · Fresh pass

[R02](../test-reports/R02.md) · [Run 156314836816996](../evidence/deposit-156314836816996.json) · Seed `85174669568566` · 73.0 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Exercise deposit action 1. Hold a frame before the action and again in flight. Verify that no dispatch uses stale information. Observed deposit at tick 102. The bank received 1 steel bar. The action log recorded freeze at tick 49, stale at tick 49, fresh at tick 75, forward at tick 75, freeze at tick 75, stale at tick 75, fresh at tick 102. Reload verified 1 steel bar in the bank and an empty bag.

### action-interrupt-deposit · Fresh pass

[R01](../test-reports/R01.md) · [R02](../test-reports/R02.md) · [Run 156314836816996](../evidence/deposit-156314836816996.json) · Seed `36835265849547` · 57.69 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Exercise deposit action 1. Stop after the real action commits. Restart from saved state and check that the effect is counted once. Observed deposit at tick 56. The intermediate save held empty in the bag. The first controller log recorded forward at tick 54, committed at tick 56. Reload verified 1 steel bar in the bank and an empty bag.

### bank-stack-0-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 156314836816996](../evidence/deposit-156314836816996.json) · Seed `240138168487891` · 44.46 s

The furnace fixture used cannonballs target 20. Bank contents — 4 cannonballs. Bag contents — 16 cannonballs, 1 ammo mould, 26 bronze pickaxes. Start with 0 free slots and verify the planned stock and capacity after deposit. Observed deposit at tick 45. The bank received 16 cannonballs. Free slots changed from 0 to 28. Smithing XP stayed at 10847. Reload verified 20 cannonballs, 1 ammo mould, 26 bronze pickaxes in the bank and an empty bag. Reloaded Smithing XP was 10847.

### navigation-blocked-walk · Fresh pass

[N02](../test-reports/N02.md) · [Run 156314836816996](../evidence/deposit-156314836816996.json) · Seed `151348994535411` · 48.65 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Interrupt an accepted walk. Require a stationary interval, fresh movement and a verified landing. Observed deposit at tick 65. The bank received 1 steel bar. The engine interrupted movement at tick 34 and released it at tick 41. The route ended at [3012, 3357, 0] at tick 59. Reload verified 1 steel bar in the bank and an empty bag.

### clean · Fresh pass

[clean](../test-reports/clean.md) · [Run 156314836816996](../evidence/deposit-156314836816996.json) · Seed `191074262150814` · 37.82 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Verify deposit against the declared inventory and bank changes, then check persistence. Observed deposit at tick 45. The bank received 1 steel bar. Reload verified 1 steel bar in the bank and an empty bag.

### bank-stack-1-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 156314836816996](../evidence/deposit-156314836816996.json) · Seed `76168497565914` · 38.7 s

The furnace fixture used cannonballs target 20. Bank contents — 4 cannonballs. Bag contents — 16 cannonballs, 1 ammo mould, 25 bronze pickaxes. Start with 1 free slot and verify the planned stock and capacity after deposit. Observed deposit at tick 45. The bank received 16 cannonballs. Free slots changed from 1 to 28. Smithing XP stayed at 10847. Reload verified 20 cannonballs, 1 ammo mould, 25 bronze pickaxes in the bank and an empty bag. Reloaded Smithing XP was 10847.

### action-retry-deposit · Fresh pass

[A01](../test-reports/A01.md) · [Run 156314836816996](../evidence/deposit-156314836816996.json) · Seed `91618609942666` · 49.88 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Exercise deposit action 1. Accept one action without applying it, then reject the next attempt. Require advancing ticks and unchanged stock until a real dispatch. Observed deposit at tick 74. The bank received 1 steel bar. The action log recorded no-effect at tick 46, rejection at tick 59, forward at tick 72. Reload verified 1 steel bar in the bank and an empty bag.

### navigation-upstairs · Fresh pass

[N01](../test-reports/N01.md) · [Run 156314836816996](../evidence/deposit-156314836816996.json) · Seed `206885065345617` · 49.13 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Starting tile — [2971, 3373, 1]. Start on the declared upper floor and verify the route back to the bank. Observed deposit at tick 64. The bank received 1 steel bar. The descent from [2971, 3373, 1] began at tick 30. The route ended at [3012, 3357, 0] at tick 59. Reload verified 1 steel bar in the bank and an empty bag.

### death-twice · Fresh pass

[C01](../test-reports/C01.md) · [Run 156314836816996](../evidence/deposit-156314836816996.json) · Seed `48927627789517` · 225.17 s

The bank fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Trigger two successive deaths during dispatch. Require two respawns and recovery in the original invocation. Observed deposit at tick 509. Death at tick 23 preceded respawn at tick 29. Death at tick 271 preceded respawn at tick 277. Reload verified 1 steel bar in the bank and an empty bag.

## [c8f83e85](https://github.com/notdiogenes/rs-sdk/commit/c8f83e85668c4031e73012895068450fa2170553) · pass

[Run 133492804247321](../evidence/deposit-133492804247321.json) recorded 9 passes, 0 expected blocks, 0 failures and 0 incomplete cases. The fresh gate credited 9 passes.

Scope digest `ee1ac87f5ab4ce74b2b9ad8197e0eb3062e80e513b3999b621268852b866dc7a`.

The tests use seeded gameplay. Injected faults are synthetic. The checks and recorded events below refer to the normal controller.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/c8f83e85668c4031e73012895068450fa2170553/control/tasks/falador-steel-cannonballs.ts) · [action_faults.py](https://github.com/notdiogenes/rs-sdk/blob/c8f83e85668c4031e73012895068450fa2170553/control/bench/projects/falador-steel-cannonballs/action_faults.py) · [faults.py](https://github.com/notdiogenes/rs-sdk/blob/c8f83e85668c4031e73012895068450fa2170553/control/bench/projects/falador-steel-cannonballs/faults.py) · [navigation.py](https://github.com/notdiogenes/rs-sdk/blob/c8f83e85668c4031e73012895068450fa2170553/control/bench/projects/falador-steel-cannonballs/navigation.py) · [standard.py](https://github.com/notdiogenes/rs-sdk/blob/c8f83e85668c4031e73012895068450fa2170553/control/bench/projects/falador-steel-cannonballs/standard.py) · [stock_cases.py](https://github.com/notdiogenes/rs-sdk/blob/c8f83e85668c4031e73012895068450fa2170553/control/bench/projects/falador-steel-cannonballs/stock_cases.py)

### navigation-blocked-walk · Fresh pass

[N02](../test-reports/N02.md) · [Run 133492804247321](../evidence/deposit-133492804247321.json) · Seed `277271373313733` · 39.14 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Interrupt an accepted walk. Require a stationary interval, fresh movement and a verified landing. Observed deposit at tick 47. The bank received 1 steel bar. The engine interrupted movement at tick 23 and released it at tick 30. The route ended at [3012, 3357, 0] at tick 42. Reload verified 1 steel bar in the bank and an empty bag.

### action-interrupt-deposit · Fresh pass

[R01](../test-reports/R01.md) · [R02](../test-reports/R02.md) · [Run 133492804247321](../evidence/deposit-133492804247321.json) · Seed `268065903625813` · 51.34 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Exercise deposit action 1. Stop after the real action commits. Restart from saved state and check that the effect is counted once. Observed deposit at tick 47. The intermediate save held empty in the bag. The first controller log recorded forward at tick 45, committed at tick 47. Reload verified 1 steel bar in the bank and an empty bag.

### bank-stack-1-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 133492804247321](../evidence/deposit-133492804247321.json) · Seed `114373387058688` · 46.7 s

The furnace fixture used cannonballs target 20. Bank contents — 4 cannonballs. Bag contents — 16 cannonballs, 1 ammo mould, 25 bronze pickaxes. Start with 1 free slot and verify the planned stock and capacity after deposit. Observed deposit at tick 64. The bank received 16 cannonballs. Free slots changed from 1 to 28. Smithing XP stayed at 10847. Reload verified 20 cannonballs, 1 ammo mould, 25 bronze pickaxes in the bank and an empty bag. Reloaded Smithing XP was 10847.

### clean · Fresh pass

[clean](../test-reports/clean.md) · [Run 133492804247321](../evidence/deposit-133492804247321.json) · Seed `82064894836767` · 43.4 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Verify deposit against the declared inventory and bank changes, then check persistence. Observed deposit at tick 46. The bank received 1 steel bar. Reload verified 1 steel bar in the bank and an empty bag.

### action-retry-deposit · Fresh pass

[A01](../test-reports/A01.md) · [Run 133492804247321](../evidence/deposit-133492804247321.json) · Seed `138376822926191` · 52.7 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Exercise deposit action 1. Accept one action without applying it, then reject the next attempt. Require advancing ticks and unchanged stock until a real dispatch. Observed deposit at tick 64. The bank received 1 steel bar. The action log recorded no-effect at tick 36, rejection at tick 49, forward at tick 62. Reload verified 1 steel bar in the bank and an empty bag.

### navigation-upstairs · Fresh pass

[N01](../test-reports/N01.md) · [Run 133492804247321](../evidence/deposit-133492804247321.json) · Seed `139844091111250` · 57.21 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Starting tile — [2971, 3373, 1]. Start on the declared upper floor and verify the route back to the bank. Observed deposit at tick 78. The bank received 1 steel bar. The descent from [2971, 3373, 1] began at tick 45. The route ended at [3012, 3357, 0] at tick 72. Reload verified 1 steel bar in the bank and an empty bag.

### action-stale-deposit · Fresh pass

[R02](../test-reports/R02.md) · [Run 133492804247321](../evidence/deposit-133492804247321.json) · Seed `57970735422785` · 155.69 s

The furnace fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Exercise deposit action 1. Hold a frame before the action and again in flight. Verify that no dispatch uses stale information. Observed deposit at tick 96. The bank received 1 steel bar. The action log recorded freeze at tick 42, stale at tick 42, fresh at tick 69, forward at tick 69, freeze at tick 69, stale at tick 69, fresh at tick 95. Reload verified 1 steel bar in the bank and an empty bag.

### death-twice · Fresh pass

[C01](../test-reports/C01.md) · [Run 133492804247321](../evidence/deposit-133492804247321.json) · Seed `122320280754892` · 234.55 s

The bank fixture used steel target 1. Bank contents — empty. Bag contents — 1 steel bar. Trigger two successive deaths during dispatch. Require two respawns and recovery in the original invocation. Observed deposit at tick 510. Death at tick 34 preceded respawn at tick 40. Death at tick 277 preceded respawn at tick 283. Reload verified 1 steel bar in the bank and an empty bag.

### bank-stack-0-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 133492804247321](../evidence/deposit-133492804247321.json) · Seed `261015964120192` · 56.96 s

The furnace fixture used cannonballs target 20. Bank contents — 4 cannonballs. Bag contents — 16 cannonballs, 1 ammo mould, 26 bronze pickaxes. Start with 0 free slots and verify the planned stock and capacity after deposit. Observed deposit at tick 60. The bank received 16 cannonballs. Free slots changed from 0 to 28. Smithing XP stayed at 10847. Reload verified 20 cannonballs, 1 ammo mould, 26 bronze pickaxes in the bank and an empty bag. Reloaded Smithing XP was 10847.

## Applicability

| Scenario | Applicability |
| --- | --- |
| A01 | Required |
| C01 | Required |
| D01 | Uses item-on-furnace or bank controls directly. No dialogue choice is required. |
| H01 | Entry is the active furnace cycle or carried output, not a switch from another task. |
| H02 | Task ownership does not switch here. Test late work where a new bank load begins. |
| I01 | Required |
| I02 | Deposit has a carried output entry and no input, tool, or consumable requirement. Recovery deposits retained stock. |
| N01 | Required |
| N02 | Required |
| Q01 | This activity has no journal transition or quest reward. |
| R01 | Required |
| R02 | Required |
| S01 | Required |
| T01 | The Falador furnace and bank booths are static and not depleted by another player. |
| V01 | No worker checkout or data installation occurs at this checkpoint. Validate those at Fleet Desk launch. |

## Earlier diagnostics

Return from the furnace carrying one steel bar, then verify the bank and bag deltas. The [controller](../../../../tasks/falador-steel-cannonballs.ts) digest was `7388d97e0f4fae8721d8c4528cc0cca7e3d3eb293949f201990694c91c7b5f9b`. Fresh qualification remains pending.

## Clean controller run

The [fixture](../standard.py) used seed 89060451821285. One steel bar in the bank and an empty bag at tick 54. The reattached client and saved inventory agreed. [Run receipt](../evidence/clean-deposit.json) · [Clean tests](../test-reports/clean.md)

### Earlier failed verification

[Seed 251621586789085](../evidence/clean-deposit-before.json) reached the live handoff but failed the saved inventory comparison. The copied file still matched the original seed byte for byte. [The runner](../../../script-project/local_game.py) now waits for advancing ticks on reattachment before it copies the checkpoint. The clean run above passed after that change.

## [e110c85b](https://github.com/notdiogenes/rs-sdk/commit/e110c85bf00c90b373a1ec2483c08896044a2500) · pass

[Run 111402763344252](../evidence/deposit-111402763344252.json) recorded 9 passes, 0 expected blocks, 0 failures and 0 incomplete cases. Fresh gate credit 9.

Scope digest `34364659f8b5d5f26fff863904dd2c58e7bec5c30deec3887e1a510c933fb19e`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/e110c85bf00c90b373a1ec2483c08896044a2500/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/e110c85bf00c90b373a1ec2483c08896044a2500/control/tasks/falador-steel-cannonballs.ts)

### bank-stack-0-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 111402763344252](../evidence/deposit-111402763344252.json) · Seed `88470442870644` · 36.09 s

Start furnace for cannonballs, target 20. Bag 16 × item 2, 1 × item 4, 26 × item 1265. Bank 4 × item 2. Fixture group/mode `stock`. deposit at tick 49; checks handoff-1, slot-and-stock. Reloaded bag empty, bank 20 × item 2, 1 × item 4, 26 × item 1265. Fault proof `{"I01":{"freeSlots":0,"start":{"2":16,"4":1,"1265":26},"initialBank":{"2":4},"final":{},"endSlots":28,"xpBefore":10847,"xpAfter":10847,"ticks":[49]},"S01":{"freeSlots":0,"start":{"2":16,"4":1,"1265":26},"initialBank":{"2":4},"final":{},"endSlots":28,"xpBefore":10847,"xpAfter":10847,"ticks":[49]}}`.

### navigation-blocked-walk · Fresh pass

[N02](../test-reports/N02.md) · [Run 111402763344252](../evidence/deposit-111402763344252.json) · Seed `76047101397830` · 35.64 s

Start furnace for steel, target 1. Bag 1 × item 2353. Bank empty. Fixture group/mode `navigation`. deposit at tick 50; checks handoff-1, travel-proof. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"N02":{"engineStimulus":{"tick":20,"tile":[2974,3368,0],"target":[2974,3373],"result":"interrupted"},"engineRelease":{"tick":27,"tile":[2974,3368,0],"target":[2974,3373],"result":"open"},"observations":[{"tick":12,"x":2974,"z":3368},{"tick":12,"x":2974,"z":3368},{"tick":13,"x":2974,"z":3368},{"tick":14,"x":2974,"z":3368},{"tick":15,"x":2974,"z":3368}],"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":2974,"z":3368,"level":0},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":45}}}`.

### navigation-upstairs · Fresh pass

[N01](../test-reports/N01.md) · [Run 111402763344252](../evidence/deposit-111402763344252.json) · Seed `84125983739156` · 34.7 s

Start furnace for steel, target 1. Bag 1 × item 2353. Bank empty. Fixture group/mode `navigation`. deposit at tick 52; checks handoff-1, travel-proof. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"N01":{"origin":[2971,3373,1],"startTick":3,"stairs":[2971,3371],"descentTick":20,"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":2971,"z":3373,"level":1},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":47}}}`.

### action-retry-deposit · Fresh pass

[A01](../test-reports/A01.md) · [Run 111402763344252](../evidence/deposit-111402763344252.json) · Seed `120785031569663` · 39.58 s

Start furnace for steel, target 1. Bag 1 × item 2353. Bank empty. Fixture group/mode `action`. deposit at tick 65; checks handoff-1, action-recovery. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"A01":{"schedule":{"mode":"retry","step":"deposit","occurrence":1},"observations":[{"event":"no-effect","tick":37,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7345,"type":"bankDeposit"},{"event":"rejection","tick":50,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7345,"type":"bankDeposit"},{"event":"forward","tick":63,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7345,"type":"bankDeposit","age":2}]}}`.

### action-interrupt-deposit · Fresh pass

[R01](../test-reports/R01.md) · [R02](../test-reports/R02.md) · [Run 111402763344252](../evidence/deposit-111402763344252.json) · Seed `58700568174974` · 42.34 s

Start furnace for steel, target 1. Bag 1 × item 2353. Bank empty. Fixture group/mode `action`. deposit at tick 41; checks handoff-1, action-recovery. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"R01":{"schedule":{"mode":"interrupt","step":"deposit","occurrence":1},"observations":[{"event":"forward","tick":39,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7345,"type":"bankDeposit","age":4},{"event":"committed","tick":41,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"2353":1},"xp":7345,"type":"bankDeposit"}],"intermediate":{"bag":{},"worn":{},"bank":{"2353":1},"tile":[3011,3355,0],"saveHash":"b882e955e9c0b9d3c6bc65f763fc9d356447231a8e70d7382f9af0332d54e0b5"}},"R02":{"schedule":{"mode":"interrupt","step":"deposit","occurrence":1},"observations":[{"event":"forward","tick":39,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7345,"type":"bankDeposit","age":4},{"event":"committed","tick":41,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"2353":1},"xp":7345,"type":"bankDeposit"}],"intermediate":{"bag":{},"worn":{},"bank":{"2353":1},"tile":[3011,3355,0],"saveHash":"b882e955e9c0b9d3c6bc65f763fc9d356447231a8e70d7382f9af0332d54e0b5"}}}`.

### action-stale-deposit · Fresh pass

[R02](../test-reports/R02.md) · [Run 111402763344252](../evidence/deposit-111402763344252.json) · Seed `247866777338595` · 50.97 s

Start furnace for steel, target 1. Bag 1 × item 2353. Bank empty. Fixture group/mode `action`. deposit at tick 93; checks handoff-1, action-recovery. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"R02":{"schedule":{"mode":"stale","step":"deposit","occurrence":1},"observations":[{"event":"freeze","tick":40,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7345,"phase":"before"},{"event":"stale","tick":40,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7345,"age":10086,"frames":25},{"event":"fresh","tick":66,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7345,"age":14,"frames":26},{"event":"forward","tick":66,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7345,"type":"bankDeposit","age":36},{"event":"freeze","tick":66,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7345,"phase":"during"},{"event":"stale","tick":66,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7345,"age":10314,"frames":26},{"event":"fresh","tick":93,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"2353":1},"xp":7345,"age":22,"frames":27}]}}`.

### bank-stack-1-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 111402763344252](../evidence/deposit-111402763344252.json) · Seed `235501092765935` · 35.24 s

Start furnace for cannonballs, target 20. Bag 16 × item 2, 1 × item 4, 25 × item 1265. Bank 4 × item 2. Fixture group/mode `stock`. deposit at tick 47; checks handoff-1, slot-and-stock. Reloaded bag empty, bank 20 × item 2, 1 × item 4, 25 × item 1265. Fault proof `{"I01":{"freeSlots":1,"start":{"2":16,"4":1,"1265":25},"initialBank":{"2":4},"final":{},"endSlots":28,"xpBefore":10847,"xpAfter":10847,"ticks":[47]},"S01":{"freeSlots":1,"start":{"2":16,"4":1,"1265":25},"initialBank":{"2":4},"final":{},"endSlots":28,"xpBefore":10847,"xpAfter":10847,"ticks":[47]}}`.

### death-twice · Fresh pass

[C01](../test-reports/C01.md) · [Run 111402763344252](../evidence/deposit-111402763344252.json) · Seed `262278174868375` · 208.61 s

Start bank for steel, target 1. Bag 1 × item 2353. Bank empty. Fixture group/mode `twice`. deposit at tick 479; checks handoff-1, native-death. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"C01":[{"dispatched":{"tick":12,"life":1,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{},"bank":{},"action":"bankDeposit"},"dead":{"tick":14,"life":1,"dead":true,"hp":0,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{}},"respawn":{"tick":20,"life":2,"dead":false,"hp":10,"tile":[3223,3218,0],"bag":{"2353":1},"worn":{}},"engine":{"tick":19,"attempt":1,"item":"bank-deposit","skull":false,"tile":[3011,3355,0],"modal":5292,"slot":0,"objectId":2353},"rejectedPacket":{"tick":19,"attempt":1,"accepted":false}},{"dispatched":{"tick":248,"life":2,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{},"bank":{},"action":"bankDeposit"},"dead":{"tick":250,"life":2,"dead":true,"hp":0,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{}},"respawn":{"tick":256,"life":3,"dead":false,"hp":10,"tile":[3223,3218,0],"bag":{"2353":1},"worn":{}},"engine":{"tick":255,"attempt":2,"item":"bank-deposit","skull":false,"tile":[3011,3355,0],"modal":5292,"slot":0,"objectId":2353},"rejectedPacket":{"tick":255,"attempt":2,"accepted":false}}]}`.

### clean · Fresh pass

[clean](../test-reports/clean.md) · [Run 111402763344252](../evidence/deposit-111402763344252.json) · Seed `263047251738129` · 30.22 s

Start furnace for steel, target 1. Bag 1 × item 2353. Bank empty. Fixture group/mode `clean`. deposit at tick 44; checks handoff-1. Reloaded bag empty, bank 1 × item 2353.

## [95f624d2](https://github.com/notdiogenes/rs-sdk/commit/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c) · pass

[Run 185058209789247](../evidence/deposit-185058209789247.json) recorded 9 passes, 0 expected blocks, 0 failures and 0 incomplete cases. Fresh gate credit 9.

Scope digest `ac07d52347f7c45762bf884b80cd2f89d1038fe387d7f4657cd4e412385bfc5c`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c/control/tasks/falador-steel-cannonballs.ts)

### clean · Fresh pass

[clean](../test-reports/clean.md) · [Run 185058209789247](../evidence/deposit-185058209789247.json) · Seed `276857259691871` · 33.2 s

Start furnace for steel, target 1. Bag 1 × item 2353. Bank empty. Fixture group/mode `clean`. deposit at tick 43; checks handoff-1. Reloaded bag empty, bank 1 × item 2353.

### death-twice · Fresh pass

[C01](../test-reports/C01.md) · [Run 185058209789247](../evidence/deposit-185058209789247.json) · Seed `254305116504726` · 212.33 s

Start bank for steel, target 1. Bag 1 × item 2353. Bank empty. Fixture group/mode `twice`. deposit at tick 488; checks handoff-1, native-death. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"C01":[{"dispatched":{"tick":17,"life":1,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{},"bank":{},"action":"bankDeposit"},"dead":{"tick":19,"life":1,"dead":true,"hp":0,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{}},"respawn":{"tick":25,"life":2,"dead":false,"hp":10,"tile":[3223,3219,0],"bag":{"2353":1},"worn":{}},"engine":{"tick":26,"attempt":1,"item":"bank-deposit","skull":false,"tile":[3011,3355,0],"modal":5292,"slot":0,"objectId":2353},"rejectedPacket":{"tick":26,"attempt":1,"accepted":false}},{"dispatched":{"tick":255,"life":2,"dead":false,"hp":10,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{},"bank":{},"action":"bankDeposit"},"dead":{"tick":257,"life":2,"dead":true,"hp":0,"tile":[3011,3355,0],"bag":{"2353":1},"worn":{}},"respawn":{"tick":263,"life":3,"dead":false,"hp":10,"tile":[3222,3216,0],"bag":{"2353":1},"worn":{}},"engine":{"tick":264,"attempt":2,"item":"bank-deposit","skull":false,"tile":[3011,3355,0],"modal":5292,"slot":0,"objectId":2353},"rejectedPacket":{"tick":264,"attempt":2,"accepted":false}}]}`.

### navigation-upstairs · Fresh pass

[N01](../test-reports/N01.md) · [Run 185058209789247](../evidence/deposit-185058209789247.json) · Seed `208026670541022` · 37.52 s

Start furnace for steel, target 1. Bag 1 × item 2353. Bank empty. Fixture group/mode `navigation`. deposit at tick 58; checks handoff-1, travel-proof. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"N01":{"origin":[2971,3373,1],"startTick":3,"stairs":[2971,3371],"descentTick":26,"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":2971,"z":3373,"level":1},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":53}}}`.

### bank-stack-1-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 185058209789247](../evidence/deposit-185058209789247.json) · Seed `233574447580450` · 33.48 s

Start furnace for cannonballs, target 20. Bag 16 × item 2, 1 × item 4, 25 × item 1265. Bank 4 × item 2. Fixture group/mode `stock`. deposit at tick 47; checks handoff-1, slot-and-stock. Reloaded bag empty, bank 20 × item 2, 1 × item 4, 25 × item 1265. Fault proof `{"I01":{"freeSlots":1,"start":{"2":16,"4":1,"1265":25},"initialBank":{"2":4},"final":{},"endSlots":28,"xpBefore":10847,"xpAfter":10847,"ticks":[47]},"S01":{"freeSlots":1,"start":{"2":16,"4":1,"1265":25},"initialBank":{"2":4},"final":{},"endSlots":28,"xpBefore":10847,"xpAfter":10847,"ticks":[47]}}`.

### action-retry-deposit · Fresh pass

[A01](../test-reports/A01.md) · [Run 185058209789247](../evidence/deposit-185058209789247.json) · Seed `36809860274955` · 39.89 s

Start furnace for steel, target 1. Bag 1 × item 2353. Bank empty. Fixture group/mode `action`. deposit at tick 66; checks handoff-1, action-recovery. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"A01":{"schedule":{"mode":"retry","step":"deposit","occurrence":1},"observations":[{"event":"no-effect","tick":38,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7345,"type":"bankDeposit"},{"event":"rejection","tick":51,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7345,"type":"bankDeposit"},{"event":"forward","tick":64,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7345,"type":"bankDeposit","age":3}]}}`.

### action-interrupt-deposit · Fresh pass

[R01](../test-reports/R01.md) · [R02](../test-reports/R02.md) · [Run 185058209789247](../evidence/deposit-185058209789247.json) · Seed `241675847137450` · 39.9 s

Start furnace for steel, target 1. Bag 1 × item 2353. Bank empty. Fixture group/mode `action`. deposit at tick 43; checks handoff-1, action-recovery. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"R01":{"schedule":{"mode":"interrupt","step":"deposit","occurrence":1},"observations":[{"event":"forward","tick":41,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7345,"type":"bankDeposit","age":4},{"event":"committed","tick":43,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"2353":1},"xp":7345,"type":"bankDeposit"}],"intermediate":{"bag":{},"worn":{},"bank":{"2353":1},"tile":[3011,3355,0],"saveHash":"84ba742c84b526b783f76bf7fe30ef7593862b7e57aacffc73bba199015ec788"}},"R02":{"schedule":{"mode":"interrupt","step":"deposit","occurrence":1},"observations":[{"event":"forward","tick":41,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7345,"type":"bankDeposit","age":4},{"event":"committed","tick":43,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"2353":1},"xp":7345,"type":"bankDeposit"}],"intermediate":{"bag":{},"worn":{},"bank":{"2353":1},"tile":[3011,3355,0],"saveHash":"84ba742c84b526b783f76bf7fe30ef7593862b7e57aacffc73bba199015ec788"}}}`.

### navigation-blocked-walk · Fresh pass

[N02](../test-reports/N02.md) · [Run 185058209789247](../evidence/deposit-185058209789247.json) · Seed `28779443577860` · 31.8 s

Start furnace for steel, target 1. Bag 1 × item 2353. Bank empty. Fixture group/mode `navigation`. deposit at tick 47; checks handoff-1, travel-proof. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"N02":{"engineStimulus":{"tick":16,"tile":[2974,3368,0],"target":[2974,3373],"result":"interrupted"},"engineRelease":{"tick":23,"tile":[2974,3368,0],"target":[2974,3373],"result":"open"},"observations":[{"tick":9,"x":2974,"z":3368},{"tick":9,"x":2974,"z":3368},{"tick":10,"x":2974,"z":3368},{"tick":11,"x":2974,"z":3368},{"tick":12,"x":2974,"z":3368}],"arrival":{"kind":"check","name":"travel-route-outcome","outcome":"complete","message":"Arrived","start":{"x":2974,"z":3368,"level":0},"destination":{"x":3012,"z":3355,"level":0},"end":{"x":3012,"z":3357,"level":0},"tick":42}}}`.

### bank-stack-0-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 185058209789247](../evidence/deposit-185058209789247.json) · Seed `247869029418502` · 31.64 s

Start furnace for cannonballs, target 20. Bag 16 × item 2, 1 × item 4, 26 × item 1265. Bank 4 × item 2. Fixture group/mode `stock`. deposit at tick 44; checks handoff-1, slot-and-stock. Reloaded bag empty, bank 20 × item 2, 1 × item 4, 26 × item 1265. Fault proof `{"I01":{"freeSlots":0,"start":{"2":16,"4":1,"1265":26},"initialBank":{"2":4},"final":{},"endSlots":28,"xpBefore":10847,"xpAfter":10847,"ticks":[44]},"S01":{"freeSlots":0,"start":{"2":16,"4":1,"1265":26},"initialBank":{"2":4},"final":{},"endSlots":28,"xpBefore":10847,"xpAfter":10847,"ticks":[44]}}`.

### action-stale-deposit · Fresh pass

[R02](../test-reports/R02.md) · [Run 185058209789247](../evidence/deposit-185058209789247.json) · Seed `7204941274102` · 49.55 s

Start furnace for steel, target 1. Bag 1 × item 2353. Bank empty. Fixture group/mode `action`. deposit at tick 90; checks handoff-1, action-recovery. Reloaded bag empty, bank 1 × item 2353. Fault proof `{"R02":{"schedule":{"mode":"stale","step":"deposit","occurrence":1},"observations":[{"event":"freeze","tick":37,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7345,"phase":"before"},{"event":"stale","tick":37,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7345,"age":10202,"frames":25},{"event":"fresh","tick":63,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7345,"age":10,"frames":26},{"event":"forward","tick":63,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7345,"type":"bankDeposit","age":14},{"event":"freeze","tick":63,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7345,"phase":"during"},{"event":"stale","tick":63,"life":1,"tile":[3011,3355,0],"bag":{"2353":1},"bank":{},"xp":7345,"age":10408,"frames":26},{"event":"fresh","tick":90,"life":1,"tile":[3011,3355,0],"bag":{},"bank":{"2353":1},"xp":7345,"age":5,"frames":27}]}}`.
