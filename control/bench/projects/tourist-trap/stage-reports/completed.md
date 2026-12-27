# The Tourist Trap · completed

## Fresh lockstep guard

The [unfiltered campaign](../evidence/completed/239045078290124/summary.json) passed 2/2 on [7b2c4141](../evidence/completed/239045078290124/revision.json) with seed 239045078290124 and gate `lockstep-pass`. [Dependency digest](../evidence/completed/239045078290124/dependencies.json) `a34dd308dc3eca409bdba8d76b736fc9a2fe3449aa0245ff77028247c485a181`. [Plan](../evidence/completed/239045078290124/plan.json) · [Coverage](../evidence/completed/239045078290124/coverage.json) · [Start and finish times](../evidence/completed/239045078290124/timing.json)

Both [clean](../test-reports/clean.md#fresh-lockstep-completed-login-on-7b2c4141) and [Q01](../test-reports/Q01.md#fresh-lockstep-completed-login-on-7b2c4141) verify a new login after settlement. The [guard](../../../dt_terminal.py) requires exactly one completed-journal exit, zero gameplay dispatches and unchanged possessions and experience after reload. This entry has no pending interaction or race to time. No additional 400 ms replay is needed for the settled login. Active stages, turn-in and pairs require separate evidence. [Quest gates](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)

## Earlier evidence


A fresh client at a safe bank reading a settled completed journal must exit once and leave both inventory and progress unchanged. The [revised adapter](../adapter.py) passed a new two-case fresh campaign. The last prior native candidate was `c52709c0`.

Exercise the [completed-journal branch](../../../../tasks/quests/toolkit-quest.ts) with a fresh synthetic character at Varrock bank, tile (3253, 3420, 0), and closed interfaces. Require exactly one completed marker, zero audited gameplay actions and unchanged tile, quest points, experience, equipment, inventory and bank after reload. [Checks and fixture code](../adapter.py).

## Fresh campaign · 3f7ae82e

[Fresh campaign](../evidence/completed/180264256385385/summary.json) on [candidate 3f7ae82e](https://github.com/notdiogenes/rs-sdk/commit/3f7ae82e75bdd174489a0be69db547fdc574a262), seed `180264256385385`, [coverage](../evidence/completed/180264256385385/coverage.json), 2 fresh passes. Scope digest `3ee804b09fc1a6c09b4872cbb9e6ced959cea6b7c0cabf0582761c9842c767e1`.

### clean · [clean](../test-reports/clean.md)

[clean · fixture 265682571006769](../evidence/completed/180264256385385/clean.json) started at (3253, 3420, 0) with 2 quest points and stage 30. The runner recorded 25,934 ms at a 400 ms game tick. With an empty backpack, the controller emitted one `quest-already-complete` marker and no audited gameplay actions. Bank and experience matched after reload. The completed journal and 2 quest points persisted at (3253, 3420, 0), live tick 14 and reload tick 3.

### full-pack · [Q01](../test-reports/Q01.md)

[full-pack · fixture 264626840528914](../evidence/completed/180264256385385/full-pack.json) started at (3253, 3420, 0) with 2 quest points and stage 30. The runner recorded 29,337 ms at a 400 ms game tick. With a full backpack, the controller emitted one `quest-already-complete` marker and no audited gameplay actions. Bank and experience matched after reload. The completed journal and 2 quest points persisted at (3253, 3420, 0), live tick 19 and reload tick 3.

## Fresh campaign · 958fc473

[Fresh campaign](../evidence/completed/78362298925974/summary.json) on [candidate 958fc473](https://github.com/notdiogenes/rs-sdk/commit/958fc4735b29f16de82ebb20891ce03df437c140), seed `78362298925974`, [coverage](../evidence/completed/78362298925974/coverage.json), 2 fresh passes. Scope digest `4a1524db5ef5772279b596133d03a18ec35715645da3009c4d653e63eb425ba5`.

### clean · [clean](../test-reports/clean.md)

[clean · fixture 12902648080746](../evidence/completed/78362298925974/clean.json) started at (3253, 3420, 0) with 2 quest points and stage 30. The runner recorded 18,220 ms at a 400 ms game tick. With an empty backpack, the controller emitted one `quest-already-complete` marker and no audited gameplay actions. Bank and experience matched after reload. The completed journal and 2 quest points persisted at (3253, 3420, 0), live tick 11 and reload tick 3.

### full-pack · [Q01](../test-reports/Q01.md)

[full-pack · fixture 85400368307262](../evidence/completed/78362298925974/full-pack.json) started at (3253, 3420, 0) with 2 quest points and stage 30. The runner recorded 28,843 ms at a 400 ms game tick. With a full backpack, the controller emitted one `quest-already-complete` marker and no audited gameplay actions. Bank and experience matched after reload. The completed journal and 2 quest points persisted at (3253, 3420, 0), live tick 24 and reload tick 3.

## Fresh campaign · c52709c0

[Fresh campaign](../evidence/completed/147132457622599/summary.json) on [candidate c52709c0](https://github.com/notdiogenes/rs-sdk/commit/c52709c041cfa1648f74f51921128d9b0d5e4819), seed `147132457622599`, [coverage](../evidence/completed/147132457622599/coverage.json), 2 fresh passes. Scope digest `07b4a8daa8b0f1e8acd4ff0430561259d5346dc776661e1d80bd6000775e5bad`.

### clean · [clean](../test-reports/clean.md)

[clean · fixture 85139535876820](../evidence/completed/147132457622599/clean.json) started at (3253, 3420, 0) with 2 quest points and stage 30. The runner recorded 35,658 ms at a 400 ms game tick. With an empty backpack, the controller emitted one `quest-already-complete` marker and no audited gameplay actions. Bank and experience matched after reload. The completed journal and 2 quest points persisted at (3253, 3420, 0), live tick 14 and reload tick 3.

### full-pack · [Q01](../test-reports/Q01.md)

[full-pack · fixture 62350220520194](../evidence/completed/147132457622599/full-pack.json) started at (3253, 3420, 0) with 2 quest points and stage 30. The runner recorded 36,689 ms at a 400 ms game tick. With a full backpack, the controller emitted one `quest-already-complete` marker and no audited gameplay actions. Bank and experience matched after reload. The completed journal and 2 quest points persisted at (3253, 3420, 0), live tick 12 and reload tick 3.
