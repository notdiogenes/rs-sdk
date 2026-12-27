# Death Plateau reward at Denulth

Scouting complete and equipment room unlocked. The test carries one map (3104) and one combination (3102) at (2896,3528,0). The observed reward must persist on the surface after a closed-interface reload. [Adapter](../adapter.py) · [Controller](../../../../tasks/quests/death-plateau.ts)

## Clean turn-in

The two documents left the pack. One set of steel claws (3097) arrived and Attack experience rose by 75000 in the client snapshot. The controller finished on [2895, 3528, 0]. Targeted 400 ms replay with zero fresh passes, fixture `clean`, seed `58462488193316`, 47555 ms including setup and reload. Initial, final and reload ticks were 4 → 60 → 4. Quest points were 0 → 1 → 1. The reload retained the handoff and closed interfaces. [Receipt](../evidence/report/216/001-clean.json) · [Inputs](../evidence/report/216/summary.json) · [Candidate](../evidence/report/216/revision.json)

The [case report](../test-reports/clean.md) records the observed handoff. Additional cases and pair qualification remain pending. [Suite](../suite.json)

## Banked map

The [bank-only map probe](../evidence/report/216-bank-map/001-bank-map.json) started at Denulth with one combination and no map. After the missing-document conversation the controller withdrew one map from storage and returned to Denulth. The bank was empty at reload, the pack contained one set of claws, and the journal showed complete. [I02 report](../test-reports/I02.md) · [Diagnostic inputs](../evidence/report/216-bank-map/summary.json)

## Additional targeted simulations

The [banked combination](../test-reports/I02.md#other-stored-items) was recovered before reporting. A [delayed response](../test-reports/D01.md) and an [interruption at the reward grant](../test-reports/R01.md) each retained one reward through reload. [Equipment to report](equipment--report.md) exercises the preceding puzzle in the same invocation.

## Full backpack and completed rerun

The [full report case](../test-reports/I01.md#report) consumed both documents from a 28-slot backpack. The [same account](../test-reports/Q01.md#same-player-rerun-after-a-full-backpack-exchange) received one reward, then reloaded twice around another invocation. This seeded diagnostic verifies the observed exchange. The [primary fixture](../suite.json) awaits fresh qualification.

## Partial document delivery

The two empty-bank diagnostics resumed after an earlier delivery. Only the missing [map](../test-reports/I02.md#missing-map) or [combination](../test-reports/I02.md#missing-combination) was recovered. Both quests finished once and reloaded successfully. The [case notes](../test-reports/I02.md#partial-documents-after-the-other-hand-in) distinguish those submission-only seeds from the corrected prior wager and record a redundant hut crossing.
