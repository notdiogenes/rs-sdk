# Stage and pair matrix

Full quest status remains Unverified. The campaign receipts below are scoped to their recorded input hashes.

| Stage or pair | Evidence / current state | Remaining |
| --- | --- | --- |
| research | [Historical fresh empty-start simulation](../../../evidence/dt/empty/waterfall-quest-shared.json) | Legal start fixture, rope sources, first journal proof, scenario coverage |
| pebble | Historical empty-start simulation | Golrie and maze key supplied/lost, exact pebble and scene proof |
| tomb | [Historical double-loss bank simulation](../../../evidence/dt/waterfall-loss-bank.json) | Banked and NPC/tomb replacements, free-space and equipment restrictions |
| crossing | [Banked rope 400 ms replay](../evidence/rope-bank/232/summary.json) | Shop variants, depleted/alternate sources, route and landing faults |
| pillars | [Partial first pillar 400 ms replay](../evidence/pillars/232/summary.json) | Last-use shortage recovery, native repeated loss and all scenario contracts |
| treasure | [Raised room seed](../evidence/treasure/232/summary.json), [reentry 400 ms](../evidence/raised-return/232-real/summary.json) | Five-slot boundary, delayed effect and interruption fixtures |
| exit | Shore verified in reward replays | Isolated interrupted exit and key/capacity variants |
| completed | [2/2 fresh lockstep](completed.md) · [Original fresh campaign](../evidence/completed/87572255141236/summary.json); [recheck](../evidence/completed/recheck-f33a8a34/summary.json) | Recheck when scoped input hashes change |
| research → pebble | Open | Both parent passes, ordered handoff |
| pebble → tomb | Open | Both parent passes, ordered handoff |
| tomb → crossing | Open | Both parent passes, ordered handoff |
| crossing → pillars | Open | Both parent passes, ordered handoff |
| pillars → treasure | Seeded full finish observed, separate pair assertions pending | Both parent passes, ordered handoff |
| treasure → exit | Seeded finish and shore observed, separate pair assertions pending | Both parent passes, ordered handoff |
| end-to-end | Historical empty-start simulation | Complete the active stage and pair gates before the owner’s unstarted-journal run |

Failures retained: [first raised-room reentry](../evidence/raised-return/232-first-sim/summary.json), [first rune shortage](../evidence/pillars/232-shortage-first-sim/summary.json), [second rune shortage](../evidence/pillars/232-shortage-second-sim/summary.json). The first reentry checked a local door step before the delayed raised-room teleport, and the first shortage failed the loadout's in-combat guard after the barrel landing. The second shortage did not observe the client combat flag clear within 30 simulated game ticks. Keep the shared guard, wait for the observed safe player, and recheck all modified inputs.
