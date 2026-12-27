# Death Plateau completed journal

A fresh client at the Falador bank must read the settled journal once, exit without gameplay actions and reload with inventory, equipment, bank, experience, tile, journal and points unchanged. [Controller](../../../../tasks/quests/toolkit-quest.ts) · [Guard checks](../../../dt_terminal.py)

The [current 400 ms campaign](../evidence/completed/248408580070003/summary.json) passed 2/2 on [1bbd78f9](../evidence/completed/248408580070003/revision.json), scope `6972e7e7785cf49d2f7b896dd17d3d76bb6bd8b75af476971362d44cce01d214`. The [controller](../../../../tasks/quests/death-plateau.ts) and [adapter](../adapter.py) changed for the [lost certificate and boots case](path--report.md), so the prior guard was rerun. The completed login is a separate invocation with no dependent pair. [Clean result](../evidence/completed/248408580070003/002-clean.json) · [Full backpack](../evidence/completed/248408580070003/001-full-pack.json)

## Earlier campaign

The [earlier 400 ms campaign](../evidence/completed/53265918895289/summary.json) passed 2/2. The [detached candidate](../evidence/completed/53265918895289/revision.json) was `838c21c4d5e4d81bcd6b6f3c810000c2b5a228ae` and the completed scope digest was `bb3c03b47fdb9a6cf69c96604f08b43ede27178f3d6a876ff871a0831702fc8a`. The [coverage matrix](../evidence/completed/53265918895289/coverage.json) applies only to this completed-account entry.

## Clean control

Start at (3012,3355,0) with only the reward in the pack. The controller recorded one completed exit, zero gameplay actions and 1 total quest points through reload. [Clean receipt](../evidence/completed/53265918895289/001-clean.json) · [Case report](../test-reports/clean.md)

## Full backpack

Keep the reward and 500 coins with 26 sharks and equipped gear. All 28 slots are occupied. A late resupply or second reward would change the saved stock or trigger an action. The run preserved the original stock and logged zero actions. [Full-pack receipt](../evidence/completed/53265918895289/002-full-pack.json) · [Q01 report](../test-reports/Q01.md)

These are separate post-completion launches on settled fixtures. The turn-in, interruption, unstarted account and stage transitions have independent evidence requirements. [Suite](../suite.json) · [Turn-in report](report.md)
