# Merlin’s Crystal · Initial preparation

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#initial-preparation-evidence) · [Run JSON](../prepare-runs.json) · [Reports by test](../test-reports/README.md)

Start in Catherby with journal stage 0. Bring a worn mace, at least three meals, bread, a tinderbox, insect repellent, and an empty bucket. The controller banks clutter, uses stocked supplies where available, and sources missing supplies in game. The bench stops before quest acceptance. [Preparation controller](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/tasks/quests/merlins-crystal-supplies.ts#L115) · [Preparation fixture matrix](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/bench/projects/merlins-crystal/suite.json#L283) · [Preparation assertions](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/bench/projects/merlins-crystal/adapter.py#L360)

## Gate result

**14/14 fresh passes, 0 failures, 0 expected blocks.** Each independent account reloaded at journal stage 0 with the equipped mace, supplies, food, and original quest points. Candidate `3768ddb` and campaign seed `81199025277287`. [Run JSON](../prepare-runs.json)

Elapsed time includes world startup, preparation, and the checkpoint reload. [Run JSON](../prepare-runs.json)

## Tests and results

### Clean controls · Stocked bank and full production pack

Start once with an empty backpack and stocked bank, and once with the same 28-slot mix of production stock and quest supplies as the task-switch fixtures. The second start has no inherited menu, so it establishes the expected deposits and prepared pack for comparison. [Preparation controller](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/tasks/quests/merlins-crystal-supplies.ts#L115) · [Preparation fixture matrix](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/bench/projects/merlins-crystal/suite.json#L283) · [Preparation assertions](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/bench/projects/merlins-crystal/adapter.py#L360)

**Passed.** The controller drew the four supplies and three lobsters from the bank, then equipped adamant mace 1430. Reloaded at `(2807, 3441, 0)` with journal stage 0. [35.805 s · seed 6207396252099](../prepare-runs.json#L70)

**Passed.** The controller banked 3 × cabbage (1965) to fit the food and mace, and preserved the carried quest items. Reloaded at `(2807, 3441, 0)` with journal stage 0. [24.788 s · seed 229640360882507](../prepare-runs.json#L1079)

### H01 · A fletching menu and a full backpack carry over

Run the artisan trainer with a knife and logs. Forward the item-on-item operation so the game opens the arrow-shaft menu, then hold its result and cancel the trainer. A task switch can leave the menu and production stock on the same attached client. The quest must close the menu without choosing a recipe and bank the same clutter as the fresh-client control. [Previous production task](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/bench/projects/merlins-crystal/prepare-prior-task.ts#L56) · [Preparation controller](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/tasks/quests/merlins-crystal-supplies.ts#L115) · [Preparation assertions](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/bench/projects/merlins-crystal/adapter.py#L360)

**Passed.** The 28-slot character showed the production menu at tick 9. The old process stopped before the quest launched. The quest closed the menu at tick 12, banked 3 × cabbage (1965), and preserved the log and Fletching experience. Reloaded at `(2807, 3441, 0)` with journal stage 0. [27.500 s · seed 186346557615160](../prepare-runs.json#L2952)

### H02 · A prior fletching result arrives after the switch

Hold the successful result of using the knife on logs after the menu appears. Cancel the old execution scope, launch the quest, then release that result once the quest has opened the bank. This tests whether a late result can trigger a former task’s next action or count as completion for the quest. [Held response and cancellation](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/bench/projects/merlins-crystal/prepare-prior-task.ts#L46) · [Preparation assertions](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/bench/projects/merlins-crystal/adapter.py#L360)

**Passed.** The fixture released the result at tick 27 after the old scope had been cancelled and the gateway had disconnected it. No recipe dispatched, the log and Fletching experience were preserved, and the quest produced its own handoff at tick 42. Reloaded at `(2807, 3441, 0)` with journal stage 0. [28.481 s · seed 104927591776678](../prepare-runs.json#L1910)

### T01 · The first bank booth interaction reports no target

Withhold the first Use-quickly action on bank booth 2213 at `(2807, 3442, 0)` and return `target_not_found`. The follow-up lookup can use the same mapped booth once the target becomes available. [Catherby bank booth 2213](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/server/content/maps/m43_53.jm2#L6033) · [Intercepted booth operation](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/bench/projects/merlins-crystal/prepare-bank-faults.ts#L77) · [Preparation assertions](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/bench/projects/merlins-crystal/adapter.py#L360)

**Passed.** The first request at tick 15 did not open the bank. The controller reread state and opened the same booth at tick 42 on the next attempt. Reloaded at `(2807, 3441, 0)` with journal stage 0. [45.342 s · seed 273711239484934](../prepare-runs.json#L573)

### I01 · Make room with two, one, and zero free slots

Start with one lobster, bread, a tinderbox, an iron mace, and a mixture of grain and cabbage. Change only the filler and starting capacity. The controller must make room for the remaining supplies and food by banking filler and equipping the mace. [Preparation fixture matrix](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/bench/projects/merlins-crystal/suite.json#L283) · [Preparation assertions](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/bench/projects/merlins-crystal/adapter.py#L360)

**Passed.** Started with 2 free slots, banked 2 × cabbage (1965), and finished with 1 free slots, three lobsters, and the worn iron mace. Reloaded at `(2807, 3441, 0)` with journal stage 0. [24.981 s · seed 223252757279682](../prepare-runs.json#L1708)

**Passed.** Started with 1 free slots, banked 3 × grain (1947), and finished with 1 free slots, three lobsters, and the worn iron mace. Reloaded at `(2807, 3441, 0)` with journal stage 0. [26.911 s · seed 142691638475511](../prepare-runs.json#L1504)

**Passed.** Started with 0 free slots, banked 4 × cabbage (1965), and finished with 1 free slots, three lobsters, and the worn iron mace. Reloaded at `(2807, 3441, 0)` with journal stage 0. [26.077 s · seed 168486136400756](../prepare-runs.json#L1300)

### I02 · Prepare with an empty bank, empty backpack, and zero coins

Seed a trained character with no bank stock, worn gear, items, or coins. The character must fund its own preparation and acquire the kit through normal gameplay. This checks the fallback used when a prior task or the bank supplies nothing. [Preparation controller](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/tasks/quests/merlins-crystal-supplies.ts#L115) · [Empty-bank acquisition requirements](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/bench/projects/merlins-crystal/adapter.py#L312)

**Passed.** The controller earned 249 coins, picked up repellent at `(2807, 3450, 0)` and the bucket at `(2766, 3441, 0)`. It bought and equipped Flynn’s iron mace, bought one tinderbox from Arhein, and bought one bread and 3 cakes from the baker. The four purchases cost 229 coins in total. Reloaded at `(2656, 3314, 0)` with journal stage 0. [635.069 s · seed 175217432892571](../prepare-runs.json#L3700)

### A01 · Bucket withdrawal is acknowledged without effect, then rejected

Return a success result for the first bucket withdrawal without forwarding it, then return `client_rejected` for the second. The controller needs inventory proof because both results leave the bucket in the bank. [SDK action results](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/AGENTS.md#L489) · [Intercepted bucket withdrawals](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/bench/projects/merlins-crystal/prepare-bank-faults.ts#L89) · [Preparation assertions](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/bench/projects/merlins-crystal/adapter.py#L360)

**Passed.** The two intercepted requests at ticks 18 and 36 left the carried count at zero. After two retries the real withdrawal at tick 54 brought the count to one. Reloaded at `(2807, 3441, 0)` with journal stage 0. [49.686 s · seed 192526329097984](../prepare-runs.json#L277)

### R01 · The bucket arrives before the withdrawal returns a timeout

Start with two buckets in the bank. Forward the withdrawal for one bucket, wait for it to reach the backpack, then return a synthetic timeout. A committed bank transfer can be visible before the action result, so the controller must read inventory before repeating it. [Committed bucket transfer before timeout](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/bench/projects/merlins-crystal/prepare-bank-faults.ts#L98) · [Preparation assertions](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/bench/projects/merlins-crystal/adapter.py#L360)

**Passed.** The transfer began at tick 19 and the bucket appeared at tick 21. The controller carried one bucket and left the other banked without a retry. Reloaded at `(2807, 3441, 0)` with journal stage 0. [31.658 s · seed 126011563943163](../prepare-runs.json#L3453)

### R02 · State stalls before banking and after the bucket transfer

Hold incoming SDK frames for 1.4 seconds at each cut. The fixture rejects mutation attempts while the controller lacks current state. This exercises a paused observation feed while the world continues ticking and the transfer can still complete. [World-state hold](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/bench/projects/merlins-crystal/prepare-bank-faults.ts#L70) · [Preparation assertions](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/bench/projects/merlins-crystal/adapter.py#L360)

**Passed.** The two holds withheld 3 and 4 frames. State resumed at ticks 11 and 28, with the bucket visible after the second hold. No mutation dispatched during either hold. Reloaded at `(2807, 3441, 0)` with journal stage 0. [36.269 s · seed 140469225191618](../prepare-runs.json#L2457)

### C01 · Restore the combat food reserve while keeping the bread

Start with one lobster and the quest bread in the backpack. The account is below the three-meal requirement, so the controller must replenish food from the bank before leaving preparation. [Preparation controller](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/tasks/quests/merlins-crystal-supplies.ts#L115) · [Preparation assertions](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/bench/projects/merlins-crystal/adapter.py#L360)

**Passed.** The controller withdrew two lobsters, finished with three, and kept the one bread. Reloaded at `(2807, 3441, 0)` with journal stage 0. [31.590 s · seed 242055018754373](../prepare-runs.json#L2742)

### Q01 · Stop as soon as the prepared loadout is verified

Run the normal quest controller with the bench cut set to the first preparation handoff. The save must preserve the prepared character before King Arthur acceptance. [Checkpoint stop](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/bench/projects/merlins-crystal/boundary.ts#L14) · [Preparation assertions](https://github.com/notdiogenes/rs-sdk/blob/3768ddb7cc45042fbb677b9c5f7b9594b398b525/control/bench/projects/merlins-crystal/adapter.py#L360)

**Passed.** The controller exited with code 75 after the loadout handoff at tick 51. The world restarted from the saved journal and loadout. Reloaded at `(2807, 3441, 0)` with journal stage 0. [33.555 s · seed 245530497490137](../prepare-runs.json#L870)

## Earlier runs and verification

| Earlier fixture | Result | Evidence |
| --- | --- | --- |
| `i02-prepare` | Replay pass. The character prepared and reloaded with journal stage 0. | [Run record](../prepare-runs.json#L3956) |
| `a01-prepare` | Replay pass. The character prepared and reloaded with journal stage 0. | [Run record](../prepare-runs.json#L4175) |
| `r02-prepare` | Replay pass. The character prepared and reloaded with journal stage 0. | [Run record](../prepare-runs.json#L4530) |
| `h02-prepare` | Failed. The old runner treated gateway preemption as a terminal disconnect, so the held result did not settle under the fixture. The corrected fixture records delivery after preemption. | [Run record](../prepare-runs.json#L4872) |
| `h02-prepare` | Replay pass. The character prepared and reloaded with journal stage 0. | [Run record](../prepare-runs.json#L5177) |

Earlier runs contributed zero fresh gate credit. The original archive retains the stocked and empty-bank runs and the pickup, route, and reload failures. [Earlier preparation archive](https://github.com/notdiogenes/rs-sdk/blob/d6ee92cfda88ede1ff2fb41f247536cdb071fc8f/control/bench/projects/merlins-crystal/preparation-replays.json) · [Run JSON](../prepare-runs.json)

All 168 quest unit tests and seven bench unit tests passed. Two opt-in bench tests were skipped. The root typecheck reported the same 21 diagnostics as the baseline. [Run JSON](../prepare-runs.json)
