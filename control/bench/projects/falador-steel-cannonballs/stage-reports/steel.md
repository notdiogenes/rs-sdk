# Falador · steel

Consume one iron ore and two coal to make one steel bar.

Dependent pairs include `load--steel`, `steel--steel`, `steel--cast`, `steel--deposit`. Each pair requires current qualification of its parent checkpoints.

## [0c1c644f](https://github.com/notdiogenes/rs-sdk/commit/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb) · pass

[Run 102153943332374](../evidence/steel-102153943332374.json) recorded 11 passes, 0 expected blocks, 0 failures and 0 incomplete cases. The fresh gate credited 11 passes.

Scope digest `44cd80108dd450b63bba5e04c89bf7c5c8b350c340aaa1f2faa389be932fa506`.

This run includes the [mining recovery change](https://github.com/notdiogenes/rs-sdk/commit/db5e8124fbbca1ea4cee8b3a73c6d8792f77e9e7). [Ore gathering](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/tasks/gather-ore.ts) rechecks the current life after scans. [Supply selection](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/tasks/supply-requirements.ts) prefers the west Falador site and avoids combat. The death-empty fixture tests recovery with an empty bank. Its result is recorded below.

This candidate also includes [rejected-walk recovery](https://github.com/notdiogenes/rs-sdk/commit/0124adda2365ca07b0153139f9272c05e4f39cb8) for distant gates. Only an observed blocked walk and a subsequent landing demonstrate that path.

Dependency changes since [Run 169827105511034](../evidence/steel-169827105511034.json) include `control/tasks/falador-steel-cannonballs.ts#doFaladorFurnaceAction`, `control/tasks/falador-steel-cannonballs.ts#faladorSteelCannonballs`, `control/tasks/gather-ore.ts#gatherOre`, `control/tasks/supply-requirements.ts#gatherSteelDeficit`, `init/action_pairs.py`, `init/contention.py`, `init/dialogue.py`, `init/load_supplies.py`, `init/runtime.py`, `init/worker.py`, `package.json`, `sdk/actions-helpers.ts#ActionHelpers.tryOpenBlockingDoor`, `sdk/actions-helpers.ts#ActionHelpers.walkStepToward`, `sdk/actions.ts#BotActions._mineRockOnce`, `sdk/actions.ts#BotActions._walkToRoute`.

The tests use seeded gameplay. Injected faults are synthetic. The checks and recorded events below refer to the normal controller.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/tasks/falador-steel-cannonballs.ts) · [action_faults.py](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/action_faults.py) · [faults.py](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/faults.py) · [standard.py](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/standard.py) · [stock_cases.py](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/stock_cases.py)

### repeat-1-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 102153943332374](../evidence/steel-102153943332374.json) · Seed `227268720744635` · 55.66 s

The furnace fixture used steel with no numeric target. Bank contents — empty. Bag contents — 9 iron ore, 18 coal. Start with 1 free slot and verify the planned stock and capacity after steel. Observed steel at tick 18. The controller used item 453 on furnace 2781 at tick 13. Free slots changed from 1 to 3. Smithing XP changed from 7345 to 7782. Reload verified an empty bank and 1 steel bar, 8 iron ore, 16 coal in the bag. Reloaded Smithing XP was 7782.

### death-twice · Fresh pass

[C01](../test-reports/C01.md) · [Run 102153943332374](../evidence/steel-102153943332374.json) · Seed `251319268691185` · 256.07 s

The furnace fixture used steel with no numeric target. Bank contents — empty. Bag contents — 1 iron ore, 2 coal. Trigger two successive deaths during dispatch. Require two respawns and recovery in the original invocation. Observed steel at tick 568. The controller used item 453 on furnace 2781 at tick 554. Death at tick 35 preceded respawn at tick 41. Death at tick 300 preceded respawn at tick 306. Reload verified an empty bank and 1 steel bar in the bag.

### death-full · Fresh pass

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Run 102153943332374](../evidence/steel-102153943332374.json) · Seed `59888758080275` · 145.02 s

The furnace fixture used steel with no numeric target. Bank contents — 1 iron ore, 2 coal. Bag contents — 1 iron ore, 2 coal. Starting equipment — 1 bronze pickaxe. Trigger death with a complete replacement recipe banked. Require a fresh load and successful conversion. Observed steel at tick 299. The controller used item 453 on furnace 2781 at tick 285. The `bank` source supplied 2 coal. Death at tick 19 preceded respawn at tick 25. Bag losses — 1 iron ore, 2 coal. Reload verified an empty bank and 1 steel bar in the bag.

### repeat-0-free · Fresh pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 102153943332374](../evidence/steel-102153943332374.json) · Seed `69286301603222` · 49.14 s

The furnace fixture used steel with no numeric target. Bank contents — empty. Bag contents — 9 iron ore, 18 coal, 100 coins. Start with 0 free slots and verify the planned stock and capacity after steel. Observed steel at tick 36. The controller used item 453 on furnace 2781 at tick 30. Free slots changed from 0 to 2. Smithing XP changed from 7345 to 7782. Reload verified an empty bank and 1 steel bar, 8 iron ore, 16 coal, 100 coins in the bag. Reloaded Smithing XP was 7782.

### action-retry-steel · Fresh pass

[A01](../test-reports/A01.md) · [Run 102153943332374](../evidence/steel-102153943332374.json) · Seed `130591714484774` · 50.33 s

The furnace fixture used steel with no numeric target. Bank contents — empty. Bag contents — 1 iron ore, 2 coal. Exercise steel action 1. Accept one action without applying it, then reject the next attempt. Require advancing ticks and unchanged stock until a real dispatch. Observed steel at tick 53. The controller used item 453 on furnace 2781 at tick 47. The action log recorded no-effect at tick 14, rejection at tick 46, forward at tick 47. Reload verified an empty bank and 1 steel bar in the bag.

### action-interrupt-steel · Fresh pass

[R01](../test-reports/R01.md) · [R02](../test-reports/R02.md) · [Run 102153943332374](../evidence/steel-102153943332374.json) · Seed `239705810362023` · 46.86 s

The furnace fixture used steel with no numeric target. Bank contents — empty. Bag contents — 2 iron ore, 4 coal. Exercise steel action 1. Stop after the real action commits. Restart from saved state and check that the effect is counted once. Observed steel at tick 19 in the restarted controller clock. The controller used item 453 on furnace 2781 at tick 14. The intermediate save held 1 steel bar, 1 iron ore, 2 coal in the bag. The first controller log recorded forward at tick 13, committed at tick 18. Reload verified an empty bank and 2 steel bars in the bag.

### clean · Fresh pass

[clean](../test-reports/clean.md) · [Run 102153943332374](../evidence/steel-102153943332374.json) · Seed `161672285236911` · 36.43 s

The furnace fixture used steel with no numeric target. Bank contents — empty. Bag contents — 1 iron ore, 2 coal. Verify steel against the declared inventory and bank changes, then check persistence. Observed steel at tick 23. The controller used item 453 on furnace 2781 at tick 17. Reload verified an empty bank and 1 steel bar in the bag.

### death-empty · Fresh pass

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Run 102153943332374](../evidence/steel-102153943332374.json) · Seed `82430752112916` · 512.05 s

The bank fixture used steel target 1. Bank contents — empty. Bag contents — 1 iron ore, 2 coal. Starting equipment — 1 bronze pickaxe. Trigger death with no replacement recipe banked. Require a new supply source and completed conversion. Observed steel at tick 1192. Acquired 1 bronze pickaxe via `pickaxe-spawn` at tick 597, 1 iron ore via `mine` at tick 931, 2 coal via `mine` at tick 1051. The controller reloaded the recipe at tick 1155 and smelted at tick 1192. Death at tick 50 preceded respawn at tick 56. Bag losses — 1 iron ore, 2 coal. Reload verified 1 bronze pickaxe in the bank and 1 steel bar in the bag. Earlier failure in [Run 169827105511034](../evidence/steel-169827105511034.json).

### death-partial · Fresh pass

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Run 102153943332374](../evidence/steel-102153943332374.json) · Seed `252444440405860` · 151.29 s

The furnace fixture used steel with no numeric target. Bank contents — 1 iron ore. Bag contents — 1 iron ore, 2 coal, 1 item 1163. Trigger one death with a partial reserve. Require the controller to replace the lost component from the bank and use the surviving stock. Observed steel at tick 294. The controller used item 453 on furnace 2781 at tick 280. The `bank` source supplied 1 iron ore. Death at tick 19 preceded respawn at tick 25. Bag losses — 1 iron ore. Reload verified 1 item 1163 in the bank and 1 steel bar in the bag.

### action-stale-steel · Fresh pass

[R02](../test-reports/R02.md) · [Run 102153943332374](../evidence/steel-102153943332374.json) · Seed `250923989524142` · 57.9 s

The furnace fixture used steel with no numeric target. Bank contents — empty. Bag contents — 1 iron ore, 2 coal. Exercise steel action 1. Hold a frame before the action and again in flight. Verify that no dispatch uses stale information. Observed steel at tick 80. The controller used item 453 on furnace 2781 at tick 54. The action log recorded freeze at tick 28, stale at tick 28, fresh at tick 54, forward at tick 54, freeze at tick 54, stale at tick 54, fresh at tick 80. Reload verified an empty bank and 1 steel bar in the bag.

### item-2353-smelt · Fresh pass

[I02](../test-reports/I02.md) · [Run 102153943332374](../evidence/steel-102153943332374.json) · Seed `174701594144504` · 40.29 s

The furnace fixture used cannonballs with no numeric target. Bank contents — empty. Bag contents — 1 iron ore, 2 coal, 1 ammo mould. Obtain 1 steel bar from the declared source `smelt` and verify the next handoff. Observed steel at tick 30. The controller used item 453 on furnace 2781 at tick 25. The `smelt` source supplied 1 steel bar. Reload verified an empty bank and 1 steel bar, 1 ammo mould in the bag.

## [3449b2a7](https://github.com/notdiogenes/rs-sdk/commit/3449b2a79d5eaab4a72b0b9e78dfd392539546c2) · interrupted

[Run 169827105511034](../evidence/steel-169827105511034.json) · The operator stopped the campaign after a travel deadlock. Six of eleven fixtures produced passing receipts. One fixture was interrupted and four never started. The runner wrote no summary. No fresh credit.

Scope digest `a86bed58bf4b14fb75baf9e353668db916b4283d944905bd9341f4a531dd912a`.

Unstarted fixtures — `repeat-0-free` (seed `22638050258483`), `death-partial` (seed `16375914284839`), `death-twice` (seed `237507684813249`), `action-interrupt-steel` (seed `181138564156703`).

### death-empty · Interrupted attempt

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Run 169827105511034](../evidence/steel-169827105511034.json) · Seed `3179687405749`

Trigger death with no replacement recipe banked. Require a new supply source and completed conversion. Eight walk requests toward (3053, 3302) failed at ticks 1269, 1273, 1281, 1297, 1329, 1393, 1521 and 1649. The last recorded frame at tick 1672 was still on tile (3053, 3283, 0) on life 2. The player carried one iron ore, two coal and a bronze pickaxe. No smelting handoff or saved-state verification followed. The underlying reason for the failed walks is [information not in sources].

The tests use seeded gameplay. Injected faults are synthetic. The checks and recorded events below refer to the normal controller.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/tasks/falador-steel-cannonballs.ts) · [action_faults.py](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/bench/projects/falador-steel-cannonballs/action_faults.py) · [faults.py](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/bench/projects/falador-steel-cannonballs/faults.py) · [standard.py](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/bench/projects/falador-steel-cannonballs/standard.py) · [stock_cases.py](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/bench/projects/falador-steel-cannonballs/stock_cases.py)

### repeat-1-free · Diagnostic pass

[I01](../test-reports/I01.md) · [S01](../test-reports/S01.md) · [Run 169827105511034](../evidence/steel-169827105511034.json) · Seed `173208210080288` · 26.4 s

The furnace fixture used steel with no numeric target. Bank contents — empty. Bag contents — 9 iron ore, 18 coal. Start with 1 free slot and verify the planned stock and capacity after steel. Observed steel at tick 14. The controller used item 453 on furnace 2781 at tick 9. Free slots changed from 1 to 3. Smithing XP changed from 7345 to 7782. Reload verified an empty bank and 1 steel bar, 8 iron ore, 16 coal in the bag. Reloaded Smithing XP was 7782.

### item-2353-smelt · Diagnostic pass

[I02](../test-reports/I02.md) · [Run 169827105511034](../evidence/steel-169827105511034.json) · Seed `190871608206955` · 34.34 s

The furnace fixture used cannonballs with no numeric target. Bank contents — empty. Bag contents — 1 iron ore, 2 coal, 1 ammo mould. Obtain 1 steel bar from the declared source `smelt` and verify the next handoff. Observed steel at tick 16. The controller used item 453 on furnace 2781 at tick 10. The `smelt` source supplied 1 steel bar. Reload verified an empty bank and 1 steel bar, 1 ammo mould in the bag.

### clean · Diagnostic pass

[clean](../test-reports/clean.md) · [Run 169827105511034](../evidence/steel-169827105511034.json) · Seed `171354425914523` · 32.89 s

The furnace fixture used steel with no numeric target. Bank contents — empty. Bag contents — 1 iron ore, 2 coal. Verify steel against the declared inventory and bank changes, then check persistence. Observed steel at tick 21. The controller used item 453 on furnace 2781 at tick 15. Reload verified an empty bank and 1 steel bar in the bag.

### death-full · Diagnostic pass

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Run 169827105511034](../evidence/steel-169827105511034.json) · Seed `262298689808391` · 153.34 s

The furnace fixture used steel with no numeric target. Bank contents — 1 iron ore, 2 coal. Bag contents — 1 iron ore, 2 coal. Starting equipment — 1 bronze pickaxe. Trigger death with a complete replacement recipe banked. Require a fresh load and successful conversion. Observed steel at tick 304. The controller used item 453 on furnace 2781 at tick 290. The `bank` source supplied 2 coal. Death at tick 18 preceded respawn at tick 24. Bag losses — 1 iron ore, 2 coal. Reload verified an empty bank and 1 steel bar in the bag.

### action-retry-steel · Diagnostic pass

[A01](../test-reports/A01.md) · [Run 169827105511034](../evidence/steel-169827105511034.json) · Seed `235919467485778` · 52.13 s

The furnace fixture used steel with no numeric target. Bank contents — empty. Bag contents — 1 iron ore, 2 coal. Exercise steel action 1. Accept one action without applying it, then reject the next attempt. Require advancing ticks and unchanged stock until a real dispatch. Observed steel at tick 55. The controller used item 453 on furnace 2781 at tick 50. The action log recorded no-effect at tick 18, rejection at tick 49, forward at tick 50. Reload verified an empty bank and 1 steel bar in the bag.

### action-stale-steel · Diagnostic pass

[R02](../test-reports/R02.md) · [Run 169827105511034](../evidence/steel-169827105511034.json) · Seed `168118109273900` · 50.12 s

The furnace fixture used steel with no numeric target. Bank contents — empty. Bag contents — 1 iron ore, 2 coal. Exercise steel action 1. Hold a frame before the action and again in flight. Verify that no dispatch uses stale information. Observed steel at tick 70. The controller used item 453 on furnace 2781 at tick 44. The action log recorded freeze at tick 18, stale at tick 18, fresh at tick 44, forward at tick 44, freeze at tick 44, stale at tick 44, fresh at tick 70. Reload verified an empty bank and 1 steel bar in the bag.

## [0c1c644f](https://github.com/notdiogenes/rs-sdk/commit/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb) · replay

[Replay 3179687405749](../evidence/steel-169827105511034-replay-3179687405749.json) recorded 1 passes, 0 expected blocks, 0 failures and 0 incomplete cases. The fresh gate credited 0 passes.

Scope digest `44cd80108dd450b63bba5e04c89bf7c5c8b350c340aaa1f2faa389be932fa506`.

The fixture definition and individual seed match [Run 169827105511034](../evidence/steel-169827105511034.json). This diagnostic replay contributes zero fresh passes.

This run includes the [mining recovery change](https://github.com/notdiogenes/rs-sdk/commit/db5e8124fbbca1ea4cee8b3a73c6d8792f77e9e7). [Ore gathering](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/tasks/gather-ore.ts) rechecks the current life after scans. [Supply selection](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/tasks/supply-requirements.ts) prefers the west Falador site and avoids combat. The death-empty fixture tests recovery with an empty bank. Its result is recorded below.

This candidate also includes [rejected-walk recovery](https://github.com/notdiogenes/rs-sdk/commit/0124adda2365ca07b0153139f9272c05e4f39cb8) for distant gates. Only an observed blocked walk and a subsequent landing demonstrate that path.

Dependency changes since [Run 169827105511034](../evidence/steel-169827105511034.json) include `control/tasks/falador-steel-cannonballs.ts#doFaladorFurnaceAction`, `control/tasks/falador-steel-cannonballs.ts#faladorSteelCannonballs`, `control/tasks/gather-ore.ts#gatherOre`, `control/tasks/supply-requirements.ts#gatherSteelDeficit`, `init/action_pairs.py`, `init/contention.py`, `init/dialogue.py`, `init/load_supplies.py`, `init/runtime.py`, `init/worker.py`, `package.json`, `sdk/actions-helpers.ts#ActionHelpers.tryOpenBlockingDoor`, `sdk/actions-helpers.ts#ActionHelpers.walkStepToward`, `sdk/actions.ts#BotActions._mineRockOnce`, `sdk/actions.ts#BotActions._walkToRoute`.

The tests use seeded gameplay. Injected faults are synthetic. The checks and recorded events below refer to the normal controller.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/tasks/falador-steel-cannonballs.ts) · [faults.py](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/faults.py)

### death-empty · Diagnostic replay

[C01](../test-reports/C01.md) · [I02](../test-reports/I02.md) · [Replay 3179687405749](../evidence/steel-169827105511034-replay-3179687405749.json) · Seed `3179687405749` · 504.25 s

The bank fixture used steel target 1. Bank contents — empty. Bag contents — 1 iron ore, 2 coal. Starting equipment — 1 bronze pickaxe. Trigger death with no replacement recipe banked. Require a new supply source and completed conversion. Observed steel at tick 1158. Acquired 1 bronze pickaxe via `pickaxe-spawn` at tick 600, 1 iron ore via `mine` at tick 955, 2 coal via `mine` at tick 1008. The controller reloaded the recipe at tick 1114 and smelted at tick 1158. Death at tick 45 preceded respawn at tick 51. Bag losses — 1 iron ore, 2 coal. Reload verified 1 bronze pickaxe in the bank and 1 steel bar in the bag. Earlier failure in [Run 169827105511034](../evidence/steel-169827105511034.json).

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

Use coal on furnace 2781 with one iron and two coal at Smithing 30. Check for an actual bar before counting progress. The [controller](../../../../tasks/falador-steel-cannonballs.ts) digest was `7388d97e0f4fae8721d8c4528cc0cca7e3d3eb293949f201990694c91c7b5f9b`. Fresh qualification remains pending.

## Clean controller run

The [fixture](../standard.py) used seed 73769614012705. One steel bar in the bag and no remaining ore at tick 17. The reattached client and saved inventory agreed. [Run receipt](../evidence/clean-steel.json) · [Clean tests](../test-reports/clean.md)

[Zero-effect and rejected actions](../test-reports/A01.md) · [Recipe probes](../evidence/furnace-probes.json)
