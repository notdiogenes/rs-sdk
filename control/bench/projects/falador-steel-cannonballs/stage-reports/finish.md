# Falador · finish

Confirm stock at an open Falador East Bank, close it and signal the target once without starting another batch.

Dependent pairs include `load--finish`, `deposit--finish`. Each pair requires current qualification of its parent checkpoints.

## [e29a0a43](https://github.com/notdiogenes/rs-sdk/commit/e29a0a43fd7a3514ede78a74fab3109cf1327c10) · pass

[Run 266101103130891](../evidence/finish-266101103130891.json) recorded 11 passes, 0 expected blocks, 0 failures and 0 incomplete cases. The fresh gate credited 11 passes.

Scope digest `bd4ae33ef1039973d5c1e5ef11796343f523f461fa938bf98529dea3cf8de99a`.

This candidate includes the [bank-close fix](https://github.com/notdiogenes/rs-sdk/commit/e29a0a43fd7a3514ede78a74fab3109cf1327c10). Both the initial dispatch and its retry must observe a closed bank and a closed interface. [Regression tests](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/sdk/test/bank-close.test.ts) exercise those checks.

Dependency changes since [Run 210056332721520](../evidence/finish-210056332721520.json) include `sdk/actions.ts#BotActions.closeBank`.

The bank target is checked before another batch can start. The fixtures below exercise the normal controller against seeded stock. Injected faults are synthetic.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/tasks/falador-steel-cannonballs.ts) · [Fixture definitions](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/bench/projects/falador-steel-cannonballs/finish.py) · [Close faults](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/bench/projects/falador-steel-cannonballs/finish-faults.mjs) · [Bank target rule](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/dashboard-supply-finish.ts)

### clean · Fresh pass

[clean](../test-reports/clean.md) · [Run 266101103130891](../evidence/finish-266101103130891.json) · Seed `231010774814357` · 40.8 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 358 coins. Bag contents — empty. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 26. One target credit for 9 banked. Reload verified 1 iron ore, 2 coal, 9 steel bars, 358 coins in the bank and an empty bag. Reopened at tick 11.

### stop-after-close · Fresh pass

[R01](../test-reports/R01.md) · [Run 266101103130891](../evidence/finish-266101103130891.json) · Seed `152883122826452` · 56.08 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 453 coins. Bag contents — empty. Stop the controller after the bank closes but before the reply arrives. A second invocation must reconcile stock without crediting twice. Observed finish at tick 54. One target credit for 9 banked. The first invocation stopped at tick 32 before credit. Reload verified 1 iron ore, 2 coal, 9 steel bars, 453 coins in the bank and an empty bag. Reopened at tick 20.

### death-twice-at-close · Fresh pass

[C01](../test-reports/C01.md) · [Run 266101103130891](../evidence/finish-266101103130891.json) · Seed `229276641852562` · 259.14 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 563 coins. Bag contents — empty. Trigger native death during two successive bank closures. Require two new lives, returns to the bank in one invocation and no dispatch while dead. Observed finish at tick 529. One target credit for 9 banked. Close attempts on lives 1, 2, 3. Death and respawn ticks were 55 → 61 and 292 → 298. Reload verified 1 iron ore, 2 coal, 9 steel bars, 563 coins in the bank and an empty bag. Reopened at tick 26.

### balls-over-target · Fresh pass

[S01](../test-reports/S01.md) · [Run 266101103130891](../evidence/finish-266101103130891.json) · Seed `174855634256299` · 57.21 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 112 cannonballs, 300 coins. Bag contents — empty. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 48. One target credit for 112 banked. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 112 cannonballs, 300 coins in the bank and an empty bag. Reopened at tick 20.

### steel-over-target · Fresh pass

[S01](../test-reports/S01.md) · [Run 266101103130891](../evidence/finish-266101103130891.json) · Seed `85326630421474` · 47.35 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 10 steel bars, 475 coins. Bag contents — empty. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 37. One target credit for 10 banked. Reload verified 1 iron ore, 2 coal, 10 steel bars, 475 coins in the bank and an empty bag. Reopened at tick 14.

### stale-around-close · Fresh pass

[R02](../test-reports/R02.md) · [Run 266101103130891](../evidence/finish-266101103130891.json) · Seed `29489468912770` · 62.7 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 771 coins. Bag contents — empty. Hold an open and a closed bank frame and inject a stale age. Require advancing ticks before dispatch and before the final credit. Observed finish at tick 57. One target credit for 108 banked. Frames were held and released at ticks 47, 49, 51, 53. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 771 coins in the bank and an empty bag. Reopened at tick 10. Earlier failure in [Run 149262963248896](../evidence/finish-149262963248896.json). The revised observer records retries only for the explicit dropped or rejected stimulus.

### close-rejected · Fresh pass

[A01](../test-reports/A01.md) · [Run 266101103130891](../evidence/finish-266101103130891.json) · Seed `182200032357766` · 51.72 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 767 coins. Bag contents — empty. The first close is rejected. Require a real retry before crediting the target. Observed finish at tick 46. One target credit for 108 banked. The recorded actions were injected at tick 31, retry at tick 43, closeModal at tick 43. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 767 coins in the bank and an empty bag. Reopened at tick 16. Earlier failure in [Run 149262963248896](../evidence/finish-149262963248896.json). The revised check requires each extra open and close to follow a recorded late response and a verified booth interaction.

### steel-at-target · Fresh pass

[S01](../test-reports/S01.md) · [Run 266101103130891](../evidence/finish-266101103130891.json) · Seed `95036357953778` · 48.93 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 779 coins. Bag contents — empty. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 29. One target credit for 9 banked. Reload verified 1 iron ore, 2 coal, 9 steel bars, 779 coins in the bank and an empty bag. Reopened at tick 23.

### balls-at-target · Fresh pass

[S01](../test-reports/S01.md) · [Run 266101103130891](../evidence/finish-266101103130891.json) · Seed `167857043607451` · 45.9 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 452 coins. Bag contents — empty. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 33. One target credit for 108 banked. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 452 coins in the bank and an empty bag. Reopened at tick 25.

### close-no-effect · Fresh pass

[A01](../test-reports/A01.md) · [Run 266101103130891](../evidence/finish-266101103130891.json) · Seed `133283028107386` · 54.49 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 387 coins. Bag contents — empty. The first close reports success without closing the bank. Confirm the modal remains open until a real retry succeeds. Observed finish at tick 48. One target credit for 9 banked. The recorded actions were injected at tick 32, retry at tick 46, closeModal at tick 46. Reload verified 1 iron ore, 2 coal, 9 steel bars, 387 coins in the bank and an empty bag. Reopened at tick 11. Earlier failure in [Run 149262963248896](../evidence/finish-149262963248896.json). The revised check requires each extra open and close to follow a recorded late response and a verified booth interaction.

### client-restart · Fresh pass

[R02](../test-reports/R02.md) · [Run 266101103130891](../evidence/finish-266101103130891.json) · Seed `206109760419549` · 73.74 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 550 coins. Bag contents — empty. Interrupt after the bank closes. Save, restart the client and require one confirmation from the resumed controller. Observed finish at tick 17. One target credit for 108 banked. The first invocation stopped at tick 30 before credit. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 550 coins in the bank and an empty bag. Reopened at tick 30.

## [0124adda](https://github.com/notdiogenes/rs-sdk/commit/0124adda2365ca07b0153139f9272c05e4f39cb8) · pass

[Run 210056332721520](../evidence/finish-210056332721520.json) recorded 11 passes, 0 expected blocks, 0 failures and 0 incomplete cases. The fresh gate credited 11 passes.

Scope digest `5fa26fd7a0b15d1ef7e830064bc98c975dad0459dfc66423639cd1fbac94a708`.

Dependency changes since [Run 5540317451813](../evidence/finish-5540317451813.json) include `control/tasks/falador-steel-cannonballs.ts#doFaladorFurnaceAction`, `control/tasks/falador-steel-cannonballs.ts#faladorSteelCannonballs`, `control/tasks/gather-ore.ts#gatherOre`, `control/tasks/supply-requirements.ts#gatherSteelDeficit`, `init/action_pairs.py`, `init/contention.py`, `init/dialogue.py`, `init/load_supplies.py`, `init/runtime.py`, `init/worker.py`, `package.json`, `sdk/actions-helpers.ts#ActionHelpers.tryOpenBlockingDoor`, `sdk/actions-helpers.ts#ActionHelpers.walkStepToward`, `sdk/actions.ts#BotActions._mineRockOnce`, `sdk/actions.ts#BotActions._walkToRoute`.

The bank target is checked before another batch can start. The fixtures below exercise the normal controller against seeded stock. Injected faults are synthetic.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/0124adda2365ca07b0153139f9272c05e4f39cb8/control/tasks/falador-steel-cannonballs.ts) · [Fixture definitions](https://github.com/notdiogenes/rs-sdk/blob/0124adda2365ca07b0153139f9272c05e4f39cb8/control/bench/projects/falador-steel-cannonballs/finish.py) · [Close faults](https://github.com/notdiogenes/rs-sdk/blob/0124adda2365ca07b0153139f9272c05e4f39cb8/control/bench/projects/falador-steel-cannonballs/finish-faults.mjs) · [Bank target rule](https://github.com/notdiogenes/rs-sdk/blob/0124adda2365ca07b0153139f9272c05e4f39cb8/control/dashboard-supply-finish.ts)

### death-twice-at-close · Fresh pass

[C01](../test-reports/C01.md) · [Run 210056332721520](../evidence/finish-210056332721520.json) · Seed `134113206707051` · 238.44 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 52 coins. Bag contents — empty. Trigger native death during two successive bank closures. Require two new lives, returns to the bank in one invocation and no dispatch while dead. Observed finish at tick 522. One target credit for 9 banked. Close attempts on lives 1, 2, 3. Death and respawn ticks were 58 → 64 and 296 → 302. Reload verified 1 iron ore, 2 coal, 9 steel bars, 52 coins in the bank and an empty bag. Reopened at tick 10.

### steel-at-target · Fresh pass

[S01](../test-reports/S01.md) · [Run 210056332721520](../evidence/finish-210056332721520.json) · Seed `87622663037258` · 46.16 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 259 coins. Bag contents — empty. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 31. One target credit for 9 banked. Reload verified 1 iron ore, 2 coal, 9 steel bars, 259 coins in the bank and an empty bag. Reopened at tick 14.

### close-rejected · Fresh pass

[A01](../test-reports/A01.md) · [Run 210056332721520](../evidence/finish-210056332721520.json) · Seed `128325442915224` · 42.46 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 225 coins. Bag contents — empty. The first close is rejected. Require a real retry before crediting the target. Observed finish at tick 45. One target credit for 108 banked. The recorded actions were injected at tick 25, retry at tick 37, closeModal at tick 37, interactLoc at tick 39, closeModal at tick 43. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 225 coins in the bank and an empty bag. Reopened at tick 16. Earlier failure in [Run 149262963248896](../evidence/finish-149262963248896.json). The revised check requires each extra open and close to follow a recorded late response and a verified booth interaction.

### stale-around-close · Fresh pass

[R02](../test-reports/R02.md) · [Run 210056332721520](../evidence/finish-210056332721520.json) · Seed `247862022669288` · 50.02 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 289 coins. Bag contents — empty. Hold an open and a closed bank frame and inject a stale age. Require advancing ticks before dispatch and before the final credit. Observed finish at tick 41. One target credit for 108 banked. Frames were held and released at ticks 30, 32, 34, 36. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 289 coins in the bank and an empty bag. Reopened at tick 16. Earlier failure in [Run 149262963248896](../evidence/finish-149262963248896.json). The revised observer records retries only for the explicit dropped or rejected stimulus.

### close-no-effect · Fresh pass

[A01](../test-reports/A01.md) · [Run 210056332721520](../evidence/finish-210056332721520.json) · Seed `145219154662022` · 49.74 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 23 coins. Bag contents — empty. The first close reports success without closing the bank. Confirm the modal remains open until a real retry succeeds. Observed finish at tick 43. One target credit for 9 banked. The recorded actions were injected at tick 25, retry at tick 36, closeModal at tick 36, interactLoc at tick 39, closeModal at tick 41. Reload verified 1 iron ore, 2 coal, 9 steel bars, 23 coins in the bank and an empty bag. Reopened at tick 19. Earlier failure in [Run 149262963248896](../evidence/finish-149262963248896.json). The revised check requires each extra open and close to follow a recorded late response and a verified booth interaction.

### steel-over-target · Fresh pass

[S01](../test-reports/S01.md) · [Run 210056332721520](../evidence/finish-210056332721520.json) · Seed `275865794114435` · 47.03 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 10 steel bars, 436 coins. Bag contents — empty. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 35. One target credit for 10 banked. Reload verified 1 iron ore, 2 coal, 10 steel bars, 436 coins in the bank and an empty bag. Reopened at tick 14.

### stop-after-close · Fresh pass

[R01](../test-reports/R01.md) · [Run 210056332721520](../evidence/finish-210056332721520.json) · Seed `7906368446860` · 38.9 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 861 coins. Bag contents — empty. Stop the controller after the bank closes but before the reply arrives. A second invocation must reconcile stock without crediting twice. Observed finish at tick 38. One target credit for 9 banked. The first invocation stopped at tick 27 before credit. Reload verified 1 iron ore, 2 coal, 9 steel bars, 861 coins in the bank and an empty bag. Reopened at tick 10.

### client-restart · Fresh pass

[R02](../test-reports/R02.md) · [Run 210056332721520](../evidence/finish-210056332721520.json) · Seed `108920457878514` · 71.85 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 515 coins. Bag contents — empty. Interrupt after the bank closes. Save, restart the client and require one confirmation from the resumed controller. Observed finish at tick 18. One target credit for 108 banked. The first invocation stopped at tick 46 before credit. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 515 coins in the bank and an empty bag. Reopened at tick 13.

### balls-over-target · Fresh pass

[S01](../test-reports/S01.md) · [Run 210056332721520](../evidence/finish-210056332721520.json) · Seed `13422265476927` · 34.18 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 112 cannonballs, 928 coins. Bag contents — empty. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 29. One target credit for 112 banked. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 112 cannonballs, 928 coins in the bank and an empty bag. Reopened at tick 11.

### clean · Fresh pass

[clean](../test-reports/clean.md) · [Run 210056332721520](../evidence/finish-210056332721520.json) · Seed `19102904537174` · 48.93 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 175 coins. Bag contents — empty. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 32. One target credit for 9 banked. Reload verified 1 iron ore, 2 coal, 9 steel bars, 175 coins in the bank and an empty bag. Reopened at tick 20.

### balls-at-target · Fresh pass

[S01](../test-reports/S01.md) · [Run 210056332721520](../evidence/finish-210056332721520.json) · Seed `43420220784185` · 43.1 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 186 coins. Bag contents — empty. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 22. One target credit for 108 banked. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 186 coins in the bank and an empty bag. Reopened at tick 13.

## [3449b2a7](https://github.com/notdiogenes/rs-sdk/commit/3449b2a79d5eaab4a72b0b9e78dfd392539546c2) · pass

[Run 5540317451813](../evidence/finish-5540317451813.json) recorded 11 passes, 0 expected blocks, 0 failures and 0 incomplete cases. The fresh gate credited 11 passes.

Scope digest `2f4e923c26c8ce28b3e718819f9ba688629d9da3b085653eee0fff7c26508574`.

Dependency changes since [Run 149262963248896](../evidence/finish-149262963248896.json) include `bench/death-engine.ts`, `bench/death-sdk.ts`, `bench/finish-faults.mjs`, `bench/finish.py`, `control/tasks/falador-steel-cannonballs.ts#clearInheritedUI`, `control/tasks/falador-steel-cannonballs.ts#doFaladorFurnaceAction`, `control/tasks/falador-steel-cannonballs.ts#faladorSteelCannonballs`, `control/tasks/falador-steel-cannonballs.ts#openBank`, `init/faults.py`, `init/finish.py`, `init/finish_pairs.py`, `init/navigation.py`, `init/pair_loss.py`, `init/stock_cases.py`, `init/transition.py`.

The bank target is checked before another batch can start. The fixtures below exercise the normal controller against seeded stock. Injected faults are synthetic.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/tasks/falador-steel-cannonballs.ts) · [Fixture definitions](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/bench/projects/falador-steel-cannonballs/finish.py) · [Close faults](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/bench/projects/falador-steel-cannonballs/finish-faults.mjs) · [Bank target rule](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/dashboard-supply-finish.ts)

### steel-over-target · Fresh pass

[S01](../test-reports/S01.md) · [Run 5540317451813](../evidence/finish-5540317451813.json) · Seed `200974866734522` · 44.05 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 10 steel bars, 523 coins. Bag contents — empty. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 35. One target credit for 10 banked. Reload verified 1 iron ore, 2 coal, 10 steel bars, 523 coins in the bank and an empty bag. Reopened at tick 16.

### steel-at-target · Fresh pass

[S01](../test-reports/S01.md) · [Run 5540317451813](../evidence/finish-5540317451813.json) · Seed `202996060974748` · 52.94 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 749 coins. Bag contents — empty. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 37. One target credit for 9 banked. Reload verified 1 iron ore, 2 coal, 9 steel bars, 749 coins in the bank and an empty bag. Reopened at tick 13.

### client-restart · Fresh pass

[R02](../test-reports/R02.md) · [Run 5540317451813](../evidence/finish-5540317451813.json) · Seed `24188953455087` · 69.19 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 88 coins. Bag contents — empty. Interrupt after the bank closes. Save, restart the client and require one confirmation from the resumed controller. Observed finish at tick 19. One target credit for 108 banked. The first invocation stopped at tick 37 before credit. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 88 coins in the bank and an empty bag. Reopened at tick 26.

### stale-around-close · Fresh pass

[R02](../test-reports/R02.md) · [Run 5540317451813](../evidence/finish-5540317451813.json) · Seed `262673054720010` · 57.19 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 11 coins. Bag contents — empty. Hold an open and a closed bank frame and inject a stale age. Require advancing ticks before dispatch and before the final credit. Observed finish at tick 61. One target credit for 108 banked. Frames were held and released at ticks 50, 52, 55, 57. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 11 coins in the bank and an empty bag. Reopened at tick 21. Earlier failure in [Run 149262963248896](../evidence/finish-149262963248896.json). The revised observer records retries only for the explicit dropped or rejected stimulus.

### stop-after-close · Fresh pass

[R01](../test-reports/R01.md) · [Run 5540317451813](../evidence/finish-5540317451813.json) · Seed `108194566625082` · 58.17 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 83 coins. Bag contents — empty. Stop the controller after the bank closes but before the reply arrives. A second invocation must reconcile stock without crediting twice. Observed finish at tick 39. One target credit for 9 banked. The first invocation stopped at tick 26 before credit. Reload verified 1 iron ore, 2 coal, 9 steel bars, 83 coins in the bank and an empty bag. Reopened at tick 18.

### balls-over-target · Fresh pass

[S01](../test-reports/S01.md) · [Run 5540317451813](../evidence/finish-5540317451813.json) · Seed `126197836086635` · 41.36 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 112 cannonballs, 636 coins. Bag contents — empty. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 32. One target credit for 112 banked. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 112 cannonballs, 636 coins in the bank and an empty bag. Reopened at tick 19.

### close-no-effect · Fresh pass

[A01](../test-reports/A01.md) · [Run 5540317451813](../evidence/finish-5540317451813.json) · Seed `103094317230478` · 59.03 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 479 coins. Bag contents — empty. The first close reports success without closing the bank. Confirm the modal remains open until a real retry succeeds. Observed finish at tick 57. One target credit for 9 banked. The recorded actions were injected at tick 38, retry at tick 50, closeModal at tick 50, interactLoc at tick 53, closeModal at tick 55. Reload verified 1 iron ore, 2 coal, 9 steel bars, 479 coins in the bank and an empty bag. Reopened at tick 17. Earlier failure in [Run 149262963248896](../evidence/finish-149262963248896.json). The revised check requires each extra open and close to follow a recorded late response and a verified booth interaction.

### close-rejected · Fresh pass

[A01](../test-reports/A01.md) · [Run 5540317451813](../evidence/finish-5540317451813.json) · Seed `198152783920146` · 51.28 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 147 coins. Bag contents — empty. The first close is rejected. Require a real retry before crediting the target. Observed finish at tick 42. One target credit for 108 banked. The recorded actions were injected at tick 23, retry at tick 35, closeModal at tick 35, interactLoc at tick 38, closeModal at tick 40. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 147 coins in the bank and an empty bag. Reopened at tick 14. Earlier failure in [Run 149262963248896](../evidence/finish-149262963248896.json). The revised check requires each extra open and close to follow a recorded late response and a verified booth interaction.

### clean · Fresh pass

[clean](../test-reports/clean.md) · [Run 5540317451813](../evidence/finish-5540317451813.json) · Seed `179079609552735` · 39.52 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 736 coins. Bag contents — empty. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 23. One target credit for 9 banked. Reload verified 1 iron ore, 2 coal, 9 steel bars, 736 coins in the bank and an empty bag. Reopened at tick 10.

### balls-at-target · Fresh pass

[S01](../test-reports/S01.md) · [Run 5540317451813](../evidence/finish-5540317451813.json) · Seed `219678496025897` · 36.03 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 898 coins. Bag contents — empty. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 30. One target credit for 108 banked. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 898 coins in the bank and an empty bag. Reopened at tick 15.

### death-twice-at-close · Fresh pass

[C01](../test-reports/C01.md) · [Run 5540317451813](../evidence/finish-5540317451813.json) · Seed `105599999527128` · 240.26 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 129 coins. Bag contents — empty. Trigger native death during two successive bank closures. Require two new lives, returns to the bank in one invocation and no dispatch while dead. Observed finish at tick 511. One target credit for 9 banked. Close attempts on lives 1, 2, 3. Death and respawn ticks were 35 → 41 and 280 → 286. Reload verified 1 iron ore, 2 coal, 9 steel bars, 129 coins in the bank and an empty bag. Reopened at tick 11.

## [e3b95144](https://github.com/notdiogenes/rs-sdk/commit/e3b95144002a088bfb90ad05059970122ac3e6da) · fail

[Run 149262963248896](../evidence/finish-149262963248896.json) recorded 8 passes, 0 expected blocks, 3 failures and 0 incomplete cases. The fresh gate credited 0 passes.

Scope digest `1dd47b6f0260c5e7e727ca4e4e70cc0daa00c800804820f5f9d413b9cb6f7a01`.

The bank target is checked before another batch can start. The fixtures below exercise the normal controller against seeded stock. Injected faults are synthetic.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/e3b95144002a088bfb90ad05059970122ac3e6da/control/tasks/falador-steel-cannonballs.ts) · [Fixture definitions](https://github.com/notdiogenes/rs-sdk/blob/e3b95144002a088bfb90ad05059970122ac3e6da/control/bench/projects/falador-steel-cannonballs/finish.py) · [Close faults](https://github.com/notdiogenes/rs-sdk/blob/e3b95144002a088bfb90ad05059970122ac3e6da/control/bench/projects/falador-steel-cannonballs/finish-faults.mjs) · [Bank target rule](https://github.com/notdiogenes/rs-sdk/blob/e3b95144002a088bfb90ad05059970122ac3e6da/control/dashboard-supply-finish.ts)

### close-no-effect · Failed attempt

[A01](../test-reports/A01.md) · [Run 149262963248896](../evidence/finish-149262963248896.json) · Seed `69734489641276` · 33.92 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 277 coins. Bag contents — empty. The first close reports success without closing the bank. Confirm the modal remains open until a real retry succeeds. Failed check — Expected a dropped close and a real retry. The retry closed the bank late. The controller reopened the booth and closed it again. The original assertion rejected that additional reconciliation. Recorded injected at tick 29, retry at tick 41, closeModal at tick 41, interactLoc at tick 43, closeModal at tick 45. No fresh credit.

### steel-at-target · Diagnostic pass

[S01](../test-reports/S01.md) · [Run 149262963248896](../evidence/finish-149262963248896.json) · Seed `90514727907930` · 49.85 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 931 coins. Bag contents — empty. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 27. One target credit for 9 banked. Reload verified 1 iron ore, 2 coal, 9 steel bars, 931 coins in the bank and an empty bag. Reopened at tick 18.

### death-twice-at-close · Diagnostic pass

[C01](../test-reports/C01.md) · [Run 149262963248896](../evidence/finish-149262963248896.json) · Seed `153172668360667` · 229.8 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 668 coins. Bag contents — empty. Trigger native death during two successive bank closures. Require two new lives, returns to the bank in one invocation and no dispatch while dead. Observed finish at tick 501. One target credit for 9 banked. Close attempts on lives 1, 2, 3. Death and respawn ticks were 34 → 40 and 270 → 276. Reload verified 1 iron ore, 2 coal, 9 steel bars, 668 coins in the bank and an empty bag. Reopened at tick 17.

### close-rejected · Failed attempt

[A01](../test-reports/A01.md) · [Run 149262963248896](../evidence/finish-149262963248896.json) · Seed `69008224381913` · 42.34 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 914 coins. Bag contents — empty. The first close is rejected. Require a real retry before crediting the target. Failed check — Expected a dropped close and a real retry. The retry closed the bank late. The controller reopened the booth and closed it again. The original assertion rejected that additional reconciliation. Recorded injected at tick 50, retry at tick 62, closeModal at tick 62, interactLoc at tick 64, closeModal at tick 66. No fresh credit.

### clean · Diagnostic pass

[clean](../test-reports/clean.md) · [Run 149262963248896](../evidence/finish-149262963248896.json) · Seed `279953021850416` · 35.34 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 417 coins. Bag contents — empty. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 23. One target credit for 9 banked. Reload verified 1 iron ore, 2 coal, 9 steel bars, 417 coins in the bank and an empty bag. Reopened at tick 17.

### stop-after-close · Diagnostic pass

[R01](../test-reports/R01.md) · [Run 149262963248896](../evidence/finish-149262963248896.json) · Seed `105298820116613` · 54.2 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 614 coins. Bag contents — empty. Stop the controller after the bank closes but before the reply arrives. A second invocation must reconcile stock without crediting twice. Observed finish at tick 34. One target credit for 9 banked. The first invocation stopped at tick 21 before credit. Reload verified 1 iron ore, 2 coal, 9 steel bars, 614 coins in the bank and an empty bag. Reopened at tick 20.

### balls-over-target · Diagnostic pass

[S01](../test-reports/S01.md) · [Run 149262963248896](../evidence/finish-149262963248896.json) · Seed `267066931944202` · 32.87 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 112 cannonballs, 203 coins. Bag contents — empty. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 29. One target credit for 112 banked. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 112 cannonballs, 203 coins in the bank and an empty bag. Reopened at tick 9.

### steel-over-target · Diagnostic pass

[S01](../test-reports/S01.md) · [Run 149262963248896](../evidence/finish-149262963248896.json) · Seed `157014462234593` · 55.54 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 10 steel bars, 594 coins. Bag contents — empty. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 36. One target credit for 10 banked. Reload verified 1 iron ore, 2 coal, 10 steel bars, 594 coins in the bank and an empty bag. Reopened at tick 16.

### stale-around-close · Failed attempt

[R02](../test-reports/R02.md) · [Run 149262963248896](../evidence/finish-149262963248896.json) · Seed `112509905881956` · 25.99 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 957 coins. Bag contents — empty. Hold an open and a closed bank frame and inject a stale age. Require advancing ticks before dispatch and before the final credit. Failed check — Both frozen observations must release on fresh ticks before finish. The observer labelled the second normal close as a retry, adding an unexpected record to the stale trace. Recorded held-before at tick 27, released-before at tick 29, closeModal at tick 29, held-after at tick 31, released-after at tick 33, interactLoc at tick 33, retry at tick 35, closeModal at tick 35. No fresh credit.

### balls-at-target · Diagnostic pass

[S01](../test-reports/S01.md) · [Run 149262963248896](../evidence/finish-149262963248896.json) · Seed `113345727718295` · 41.92 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 296 coins. Bag contents — empty. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 28. One target credit for 108 banked. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 296 coins in the bank and an empty bag. Reopened at tick 15.

### client-restart · Diagnostic pass

[R02](../test-reports/R02.md) · [Run 149262963248896](../evidence/finish-149262963248896.json) · Seed `95134911367347` · 65.0 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 348 coins. Bag contents — empty. Interrupt after the bank closes. Save, restart the client and require one confirmation from the resumed controller. Observed finish at tick 15. One target credit for 108 banked. The first invocation stopped at tick 46 before credit. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 348 coins in the bank and an empty bag. Reopened at tick 20.

## [e29a0a43](https://github.com/notdiogenes/rs-sdk/commit/e29a0a43fd7a3514ede78a74fab3109cf1327c10) · replay

[Replay 112509905881956 on e29a0a43](../evidence/finish-149262963248896-replay-112509905881956-e29a0a43.json) recorded 1 passes, 0 expected blocks, 0 failures and 0 incomplete cases. The fresh gate credited 0 passes.

Scope digest `bd4ae33ef1039973d5c1e5ef11796343f523f461fa938bf98529dea3cf8de99a`.

The fixture definition and individual seed match [Run 149262963248896](../evidence/finish-149262963248896.json). This diagnostic replay contributes zero fresh passes.

This candidate includes the [bank-close fix](https://github.com/notdiogenes/rs-sdk/commit/e29a0a43fd7a3514ede78a74fab3109cf1327c10). Both the initial dispatch and its retry must observe a closed bank and a closed interface. [Regression tests](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/sdk/test/bank-close.test.ts) exercise those checks.

The scope digest, dependency hashes and runtime environment all match [Run 266101103130891](../evidence/finish-266101103130891.json).

The bank target is checked before another batch can start. The fixtures below exercise the normal controller against seeded stock. Injected faults are synthetic.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/tasks/falador-steel-cannonballs.ts) · [Fixture definitions](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/bench/projects/falador-steel-cannonballs/finish.py) · [Close faults](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/bench/projects/falador-steel-cannonballs/finish-faults.mjs) · [Bank target rule](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/dashboard-supply-finish.ts)

### stale-around-close · Diagnostic replay

[R02](../test-reports/R02.md) · [Replay 112509905881956 on e29a0a43](../evidence/finish-149262963248896-replay-112509905881956-e29a0a43.json) · Seed `112509905881956` · 60.11 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 957 coins. Bag contents — empty. Hold an open and a closed bank frame and inject a stale age. Require advancing ticks before dispatch and before the final credit. Observed finish at tick 52. One target credit for 108 banked. Frames were held and released at ticks 41, 43, 45, 47. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 957 coins in the bank and an empty bag. Reopened at tick 18. Earlier failure in [Run 149262963248896](../evidence/finish-149262963248896.json). The revised observer records retries only for the explicit dropped or rejected stimulus.

## [e29a0a43](https://github.com/notdiogenes/rs-sdk/commit/e29a0a43fd7a3514ede78a74fab3109cf1327c10) · replay

[Replay 69008224381913 on e29a0a43](../evidence/finish-149262963248896-replay-69008224381913-e29a0a43.json) recorded 1 passes, 0 expected blocks, 0 failures and 0 incomplete cases. The fresh gate credited 0 passes.

Scope digest `bd4ae33ef1039973d5c1e5ef11796343f523f461fa938bf98529dea3cf8de99a`.

The fixture definition and individual seed match [Run 149262963248896](../evidence/finish-149262963248896.json). This diagnostic replay contributes zero fresh passes.

This candidate includes the [bank-close fix](https://github.com/notdiogenes/rs-sdk/commit/e29a0a43fd7a3514ede78a74fab3109cf1327c10). Both the initial dispatch and its retry must observe a closed bank and a closed interface. [Regression tests](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/sdk/test/bank-close.test.ts) exercise those checks.

The scope digest, dependency hashes and runtime environment all match [Run 266101103130891](../evidence/finish-266101103130891.json).

The bank target is checked before another batch can start. The fixtures below exercise the normal controller against seeded stock. Injected faults are synthetic.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/tasks/falador-steel-cannonballs.ts) · [Fixture definitions](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/bench/projects/falador-steel-cannonballs/finish.py) · [Close faults](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/bench/projects/falador-steel-cannonballs/finish-faults.mjs) · [Bank target rule](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/dashboard-supply-finish.ts)

### close-rejected · Diagnostic replay

[A01](../test-reports/A01.md) · [Replay 69008224381913 on e29a0a43](../evidence/finish-149262963248896-replay-69008224381913-e29a0a43.json) · Seed `69008224381913` · 53.13 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 914 coins. Bag contents — empty. The first close is rejected. Require a real retry before crediting the target. Observed finish at tick 41. One target credit for 108 banked. The recorded actions were injected at tick 25, retry at tick 38, closeModal at tick 38. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 914 coins in the bank and an empty bag. Reopened at tick 19. Earlier failure in [Run 149262963248896](../evidence/finish-149262963248896.json). The revised check requires each extra open and close to follow a recorded late response and a verified booth interaction.

## [e29a0a43](https://github.com/notdiogenes/rs-sdk/commit/e29a0a43fd7a3514ede78a74fab3109cf1327c10) · replay

[Replay 69734489641276 on e29a0a43](../evidence/finish-149262963248896-replay-69734489641276-e29a0a43.json) recorded 1 passes, 0 expected blocks, 0 failures and 0 incomplete cases. The fresh gate credited 0 passes.

Scope digest `bd4ae33ef1039973d5c1e5ef11796343f523f461fa938bf98529dea3cf8de99a`.

The fixture definition and individual seed match [Run 149262963248896](../evidence/finish-149262963248896.json). This diagnostic replay contributes zero fresh passes.

This candidate includes the [bank-close fix](https://github.com/notdiogenes/rs-sdk/commit/e29a0a43fd7a3514ede78a74fab3109cf1327c10). Both the initial dispatch and its retry must observe a closed bank and a closed interface. [Regression tests](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/sdk/test/bank-close.test.ts) exercise those checks.

The scope digest, dependency hashes and runtime environment all match [Run 266101103130891](../evidence/finish-266101103130891.json).

The bank target is checked before another batch can start. The fixtures below exercise the normal controller against seeded stock. Injected faults are synthetic.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/tasks/falador-steel-cannonballs.ts) · [Fixture definitions](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/bench/projects/falador-steel-cannonballs/finish.py) · [Close faults](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/bench/projects/falador-steel-cannonballs/finish-faults.mjs) · [Bank target rule](https://github.com/notdiogenes/rs-sdk/blob/e29a0a43fd7a3514ede78a74fab3109cf1327c10/control/dashboard-supply-finish.ts)

### close-no-effect · Diagnostic replay

[A01](../test-reports/A01.md) · [Replay 69734489641276 on e29a0a43](../evidence/finish-149262963248896-replay-69734489641276-e29a0a43.json) · Seed `69734489641276` · 76.84 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 277 coins. Bag contents — empty. The first close reports success without closing the bank. Confirm the modal remains open until a real retry succeeds. Observed finish at tick 48. One target credit for 9 banked. The recorded actions were injected at tick 34, retry at tick 46, closeModal at tick 46. Reload verified 1 iron ore, 2 coal, 9 steel bars, 277 coins in the bank and an empty bag. Reopened at tick 14. Earlier failure in [Run 149262963248896](../evidence/finish-149262963248896.json). The revised check requires each extra open and close to follow a recorded late response and a verified booth interaction.

## [0c1c644f](https://github.com/notdiogenes/rs-sdk/commit/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb) · replay

[Replay 112509905881956 on 0c1c644f](../evidence/finish-149262963248896-replay-112509905881956-0c1c644f.json) recorded 1 passes, 0 expected blocks, 0 failures and 0 incomplete cases. The fresh gate credited 0 passes.

Scope digest `5fa26fd7a0b15d1ef7e830064bc98c975dad0459dfc66423639cd1fbac94a708`.

The fixture definition and individual seed match [Run 149262963248896](../evidence/finish-149262963248896.json). This diagnostic replay contributes zero fresh passes.

The scope digest, dependency hashes and runtime environment all match [Run 210056332721520](../evidence/finish-210056332721520.json).

The bank target is checked before another batch can start. The fixtures below exercise the normal controller against seeded stock. Injected faults are synthetic.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/tasks/falador-steel-cannonballs.ts) · [Fixture definitions](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/finish.py) · [Close faults](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/finish-faults.mjs) · [Bank target rule](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/dashboard-supply-finish.ts)

### stale-around-close · Diagnostic replay

[R02](../test-reports/R02.md) · [Replay 112509905881956 on 0c1c644f](../evidence/finish-149262963248896-replay-112509905881956-0c1c644f.json) · Seed `112509905881956` · 53.77 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 957 coins. Bag contents — empty. Hold an open and a closed bank frame and inject a stale age. Require advancing ticks before dispatch and before the final credit. Observed finish at tick 50. One target credit for 108 banked. Frames were held and released at ticks 39, 41, 43, 45. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 957 coins in the bank and an empty bag. Reopened at tick 17. Earlier failure in [Run 149262963248896](../evidence/finish-149262963248896.json). The revised observer records retries only for the explicit dropped or rejected stimulus.

## [0c1c644f](https://github.com/notdiogenes/rs-sdk/commit/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb) · replay

[Replay 69008224381913 on 0c1c644f](../evidence/finish-149262963248896-replay-69008224381913-0c1c644f.json) recorded 1 passes, 0 expected blocks, 0 failures and 0 incomplete cases. The fresh gate credited 0 passes.

Scope digest `5fa26fd7a0b15d1ef7e830064bc98c975dad0459dfc66423639cd1fbac94a708`.

The fixture definition and individual seed match [Run 149262963248896](../evidence/finish-149262963248896.json). This diagnostic replay contributes zero fresh passes.

The scope digest, dependency hashes and runtime environment all match [Run 210056332721520](../evidence/finish-210056332721520.json).

The bank target is checked before another batch can start. The fixtures below exercise the normal controller against seeded stock. Injected faults are synthetic.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/tasks/falador-steel-cannonballs.ts) · [Fixture definitions](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/finish.py) · [Close faults](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/finish-faults.mjs) · [Bank target rule](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/dashboard-supply-finish.ts)

### close-rejected · Diagnostic replay

[A01](../test-reports/A01.md) · [Replay 69008224381913 on 0c1c644f](../evidence/finish-149262963248896-replay-69008224381913-0c1c644f.json) · Seed `69008224381913` · 47.41 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 914 coins. Bag contents — empty. The first close is rejected. Require a real retry before crediting the target. Observed finish at tick 50. One target credit for 108 banked. The recorded actions were injected at tick 32, retry at tick 44, closeModal at tick 44, interactLoc at tick 46, closeModal at tick 48. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 914 coins in the bank and an empty bag. Reopened at tick 14. Earlier failure in [Run 149262963248896](../evidence/finish-149262963248896.json). The revised check requires each extra open and close to follow a recorded late response and a verified booth interaction.

## [0c1c644f](https://github.com/notdiogenes/rs-sdk/commit/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb) · replay

[Replay 69734489641276 on 0c1c644f](../evidence/finish-149262963248896-replay-69734489641276-0c1c644f.json) recorded 1 passes, 0 expected blocks, 0 failures and 0 incomplete cases. The fresh gate credited 0 passes.

Scope digest `5fa26fd7a0b15d1ef7e830064bc98c975dad0459dfc66423639cd1fbac94a708`.

The fixture definition and individual seed match [Run 149262963248896](../evidence/finish-149262963248896.json). This diagnostic replay contributes zero fresh passes.

The scope digest, dependency hashes and runtime environment all match [Run 210056332721520](../evidence/finish-210056332721520.json).

The bank target is checked before another batch can start. The fixtures below exercise the normal controller against seeded stock. Injected faults are synthetic.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/tasks/falador-steel-cannonballs.ts) · [Fixture definitions](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/finish.py) · [Close faults](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/bench/projects/falador-steel-cannonballs/finish-faults.mjs) · [Bank target rule](https://github.com/notdiogenes/rs-sdk/blob/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb/control/dashboard-supply-finish.ts)

### close-no-effect · Diagnostic replay

[A01](../test-reports/A01.md) · [Replay 69734489641276 on 0c1c644f](../evidence/finish-149262963248896-replay-69734489641276-0c1c644f.json) · Seed `69734489641276` · 49.72 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 277 coins. Bag contents — empty. The first close reports success without closing the bank. Confirm the modal remains open until a real retry succeeds. Observed finish at tick 44. One target credit for 9 banked. The recorded actions were injected at tick 26, retry at tick 38, closeModal at tick 38, interactLoc at tick 40, closeModal at tick 42. Reload verified 1 iron ore, 2 coal, 9 steel bars, 277 coins in the bank and an empty bag. Reopened at tick 13. Earlier failure in [Run 149262963248896](../evidence/finish-149262963248896.json). The revised check requires each extra open and close to follow a recorded late response and a verified booth interaction.

## [3449b2a7](https://github.com/notdiogenes/rs-sdk/commit/3449b2a79d5eaab4a72b0b9e78dfd392539546c2) · replay

[Replay 112509905881956](../evidence/finish-149262963248896-replay-112509905881956.json) recorded 1 passes, 0 expected blocks, 0 failures and 0 incomplete cases. The fresh gate credited 0 passes.

Scope digest `2f4e923c26c8ce28b3e718819f9ba688629d9da3b085653eee0fff7c26508574`.

The fixture definition and individual seed match [Run 149262963248896](../evidence/finish-149262963248896.json). This diagnostic replay contributes zero fresh passes.

The scope digest, dependency hashes and runtime environment all match [Run 5540317451813](../evidence/finish-5540317451813.json).

The bank target is checked before another batch can start. The fixtures below exercise the normal controller against seeded stock. Injected faults are synthetic.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/tasks/falador-steel-cannonballs.ts) · [Fixture definitions](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/bench/projects/falador-steel-cannonballs/finish.py) · [Close faults](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/bench/projects/falador-steel-cannonballs/finish-faults.mjs) · [Bank target rule](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/dashboard-supply-finish.ts)

### stale-around-close · Diagnostic replay

[R02](../test-reports/R02.md) · [Replay 112509905881956](../evidence/finish-149262963248896-replay-112509905881956.json) · Seed `112509905881956` · 32.45 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 957 coins. Bag contents — empty. Hold an open and a closed bank frame and inject a stale age. Require advancing ticks before dispatch and before the final credit. Observed finish at tick 28. One target credit for 108 banked. Frames were held and released at ticks 18, 20, 22, 24. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 957 coins in the bank and an empty bag. Reopened at tick 11. Earlier failure in [Run 149262963248896](../evidence/finish-149262963248896.json). The revised observer records retries only for the explicit dropped or rejected stimulus.

## [3449b2a7](https://github.com/notdiogenes/rs-sdk/commit/3449b2a79d5eaab4a72b0b9e78dfd392539546c2) · replay

[Replay 69008224381913](../evidence/finish-149262963248896-replay-69008224381913.json) recorded 1 passes, 0 expected blocks, 0 failures and 0 incomplete cases. The fresh gate credited 0 passes.

Scope digest `2f4e923c26c8ce28b3e718819f9ba688629d9da3b085653eee0fff7c26508574`.

The fixture definition and individual seed match [Run 149262963248896](../evidence/finish-149262963248896.json). This diagnostic replay contributes zero fresh passes.

The scope digest, dependency hashes and runtime environment all match [Run 5540317451813](../evidence/finish-5540317451813.json).

The bank target is checked before another batch can start. The fixtures below exercise the normal controller against seeded stock. Injected faults are synthetic.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/tasks/falador-steel-cannonballs.ts) · [Fixture definitions](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/bench/projects/falador-steel-cannonballs/finish.py) · [Close faults](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/bench/projects/falador-steel-cannonballs/finish-faults.mjs) · [Bank target rule](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/dashboard-supply-finish.ts)

### close-rejected · Diagnostic replay

[A01](../test-reports/A01.md) · [Replay 69008224381913](../evidence/finish-149262963248896-replay-69008224381913.json) · Seed `69008224381913` · 52.89 s

The bank fixture used cannonballs target 108. Bank contents — 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 914 coins. Bag contents — empty. The first close is rejected. Require a real retry before crediting the target. Observed finish at tick 60. One target credit for 108 banked. The recorded actions were injected at tick 42, retry at tick 54, closeModal at tick 54, interactLoc at tick 56, closeModal at tick 58. Reload verified 1 iron ore, 2 coal, 1 steel bar, 1 ammo mould, 108 cannonballs, 914 coins in the bank and an empty bag. Reopened at tick 10. Earlier failure in [Run 149262963248896](../evidence/finish-149262963248896.json). The revised check requires each extra open and close to follow a recorded late response and a verified booth interaction.

## [3449b2a7](https://github.com/notdiogenes/rs-sdk/commit/3449b2a79d5eaab4a72b0b9e78dfd392539546c2) · replay

[Replay 69734489641276](../evidence/finish-149262963248896-replay-69734489641276.json) recorded 1 passes, 0 expected blocks, 0 failures and 0 incomplete cases. The fresh gate credited 0 passes.

Scope digest `2f4e923c26c8ce28b3e718819f9ba688629d9da3b085653eee0fff7c26508574`.

The fixture definition and individual seed match [Run 149262963248896](../evidence/finish-149262963248896.json). This diagnostic replay contributes zero fresh passes.

The scope digest, dependency hashes and runtime environment all match [Run 5540317451813](../evidence/finish-5540317451813.json).

The bank target is checked before another batch can start. The fixtures below exercise the normal controller against seeded stock. Injected faults are synthetic.

[Controller](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/tasks/falador-steel-cannonballs.ts) · [Fixture definitions](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/bench/projects/falador-steel-cannonballs/finish.py) · [Close faults](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/bench/projects/falador-steel-cannonballs/finish-faults.mjs) · [Bank target rule](https://github.com/notdiogenes/rs-sdk/blob/3449b2a79d5eaab4a72b0b9e78dfd392539546c2/control/dashboard-supply-finish.ts)

### close-no-effect · Diagnostic replay

[A01](../test-reports/A01.md) · [Replay 69734489641276](../evidence/finish-149262963248896-replay-69734489641276.json) · Seed `69734489641276` · 48.19 s

The bank fixture used steel target 9. Bank contents — 1 iron ore, 2 coal, 9 steel bars, 277 coins. Bag contents — empty. The first close reports success without closing the bank. Confirm the modal remains open until a real retry succeeds. Observed finish at tick 37. One target credit for 9 banked. The recorded actions were injected at tick 19, retry at tick 31, closeModal at tick 31, interactLoc at tick 33, closeModal at tick 35. Reload verified 1 iron ore, 2 coal, 9 steel bars, 277 coins in the bank and an empty bag. Reopened at tick 16. Earlier failure in [Run 149262963248896](../evidence/finish-149262963248896.json). The revised check requires each extra open and close to follow a recorded late response and a verified booth interaction.

## Applicability

| Scenario | Applicability |
| --- | --- |
| A01 | Required |
| C01 | Required |
| D01 | Closing an open bank has no dialogue choices. |
| H01 | The finish entry already has the bank open. Inherited menus and clutter belong to load. |
| H02 | No previous task replaces the current one inside finish. Late task work belongs at launch. |
| I01 | The terminal step has no slot requirement. Bag clearing and output transfers precede finish. |
| I02 | The banked target is already satisfied. No item or equipment is needed, including after death. |
| N01 | Open Falador East Bank is required on entry. No traversal to the bank inside finish. |
| N02 | The normal terminal action closes the bank in place. No movement leg is issued. |
| Q01 | Bank-stock confirmation neither advances a journal nor grants a quest reward. |
| R01 | Required |
| R02 | Required |
| S01 | Required |
| T01 | The bank is already open and stock is personal. No NPC, object or spawn is acquired. |
| V01 | No runtime asset is loaded specifically for closing an open bank. Test worker assets at launch. |
