# The Tourist Trap · supply diagnostics

This [supplemental manifest](suite.json) checks an individual supply deficit on the ordinary quest route from an unstarted journal through a completed save. It starts at the eligible skills and equipment in [the adapter](adapter.py). These are synthetic source diagnostics. No gameplay result is claimed here. Earlier [simulation receipts](../../../evidence/dt/outage/README.md) describe different fixtures.

Run a single case in a clean prepared checkout using the [official runner](../../../script-project/main.py). Change the case ID to exercise another row. Supply a fresh output directory on every run.

```sh
python3 control/bench/script-project/main.py run control/bench/projects/tourist-trap/supply/suite.json supply-finish "$(mktemp -d)/run" --candidate . --engine . --realtime --seed 216 --case empty-skins
```

## Test queue

Each [planned case](suite.json) requires an observed source and quantity before the item handoff, a completed journal, the quest point reward and a matching reload. The clean control uses stocked supplies. The [private shelf helper](engine.mjs) pins one row only for the explicitly declared outages and records the change on the disposable server.

| Case | Source | Required effect | State |
| --- | --- | --- | --- |
| clean | Stocked control | Complete the quest with the declared kit | Pending |
| bank-skins | bank | 2 × Waterskin(4). Empty carried quantity. | Pending |
| refill-skins | refill-existing-waterskins | 2 × Waterskin(4). No filled waterskin. | Pending |
| full-skin | shantay-1823 | 2 × Waterskin(4). No skins or water in storage. | Pending |
| empty-skins | buy-and-refill-empty-waterskins | 2 × Waterskin(4). Keep full skins out of stock. | Pending |
| bank-bar | bank | 1 × Bronze bar. Start without any bar in hand and store exactly one. | Pending |
| purchase-bar | shantay | 1 × Bronze bar. No bars or ores. | Pending |
| make-bar | smelt | 1 × Bronze bar. No stored bars. | Pending |
| bank-feathers | bank | 10 × Feather. Empty carried quantity. | Pending |
| buy-feathers | shantay-314 | 10 × Feather. No banked feathers. | Pending |
| collect-feathers | chicken-feathers | 10 × Feather. Only three feathers on the shelf. Collect the other seven. | Pending |

The [observer](adapter.py) uses the inventory snapshot at or before the first conversation with Irena. It requires two full skins, a bar, ten feathers, desert shirt, robe and boots, and a hammer. For partial feathers, the shop must supply three and the alternate source the remaining seven. Both Agility rewards must be visible at completion.

## Scope

The [primary project](../README.md) retains its checkpoint, pair and full-route requirements. Open scenario decisions in this diagnostic suite are deliberate. The [runner](../../../script-project/main.py) gives selected seeded cases zero fresh credit. A passing diagnostic cannot qualify a primary checkpoint or the branch as a whole.
