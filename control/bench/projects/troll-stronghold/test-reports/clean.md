# Troll Stronghold controls

## Completed preflight

Start a separate account carrying the original reward, with a closed journal and no interfaces. Require one completed marker and zero gameplay actions. [Adapter](../adapter.py) · [Guard checks](../../../dt_terminal.py)

Fresh 400 ms pass, fixture `clean`, seed `11742678962174`, 28853 ms including setup and reload. Initial, final and reload ticks were 3 → 13 → 3. Quest points were 2 → 2 → 2. The reload retained the handoff and closed interfaces. [Receipt](../evidence/completed/275435727787403/001-clean.json) · [Inputs](../evidence/completed/275435727787403/summary.json) · [Candidate](../evidence/completed/275435727787403/revision.json)

## Dunstan turn-in

Death Plateau complete and scouted, Godric free and the reward outstanding at (2919,3576,0). The pack gained one law talisman (1458). The controller read the Godric checkpoint before talking to Dunstan and skipped the combat supply phase. [Adapter](../adapter.py)

Targeted 400 ms replay with zero fresh passes, fixture `clean`, seed `58462488193316`, 34033 ms including setup and reload. Initial, final and reload ticks were 4 → 49 → 3. Quest points were 1 → 2 → 2. The reload retained the handoff and closed interfaces. [Receipt](../evidence/dunstan/216/001-clean.json) · [Inputs](../evidence/dunstan/216/summary.json) · [Candidate](../evidence/dunstan/216/revision.json)

## Fresh lockstep completed login on 7b2c4141

The [unfiltered campaign](../evidence/completed/256477010463722/summary.json) used seed 256477010463722. Fixture [`clean`](../evidence/completed/256477010463722/001-clean.json) used seed 166824527186654 and passed in 27507 ms. At entry, exit and reload the client ticks were 4 → 6 → 6. The journal stayed complete with 2 quest points. The controller exited with zero gameplay actions. Position, inventory, equipment, experience and bank stock were unchanged through reload. [Run times](../evidence/completed/256477010463722/timing.json) · [Clock decision](../stage-reports/completed.md#fresh-lockstep-guard)
