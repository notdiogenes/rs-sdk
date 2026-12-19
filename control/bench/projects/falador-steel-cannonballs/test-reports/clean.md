# Clean controls

## Furnace recipe diagnostics

The first question was whether a single item-on-furnace interaction produced the expected output in a disposable game and whether that output survived logout. Both runs used the [furnace helper](../probe.ts) at tile (2974, 3368, 0) on revision 289 with a 400 ms tick. The account had no seeded quest progress. Each run used a fresh game, and each reload attached a new Lite session.

| Recipe | Initial inventory | Dispatch | First observed effect | After reload |
| --- | --- | --- | --- | --- |
| Cast, Smithing 35 | One steel bar and one ammo mould | Steel on furnace 2781 at tick 17 | Four cannonballs, one mould at tick 28 | Same inventory at tick 3 |
| Steel, Smithing 30 | One iron ore and two coal | Coal on furnace 2781 at tick 11 | One steel bar at tick 16 | Same inventory at tick 3 |

[Exact seeds, audit events, before and after counts and save hashes](../evidence/furnace-probes.json) · [Candidate](https://github.com/notdiogenes/rs-sdk/commit/4d10e78c6b1835c273a09eab07c905deb0ce945a) · [Replay](../probe.py)

Both recipes passed the diagnostic. These runs bypassed the banking loop and did not exercise controller recovery. They carry no stage or pair credit.

## Normal controller checks

The controller used a separate disposable save for each stage and stopped at its own handoff. These checks exercise normal gameplay. The receipts identify the exact file hashes in the working tree at the time. They are exploratory and do not qualify a stage.

### Load

Start at Falador East Bank with one complete steel recipe banked. Verify exact withdrawals and an empty bank. [Seed 195715915112728](../evidence/clean-load.json) reached tick 24. One iron ore and two coal in the bag, with the bank empty after reload. [Results and earlier attempts](../stage-reports/load.md)

### Steel

Use coal on furnace 2781 with one iron and two coal at Smithing 30. Check for an actual bar before counting progress. [Seed 73769614012705](../evidence/clean-steel.json) reached tick 17. One steel bar in the bag and no remaining ore after reload. [Results and earlier attempts](../stage-reports/steel.md)

### Cast

Use the steel bar on furnace 2781 with an ammo mould at Smithing 35. Check consumption and mould retention. [Seed 260591976951590](../evidence/clean-cast.json) reached tick 22. Four cannonballs and the original mould in the bag after reload. [Results and earlier attempts](../stage-reports/cast.md)

### Deposit

Return from the furnace carrying one steel bar, then verify the bank and bag deltas. [Seed 89060451821285](../evidence/clean-deposit.json) reached tick 54. One steel bar in the bank and an empty bag after reload. [Results and earlier attempts](../stage-reports/deposit.md)
