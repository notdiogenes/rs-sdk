# Mining prerequisites for [#216](https://github.com/notdiogenes/rs-sdk/issues/216)

Verify the requested copper stock and the retained tool after reload. Both disposable probes on [41b2456a](https://github.com/notdiogenes/rs-sdk/commit/41b2456a451a1684d2c2b766626e4df802541441) passed. These are diagnostic checks with zero fresh gate passes. See the [replay records](../evidence/resolver-3d665c0c.json) for the seeds, selected audit events, checksums and saved stock. The [probe runner](../resolver_probe.py) uses local worlds with an empty starting inventory for the first case and a staged tool loss for the second.

## Missing tool

The [shared provider](../../../../tasks/supply-requirements.ts) checks for an eligible tool before acquisition. The [source review](../source-evidence.md) covers the blocked surface locations. A level 1 miner at Lumbridge had no inventory or bank supplies. The controller obtained item 1265 at the castle landing on plane 2, mined at Varrock southeast and returned to Varrock East. Reload showed Mining 12 with 1,312 XP, three copper ore banked and one bronze pickaxe in the bag. The controller took 298.79 seconds.

## Lost tool with partial stock

The [fault driver](../mining-loss.ts) dropped the iron pickaxe at the first confirmed ore. The [Mining controller](../../../../tasks/mine-resources.ts) deposited that ore, observed one still required, withdrew the bronze spare and returned to the mine in the same life. Reload showed Mining 9 with 875 XP, two copper ore banked and the bronze pickaxe retained. The controller took 110.74 seconds. A separate [unit case](../../../../mining-service.test.ts) covers meeting the target with the final deposit after tool loss.

See [supply recovery](../test-reports/I02.md) and the [project setup](../README.md). Same-run death and total kit loss remain open.
