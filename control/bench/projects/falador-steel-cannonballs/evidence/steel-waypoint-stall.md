# Steel empty-bank recovery stalled on the return from mining

**Unverified. Zero credit.** [Observed gate and movement dispatches](steel-waypoint-stall.json) from the [death-empty fixture](../faults.py) show an unsuccessful walk on the return trip. The controller had collected one iron ore and two coal on its second life. The pre-failure inventory also included a replacement bronze pickaxe.

The [candidate](https://github.com/notdiogenes/rs-sdk/commit/3449b2a79d5eaab4a72b0b9e78dfd392539546c2) ran on [engine e3b9514](https://github.com/notdiogenes/rs-sdk/commit/e3b95144002a088bfb90ad05059970122ac3e6da) with campaign seed **169827105511034** and fixture seed **3179687405749**.

| Client tick | Observation |
| --- | --- |
| 187 | Lite dispatched a walk from (3054, 3283) to (3053, 3302) while the bag was empty. |
| 1262 | Returning with the ore, the controller requested Open on gate 1553 at (3053, 3283). |
| 1269 | Lite rejected the walk from (3054, 3283) to (3053, 3302). |
| 1273, 1281, 1297, 1329, 1393, 1521 | Repeated attempts from (3053, 3283) to the same destination returned `client_rejected` with “Failed to walk”. |

## Targeted replay

Run in the prepared candidate checkout with the corresponding packed engine and an unused output directory.

```sh
python3 control/bench/script-project/main.py run \
  control/bench/projects/falador-steel-cannonballs/suite.json steel "$OUTPUT" \
  --engine "$ENGINE" --seed 169827105511034 --fixture-seed 3179687405749
```

This incident requires direct checks at the affected gate if the selected mining route changes. A different route can complete the recipe without reaching the same failed movement.
