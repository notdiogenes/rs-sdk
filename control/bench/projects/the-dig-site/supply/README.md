# The Dig Site supply diagnostics

Each [fixture](suite.json) starts on a separate local account. The [adapter](adapter.py) runs the ordinary controller through reward and reload. The source checks cover actual item counts before use. The tests below require fresh runs. Earlier [simulation evidence](../../../evidence/dt/east/README.md) informed the selectors but gives these cases zero credit.

```sh
python3 control/bench/script-project/main.py run control/bench/projects/the-dig-site/supply/suite.json supply-finish "$(mktemp -d)/supply" --engine . --lockstep --seed 216 --case tea
```

Select a case below. Use `--realtime` in place of `--lockstep` only for a specific timing question. The unresolved scenario decisions prevent a full campaign. Use the [primary project](../README.md) for checkpoint and adjacent-pair qualification.

| Case | Source | Required condition | Status |
| --- | --- | --- | --- |
| `clean` | Stocked | Start with the full allocation and no item fault. | Pending |
| `tea` | tea-seller | 1 × Tea (1978). Omit the cup for the panning guide. | Pending |
| `ropes` | rope-shops | 2 × Rope (954). Omit both ropes and purchase two through the shared rope provider. | Pending |
| `vial` | jatix | 1 × Vial (229). Omit the empty vial for the barrel. | Pending |
| `pestle` | jatix | 1 × Pestle and mortar (233). Omit the tool for grinding charcoal. | Pending |
| `tinderbox` | tool-stores | 1 × Tinderbox (590). Omit the tinderbox. Require a paid shop transaction for the missing tool. | Pending |
| `gloves` | thessalia | 1 × Leather gloves (1059). No cut opal and no gloves. Start with boots. | Pending |
| `boots` | thessalia | 1 × Leather boots (1061). No cut opal and no boots. Start with gloves. | Pending |
| `opal` | level-one-soil | 1 × Cut opal (1609). No cut opal. Begin with gloves and boots, then use the trowel after exam one. | Pending |
| `charcoal` | training-soil | 1 × Charcoal (973). Omit charcoal to require training soil after the first exam. | Pending |
| `dig-mix` | bank | 1 × Unfinished mixture (705). Start with the permit, tied private winch, empty pack and banked mixture. | Pending |
| `dig-tied` | bank | 1 × Nitroglycerin (703). Start with the permit, banked liquid and one carried rope. Preserve it for the public shaft. | Pending |
