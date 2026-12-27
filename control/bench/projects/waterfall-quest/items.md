# Supply and recovery matrix

[Shared resolver specification](../../../quest-dt-supplies.json) and [actual fixture manifest](suite.json) define the item targets. The historical evidence is useful for choosing replays; it is not fresh qualification.

| Item / behavior | Recorded evidence | Remaining real-time checks |
| --- | --- | --- |
| Rope — withdraw existing | [400 ms banked rope](evidence/rope-bank/232/summary.json) | Full I02 cohort including stock changes |
| Rope — shop | [Earlier shop replay](../../evidence/dt/waterfall-rope.json), [alternate shop](../../evidence/dt/waterfall-switch.json) | Native shop and unavailable-source representatives |
| Air, earth, water runes — bank deficits | [Partial first pillar](evidence/pillars/232/summary.json); new shortage fixtures in manifest | Exhausted rune stack inside puzzle room, exact bank withdrawal and flags preserved |
| Runes — shops, funding, changing stock | [Historical stock changes](../../evidence/dt/waterfall-stock.json), [partial loss](../../evidence/dt/waterfall-loss-partial.json) | Explicit 400 ms empty/partial bank and stock outage |
| Baxtorian book, Golrie key, pebble | [Historical empty account](../../evidence/dt/empty/waterfall-quest-shared.json) | Separate recovery and full pack cases |
| Amulet and full urn — bank / reacquisition | [Historical banked loss](../../evidence/dt/waterfall-loss-bank.json), [empty-bank loss](../../evidence/dt/waterfall-loss-empty.json) | Native repeated loss with exact restored kit and preserved journal |
| Waterfall key | [Raised-room reentry 400 ms](evidence/raised-return/232-real/summary.json) | Key reacquisition and interrupted exit |
| Ashes and reward | [400 ms reward](evidence/treasure/232/summary.json) | Five free slot boundary and interrupted reward without duplicate benefit |
