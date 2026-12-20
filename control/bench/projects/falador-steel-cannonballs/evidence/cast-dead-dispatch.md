# Failed recovery in cast, death-empty

**Failed C01 and I02. Zero credit.** The [saved observations](cast-dead-dispatch.json) include a coal mining dispatch after the player died. This fails [same-run death recovery](../../../../../docs/agents/script-project.md#test-death-and-catastrophic-loss) even if the script later casts cannonballs. The local server injected one furnace death. The mining death happened in combat.

The [fixture](../faults.py) ran as case 001 on [candidate 3449b2a](https://github.com/notdiogenes/rs-sdk/commit/3449b2a79d5eaab4a72b0b9e78dfd392539546c2) against [engine e3b9514](https://github.com/notdiogenes/rs-sdk/commit/e3b95144002a088bfb90ad05059970122ac3e6da). Campaign seed **220659381535066** and fixture seed **39474434853309** identify this run.

| Client tick | Life | Observed effect |
| --- | --- | --- |
| 63 | 2 | Respawned empty after loss of the carried steel, mould and worn pickaxe. |
| 439 | 2 | Recorded a replacement mould from Nulodion. |
| 558 | 2 | Bank held one set of notes and one mould. |
| 867 | 2 | Obtained a replacement pickaxe in Lumbridge Castle. |
| 1158 | 2 | Acquired one iron ore at Al Kharid. |
| 1177 | 2 | Sent two scans with 1 HP. The next update reported death at 0 HP. The SDK dispatched Mine on coal rock 2097 at (3304, 3300) while dead. |
| 1178 | 2 | Controller detected the lost life. |
| 1184 | 3 | Respawned with iron and pickaxe. |
| 1417 | 3 | Verified one iron, the mould and notes in the bank. |

## Replay

From a prepared candidate checkout, supply the path of the corresponding packed engine checkout in `ENGINE` and an unused output path in `OUTPUT`.

```sh
python3 control/bench/script-project/main.py run \
  control/bench/projects/falador-steel-cannonballs/suite.json cast "$OUTPUT" \
  --engine "$ENGINE" --seed 220659381535066 --fixture-seed 39474434853309
```

Combat timing can vary. The deterministic [task test](../../../../tasks/gather-ore.test.ts) changes the player state during the second scan on tick 1177. A targeted replay must be followed by a fresh campaign before qualification.
