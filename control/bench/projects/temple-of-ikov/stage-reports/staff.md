# Temple of Ikov · staff

With a staff at stage 60 the controller must deliver one to Lucien, finish journal 7378 and retain no staff. No fresh gate credit. The [manifest](../suite.json) retains unresolved applicability and pair coverage. The most recent recorded candidate is `c52709c0`.

Exercise the [normal staff delivery](../../../../tasks/quests/temple-of-ikov.ts) from a synthetic stage 60 paid crossing with one staff, either carried at Lucien’s house or stored in Varrock bank. The adapter checks the reward, start and exit quantities, and dialogue audit. [Checks and fixture code](../adapter.py).

## Failed diagnostic · 3f7ae82e

[Failed diagnostic](../evidence/staff/216/clean/summary.json) on [candidate 3f7ae82e](https://github.com/notdiogenes/rs-sdk/commit/3f7ae82e75bdd174489a0be69db547fdc574a262), seed `216`, [coverage](../evidence/staff/216/clean/coverage.json), 0 fresh passes. Scope digest `bc862dc9c4a0cb257a70714b55356910e2219db7ac7cdd6067176198965fd9c1`.

### clean · [clean](../test-reports/clean.md)

[clean · fixture 58462488193316](../evidence/staff/216/clean/clean.json) started at (3175, 3476, 0) with 0 quest points. The runner recorded 42,536 ms at a 400 ms game tick. The first failed check was `Expected one staff delivery and no retained staff`. The audited option was dispatched at tick 51. A second attempt at tick 53 was rejected during validation with `stale_dialog`. The first adapter counted both attempts. The controller ended with one point, but this attempt has no verified reload. [Revision 958fc473](https://github.com/notdiogenes/rs-sdk/commit/958fc473) counts dispatched choices, records stale validation rejections separately and fails other outcomes.

## Seeded diagnostic · 958fc473

[Seeded diagnostic](../evidence/staff/216/clean/958fc4735b/summary.json) on [candidate 958fc473](https://github.com/notdiogenes/rs-sdk/commit/958fc4735b29f16de82ebb20891ce03df437c140), seed `216`, [coverage](../evidence/staff/216/clean/958fc4735b/coverage.json), 0 fresh passes. Scope digest `d540ab2b596607bbead5e422c1c8c6ac1d0ac639b5d14e058057bb88970fd66c`.

### clean · [clean](../test-reports/clean.md)

[clean · fixture 58462488193316](../evidence/staff/216/clean/958fc4735b/clean.json) started at (3175, 3476, 0) with 0 quest points. The runner recorded 40,073 ms at a 400 ms game tick. The staff ending yielded 262,500 Ranged and 200,000 Fletching experience. One staff was delivered at tick 32. The controller retained no staff. Rejected stale validations numbered 0. The completed journal and 1 quest point persisted at (3174, 3475, 0), live tick 61 and reload tick 3.

## Failed diagnostic · 958fc473

[Failed diagnostic](../evidence/staff/216/bank-staff/summary.json) on [candidate 958fc473](https://github.com/notdiogenes/rs-sdk/commit/958fc4735b29f16de82ebb20891ce03df437c140), seed `216`, [coverage](../evidence/staff/216/bank-staff/coverage.json), 0 fresh passes. Scope digest `d540ab2b596607bbead5e422c1c8c6ac1d0ac639b5d14e058057bb88970fd66c`.

### bank-staff · [I02](../test-reports/I02.md)

[bank-staff · fixture 58462488193316](../evidence/staff/216/bank-staff/bank-staff.json) started at (3253, 3420, 0) with 0 quest points. The runner recorded 82,034 ms at a 400 ms game tick. The first failed check was `Expected the Lucien house exit`. The bank supplied the staff. The talk action moved from (3174, 3475, 0) to (3172, 3478, 0). At tick 182 the controller recorded one point and a completed exit. The adapter required an x coordinate of at least 3173. This attempt has no verified reload. [The script](../../../../tasks/quests/temple-of-ikov.ts) uses the rectangle before speaking to Lucien.

## Seeded diagnostic · c52709c0

[Seeded diagnostic](../evidence/staff/216/bank-staff/c52709c041/summary.json) on [candidate c52709c0](https://github.com/notdiogenes/rs-sdk/commit/c52709c041cfa1648f74f51921128d9b0d5e4819), seed `216`, [coverage](../evidence/staff/216/bank-staff/c52709c041/coverage.json), 0 fresh passes. Scope digest `79e7de6c5c998101fa0efbdfa1c6a7e914965ca73fb74dbc68405e50a7fbf4e8`.

### bank-staff · [I02](../test-reports/I02.md)

[bank-staff · fixture 58462488193316](../evidence/staff/216/bank-staff/c52709c041/bank-staff.json) started at (3253, 3420, 0) with 0 quest points. The runner recorded 114,851 ms at a 400 ms game tick. The staff ending yielded 262,500 Ranged and 200,000 Fletching experience. One staff was delivered at tick 154. The controller retained no staff. Rejected stale validations numbered 1. This replay took a different final tile. The entrance rectangle check was unchanged for this replay. Item 84 came from `bank` with verified quantities [1]. The completed journal and 1 quest point persisted at (3176, 3475, 0), live tick 189 and reload tick 5.

## Follow-up on the house boundary

[The house map](../../../../../server/content/maps/m49_54.jm2) places the west edge at x = 3172 and the east edge at x = 3181. The floor spans z = 3474 through 3480. [Revision deb35ce1](https://github.com/notdiogenes/rs-sdk/commit/deb35ce1) updates the entry and completion bounds. The [map regression](../../../../tasks/quests/temple-of-ikov-route.test.ts) checks the interior and its perimeter, including the earlier failure tile. The new [settled login run](../stage-reports/completed.md) covers completed saves only. The banked staff still needs a gameplay replay on this revision.
