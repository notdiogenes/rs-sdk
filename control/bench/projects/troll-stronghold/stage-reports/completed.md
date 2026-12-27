# Troll Stronghold completed journal

A fresh client at the Falador bank must read the settled journal once, exit without gameplay actions and reload with inventory, equipment, bank, experience, tile, journal and points unchanged. [Controller](../../../../tasks/quests/toolkit-quest.ts) · [Guard checks](../../../dt_terminal.py)

The [fresh 400 ms campaign](../evidence/completed/275435727787403/summary.json) passed 2/2. The [detached candidate](../evidence/completed/275435727787403/revision.json) was `838c21c4d5e4d81bcd6b6f3c810000c2b5a228ae` and the completed scope digest was `55eebfdf721d3e327ff021698b0950b7ee6490998615220fe9bbdda82a74b302`. The [coverage matrix](../evidence/completed/275435727787403/coverage.json) applies only to this completed-account entry.

## Clean control

Start at (3012,3355,0) with only the reward in the pack. The controller recorded one completed exit, zero gameplay actions and 2 total quest points through reload. [Clean receipt](../evidence/completed/275435727787403/001-clean.json) · [Case report](../test-reports/clean.md)

## Full backpack

Keep the reward and 500 coins with 26 sharks and equipped gear. All 28 slots are occupied. A late resupply or second reward would change the saved stock or trigger an action. The run preserved the original stock and logged zero actions. [Full-pack receipt](../evidence/completed/275435727787403/002-full-pack.json) · [Q01 report](../test-reports/Q01.md)

These are separate post-completion launches on settled fixtures. The turn-in, interruption, unstarted account and stage transitions have independent evidence requirements. [Suite](../suite.json) · [Turn-in report](dunstan.md)
