# Priest in Peril supply diagnostics

Each [fixture](suite.json) starts on a separate local account. The [adapter](adapter.py) runs the ordinary controller through reward and reload. The source checks cover actual item counts before use. The tests below require fresh runs. Earlier [simulation evidence](../../../evidence/dt/east/README.md) informed the selectors but gives these cases zero credit.

```sh
python3 control/bench/script-project/main.py run control/bench/projects/priest-in-peril/supply/suite.json supply-finish "$(mktemp -d)/supply" --engine . --lockstep --seed 216 --case priest-bucket
```

Select a case below. Use `--realtime` in place of `--lockstep` only for a specific timing question. The unresolved scenario decisions prevent a full campaign. Use the [primary project](../README.md) for checkpoint and adjacent-pair qualification.

| Case | Source | Required condition | Status |
| --- | --- | --- | --- |
| `clean` | Stocked | Start with the full allocation and no item fault. | Pending |
| `priest-bucket` | catherby | 1 × Bucket (1925). Only essence and sharks are banked. Pick up the missing bucket at Catherby. | Pending |
| `priest-food` | baker | 2 × Cake (1891). Protect the banked bucket. Earn coins and buy exactly two cakes. | Pending |
| `priest-essence` | mine-essence-bank | 23 × Unnoted rune essence (1436). Start with no essence. Complete Rune Mysteries, bank fifty, then carry the first 23 to Roald. | Pending |
