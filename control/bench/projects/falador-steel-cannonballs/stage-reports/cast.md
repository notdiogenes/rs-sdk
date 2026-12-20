# Falador · cast

Consume one steel bar and retain the mould while producing four cannonballs.

Dependent pairs include `load--cast`, `steel--cast`, `cast--cast`, `cast--deposit`. Each pair requires current qualification of its parent checkpoints.

## [0c1c644f](https://github.com/notdiogenes/rs-sdk/commit/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb) · pass

[Run 18093390048657](../evidence/cast-18093390048657.json) recorded 10 passes, 0 expected blocks, 0 failures and 0 incomplete cases. The fresh gate credited 10 passes.

Scope digest `4dc05196aa90b76657e35b8b71a4ec7aaba089867960a8431a4fbbba3328beb1`.

This run includes the [mining recovery change](https://github.com/notdiogenes/rs-sdk/commit/db5e8124fbbca1ea4cee8b3a73c6d8792f77e9e7). [Ore gathering](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/tasks/gather-ore.ts) rechecks the current life after scans. [Supply selection](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/tasks/supply-requirements.ts) prefers the west Falador site and avoids combat. The death-empty fixture tests recovery with an empty bank. Its result is recorded below.

This candidate also includes [rejected-walk recovery](https://github.com/notdiogenes/rs-sdk/commit/0124adda2365ca07b0153139f9272c05e4f39cb8) for distant gates. Only an observed blocked walk and a subsequent landing demonstrate that path.

Dependency changes since [Run 220659381535066](../evidence/cast-220659381535066.json) include `control/tasks/falador-steel-cannonballs.ts#doFaladorFurnaceAction`, `control/tasks/falador-steel-cannonballs.ts#faladorSteelCannonballs`, `control/tasks/gather-ore.ts#gatherOre`, `control/tasks/supply-requirements.ts#gatherSteelDeficit`, `init/action_pairs.py`, `init/contention.py`, `init/dialogue.py`, `init/load_supplies.py`, `init/runtime.py`, `init/worker.py`, `package.json`, `sdk/actions-helpers.ts#ActionHelpers.tryOpenBlockingDoor`, `sdk/actions-helpers.ts#ActionHelpers.walkStepToward`, `sdk/actions.ts#BotActions._mineRockOnce`, `sdk/actions.ts#BotActions._walkToRoute`.

The tests use seeded gameplay. Injected faults are synthetic. The checks and recorded events below refer to the normal controller.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/tasks/falador-steel-cannonballs.ts) · [action_faults.py](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/action_faults.py) · [faults.py](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/faults.py) · [standard.py](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/standard.py) · [stock_cases.py](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/stock_cases.py)

### action-stale-cast · Fresh pass

[R02](../test-reports/R02.md) · [Run 18093390048657](../evidence/cast-18093390048657.json) · Seed `93646283884422` · 58.54 s

The furnace fixture used cannonballs with no numeric target. Bank contents — empty. Bag contents — 1 steel bar, 1 ammo mould. Exercise cast action 1. Hold a frame before the action and again in flight. Verify that no dispatch uses stale information. Observed cast at tick 64. The controller used item 2353 on furnace 2781 at tick 37. The action log recorded freeze at tick 12, stale at tick 12, fresh at tick 37, forward at tick 37, freeze at tick 37, stale at tick 37, fresh at tick 64. Reload verified an empty bank and 4 cannonballs, 1 ammo mould in the bag.

### repeat-1-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 18093390048657](../evidence/cast-18093390048657.json) · Seed `29602090497755` · 38.4 s

The furnace fixture used cannonballs with no numeric target. Bank contents — empty. Bag contents — 26 steel bars, 1 ammo mould. Start with 1 free slot and verify the planned stock and capacity after cast. Observed cast at tick 28. The controller used item 2353 on furnace 2781 at tick 16. Free slots changed from 1 to 1. Smithing XP changed from 10847 to 11784. Reload verified an empty bank and 4 cannonballs, 25 steel bars, 1 ammo mould in the bag. Reloaded Smithing XP was 11784.

### death-partial · Fresh pass

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Run 18093390048657](../evidence/cast-18093390048657.json) · Seed `86126002523140` · 161.12 s

The furnace fixture used cannonballs with no numeric target. Bank contents — 1 ammo mould. Bag contents — 1 steel bar, 1 ammo mould, 2 item 1163. Trigger one death with a partial reserve. Require the controller to replace the lost component from the bank and use the surviving stock. Observed cast at tick 312. The controller used item 2353 on furnace 2781 at tick 293. The `bank` source supplied 1 ammo mould. Death at tick 24 preceded respawn at tick 30. Bag losses — 1 ammo mould. Reload verified 2 item 1163 in the bank and 1 ammo mould, 4 cannonballs in the bag.

### death-twice · Fresh pass

[C01](../test-reports/C01.md) · [Run 18093390048657](../evidence/cast-18093390048657.json) · Seed `31041534905399` · 264.06 s

The furnace fixture used cannonballs with no numeric target. Bank contents — empty. Bag contents — 1 steel bar, 1 ammo mould. Trigger two successive deaths during dispatch. Require two respawns and recovery in the original invocation. Observed cast at tick 594. The controller used item 2353 on furnace 2781 at tick 575. Death at tick 45 preceded respawn at tick 51. Death at tick 309 preceded respawn at tick 315. Reload verified an empty bank and 4 cannonballs, 1 ammo mould in the bag.

### action-interrupt-cast · Fresh pass

[R01](../test-reports/R01.md) · [R02](../test-reports/R02.md) · [Run 18093390048657](../evidence/cast-18093390048657.json) · Seed `102282009864297` · 84.94 s

The furnace fixture used cannonballs with no numeric target. Bank contents — empty. Bag contents — 2 steel bars, 1 ammo mould. Exercise cast action 1. Stop after the real action commits. Restart from saved state and check that the effect is counted once. Observed cast at tick 27 in the restarted controller clock. The controller used item 2353 on furnace 2781 at tick 16. The intermediate save held 4 cannonballs, 1 steel bar, 1 ammo mould in the bag. The first controller log recorded forward at tick 31, committed at tick 43. Reload verified an empty bank and 8 cannonballs, 1 ammo mould in the bag.

### death-full · Fresh pass

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Run 18093390048657](../evidence/cast-18093390048657.json) · Seed `12727905539799` · 146.95 s

The furnace fixture used cannonballs with no numeric target. Bank contents — 1 steel bar, 1 ammo mould. Bag contents — 1 steel bar, 1 ammo mould. Starting equipment — 1 bronze pickaxe. Trigger death with a complete replacement recipe banked. Require a fresh load and successful conversion. Observed cast at tick 301. The controller used item 2353 on furnace 2781 at tick 282. The `bank` source supplied 1 steel bar. Death at tick 18 preceded respawn at tick 24. Bag losses — 1 ammo mould, 1 steel bar. Reload verified an empty bank and 1 ammo mould, 4 cannonballs in the bag.

### repeat-0-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 18093390048657](../evidence/cast-18093390048657.json) · Seed `187077673119365` · 38.34 s

The furnace fixture used cannonballs with no numeric target. Bank contents — empty. Bag contents — 27 steel bars, 1 ammo mould. Start with 0 free slots and verify the planned stock and capacity after cast. Observed cast at tick 30. The controller used item 2353 on furnace 2781 at tick 19. Free slots changed from 0 to 0. Smithing XP changed from 10847 to 11784. Reload verified an empty bank and 4 cannonballs, 26 steel bars, 1 ammo mould in the bag. Reloaded Smithing XP was 11784.

### clean · Fresh pass

[clean](../test-reports/clean.md) · [Run 18093390048657](../evidence/cast-18093390048657.json) · Seed `31658267057111` · 31.21 s

The furnace fixture used cannonballs with no numeric target. Bank contents — empty. Bag contents — 1 steel bar, 1 ammo mould. Verify cast against the declared inventory and bank changes, then check persistence. Observed cast at tick 25. The controller used item 2353 on furnace 2781 at tick 14. Reload verified an empty bank and 4 cannonballs, 1 ammo mould in the bag.

### action-retry-cast · Fresh pass

[A01](../test-reports/A01.md) · [Run 18093390048657](../evidence/cast-18093390048657.json) · Seed `234432312431765` · 47.11 s

The furnace fixture used cannonballs with no numeric target. Bank contents — empty. Bag contents — 1 steel bar, 1 ammo mould. Exercise cast action 1. Accept one action without applying it, then reject the next attempt. Require advancing ticks and unchanged stock until a real dispatch. Observed cast at tick 59. The controller used item 2353 on furnace 2781 at tick 48. The action log recorded no-effect at tick 15, rejection at tick 47, forward at tick 48. Reload verified an empty bank and 4 cannonballs, 1 ammo mould in the bag.

### death-empty · Fresh pass

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Run 18093390048657](../evidence/cast-18093390048657.json) · Seed `1759389376965` · 638.93 s

The bank fixture used cannonballs target 4. Bank contents — empty. Bag contents — 1 steel bar, 1 ammo mould. Starting equipment — 1 bronze pickaxe. Trigger death with no replacement recipe banked. Require a new supply source and completed conversion. Observed cast at tick 1520. Acquired 1 ammo mould via `replacement` at tick 425, 1 bronze pickaxe via `pickaxe-spawn` at tick 907, 1 iron ore via `mine` at tick 1260, 2 coal via `mine` at tick 1366. The controller reloaded the recipe at tick 1472 and smelted at tick 1509. Death at tick 42 preceded respawn at tick 48. Bag losses — 1 ammo mould, 1 steel bar. Reload verified 1 set of notes, 1 bronze pickaxe in the bank and 1 ammo mould, 4 cannonballs in the bag. Earlier failure in [Run 220659381535066](../evidence/cast-220659381535066.json).

## [3449b2a7](https://github.com/notdiogenes/rs-sdk/commit/3449b2a79d5eaab4a72b0b9e78dfd392539546c2) · interrupted

[Run 220659381535066](../evidence/cast-220659381535066.json) · The operator stopped the campaign after a mining dispatch while dead and a later travel deadlock. Nine of ten fixtures produced passing receipts. One was interrupted. The runner wrote no summary. No fresh credit.

Scope digest `78d6773dc04d67dede2fa52169ccca85e86396bcffff972b78443a41ccada225`.

### death-empty · Interrupted attempt

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Run 220659381535066](../evidence/cast-220659381535066.json) · Seed `39474434853309`

Trigger death with no replacement recipe banked. Require a new supply source and completed conversion. Two nearby location scans recorded 1 HP before death on life 2 at tick 1177. At that same tick the SDK sent `interactLoc` on coal rock 2097 from (3303, 3300, 0) at 0 HP. The action audit recorded the dispatch. Life 3 began at tick 1184. The last recorded frame was on life 3 at tick 2802. No checkpoint reload was verified. Later, requests to walk toward (3053, 3302) failed at ticks 2731, 2735, 2743, 2759, 2791.

The tests use seeded gameplay. Injected faults are synthetic. The checks and recorded events below refer to the normal controller.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/tasks/falador-steel-cannonballs.ts) · [action_faults.py](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/bench/projects/falador-steel-cannonballs/action_faults.py) · [faults.py](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/bench/projects/falador-steel-cannonballs/faults.py) · [standard.py](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/bench/projects/falador-steel-cannonballs/standard.py) · [stock_cases.py](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/bench/projects/falador-steel-cannonballs/stock_cases.py)

### action-interrupt-cast · Diagnostic pass

[R01](../test-reports/R01.md) · [R02](../test-reports/R02.md) · [Run 220659381535066](../evidence/cast-220659381535066.json) · Seed `2800981863876` · 59.06 s

The furnace fixture used cannonballs with no numeric target. Bank contents — empty. Bag contents — 2 steel bars, 1 ammo mould. Exercise cast action 1. Stop after the real action commits. Restart from saved state and check that the effect is counted once. Observed cast at tick 26 in the restarted controller clock. The controller used item 2353 on furnace 2781 at tick 15. The intermediate save held 4 cannonballs, 1 steel bar, 1 ammo mould in the bag. The first controller log recorded forward at tick 34, committed at tick 45. Reload verified an empty bank and 8 cannonballs, 1 ammo mould in the bag.

### repeat-1-free · Diagnostic pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 220659381535066](../evidence/cast-220659381535066.json) · Seed `88711069241517` · 30.36 s

The furnace fixture used cannonballs with no numeric target. Bank contents — empty. Bag contents — 26 steel bars, 1 ammo mould. Start with 1 free slot and verify the planned stock and capacity after cast. Observed cast at tick 27. The controller used item 2353 on furnace 2781 at tick 16. Free slots changed from 1 to 1. Smithing XP changed from 10847 to 11784. Reload verified an empty bank and 4 cannonballs, 25 steel bars, 1 ammo mould in the bag. Reloaded Smithing XP was 11784.

### death-twice · Diagnostic pass

[C01](../test-reports/C01.md) · [Run 220659381535066](../evidence/cast-220659381535066.json) · Seed `190211221645833` · 240.65 s

The furnace fixture used cannonballs with no numeric target. Bank contents — empty. Bag contents — 1 steel bar, 1 ammo mould. Trigger two successive deaths during dispatch. Require two respawns and recovery in the original invocation. Observed cast at tick 548. The controller used item 2353 on furnace 2781 at tick 529. Death at tick 16 preceded respawn at tick 22. Death at tick 276 preceded respawn at tick 282. Reload verified an empty bank and 4 cannonballs, 1 ammo mould in the bag.

### action-retry-cast · Diagnostic pass

[A01](../test-reports/A01.md) · [Run 220659381535066](../evidence/cast-220659381535066.json) · Seed `191851623761219` · 41.29 s

The furnace fixture used cannonballs with no numeric target. Bank contents — empty. Bag contents — 1 steel bar, 1 ammo mould. Exercise cast action 1. Accept one action without applying it, then reject the next attempt. Require advancing ticks and unchanged stock until a real dispatch. Observed cast at tick 54. The controller used item 2353 on furnace 2781 at tick 43. The action log recorded no-effect at tick 11, rejection at tick 42, forward at tick 43. Reload verified an empty bank and 4 cannonballs, 1 ammo mould in the bag.

### repeat-0-free · Diagnostic pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 220659381535066](../evidence/cast-220659381535066.json) · Seed `113923816233759` · 51.89 s

The furnace fixture used cannonballs with no numeric target. Bank contents — empty. Bag contents — 27 steel bars, 1 ammo mould. Start with 0 free slots and verify the planned stock and capacity after cast. Observed cast at tick 34. The controller used item 2353 on furnace 2781 at tick 22. Free slots changed from 0 to 0. Smithing XP changed from 10847 to 11784. Reload verified an empty bank and 4 cannonballs, 26 steel bars, 1 ammo mould in the bag. Reloaded Smithing XP was 11784.

### action-stale-cast · Diagnostic pass

[R02](../test-reports/R02.md) · [Run 220659381535066](../evidence/cast-220659381535066.json) · Seed `23422363818156` · 48.01 s

The furnace fixture used cannonballs with no numeric target. Bank contents — empty. Bag contents — 1 steel bar, 1 ammo mould. Exercise cast action 1. Hold a frame before the action and again in flight. Verify that no dispatch uses stale information. Observed cast at tick 74. The controller used item 2353 on furnace 2781 at tick 47. The action log recorded freeze at tick 20, stale at tick 20, fresh at tick 47, forward at tick 47, freeze at tick 47, stale at tick 47, fresh at tick 74. Reload verified an empty bank and 4 cannonballs, 1 ammo mould in the bag.

### clean · Diagnostic pass

[clean](../test-reports/clean.md) · [Run 220659381535066](../evidence/cast-220659381535066.json) · Seed `155228879890403` · 31.09 s

The furnace fixture used cannonballs with no numeric target. Bank contents — empty. Bag contents — 1 steel bar, 1 ammo mould. Verify cast against the declared inventory and bank changes, then check persistence. Observed cast at tick 19. The controller used item 2353 on furnace 2781 at tick 8. Reload verified an empty bank and 4 cannonballs, 1 ammo mould in the bag.

### death-full · Diagnostic pass

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Run 220659381535066](../evidence/cast-220659381535066.json) · Seed `72254714194652` · 141.94 s

The furnace fixture used cannonballs with no numeric target. Bank contents — 1 steel bar, 1 ammo mould. Bag contents — 1 steel bar, 1 ammo mould. Starting equipment — 1 bronze pickaxe. Trigger death with a complete replacement recipe banked. Require a fresh load and successful conversion. Observed cast at tick 290. The controller used item 2353 on furnace 2781 at tick 271. The `bank` source supplied 1 steel bar. Death at tick 12 preceded respawn at tick 18. Bag losses — 1 ammo mould, 1 steel bar. Reload verified an empty bank and 1 ammo mould, 4 cannonballs in the bag.

### death-partial · Diagnostic pass

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Run 220659381535066](../evidence/cast-220659381535066.json) · Seed `278030912649563` · 243.78 s

The furnace fixture used cannonballs with no numeric target. Bank contents — 1 ammo mould. Bag contents — 1 steel bar, 1 ammo mould, 2 item 1163. Trigger one death with a partial reserve. Require the controller to replace the lost component from the bank and use the surviving stock. Observed cast at tick 302. The controller used item 2353 on furnace 2781 at tick 283. The `bank` source supplied 1 ammo mould. Death at tick 20 preceded respawn at tick 26. Bag losses — 1 ammo mould. Reload verified 2 item 1163 in the bank and 1 ammo mould, 4 cannonballs in the bag.

## [0c1c644f](https://github.com/notdiogenes/rs-sdk/commit/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb) · replay

[Replay 39474434853309 on 0c1c644f](../evidence/cast-220659381535066-replay-39474434853309-0c1c644f.json) recorded 1 passes, 0 expected blocks, 0 failures and 0 incomplete cases. The fresh gate credited 0 passes.

Scope digest `4dc05196aa90b76657e35b8b71a4ec7aaba089867960a8431a4fbbba3328beb1`.

The fixture definition and individual seed match [Run 220659381535066](../evidence/cast-220659381535066.json). This diagnostic replay contributes zero fresh passes.

This run includes the [mining recovery change](https://github.com/notdiogenes/rs-sdk/commit/db5e8124fbbca1ea4cee8b3a73c6d8792f77e9e7). [Ore gathering](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/tasks/gather-ore.ts) rechecks the current life after scans. [Supply selection](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/tasks/supply-requirements.ts) prefers the west Falador site and avoids combat. The death-empty fixture tests recovery with an empty bank. Its result is recorded below.

This candidate also includes [rejected-walk recovery](https://github.com/notdiogenes/rs-sdk/commit/0124adda2365ca07b0153139f9272c05e4f39cb8) for distant gates. Only an observed blocked walk and a subsequent landing demonstrate that path.

Dependency changes since [Run 220659381535066](../evidence/cast-220659381535066.json) include `control/tasks/falador-steel-cannonballs.ts#doFaladorFurnaceAction`, `control/tasks/falador-steel-cannonballs.ts#faladorSteelCannonballs`, `control/tasks/gather-ore.ts#gatherOre`, `control/tasks/supply-requirements.ts#gatherSteelDeficit`, `init/action_pairs.py`, `init/contention.py`, `init/dialogue.py`, `init/load_supplies.py`, `init/runtime.py`, `init/worker.py`, `package.json`, `sdk/actions-helpers.ts#ActionHelpers.tryOpenBlockingDoor`, `sdk/actions-helpers.ts#ActionHelpers.walkStepToward`, `sdk/actions.ts#BotActions._mineRockOnce`, `sdk/actions.ts#BotActions._walkToRoute`.

The tests use seeded gameplay. Injected faults are synthetic. The checks and recorded events below refer to the normal controller.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/tasks/falador-steel-cannonballs.ts) · [faults.py](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/faults.py)

### death-empty · Diagnostic replay

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Replay 39474434853309 on 0c1c644f](../evidence/cast-220659381535066-replay-39474434853309-0c1c644f.json) · Seed `39474434853309` · 642.05 s

The bank fixture used cannonballs target 4. Bank contents — empty. Bag contents — 1 steel bar, 1 ammo mould. Starting equipment — 1 bronze pickaxe. Trigger death with no replacement recipe banked. Require a new supply source and completed conversion. Observed cast at tick 1524. Acquired 1 ammo mould via `replacement` at tick 434, 1 bronze pickaxe via `pickaxe-spawn` at tick 912, 1 iron ore via `mine` at tick 1251, 2 coal via `mine` at tick 1370. The controller reloaded the recipe at tick 1476 and smelted at tick 1513. Death at tick 39 preceded respawn at tick 45. Bag losses — 1 ammo mould, 1 steel bar. Reload verified 1 set of notes, 1 bronze pickaxe in the bank and 1 ammo mould, 4 cannonballs in the bag. Earlier failure in [Run 220659381535066](../evidence/cast-220659381535066.json).

## [db5e8124](https://github.com/notdiogenes/rs-sdk/commit/db5e8124fbbca1ea4cee8b3a73c6d8792f77e9e7) · replay

[Replay 39474434853309](../evidence/cast-220659381535066-replay-39474434853309.json) recorded 1 passes, 0 expected blocks, 0 failures and 0 incomplete cases. The fresh gate credited 0 passes.

Scope digest `bfd81da8fa9d34d41447c91691c086a8f8e1fc2009fa216f9168d83be95ee986`.

The fixture definition and individual seed match [Run 220659381535066](../evidence/cast-220659381535066.json). This diagnostic replay contributes zero fresh passes.

This run includes the [mining recovery change](https://github.com/notdiogenes/rs-sdk/commit/db5e8124fbbca1ea4cee8b3a73c6d8792f77e9e7). [Ore gathering](https://github.com/notdiogenes/rs-sdk/blob/db5e8124fbbca1ea4cee8b3a73c6d8792f77e9e7/control/tasks/gather-ore.ts) rechecks the current life after scans. [Supply selection](https://github.com/notdiogenes/rs-sdk/blob/db5e8124fbbca1ea4cee8b3a73c6d8792f77e9e7/control/tasks/supply-requirements.ts) prefers the west Falador site and avoids combat. The death-empty fixture tests recovery with an empty bank. Its result is recorded below.

Dependency changes since [Run 220659381535066](../evidence/cast-220659381535066.json) include `control/tasks/falador-steel-cannonballs.ts#doFaladorFurnaceAction`, `control/tasks/falador-steel-cannonballs.ts#faladorSteelCannonballs`, `control/tasks/gather-ore.ts#gatherOre`, `control/tasks/supply-requirements.ts#gatherSteelDeficit`, `init/action_pairs.py`, `init/contention.py`, `init/dialogue.py`, `init/load_supplies.py`, `init/runtime.py`, `init/worker.py`, `sdk/actions.ts#BotActions._mineRockOnce`.

The tests use seeded gameplay. Injected faults are synthetic. The checks and recorded events below refer to the normal controller.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/db5e8124fbbca1ea4cee8b3a73c6d8792f77e9e7/control/tasks/falador-steel-cannonballs.ts) · [faults.py](https://github.com/notdiogenes/rs-sdk/blob/db5e8124fbbca1ea4cee8b3a73c6d8792f77e9e7/control/bench/projects/falador-steel-cannonballs/faults.py)

### death-empty · Diagnostic replay

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Replay 39474434853309](../evidence/cast-220659381535066-replay-39474434853309.json) · Seed `39474434853309` · 652.43 s

The bank fixture used cannonballs target 4. Bank contents — empty. Bag contents — 1 steel bar, 1 ammo mould. Starting equipment — 1 bronze pickaxe. Trigger death with no replacement recipe banked. Require a new supply source and completed conversion. Observed cast at tick 1570. Acquired 1 ammo mould via `replacement` at tick 436, 1 bronze pickaxe via `pickaxe-spawn` at tick 908, 1 iron ore via `mine` at tick 1323, 2 coal via `mine` at tick 1413. The controller reloaded the recipe at tick 1521 and smelted at tick 1559. Death at tick 54 preceded respawn at tick 60. Bag losses — 1 ammo mould, 1 steel bar. Reload verified 1 set of notes, 1 bronze pickaxe in the bank and 1 ammo mould, 4 cannonballs in the bag. Earlier failure in [Run 220659381535066](../evidence/cast-220659381535066.json).

## Applicability

| Scenario | Applicability |
| --- | --- |
| A01 | Required |
| C01 | Required |
| D01 | Uses item-on-furnace or bank controls directly. No dialogue choice is required. |
| H01 | Entry is the active furnace cycle or carried output, not a switch from another task. |
| H02 | Task ownership does not switch here. Test late work where a new bank load begins. |
| I01 | Required |
| I02 | Required |
| N01 | Start with the carried recipe at the furnace and stop at the conversion. The normal route has no walking leg here. Travel is tested at the bank transitions. |
| N02 | Start with the carried recipe at the furnace and stop at the conversion. The normal route has no walking leg here. Travel is tested at the bank transitions. |
| Q01 | This activity has no journal transition or quest reward. |
| R01 | Required |
| R02 | Required |
| S01 | Required |
| T01 | The Falador furnace and bank booths are static and not depleted by another player. |
| V01 | No worker checkout or data installation occurs at this checkpoint. Validate those at Fleet Desk launch. |

## Earlier diagnostics

Use the steel bar on furnace 2781 with an ammo mould at Smithing 35. Check consumption and mould retention. The [controller](../../../../tasks/falador-steel-cannonballs.ts) digest was `115cfbb36a405f32aba9cf0b11981c5ceb1c2d5444de73ffe6c187e00741e975`. Fresh qualification remains pending.

## Clean controller run

The [fixture](../standard.py) used seed 260591976951590. Four cannonballs and the original mould in the bag at tick 22. The reattached client and saved inventory agreed. [Run receipt](../evidence/clean-cast.json) · [Clean tests](../test-reports/clean.md)

[Zero-effect and rejected actions](../test-reports/A01.md) · [Recipe probes](../evidence/furnace-probes.json)

[Death and replacement run](../evidence/cast-death.md)

## [77355f07](https://github.com/notdiogenes/rs-sdk/commit/77355f07c792a30002f84caa76e3a577d7eb2229) · pass

[Run 269869165673087](../evidence/cast-269869165673087.json) recorded 10 passes, 0 expected blocks, 0 failures and 0 incomplete cases. Fresh gate credit 10.

Scope digest `ae72b27565ca668a8eabe36b3b7091aa816f60c5fd25a633aef9da4a001b572f`.

[Suite](https://github.com/notdiogenes/rs-sdk/blob/77355f07c792a30002f84caa76e3a577d7eb2229/control/bench/projects/falador-steel-cannonballs/suite.json) · [Controller](https://github.com/notdiogenes/rs-sdk/blob/77355f07c792a30002f84caa76e3a577d7eb2229/control/tasks/falador-steel-cannonballs.ts)

### clean · Fresh pass

[clean](../test-reports/clean.md) · [Run 269869165673087](../evidence/cast-269869165673087.json) · Seed `169910679895797` · 23.16 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `clean`. cast at tick 20; checks handoff-1. Reloaded bag 4 × item 2, 1 × item 4, bank empty.

### death-full · Fresh pass

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Run 269869165673087](../evidence/cast-269869165673087.json) · Seed `14340220177010` · 126.42 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank 1 × item 2353, 1 × item 4. Fixture group/mode `full`. cast at tick 287; checks handoff-1, native-death, source-bank, required-items. Reloaded bag 1 × item 4, 4 × item 2, bank empty. Fault proof `{"C01":[{"dispatched":{"tick":7,"life":1,"dead":false,"hp":10,"tile":[2974,3368,0],"bag":{"4":1,"2353":1},"worn":{"1265":1},"action":"useItemOnLoc"},"dead":{"tick":9,"life":1,"dead":true,"hp":0,"tile":[2974,3368,0],"bag":{"4":1,"2353":1},"worn":{"1265":1}},"respawn":{"tick":15,"life":2,"dead":false,"hp":10,"tile":[3222,3220,0],"bag":{},"worn":{}},"engine":{"tick":13,"attempt":1,"item":2353,"skull":true,"tile":[2974,3368,0],"modal":-1,"furnace":2781,"slot":0},"lost":{"4":1,"2353":1}}],"I02":{"4":1,"2353":1}}`.

### death-partial · Fresh pass

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Run 269869165673087](../evidence/cast-269869165673087.json) · Seed `161133510099794` · 129.44 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4, 2 × item 1163. Bank 1 × item 4. Fixture group/mode `partial`. cast at tick 291; checks handoff-1, native-death, source-bank, required-items. Reloaded bag 1 × item 4, 4 × item 2, bank 2 × item 1163. Fault proof `{"C01":[{"dispatched":{"tick":8,"life":1,"dead":false,"hp":10,"tile":[2974,3368,0],"bag":{"4":1,"1163":2,"2353":1},"worn":{},"action":"useItemOnLoc"},"dead":{"tick":10,"life":1,"dead":true,"hp":0,"tile":[2974,3368,0],"bag":{"4":1,"1163":2,"2353":1},"worn":{}},"respawn":{"tick":16,"life":2,"dead":false,"hp":10,"tile":[3219,3219,0],"bag":{"1163":2,"2353":1},"worn":{}},"engine":{"tick":13,"attempt":1,"item":2353,"skull":false,"tile":[2974,3368,0],"modal":-1,"furnace":2781,"slot":0},"lost":{"4":1}}],"I02":{"4":1}}`.

### death-twice · Fresh pass

[C01](../test-reports/C01.md) · [Run 269869165673087](../evidence/cast-269869165673087.json) · Seed `44496677706154` · 227.79 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `twice`. cast at tick 535; checks handoff-1, native-death. Reloaded bag 4 × item 2, 1 × item 4, bank empty. Fault proof `{"C01":[{"dispatched":{"tick":9,"life":1,"dead":false,"hp":10,"tile":[2974,3368,0],"bag":{"4":1,"2353":1},"worn":{},"action":"useItemOnLoc"},"dead":{"tick":11,"life":1,"dead":true,"hp":0,"tile":[2974,3368,0],"bag":{"4":1,"2353":1},"worn":{}},"respawn":{"tick":17,"life":2,"dead":false,"hp":10,"tile":[3221,3218,0],"bag":{"4":1,"2353":1},"worn":{}},"engine":{"tick":16,"attempt":1,"item":2353,"skull":false,"tile":[2974,3368,0],"modal":-1,"furnace":2781,"slot":0},"lost":{}},{"dispatched":{"tick":265,"life":2,"dead":false,"hp":10,"tile":[2976,3367,0],"bag":{"4":1,"2353":1},"worn":{},"action":"useItemOnLoc"},"dead":{"tick":267,"life":2,"dead":true,"hp":0,"tile":[2977,3367,0],"bag":{"4":1,"2353":1},"worn":{}},"respawn":{"tick":273,"life":3,"dead":false,"hp":10,"tile":[3221,3217,0],"bag":{"4":1,"2353":1},"worn":{}},"engine":{"tick":272,"attempt":2,"item":2353,"skull":false,"tile":[2975,3367,0],"modal":-1,"furnace":2781,"slot":0},"lost":{}}]}`.

### action-retry-cast · Fresh pass

[A01](../test-reports/A01.md) · [Run 269869165673087](../evidence/cast-269869165673087.json) · Seed `207612295346591` · 34.73 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `action`. cast at tick 53; checks handoff-1, action-recovery. Reloaded bag 4 × item 2, 1 × item 4, bank empty. Fault proof `{"A01":{"schedule":{"mode":"retry","step":"cast","occurrence":1},"observations":[{"event":"no-effect","tick":9,"life":1,"tile":[2974,3368,0],"bag":{"4":1,"2353":1},"bank":null,"xp":10847,"type":"useItemOnLoc"},{"event":"rejection","tick":41,"life":1,"tile":[2974,3368,0],"bag":{"4":1,"2353":1},"bank":null,"xp":10847,"type":"useItemOnLoc"},{"event":"forward","tick":42,"life":1,"tile":[2974,3368,0],"bag":{"4":1,"2353":1},"bank":null,"xp":10847,"type":"useItemOnLoc","age":28}]}}`.

### death-empty · Fresh pass

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Run 269869165673087](../evidence/cast-269869165673087.json) · Seed `168212233039500` · 563.11 s

Start bank for cannonballs, target 4. Bag 1 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `empty`. cast at tick 1376; checks native-death, handoff-1, source-replacement, required-items. Reloaded bag 1 × item 4, 4 × item 2, bank 1 × item 3, 1 × item 1265. Fault proof `{"C01":[{"dispatched":{"tick":37,"life":1,"dead":false,"hp":10,"tile":[2976,3367,0],"bag":{"4":1,"2353":1},"worn":{"1265":1},"action":"useItemOnLoc"},"dead":{"tick":39,"life":1,"dead":true,"hp":0,"tile":[2977,3367,0],"bag":{"4":1,"2353":1},"worn":{"1265":1}},"respawn":{"tick":45,"life":2,"dead":false,"hp":10,"tile":[3222,3218,0],"bag":{},"worn":{}},"engine":{"tick":45,"attempt":1,"item":2353,"skull":true,"tile":[2975,3367,0],"modal":-1,"furnace":2781,"slot":0},"lost":{"4":1,"2353":1}}],"I02":{"4":1,"2353":1}}`.

### repeat-0-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 269869165673087](../evidence/cast-269869165673087.json) · Seed `138756519282434` · 19.83 s

Start furnace for cannonballs, target untargeted. Bag 27 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `stock`. cast at tick 20; checks handoff-1, slot-and-stock. Reloaded bag 4 × item 2, 26 × item 2353, 1 × item 4, bank empty. Fault proof `{"I01":{"freeSlots":0,"start":{"2353":27,"4":1},"initialBank":{},"final":{"2":4,"2353":26,"4":1},"endSlots":0,"xpBefore":10847,"xpAfter":11784,"ticks":[20]},"S01":{"freeSlots":0,"start":{"2353":27,"4":1},"initialBank":{},"final":{"2":4,"2353":26,"4":1},"endSlots":0,"xpBefore":10847,"xpAfter":11784,"ticks":[20]}}`.

### action-stale-cast · Fresh pass

[R02](../test-reports/R02.md) · [Run 269869165673087](../evidence/cast-269869165673087.json) · Seed `68732264765665` · 36.09 s

Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `action`. cast at tick 61; checks handoff-1, action-recovery. Reloaded bag 4 × item 2, 1 × item 4, bank empty. Fault proof `{"R02":{"schedule":{"mode":"stale","step":"cast","occurrence":1},"observations":[{"event":"freeze","tick":8,"life":1,"tile":[2974,3368,0],"bag":{"4":1,"2353":1},"bank":null,"xp":10847,"phase":"before"},{"event":"stale","tick":8,"life":1,"tile":[2974,3368,0],"bag":{"4":1,"2353":1},"bank":null,"xp":10847,"age":10018,"frames":26},{"event":"fresh","tick":34,"life":1,"tile":[2974,3368,0],"bag":{"4":1,"2353":1},"bank":null,"xp":10847,"age":9,"frames":27},{"event":"forward","tick":34,"life":1,"tile":[2974,3368,0],"bag":{"4":1,"2353":1},"bank":null,"xp":10847,"type":"useItemOnLoc","age":24},{"event":"freeze","tick":34,"life":1,"tile":[2974,3368,0],"bag":{"4":1,"2353":1},"bank":null,"xp":10847,"phase":"during"},{"event":"stale","tick":34,"life":1,"tile":[2974,3368,0],"bag":{"4":1,"2353":1},"bank":null,"xp":10847,"age":10396,"frames":27},{"event":"fresh","tick":61,"life":1,"tile":[2974,3368,0],"bag":{"2":4,"4":1},"bank":null,"xp":11784,"age":10,"frames":28}]}}`.

### repeat-1-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 269869165673087](../evidence/cast-269869165673087.json) · Seed `153424346725843` · 19.31 s

Start furnace for cannonballs, target untargeted. Bag 26 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `stock`. cast at tick 20; checks handoff-1, slot-and-stock. Reloaded bag 4 × item 2, 25 × item 2353, 1 × item 4, bank empty. Fault proof `{"I01":{"freeSlots":1,"start":{"2353":26,"4":1},"initialBank":{},"final":{"2":4,"2353":25,"4":1},"endSlots":1,"xpBefore":10847,"xpAfter":11784,"ticks":[20]},"S01":{"freeSlots":1,"start":{"2353":26,"4":1},"initialBank":{},"final":{"2":4,"2353":25,"4":1},"endSlots":1,"xpBefore":10847,"xpAfter":11784,"ticks":[20]}}`.

### action-interrupt-cast · Fresh pass

[R01](../test-reports/R01.md) · [R02](../test-reports/R02.md) · [Run 269869165673087](../evidence/cast-269869165673087.json) · Seed `211954804005001` · 33.18 s

Start furnace for cannonballs, target untargeted. Bag 2 × item 2353, 1 × item 4. Bank empty. Fixture group/mode `action`. cast at tick 22; checks handoff-1, action-recovery. Reloaded bag 8 × item 2, 1 × item 4, bank empty. Fault proof `{"R01":{"schedule":{"mode":"interrupt","step":"cast","occurrence":1},"observations":[{"event":"forward","tick":9,"life":1,"tile":[2974,3368,0],"bag":{"4":1,"2353":2},"bank":null,"xp":10847,"type":"useItemOnLoc","age":26},{"event":"committed","tick":20,"life":1,"tile":[2974,3368,0],"bag":{"2":4,"4":1,"2353":1},"bank":null,"xp":11784,"type":"useItemOnLoc"}],"intermediate":{"bag":{"2":4,"2353":1,"4":1},"worn":{},"bank":{},"tile":[2974,3368,0],"saveHash":"1f941a5d8daaf4c96a0009f322eafa490c4444551eb5def28382702a86120bb9"}},"R02":{"schedule":{"mode":"interrupt","step":"cast","occurrence":1},"observations":[{"event":"forward","tick":9,"life":1,"tile":[2974,3368,0],"bag":{"4":1,"2353":2},"bank":null,"xp":10847,"type":"useItemOnLoc","age":26},{"event":"committed","tick":20,"life":1,"tile":[2974,3368,0],"bag":{"2":4,"4":1,"2353":1},"bank":null,"xp":11784,"type":"useItemOnLoc"}],"intermediate":{"bag":{"2":4,"2353":1,"4":1},"worn":{},"bank":{},"tile":[2974,3368,0],"saveHash":"1f941a5d8daaf4c96a0009f322eafa490c4444551eb5def28382702a86120bb9"}}}`.
