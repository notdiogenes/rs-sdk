# The Tourist Trap · reward

At Irena the controller must take only the remaining Agility rewards, settle journal 7379 and save exactly two quest points. No fresh gate credit. The [manifest](../suite.json) retains unresolved applicability and pair coverage. The most recent recorded candidate is `c52709c0`.

Exercise the [normal Irena dialogue](../../../../tasks/quests/tourist-trap.ts) from a synthetic stage 27 save with two choices left or stage 28 with one. Require exactly 116,250 Agility experience per remaining choice. For pass losses, begin at Varrock bank, lose a carried pass twice in motion and resolve each replacement from the declared source. [Checks and fixture code](../adapter.py).

Pending cases in [the manifest](../suite.json) include `earn-pass`.

## Seeded diagnostic · 3f7ae82e

[Seeded diagnostic](../evidence/reward/216/clean/summary.json) on [candidate 3f7ae82e](https://github.com/notdiogenes/rs-sdk/commit/3f7ae82e75bdd174489a0be69db547fdc574a262), seed `216`, [coverage](../evidence/reward/216/clean/coverage.json), 0 fresh passes. Scope digest `7c7cb13666e8a49c3b2d3b0c9c31cb3437dd60df5b0360bfd809505cb730b77d`.

### clean · [clean](../test-reports/clean.md)

[clean · fixture 58462488193316](../evidence/reward/216/clean/clean.json) started at (3303, 3113, 0) with 0 quest points and stage 27. The runner recorded 47,022 ms at a 400 ms game tick. Irena was contacted at ticks [19]. Agility selections at [40, 44] yielded 232,500 experience. The completed journal and 2 quest points persisted at (3303, 3113, 0), live tick 68 and reload tick 5.

## Seeded diagnostic · 3f7ae82e

[Seeded diagnostic](../evidence/reward/216/one-choice/summary.json) on [candidate 3f7ae82e](https://github.com/notdiogenes/rs-sdk/commit/3f7ae82e75bdd174489a0be69db547fdc574a262), seed `216`, [coverage](../evidence/reward/216/one-choice/coverage.json), 0 fresh passes. Scope digest `7c7cb13666e8a49c3b2d3b0c9c31cb3437dd60df5b0360bfd809505cb730b77d`.

### one-choice · [Q01](../test-reports/Q01.md)

[one-choice · fixture 58462488193316](../evidence/reward/216/one-choice/one-choice.json) started at (3303, 3113, 0) with 0 quest points and stage 28. The runner recorded 38,867 ms at a 400 ms game tick. Irena was contacted at ticks [13]. Agility selections at [33] yielded 116,250 experience. The completed journal and 2 quest points persisted at (3304, 3114, 0), live tick 53 and reload tick 3.

## Seeded diagnostic · c52709c0

[Seeded diagnostic](../evidence/reward/216/banked-pass/summary.json) on [candidate c52709c0](https://github.com/notdiogenes/rs-sdk/commit/c52709c041cfa1648f74f51921128d9b0d5e4819), seed `216`, [coverage](../evidence/reward/216/banked-pass/coverage.json), 0 fresh passes. Scope digest `27a1db0c6acfe8d4284455a3f3ba2d6a99789c2f779e03e150017625d746ebbf`.

### banked-pass · [I02](../test-reports/I02.md), [C01](../test-reports/C01.md)

[banked-pass · fixture 58462488193316](../evidence/reward/216/banked-pass/banked-pass.json) started at (3253, 3420, 0) with 0 quest points and stage 27. The runner recorded 279,300 ms at a 400 ms game tick. Irena was contacted at ticks [573]. Agility selections at [579, 584] yielded 232,500 experience. Item 1854 came from `bank` with verified quantities [1, 1]. Two [native deaths](../../../dt_realtime_loss.py) in motion occurred at engine ticks [35, 281]. One controller observed lives [1, 2, 3] and both respawns had empty packs and equipment. The two source actions were observed at client ticks [264, 491]. The completed journal and 2 quest points persisted at (3303, 3115, 0), live tick 608 and reload tick 4.
