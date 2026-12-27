# Temple of Ikov · supply diagnostics

This [supplemental manifest](suite.json) checks an individual supply deficit on the ordinary quest route from an unstarted journal through a completed save. It starts at the eligible skills and equipment in [the adapter](adapter.py). These are synthetic source diagnostics. No gameplay result is claimed here. Earlier [simulation receipts](../../../evidence/dt/outage/README.md) describe different fixtures.

Run a single case in a clean prepared checkout using the [official runner](../../../script-project/main.py). Change the case ID to exercise another row. Supply a fresh output directory on every run.

```sh
python3 control/bench/script-project/main.py run control/bench/projects/temple-of-ikov/supply/suite.json supply-finish "$(mktemp -d)/run" --candidate . --engine . --realtime --seed 216 --case ardougne-box
```

## Test queue

Each [planned case](suite.json) requires an observed source and quantity before the item handoff, a completed journal, the quest point reward and a matching reload. The clean control uses stocked supplies. The [private shelf helper](engine.mjs) pins one row only for the explicitly declared outages and records the change on the disposable server.

| Case | Source | Required effect | State |
| --- | --- | --- | --- |
| clean | Stocked control | Complete the quest with the declared kit | Pending |
| bank-tinderbox | bank | 1 × Tinderbox. Empty carried quantity. | Pending |
| arhein-box | arhein | 1 × Tinderbox. No lit light or tinderbox. | Pending |
| ardougne-box | ardougne | 1 × Tinderbox. Arhein stock exhausted. | Pending |
| bank-roots | bank | 20 × Limpwurt root. Only some roots carried. | Pending |
| hobgoblin-roots | hobgoblins | 20 × Limpwurt root. Empty root bank. | Pending |

The [observer](adapter.py) checks one newly lit candle before Lucien in the tinderbox cases. The bank deficit case starts with two roots and must withdraw eighteen. The [hobgoblin provider](../../../../../control/tasks/limpwurt-roots.ts) must show twenty individual drops on its own route. All cases require exactly one 20-to-0 Winelda exchange and a Guardian ending.

## Scope

The [primary project](../README.md) retains its checkpoint, pair and full-route requirements. Open scenario decisions in this diagnostic suite are deliberate. The [runner](../../../script-project/main.py) gives selected seeded cases zero fresh credit. A passing diagnostic cannot qualify a primary checkpoint or the branch as a whole.
