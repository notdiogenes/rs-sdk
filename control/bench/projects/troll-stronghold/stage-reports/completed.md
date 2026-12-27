# Troll Stronghold completed journal

## Fresh lockstep guard

The [unfiltered campaign](../evidence/completed/256477010463722/summary.json) passed 2/2 on [7b2c4141](../evidence/completed/256477010463722/revision.json) with seed 256477010463722 and gate `lockstep-pass`. [Dependency digest](../evidence/completed/256477010463722/dependencies.json) `2ae0b703d0e3703360e10b311960774dda66e8771bb5ad472ec0a991fc5dcf43`. [Plan](../evidence/completed/256477010463722/plan.json) · [Coverage](../evidence/completed/256477010463722/coverage.json) · [Start and finish times](../evidence/completed/256477010463722/timing.json)

Both [clean](../test-reports/clean.md#fresh-lockstep-completed-login-on-7b2c4141) and [Q01](../test-reports/Q01.md#fresh-lockstep-completed-login-on-7b2c4141) verify a new login after settlement. The [guard](../../../dt_terminal.py) requires exactly one completed-journal exit, zero gameplay dispatches and unchanged possessions and experience after reload. This entry has no pending interaction or race to time. No additional 400 ms replay is needed for the settled login. Active stages, turn-in and pairs require separate evidence. [Quest gates](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)

## Earlier evidence


A fresh client at the Falador bank must read the settled journal once, exit without gameplay actions and reload with inventory, equipment, bank, experience, tile, journal and points unchanged. [Controller](../../../../tasks/quests/toolkit-quest.ts) · [Guard checks](../../../dt_terminal.py)

The [fresh 400 ms campaign](../evidence/completed/275435727787403/summary.json) passed 2/2. The [detached candidate](../evidence/completed/275435727787403/revision.json) was `838c21c4d5e4d81bcd6b6f3c810000c2b5a228ae` and the completed scope digest was `55eebfdf721d3e327ff021698b0950b7ee6490998615220fe9bbdda82a74b302`. The [coverage matrix](../evidence/completed/275435727787403/coverage.json) applies only to this completed-account entry.

## Clean control

Start at (3012,3355,0) with only the reward in the pack. The controller recorded one completed exit, zero gameplay actions and 2 total quest points through reload. [Clean receipt](../evidence/completed/275435727787403/001-clean.json) · [Case report](../test-reports/clean.md)

## Full backpack

Keep the reward and 500 coins with 26 sharks and equipped gear. All 28 slots are occupied. A late resupply or second reward would change the saved stock or trigger an action. The run preserved the original stock and logged zero actions. [Full-pack receipt](../evidence/completed/275435727787403/002-full-pack.json) · [Q01 report](../test-reports/Q01.md)

These are separate post-completion launches on settled fixtures. The turn-in, interruption, unstarted account and stage transitions have independent evidence requirements. [Suite](../suite.json) · [Turn-in report](dunstan.md)
