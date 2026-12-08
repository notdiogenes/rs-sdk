# Merlin’s Crystal · Preparation

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#local-preparation-replays) · [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/d6ee92cfda88ede1ff2fb41f247536cdb071fc8f/control/bench/projects/merlins-crystal/preparation-replays.json) · [Reports grouped by test](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/test-reports/README.md)

Bring food, a usable loadout, bread, tinderbox, insect repellent and an empty bucket while preserving journal 0. [Checkpoint contract](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/suite.json)

## Gate result

**0/10 fresh passes.** The archive contains two passing diagnostic replays and four failures across the recorded preparation history. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/d6ee92cfda88ede1ff2fb41f247536cdb071fc8f/control/bench/projects/merlins-crystal/preparation-replays.json) · [Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#local-preparation-replays)

## Tests and results

### Clean control · Draw the needed supplies from a stocked bank

Start a journal 0 account in Catherby with stocked bank supplies. The test establishes the normal preparation path for a character that can draw its kit from the bank. It requires food, the quest supplies, a worn mace, and a reload at journal 0. [Preparation check](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/adapter.py#L153) · [Stocked preparation fixture](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/suite.json)

**Replay passed.** The final pack contained three lobsters plus bread, repellent, a tinderbox, and a bucket. The player wore adamant mace 1430 and reloaded at `(2807, 3441, 0)` at journal 0. [Stocked replay](https://github.com/notdiogenes/rs-sdk/blob/d6ee92cfda88ede1ff2fb41f247536cdb071fc8f/control/bench/projects/merlins-crystal/preparation-replays.json#L37)

**Earlier replay failed at reload.** The controller had recorded the preparation handoff, then the Lite attachment failed to produce advancing ticks. [Earlier stocked replay](https://github.com/notdiogenes/rs-sdk/blob/d6ee92cfda88ede1ff2fb41f247536cdb071fc8f/control/bench/projects/merlins-crystal/preparation-replays.json#L330)

### I02 · Prepare from an empty bank with no coins or kit

The fixture clears the bank, backpack and worn slots and sets coins to zero. It represents an account that must earn its own funds and acquire supplies in game before the quest starts. The check requires actual funding, the bucket and repellent pickups, shop purchases, an equipped mace, and verified reload. [Empty-bank fixture](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/suite.json#L2137) · [Funding and acquisition checks](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/adapter.py#L164)

**The full replay failed at reload.** The player earned 249 coins, picked up a bucket and repellent, bought and equipped Flynn’s iron mace, and bought bread, a tinderbox, and three cakes. The preparation handoff occurred, then Lite failed to produce advancing ticks during reload. An independent reload of that checkpoint verified the iron mace, supplies and journal 0 at `(2653, 3311, 0)`. [Empty-bank replay and separate reload](https://github.com/notdiogenes/rs-sdk/blob/d6ee92cfda88ede1ff2fb41f247536cdb071fc8f/control/bench/projects/merlins-crystal/preparation-replays.json#L99)

**Earlier failures.** One replay recorded 46 iron mace pickup failures, beginning with a blocked path to the item. The next stopped while traveling to `(2807, 3450, 0)` when the fixed-transition route search reached its budget. [Blocked pickup replay](https://github.com/notdiogenes/rs-sdk/blob/d6ee92cfda88ede1ff2fb41f247536cdb071fc8f/control/bench/projects/merlins-crystal/preparation-replays.json#L264) · [Route-budget replay](https://github.com/notdiogenes/rs-sdk/blob/d6ee92cfda88ede1ff2fb41f247536cdb071fc8f/control/bench/projects/merlins-crystal/preparation-replays.json#L295)

### Focused replay · Verify the prepared loadout survives the reload

The re-verification used the focused supply replay and the updated runner after the older reload timeout. The result to observe was the prepared loadout and journal 0 after reload. [Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#local-preparation-replays)

**Replay passed.** The account reloaded at `(2651, 3315, 0)` with journal 0, an equipped iron mace, and the saved supplies and food. The recorded fresh pass count was zero. [Focused supply and reload receipt](https://github.com/notdiogenes/rs-sdk/blob/d6ee92cfda88ede1ff2fb41f247536cdb071fc8f/control/bench/projects/merlins-crystal/preparation-replays.json#L207)

## Coverage awaiting evidence

Recorded run results for the remaining applicable tests `H01`, `H02`, `T01`, `I01`, `A01`, `R01`, `R02`, `C01`, and `Q01` are [information not in sources]. [Preparation coverage](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/suite.json#L2097)
