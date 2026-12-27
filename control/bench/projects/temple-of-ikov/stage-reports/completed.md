# Temple of Ikov · completed

## Fresh lockstep guard

The [unfiltered campaign](../evidence/completed/118525394190758/summary.json) passed 2/2 on [7b2c4141](../evidence/completed/118525394190758/revision.json) with seed 118525394190758 and gate `lockstep-pass`. [Dependency digest](../evidence/completed/118525394190758/dependencies.json) `5298775198bbfe0aaedff60a8a3989f820d41947756a1fdd9d4efb1dbf79d428`. [Plan](../evidence/completed/118525394190758/plan.json) · [Coverage](../evidence/completed/118525394190758/coverage.json) · [Start and finish times](../evidence/completed/118525394190758/timing.json)

Both [clean](../test-reports/clean.md#fresh-lockstep-completed-login-on-7b2c4141) and [Q01](../test-reports/Q01.md#fresh-lockstep-completed-login-on-7b2c4141) verify a new login after settlement. The [guard](../../../dt_terminal.py) requires exactly one completed-journal exit, zero gameplay dispatches and unchanged possessions and experience after reload. This entry has no pending interaction or race to time. No additional 400 ms replay is needed for the settled login. Active stages, turn-in and pairs require separate evidence. [Quest gates](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)

## Earlier evidence


A fresh client at a safe bank reading a settled completed journal must exit once and leave both inventory and progress unchanged. The [revised adapter](../adapter.py) passed a new two-case fresh campaign. The last prior native candidate was `deb35ce1`.

Exercise the [completed-journal branch](../../../../tasks/quests/toolkit-quest.ts) with a fresh synthetic character at Varrock bank, tile (3253, 3420, 0), and closed interfaces. Require exactly one completed marker, zero audited gameplay actions and unchanged tile, quest points, experience, equipment, inventory and bank after reload. [Checks and fixture code](../adapter.py).

## Fresh campaign · 3f7ae82e

[Fresh campaign](../evidence/completed/40723887013852/summary.json) on [candidate 3f7ae82e](https://github.com/notdiogenes/rs-sdk/commit/3f7ae82e75bdd174489a0be69db547fdc574a262), seed `40723887013852`, [coverage](../evidence/completed/40723887013852/coverage.json), 2 fresh passes. Scope digest `6228779fec29c09ae6b2c29defe619627449466e7c0709d4f3a598467ea95685`.

### clean · [clean](../test-reports/clean.md)

[clean · fixture 119938985661393](../evidence/completed/40723887013852/clean.json) started at (3253, 3420, 0) with 1 quest points and stage 80. The runner recorded 23,024 ms at a 400 ms game tick. With an empty backpack, the controller emitted one `quest-already-complete` marker and no audited gameplay actions. Bank and experience matched after reload. The completed journal and 1 quest point persisted at (3253, 3420, 0), live tick 12 and reload tick 3.

### staff-side · [Q01](../test-reports/Q01.md)

[staff-side · fixture 51034259134375](../evidence/completed/40723887013852/staff-side.json) started at (3253, 3420, 0) with 1 quest points and stage 90. The runner recorded 28,652 ms at a 400 ms game tick. With a full backpack, the controller emitted one `quest-already-complete` marker and no audited gameplay actions. Bank and experience matched after reload. The completed journal and 1 quest point persisted at (3253, 3420, 0), live tick 21 and reload tick 3.

## Fresh campaign · 958fc473

[Fresh campaign](../evidence/completed/125051529449691/summary.json) on [candidate 958fc473](https://github.com/notdiogenes/rs-sdk/commit/958fc4735b29f16de82ebb20891ce03df437c140), seed `125051529449691`, [coverage](../evidence/completed/125051529449691/coverage.json), 2 fresh passes. Scope digest `6f193c5360e9e0ed00071cf63f4ef63172ac010c4ef6c20793667a950c755805`.

### clean · [clean](../test-reports/clean.md)

[clean · fixture 22142809013982](../evidence/completed/125051529449691/clean.json) started at (3253, 3420, 0) with 1 quest points and stage 80. The runner recorded 21,069 ms at a 400 ms game tick. With an empty backpack, the controller emitted one `quest-already-complete` marker and no audited gameplay actions. Bank and experience matched after reload. The completed journal and 1 quest point persisted at (3253, 3420, 0), live tick 10 and reload tick 3.

### staff-side · [Q01](../test-reports/Q01.md)

[staff-side · fixture 184265629571426](../evidence/completed/125051529449691/staff-side.json) started at (3253, 3420, 0) with 1 quest points and stage 90. The runner recorded 25,118 ms at a 400 ms game tick. With a full backpack, the controller emitted one `quest-already-complete` marker and no audited gameplay actions. Bank and experience matched after reload. The completed journal and 1 quest point persisted at (3253, 3420, 0), live tick 16 and reload tick 3.

## Fresh campaign · c52709c0

[Fresh campaign](../evidence/completed/46732765271716/summary.json) on [candidate c52709c0](https://github.com/notdiogenes/rs-sdk/commit/c52709c041cfa1648f74f51921128d9b0d5e4819), seed `46732765271716`, [coverage](../evidence/completed/46732765271716/coverage.json), 2 fresh passes. Scope digest `484bbc1fbd2f6cc17c64eff79b3b715b46f7cbf940df319e32b8edae46df23a3`.

### clean · [clean](../test-reports/clean.md)

[clean · fixture 263102555215814](../evidence/completed/46732765271716/clean.json) started at (3253, 3420, 0) with 1 quest points and stage 80. The runner recorded 31,239 ms at a 400 ms game tick. With an empty backpack, the controller emitted one `quest-already-complete` marker and no audited gameplay actions. Bank and experience matched after reload. The completed journal and 1 quest point persisted at (3253, 3420, 0), live tick 16 and reload tick 3.

### staff-side · [Q01](../test-reports/Q01.md)

[staff-side · fixture 236376018448047](../evidence/completed/46732765271716/staff-side.json) started at (3253, 3420, 0) with 1 quest points and stage 90. The runner recorded 34,242 ms at a 400 ms game tick. With a full backpack, the controller emitted one `quest-already-complete` marker and no audited gameplay actions. Bank and experience matched after reload. The completed journal and 1 quest point persisted at (3253, 3420, 0), live tick 18 and reload tick 3.

## Fresh campaign · deb35ce1

[Fresh campaign](../evidence/completed/182978823603543/summary.json) on [candidate deb35ce1](https://github.com/notdiogenes/rs-sdk/commit/deb35ce1c7b5e5db772ec850a3d428109f429860), seed `182978823603543`, [coverage](../evidence/completed/182978823603543/coverage.json), 2 fresh passes. Scope digest `76f6ba74b7887c936dca9b7a1abc25ffe317467f26f17b1c9b36cf8e29808e64`.

### clean · [clean](../test-reports/clean.md)

[clean · fixture 41630816735174](../evidence/completed/182978823603543/clean.json) started at (3253, 3420, 0) with 1 quest points and stage 80. The runner recorded 16,241 ms at a 400 ms game tick. With an empty backpack, the controller emitted one `quest-already-complete` marker and no audited gameplay actions. Bank and experience matched after reload. The completed journal and 1 quest point persisted at (3253, 3420, 0), live tick 9 and reload tick 3.

### staff-side · [Q01](../test-reports/Q01.md)

[staff-side · fixture 183411223438751](../evidence/completed/182978823603543/staff-side.json) started at (3253, 3420, 0) with 1 quest points and stage 90. The runner recorded 24,682 ms at a 400 ms game tick. With a full backpack, the controller emitted one `quest-already-complete` marker and no audited gameplay actions. Bank and experience matched after reload. The completed journal and 1 quest point persisted at (3253, 3420, 0), live tick 11 and reload tick 3.
