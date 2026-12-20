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

The [earlier steel probe](../evidence/resolver-b6fecd2.json) used two supplied coal and began at Mining 14. Training Smithing through 35, replacing ore after an unsuccessful iron smelt and a full run from empty stock remain open.
