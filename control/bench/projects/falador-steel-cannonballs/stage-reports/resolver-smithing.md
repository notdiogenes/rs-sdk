# First Smithing level for [#216](https://github.com/notdiogenes/rs-sdk/issues/216)

Verify that the shared provider gathers exactly one missing copper ore, smelts bronze, saves XP and stops at level 2. The [probe](../smithing-start.ts) calls the [same inline prerequisite handler](../../../../tasks/resolve-activity.ts) used by production. The task code is from [41b2456a](https://github.com/notdiogenes/rs-sdk/commit/41b2456a451a1684d2c2b766626e4df802541441). The [probe revision](https://github.com/notdiogenes/rs-sdk/commit/2d06c0dd35f68aca640c763fea6c700b934e7929) adds the exact one-bar check. See the [replay records](../evidence/resolver-3d665c0c.json) for all four disposable runs. These checks earned zero fresh campaign passes.

## Partial bronze batch

The [fixture](../resolver_probe.py) put a level 1 miner and smith at Varrock East with an empty bag. The bank held a bronze pickaxe, eight copper ore and nine tin ore. The [trainer](../../../../tasks/supply-requirements.ts) selected the bank first, filled the one-ore shortfall through Mining and used the furnace at Lumbridge. It stopped when the first bar raised Smithing to 2.

| Run | Controller duration | Copper interactions | Saved result |
| --- | --- | --- | --- |
| Initial probe | 100.16 s | Ticks 93 and 123 | Stock passed with eight pairs. The extra click was visible in the audit. |
| Exact stock check | 93.03 s | Ticks 86 and 116 | Failed with nine copper and eight tin. Mining reached 9 with 875 XP. |
| First retest | 81.60 s | One | Eight pairs, Mining 5 with 437 XP |
| Second retest | 79.50 s | One | Eight pairs, Mining 5 with 437 XP |

All four saves contained one bronze bar, the bronze pickaxe, Smithing 2 with 155 XP and an empty bank. On the failed run the second rock was clicked before the inventory check recorded ten copper at the mine. The previous nine-second observation limit allowed a retry while the original swing could still pay out.

[The correction](https://github.com/notdiogenes/rs-sdk/commit/3d665c0c443050d7ee4237254626ac5000b5f013) uses the [SDK observation window](../../../../../sdk/actions.ts) and rechecks the inventory after each asynchronous scan, route check and walk. [Four unit regressions](../../../../tasks/gather-ore.test.ts) simulate late delivery. The live retests used the corrected gatherer. The single-click assertion was then checked against both captured audits and checkpoint saves. See the [supply recovery report](../test-reports/I02.md) and [replay commands](../test-reports/README.md).

The [earlier steel probe](../evidence/resolver-b6fecd2.json) used two supplied coal and began at Mining 14. That probe did not cover Smithing through 35, replacing ore after an unsuccessful iron smelt or a full run from empty stock.

## [#216](https://github.com/notdiogenes/rs-sdk/issues/216) · Smithing 1 to 35 and resuming production

The [normal cannonball task](../../../../tasks/make-cannonballs-falador.ts) requested four banked balls. The [shared trainer](../../../../tasks/supply-requirements.ts) had to reach Smithing 35, preserve one iron and two coal, and return to production. The [level table](../../../../../server/engine/src/engine/entity/Player.ts), [recipes](../../../../../server/content/scripts/skill_smithing/configs/smelting/smelting.struct) and [furnace script](../../../../../server/content/scripts/skill_smithing/scripts/smelting/smelting.rs2) supply the thresholds and impurity behavior. The [checks](../smithing_checks.py) reconcile every training smelt, ore and bar totals, the final furnace actions and the reloaded save.

The [saved results and input checksums](../evidence/smithing-35-0779052d.json) include the exact seeds, timing and smelt sequence. The working changes were published as [0779052d](https://github.com/notdiogenes/rs-sdk/commit/0779052ddeae8d6e37336197c7844c0ac38f08f5). Runs marked early preceded the bank routing correction. The pickup variant included that correction. The trainer variant also bounded bank loads by twice the estimated successful smelts still needed and rechecked unchanged furnace actions before retrying. The allowance variant on [ce91f602](https://github.com/notdiogenes/rs-sdk/commit/ce91f602636cc78437fb93d9ef0502804c33fd55) adapts mining after observed impurity losses. All are isolated checks with zero fresh qualification passes.

### Level 1 with ore in the bank

Both accounts began at Falador East with Smithing and Mining 1, a mould, 12 copper, 12 tin, 80 iron and two coal. The first twelve bronze bars reached 15. Unsuccessful iron smelts consumed one ore apiece and earned zero XP. Training stopped at Smithing 35 with 10,922 XP. Making one steel bar and casting it gave four banked balls, and the accounts reloaded at Smithing 36 with 12,297 XP. Both retained the mould, 12 bronze bars and 29 iron bars. Neither began with an empty bank.

| Trial | Iron withdrawn | Successful smelts | Impurities | Iron ore saved after steel | Elapsed |
| --- | --- | --- | --- | --- | --- |
| Early | 28 + 28 | 29 | 27 | 23 | 335.97 s |
| Trainer | 28 + 28 + 6 | 29 | 31 | 19 | 364.95 s |

The repeat used four of the last six ore and returned the rest. The [mixed-stock regression](../resolver_probe.py) separately trained from 34, cast existing steel, made one more steel bar and cast again. The save had nine balls for a target of eight, six bronze bars and three unused pairs.

### Replacing ore after failure

The [replenishment fixture](../smithing_35.py) began at Smithing 34 and Mining 15. It provided the mould, one bronze pickaxe, two iron and two coal. The [production reserve](../../../../tasks/falador-steel-plan.ts) left one iron for later. A banked pickaxe initially sent the controller to Draynor even though Falador East was already open. The shared pickup now uses the current bank. See [supply recovery](../test-reports/I02.md).

On the corrected route, the first ore was impure. The account withdrew the bronze pickaxe locally, mined three iron, then one and one as the remaining XP changed. In six attempts it made three bars and lost three ore. Smithing reached 35 with 10,984 XP. The parent used one iron and two coal for steel and cast four balls. After reload, Smithing was 36 with 12,359 XP and Mining was 27 with 6,235 XP. The bank held the four balls, mould, bronze pickaxe and three iron bars. The run lasted 413.89 seconds. The controller replenished ore without a restart or manual intervention.

### Repeated losses

In the early run eight iron smelts failed in a row. They earned no Smithing XP. It took nine mine trips to gather ten replacements. It reloaded at Mining 34 and Smithing 36 after 1,024.66 seconds. The bank held the four cannonballs, three iron bars, mould and bronze pickaxe. The early controller kept the steel recipe available through the entire streak. [The follow-up](https://github.com/notdiogenes/rs-sdk/commit/ce91f602636cc78437fb93d9ef0502804c33fd55) adds one replacement per observed loss since the last bar, up to the number of bars still needed and limited by inventory space. A verified bar clears the allowance. [Regression tests](../../../../tasks/smithing-iron.test.ts) replay the eight failures and check that a spare ore is left unspent after the requested level.

On the allowance replay the banked training ore succeeded. The first two mined ore gave one bar and one impurity. With one bar left, the trainer mined two more ore. The first failed at tick 591 and the spare made the final bar at tick 605. Smithing reached 35 with 10,984 XP. The controller withdrew the protected iron and two coal, made steel and cast four balls. After 312.51 seconds the save held the four balls, three iron bars, mould and bronze pickaxe in the bank. The account had Smithing 36 and Mining 26.

### Training launched separately

The [Fleet Desk planner test](../../../../dashboard-plan.test.ts) checked the derived level and iron reserve. A separate local [artisan](../../../../tasks/train-artisan.ts) launch used those environment fields for level 35 with one protected iron. It consumed six banked iron, lost three and kept three bars. The save had Smithing 35 at 10,984 XP, three iron bars in the bag, ten iron ore, two coal, a mould and a bronze pickaxe banked. It took 51.40 seconds. No hosted client was used.

The [replay index](../test-reports/README.md) lists the commands. Full empty-bank progression, the 1,000-ball objective and campaign qualification remain open.
