# Merlin’s Crystal · Preparation → King Arthur’s offer

<!-- merlin-food-gates:start -->

## Food verification

**Passed on `cfb3ab0` · 16 fresh passes.** 16/16 verified, 0 expected blocks, 0 failures, 0 without receipts. [Summary](../food-gates.json#L760-L787) · [Gate rules](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)

Starting in Catherby at journal 0, verify the prepared kit and then accept King Arthur’s offer in the same invocation. Reload at journal 1 with the kit intact. [Controller](../../../../tasks/quests/merlins-crystal.ts#L1925-L1936) · [Fixture matrix](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/suite.json#L3712-L3798) · [Reload](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L4035-L4042)

These synthetic fixtures run locally at 400 ms per tick. The runner reloads each saved checkpoint after restarting the world. [Local runner](../gates.py#L37-L95)

| Campaign seed | Candidate | Result | Pass | Block | Fail | No receipt | Current credit |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| [82595094282502](../food-gates.json#L501-L545) | `3f2fa39` | Earlier revision · pass | 16 | 0 | 0 | 0 | 0 |
| [271557893312267](../food-gates.json#L760-L804) | `cfb3ab0` | Passed | 16 | 0 | 0 | 0 | 16 |

Both stages must pass independently on matching inputs before the pair can run. [Pair checks](../gates.py#L100-L113)

### [clean · Clean control](../test-reports/clean.md#food-verification)

Carry the prepared loadout from Catherby through Arthur’s dialogue without restarting or changing the kit. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537) · [Pair](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L3471-L3481)

- Diagnostic pass on `3f2fa39` · prepare 52 → start 145 · Stage 1 at (2765, 3513, 0), 3 meals, 1 loaf. [Seed 128029096348915](../food-gates.json#L537)
- Fresh pass on `cfb3ab0` · prepare 50 → start 143 · Stage 1 at (2766, 3513, 0), 3 meals, 1 loaf. [Seed 196145867269135](../food-gates.json#L799)

### [H01 · Task switch](../test-reports/H01.md#food-verification)

Cancel fletching with its menu open and the backpack full. Close the menu without choosing a recipe and bank enough clutter for the kit. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537) · [Pair](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L3471-L3481)

- Diagnostic pass on `3f2fa39` · prepare 43 → start 136 · Stage 1 at (2764, 3515, 0), 3 meals, 1 loaf. [Seed 240812795210679](../food-gates.json#L534)
- Fresh pass on `cfb3ab0` · prepare 43 → start 137 · Stage 1 at (2765, 3513, 0), 3 meals, 1 loaf. [Seed 112424208306973](../food-gates.json#L790)

### [H02 · Late prior-task result](../test-reports/H02.md#food-verification)

Release the cancelled trainer’s result after the quest opens the bank. Verify that no extra fletching action consumes the retained log. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537) · [Release](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L3261-L3268) · [Pair](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L3471-L3481)

- Diagnostic pass on `3f2fa39` · prepare 42 → start 136 · Stage 1 at (2764, 3515, 0), 3 meals, 1 loaf. [Seed 121023639821077](../food-gates.json#L540)
- Fresh pass on `cfb3ab0` · prepare 43 → start 136 · Stage 1 at (2763, 3515, 0), 3 meals, 1 loaf. [Seed 133699171341250](../food-gates.json#L795)

### [N01 · Rejected approach](../test-reports/N01.md#food-verification)

Reject the first walk towards Arthur. Recover the approach before starting his dialogue. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L2657-L2734) · [Pair](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L3471-L3481)

- Diagnostic pass on `3f2fa39` · prepare 50 → start 153 · Stage 1 at (2764, 3515, 0), 3 meals, 1 loaf. [Seed 130399441049875](../food-gates.json#L541)
- Fresh pass on `cfb3ab0` · prepare 52 → start 156 · Stage 1 at (2765, 3514, 0), 3 meals, 1 loaf. [Seed 80472102863162](../food-gates.json#L801)

### [N02 · Movement with no effect](../test-reports/N02.md#food-verification)

Acknowledge the first walk without moving. Confirm the actual court position before accepting. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L2657-L2734) · [Pair](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L3471-L3481)

- Diagnostic pass on `3f2fa39` · prepare 52 → start 151 · Stage 1 at (2764, 3513, 0), 3 meals, 1 loaf. [Seed 114184873077037](../food-gates.json#L531)
- Fresh pass on `cfb3ab0` · prepare 53 → start 148 · Stage 1 at (2765, 3514, 0), 3 meals, 1 loaf. [Seed 214477432047813](../food-gates.json#L789)

### [T01 · Target temporarily unavailable](../test-reports/T01.md#food-verification)

Withhold the first bank booth interaction. Reopen the booth and verify the withdrawal before leaving. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537) · [Pair](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L3471-L3481)

- Diagnostic pass on `3f2fa39` · prepare 78 → start 172 · Stage 1 at (2762, 3513, 0), 3 meals, 1 loaf. [Seed 86850698067029](../food-gates.json#L543)
- Fresh pass on `cfb3ab0` · prepare 77 → start 170 · Stage 1 at (2765, 3513, 0), 3 meals, 1 loaf. [Seed 5488418228629](../food-gates.json#L792)

### [I01 · Backpack capacity](../test-reports/I01.md#food-verification)

Leave zero, one or two free slots around the carried supplies. Bank filler to make room for the missing items and keep the loaf. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537) · [Pack sizes](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L328-L331) · [Pair](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L3471-L3481)

- one-free · Diagnostic pass on `3f2fa39` · prepare 35 → start 128 · Stage 1 at (2764, 3515, 0), 3 meals, 1 loaf. [Seed 94848843340212](../food-gates.json#L532)
- two-free · Diagnostic pass on `3f2fa39` · prepare 35 → start 128 · Stage 1 at (2765, 3514, 0), 3 meals, 1 loaf. [Seed 240539688500724](../food-gates.json#L533)
- full · Diagnostic pass on `3f2fa39` · prepare 38 → start 132 · Stage 1 at (2761, 3514, 0), 3 meals, 1 loaf. [Seed 179226747556968](../food-gates.json#L538)
- full · Fresh pass on `cfb3ab0` · prepare 36 → start 129 · Stage 1 at (2765, 3513, 0), 3 meals, 1 loaf. [Seed 54074269523443](../food-gates.json#L796)
- two-free · Fresh pass on `cfb3ab0` · prepare 33 → start 127 · Stage 1 at (2766, 3513, 0), 3 meals, 1 loaf. [Seed 26520390538813](../food-gates.json#L800)
- one-free · Fresh pass on `cfb3ab0` · prepare 35 → start 128 · Stage 1 at (2765, 3514, 0), 3 meals, 1 loaf. [Seed 192994898045223](../food-gates.json#L802)

### [I02 · Empty bank and backpack](../test-reports/I02.md#food-verification)

Start with no bank stock, equipment, inventory or coins. Earn the purchase money, collect the supplies and verify the Baker’s three cakes and one loaf. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537) · [Pair](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L3471-L3481) · [Charge check](../gate_audit.py#L19-L40)

- Diagnostic pass on `3f2fa39` · prepare 1977 → start 2156 · Stage 1 at (2764, 3515, 0), 3 meals, 1 loaf. [Seed 222873822892701](../food-gates.json#L544)
- Fresh pass on `cfb3ab0` · prepare 1838 → start 2015 · Stage 1 at (2766, 3512, 0), 3 meals, 1 loaf. [Seed 232147374880798](../food-gates.json#L794)

The Baker charge matched the meal audit on the following runs. Handoff ticks are shown. [153 coins at tick 1838](../food-gates.json#L794)

### [D01 · Expired dialogue](../test-reports/D01.md#food-verification)

Hold the offer and expire the first response. Read the current choice before accepting. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L2657-L2734) · [Pair](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L3471-L3481)

- Diagnostic pass on `3f2fa39` · prepare 53 → start 152 · Stage 1 at (2765, 3514, 0), 3 meals, 1 loaf. [Seed 107176415523864](../food-gates.json#L545)
- Fresh pass on `cfb3ab0` · prepare 51 → start 150 · Stage 1 at (2764, 3515, 0), 3 meals, 1 loaf. [Seed 71048441370945](../food-gates.json#L791)

### [A01 · Acknowledgement without effect](../test-reports/A01.md#food-verification)

Acknowledge a bucket withdrawal without moving the bucket, then reject the next one. Retry until the backpack contains one bucket. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537) · [Pair](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L3471-L3481)

- Diagnostic pass on `3f2fa39` · prepare 86 → start 180 · Stage 1 at (2764, 3515, 0), 3 meals, 1 loaf. [Seed 183482855521034](../food-gates.json#L542)
- Fresh pass on `cfb3ab0` · prepare 87 → start 180 · Stage 1 at (2764, 3515, 0), 3 meals, 1 loaf. [Seed 202279746784893](../food-gates.json#L804)

### [R01 · Delayed receipt](../test-reports/R01.md#food-verification)

With two buckets banked, withhold the response after one arrives. Reconcile the inventory so the second stays banked. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537) · [Pair](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L3471-L3481)

- Diagnostic pass on `3f2fa39` · prepare 52 → start 146 · Stage 1 at (2762, 3516, 0), 3 meals, 1 loaf. [Seed 236706409390011](../food-gates.json#L536)
- Fresh pass on `cfb3ab0` · prepare 51 → start 144 · Stage 1 at (2765, 3514, 0), 3 meals, 1 loaf. [Seed 128510805259937](../food-gates.json#L803)

### [R02 · Stale state](../test-reports/R02.md#food-verification)

Hold state updates before banking and after the bucket transfer. Wait for a fresh frame before dispatching another action. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537) · [Pair](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L3471-L3481)

- Diagnostic pass on `3f2fa39` · prepare 59 → start 157 · Stage 1 at (2763, 3511, 0), 3 meals, 1 loaf. [Seed 82771059509921](../food-gates.json#L530)
- Fresh pass on `cfb3ab0` · prepare 59 → start 152 · Stage 1 at (2762, 3513, 0), 3 meals, 1 loaf. [Seed 2794309967642](../food-gates.json#L793)

### [C01 · Food reserve and health](../test-reports/C01.md#food-verification)

Start with one lobster and the quest loaf. Restore exactly two lobsters from the bank and preserve the loaf. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537) · [Pair](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L3471-L3481)

- Diagnostic pass on `3f2fa39` · prepare 49 → start 144 · Stage 1 at (2762, 3514, 0), 3 meals, 1 loaf. [Seed 204944928305883](../food-gates.json#L539)
- Fresh pass on `cfb3ab0` · prepare 50 → start 144 · Stage 1 at (2760, 3515, 0), 3 meals, 1 loaf. [Seed 27919639377468](../food-gates.json#L797)

### [Q01 · Checkpoint stop](../test-reports/Q01.md#food-verification)

Verify the first handoff at journal 0 and continue in the same invocation. Stop at Arthur’s handoff and verify saved journal 1. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537) · [Pair](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L3471-L3481) · [Stop](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/boundary.ts#L5-L18)

- Diagnostic pass on `3f2fa39` · prepare 51 → start 145 · Stage 1 at (2763, 3516, 0), 3 meals, 1 loaf. [Seed 116428005467108](../food-gates.json#L535)
- Fresh pass on `cfb3ab0` · prepare 50 → start 144 · Stage 1 at (2766, 3512, 0), 3 meals, 1 loaf. [Seed 249194140982317](../food-gates.json#L798)

<!-- merlin-food-gates:end -->
