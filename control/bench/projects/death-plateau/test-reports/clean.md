# Death Plateau controls

## Completed preflight

Start a separate account carrying the original reward, with a closed journal and no interfaces. Require one completed marker and zero gameplay actions. [Adapter](../adapter.py) · [Guard checks](../../../dt_terminal.py)

Fresh 400 ms pass, fixture `clean`, seed `115087991273171`, 24125 ms including setup and reload. Initial, final and reload ticks were 3 → 16 → 3. Quest points were 1 → 1 → 1. The reload retained the handoff and closed interfaces. [Receipt](../evidence/completed/53265918895289/001-clean.json) · [Inputs](../evidence/completed/53265918895289/summary.json) · [Candidate](../evidence/completed/53265918895289/revision.json)

## Denulth turn-in

Scouting complete and equipment room unlocked. The test carries one map (3104) and one combination (3102) at (2896,3528,0). The two documents left the pack. One set of steel claws (3097) arrived and Attack experience rose by 75000 in the client snapshot. [Adapter](../adapter.py)

Targeted 400 ms replay with zero fresh passes, fixture `clean`, seed `58462488193316`, 47555 ms including setup and reload. Initial, final and reload ticks were 4 → 60 → 4. Quest points were 0 → 1 → 1. The reload retained the handoff and closed interfaces. [Receipt](../evidence/report/216/001-clean.json) · [Inputs](../evidence/report/216/summary.json) · [Candidate](../evidence/report/216/revision.json)

## Requalification after the exchange repair

Fresh 400 ms pass, fixture seed `128386555597599`, 31618 ms including setup and reload. The unchanged completed-journal check observed ticks 3 → 16 → 4, one quest point, no gameplay dispatch and an unchanged reward, bank and experience. [Receipt](../evidence/completed/248408580070003/002-clean.json) · [Current inputs](../evidence/completed/248408580070003/summary.json)

## Checkpoint controls

These targeted lockstep fixtures used campaign seed 228, case `clean`, fixture seed 212652075522765. [The observer](../boundary.mjs) exits at the first audit event after the requested stage. The [checker](../stages.py) verifies the carried documents, journal and reloaded position. The final report runs to normal completion. The order of inventory and journal changes is the effect under test. The separate [stone retry](A01.md) addresses timeout behavior.

| Cohort and inputs | Handoff ticks | Result and reload |
| --- | --- | --- |
| [Path](../evidence/path/228-clean/summary.json) | Scout 24 | [24717 ms](../evidence/path/228-clean/001-clean.json), two documents, no point, reload tick 7 |
| [Equipment](../evidence/equipment/228-clean/summary.json) | Door 136 | [31663 ms](../evidence/equipment/228-clean/001-clean.json), two documents, no point, reload tick 7 |
| [Path to equipment](../evidence/path--equipment/228-clean/summary.json) | Scout 24, door 305 | [58224 ms](../evidence/path--equipment/228-clean/001-clean.json), two documents, no point, reload tick 9 |
| [Equipment to report](../evidence/equipment--report/228-clean/summary.json) | Door 137, reward 197 | [36863 ms](../evidence/equipment--report/228-clean/001-clean.json), steel claws and one point, reload tick 6 |

## Fresh lockstep completed guard

The [campaign after the placement repair](../evidence/completed/236253420880634/summary.json) passed both cases. The [clean login](../evidence/completed/236253420880634/002-clean.json) used fixture seed 235549587006797 and took 19102 ms. Ticks 4 → 5 → 8 retained one point and one reward with no gameplay action. [Timing and scope](../stage-reports/completed.md)
