# Merlin’s Crystal · Preparation

<!-- merlin-food-gates:start -->

## Food verification

**Passed on `cfb3ab0` · 14 fresh passes.** 14/14 verified, 0 expected blocks, 0 failures, 0 without receipts. [Summary](../food-gates.json#L629-L656) · [Gate rules](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)

At journal 0 in Catherby, equip a mace and carry a bucket, repellent, tinderbox, at least three meals and a reserved loaf. Reload before accepting the quest. [Controller](../../../../tasks/quests/merlins-crystal-supplies.ts#L11-L57) · [Fixture matrix](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/suite.json#L2119-L2185) · [Reload](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L3878-L3882)

These synthetic fixtures run locally at 400 ms per tick. The runner reloads each saved checkpoint after restarting the world. [Local runner](../gates.py#L37-L95)

| Campaign seed | Candidate | Result | Pass | Block | Fail | No receipt | Current credit |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| [7368](../food-gates.json#L199-L242) | `bf19cd0` | Replay · diagnostic | 6 | 0 | 0 | 8 | 0 |
| [37998283993419](../food-gates.json#L246-L289) | `f3a791e` | Earlier revision · fail | 8 | 0 | 0 | 6 | 0 |
| [77637449586915](../food-gates.json#L293-L335) | `3f2fa39` | Earlier revision · pass | 14 | 0 | 0 | 0 | 0 |
| [172910481077226](../food-gates.json#L549-L592) | `cfb3ab0` | Failed | 13 | 0 | 1 | 0 | 0 |
| [172910481077226](../food-gates.json#L596-L625) | `cfb3ab0` | Replay · diagnostic | 1 | 0 | 0 | 0 | 0 |
| [149676248874273](../food-gates.json#L629-L671) | `cfb3ab0` | Passed | 14 | 0 | 0 | 0 | 14 |

The runner marked the inputs as changed and awarded zero fresh passes. [Campaign 7368](../food-gates.json#L199-L227)

The runner marked the inputs as changed and awarded zero fresh passes. [Campaign 37998283993419](../food-gates.json#L246-L274)

### [clean · Clean control](../test-reports/clean.md#food-verification)

Use a stocked bank to complete the kit. Check the contents before starting the quest. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537)

- production-pack · Diagnostic pass on `f3a791e` · prepare 34 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 27771256766368](../food-gates.json#L276)
- bank-only · Diagnostic pass on `f3a791e` · prepare 50 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 182512195872773](../food-gates.json#L282)
- bank-only · Diagnostic pass on `3f2fa39` · prepare 50 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 274377634403338](../food-gates.json#L329)
- production-pack · Diagnostic pass on `3f2fa39` · prepare 32 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 251903428905892](../food-gates.json#L333)
- production-pack · Trial pass on `cfb3ab0` · prepare 35 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 14807944008321](../food-gates.json#L580)
- bank-only · Trial pass on `cfb3ab0` · prepare 50 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 21828106097053](../food-gates.json#L585)
- bank-only · Fresh pass on `cfb3ab0` · prepare 50 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 32449280431546](../food-gates.json#L667)
- production-pack · Fresh pass on `cfb3ab0` · prepare 32 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 48166601274637](../food-gates.json#L671)

No receipt for [bf19cd0 · 121077864581757](../food-gates.json#L236), [bf19cd0 · 97011710061050](../food-gates.json#L238).

### [H01 · Task switch](../test-reports/H01.md#food-verification)

Cancel fletching with its menu open and the backpack full. Close the menu without choosing a recipe and bank enough clutter for the kit. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537)

- Diagnostic replay pass on `bf19cd0` · prepare 41 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 274915522910088](../food-gates.json#L231)
- Diagnostic pass on `3f2fa39` · prepare 40 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 20493105631868](../food-gates.json#L335)
- Trial pass on `cfb3ab0` · prepare 42 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 191508849017808](../food-gates.json#L590)
- Fresh pass on `cfb3ab0` · prepare 39 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 67698624120593](../food-gates.json#L666)

No receipt for [f3a791e · 262949530015235](../food-gates.json#L287).

### [H02 · Late prior-task result](../test-reports/H02.md#food-verification)

Release the cancelled trainer’s result after the quest opens the bank. Verify that no extra fletching action consumes the retained log. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537) · [Release](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L3261-L3268)

- Diagnostic pass on `3f2fa39` · prepare 42 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 32872793413187](../food-gates.json#L334)
- Trial pass on `cfb3ab0` · prepare 40 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 257037640212531](../food-gates.json#L584)
- Fresh pass on `cfb3ab0` · prepare 42 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 38137496228709](../food-gates.json#L660)

No receipt for [bf19cd0 · 36694798075089](../food-gates.json#L241), [f3a791e · 27984503926004](../food-gates.json#L285).

### [T01 · Target temporarily unavailable](../test-reports/T01.md#food-verification)

Withhold the first bank booth interaction. Reopen the booth and verify the withdrawal before leaving. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537)

- Diagnostic replay pass on `bf19cd0` · prepare 75 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 209357374970266](../food-gates.json#L229)
- Diagnostic pass on `f3a791e` · prepare 78 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 85106441253708](../food-gates.json#L278)
- Diagnostic pass on `3f2fa39` · prepare 83 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 219043263852330](../food-gates.json#L322)
- Trial pass on `cfb3ab0` · prepare 77 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 95513691470159](../food-gates.json#L582)
- Fresh pass on `cfb3ab0` · prepare 77 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 209334955995892](../food-gates.json#L659)

### [I01 · Backpack capacity](../test-reports/I01.md#food-verification)

Leave zero, one or two free slots around the carried supplies. Bank filler to make room for the missing items and keep the loaf. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537) · [Pack sizes](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L328-L331)

- one-free · Diagnostic replay pass on `bf19cd0` · prepare 36 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 277383163542664](../food-gates.json#L234)
- two-free · Diagnostic pass on `3f2fa39` · prepare 36 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 127043677941114](../food-gates.json#L323)
- full · Diagnostic pass on `3f2fa39` · prepare 37 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 123770719579156](../food-gates.json#L324)
- one-free · Diagnostic pass on `3f2fa39` · prepare 35 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 250855854790240](../food-gates.json#L332)
- two-free · Trial pass on `cfb3ab0` · prepare 31 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 272006904496412](../food-gates.json#L583)
- full · Trial pass on `cfb3ab0` · prepare 37 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 56663864605482](../food-gates.json#L589)
- one-free · Trial pass on `cfb3ab0` · prepare 35 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 168230877120258](../food-gates.json#L591)
- full · Fresh pass on `cfb3ab0` · prepare 37 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 158169308468667](../food-gates.json#L658)
- two-free · Fresh pass on `cfb3ab0` · prepare 33 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 239890384430328](../food-gates.json#L663)
- one-free · Fresh pass on `cfb3ab0` · prepare 35 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 255407223293925](../food-gates.json#L669)

No receipt for [bf19cd0 · 92382423737659](../food-gates.json#L237), [bf19cd0 · 226656864368630](../food-gates.json#L239), [f3a791e · 69200455020626](../food-gates.json#L284), [f3a791e · 155503791121665](../food-gates.json#L286), [f3a791e · 101055810677352](../food-gates.json#L289).

### [I02 · Empty bank and backpack](../test-reports/I02.md#food-verification)

Start with no bank stock, equipment, inventory or coins. Earn the purchase money, collect the supplies and verify the Baker’s three cakes and one loaf. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537) · [Charge check](../gate_audit.py#L19-L40)

- Diagnostic replay pass on `bf19cd0` · prepare 2000 · Stage 0 at (2656, 3313, 0), 3 meals, 1 loaf. [Seed 218842368782695](../food-gates.json#L232)
- Diagnostic pass on `f3a791e` · prepare 1926 · Stage 0 at (2657, 3308, 0), 3 meals, 1 loaf. [Seed 170264473085486](../food-gates.json#L279)
- Diagnostic pass on `3f2fa39` · prepare 1879 · Stage 0 at (2654, 3313, 0), 3 meals, 1 loaf. [Seed 195320636541738](../food-gates.json#L325)
- Trial failure on `cfb3ab0` · prepare 2059 · Unverified. [Seed 86627258626868](../food-gates.json#L592)
- Diagnostic replay pass on `cfb3ab0` · prepare 1817 · Stage 0 at (2657, 3308, 0), 3 meals, 1 loaf. [Seed 86627258626868](../food-gates.json#L625)
- Fresh pass on `cfb3ab0` · prepare 2581 · Stage 0 at (2654, 3312, 0), 3 meals, 1 loaf. [Seed 103792384234051](../food-gates.json#L665)

The Baker shop did not open on either attempt. The stall supplied three meals at tick 1724 and one loaf before the verified loadout at tick 2059. The [stocked-shop assertion](../gate_audit.py) required a Baker transaction for the loaf, so the gate reset before reload. The next campaign kept that assertion and the same controller. [Fallback audit](../food-gates.json#L592)

Before the funding fix, the inventory charge and the meal audit disagreed. [153 charged, 0 recorded](../food-gates.json#L232) · [153 charged, 0 recorded](../food-gates.json#L279). The resolver reads the coin balance after funding. The fixture compares the recorded cost with the transaction. [Balance after funding](../../../../tasks/food.ts#L147-L171) · [Charge check](../gate_audit.py#L19-L40)

The Baker charge matched the meal audit on the following runs. Handoff ticks are shown. [153 coins at tick 1817](../food-gates.json#L625) · [153 coins at tick 2581](../food-gates.json#L665)

### [A01 · Acknowledgement without effect](../test-reports/A01.md#food-verification)

Acknowledge a bucket withdrawal without moving the bucket, then reject the next one. Retry until the backpack contains one bucket. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537)

- Diagnostic pass on `f3a791e` · prepare 87 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 200026542050946](../food-gates.json#L277)
- Diagnostic pass on `3f2fa39` · prepare 87 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 159989424178185](../food-gates.json#L327)
- Trial pass on `cfb3ab0` · prepare 87 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 153689881476882](../food-gates.json#L586)
- Fresh pass on `cfb3ab0` · prepare 89 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 100237515526812](../food-gates.json#L661)

No receipt for [bf19cd0 · 78020552241792](../food-gates.json#L242).

### [R01 · Delayed receipt](../test-reports/R01.md#food-verification)

With two buckets banked, withhold the response after one arrives. Reconcile the inventory so the second stays banked. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537)

- Diagnostic pass on `f3a791e` · prepare 51 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 126424364180725](../food-gates.json#L280)
- Diagnostic pass on `3f2fa39` · prepare 51 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 186033290641695](../food-gates.json#L328)
- Trial pass on `cfb3ab0` · prepare 53 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 7095082942784](../food-gates.json#L579)
- Fresh pass on `cfb3ab0` · prepare 50 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 36146793580493](../food-gates.json#L664)

No receipt for [bf19cd0 · 279833513527147](../food-gates.json#L235).

### [R02 · Stale state](../test-reports/R02.md#food-verification)

Hold state updates before banking and after the bucket transfer. Wait for a fresh frame before dispatching another action. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537)

- Diagnostic replay pass on `bf19cd0` · prepare 58 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 144108217596824](../food-gates.json#L230)
- Diagnostic pass on `3f2fa39` · prepare 56 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 135311864998054](../food-gates.json#L326)
- Trial pass on `cfb3ab0` · prepare 58 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 119880629936202](../food-gates.json#L587)
- Fresh pass on `cfb3ab0` · prepare 62 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 280651807018301](../food-gates.json#L662)

No receipt for [f3a791e · 214109791921949](../food-gates.json#L288).

### [C01 · Food reserve and health](../test-reports/C01.md#food-verification)

Start with one lobster and the quest loaf. Restore exactly two lobsters from the bank and preserve the loaf. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537)

- Diagnostic pass on `f3a791e` · prepare 50 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 276862762039498](../food-gates.json#L281)
- Diagnostic pass on `3f2fa39` · prepare 48 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 240417848655988](../food-gates.json#L331)
- Trial pass on `cfb3ab0` · prepare 51 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 6614928448859](../food-gates.json#L588)
- Fresh pass on `cfb3ab0` · prepare 48 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 31167812125248](../food-gates.json#L670)

No receipt for [bf19cd0 · 71098861190050](../food-gates.json#L240).

### [Q01 · Checkpoint stop](../test-reports/Q01.md#food-verification)

Stop at the verified inventory handoff. Check that quest acceptance has not advanced the journal. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L450-L537) · [Stop](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/boundary.ts#L5-L18)

- Diagnostic replay pass on `bf19cd0` · prepare 50 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 74438937057476](../food-gates.json#L233)
- Diagnostic pass on `f3a791e` · prepare 50 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 247727972679426](../food-gates.json#L283)
- Diagnostic pass on `3f2fa39` · prepare 50 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 83690899108448](../food-gates.json#L330)
- Trial pass on `cfb3ab0` · prepare 50 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 259521723437206](../food-gates.json#L581)
- Fresh pass on `cfb3ab0` · prepare 50 · Stage 0 at (2807, 3441, 0), 3 meals, 1 loaf. [Seed 40233732951732](../food-gates.json#L668)

<!-- merlin-food-gates:end -->
