# Troll Stronghold reward at Dunstan

Death Plateau complete and scouted, Godric free and the reward outstanding at (2919,3576,0). The observed reward must persist on the surface after a closed-interface reload. [Adapter](../adapter.py) · [Controller](../../../../tasks/quests/troll-stronghold.ts)

## Clean turn-in

The pack gained one law talisman (1458). The controller read the Godric checkpoint before talking to Dunstan and skipped the combat supply phase. The controller finished on [2919, 3575, 0]. Targeted 400 ms replay with zero fresh passes, fixture `clean`, seed `58462488193316`, 34033 ms including setup and reload. Initial, final and reload ticks were 4 → 49 → 3. Quest points were 1 → 2 → 2. The reload retained the handoff and closed interfaces. [Receipt](../evidence/dunstan/216/001-clean.json) · [Inputs](../evidence/dunstan/216/summary.json) · [Candidate](../evidence/dunstan/216/revision.json)

The [case report](../test-reports/clean.md) records the observed handoff. Other scenarios and the preceding pair are pending. [Suite](../suite.json)

## Two interrupted dialogues

The empty-bank [native loss replay](../test-reports/C01.md) removed all carried and equipped items during Dunstan’s dialogue. After two respawns the same quest invocation returned for one reward. The [receipt](../evidence/dunstan/216-twice/001-twice.json) shows three separate rescue checks and one script exit. This replay is scoped to the final conversation after the prison rescue.
