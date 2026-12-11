# Merlin’s Crystal · King Arthur’s offer

<!-- merlin-food-gates:start -->

## Food verification

**Passed on `cfb3ab0` · 10 fresh passes.** 10/10 verified, 0 expected blocks, 0 failures, 0 without receipts. [Summary](../food-gates.json#L675-L702) · [Gate rules](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)

With a stocked kit and untouched journal, accept King Arthur’s offer in Camelot. Reload at journal 1 with the same inventory, gear and quest points. [Controller](../../../../tasks/quests/merlins-crystal.ts#L1806-L1829) · [Fixture matrix](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/suite.json#L2187-L2248) · [Reload](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L4035-L4042)

These synthetic fixtures run locally at 400 ms per tick. The runner reloads each saved checkpoint after restarting the world. [Local runner](../gates.py#L37-L95)

| Campaign seed | Candidate | Result | Pass | Block | Fail | No receipt | Current credit |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| [122100796065143](../food-gates.json#L339-L377) | `3f2fa39` | Earlier revision · pass | 10 | 0 | 0 | 0 | 0 |
| [95942841940092](../food-gates.json#L675-L713) | `cfb3ab0` | Passed | 10 | 0 | 0 | 0 | 10 |

The controller checks the stocked kit without taking preparation actions. Only the start handoff counts here. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L2657-L2667)

### [clean · Clean control](../test-reports/clean.md#food-verification)

Approach Arthur with the prepared kit. Finish the offer dialogue once and check journal 1. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L2657-L2734)

- mapped · Diagnostic pass on `3f2fa39` · start 37 · Stage 1 at (2765, 3512, 0), 12 meals, 1 loaf. [Seed 34136185274188](../food-gates.json#L368)
- alternate · Diagnostic pass on `3f2fa39` · start 40 · Stage 1 at (2762, 3512, 0), 12 meals, 1 loaf. [Seed 150383412529263](../food-gates.json#L370)
- mapped · Fresh pass on `cfb3ab0` · start 35 · Stage 1 at (2764, 3515, 0), 12 meals, 1 loaf. [Seed 254149800131052](../food-gates.json#L704)
- alternate · Fresh pass on `cfb3ab0` · start 37 · Stage 1 at (2764, 3515, 0), 12 meals, 1 loaf. [Seed 232307732625075](../food-gates.json#L712)

### [N01 · Rejected approach](../test-reports/N01.md#food-verification)

Reject the first walk towards Arthur. Recover the approach before starting his dialogue. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L2657-L2734)

- Diagnostic pass on `3f2fa39` · start 61 · Stage 1 at (2761, 3513, 0), 12 meals, 1 loaf. [Seed 115007805795953](../food-gates.json#L376)
- Fresh pass on `cfb3ab0` · start 60 · Stage 1 at (2766, 3512, 0), 12 meals, 1 loaf. [Seed 67652909818679](../food-gates.json#L707)

### [N02 · Movement with no effect](../test-reports/N02.md#food-verification)

Acknowledge the first walk without moving. Confirm the actual court position before accepting. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L2657-L2734)

- Diagnostic pass on `3f2fa39` · start 62 · Stage 1 at (2763, 3514, 0), 12 meals, 1 loaf. [Seed 248411863083979](../food-gates.json#L369)
- Fresh pass on `cfb3ab0` · start 62 · Stage 1 at (2762, 3516, 0), 12 meals, 1 loaf. [Seed 127369721694503](../food-gates.json#L709)

### [T01 · Target temporarily unavailable](../test-reports/T01.md#food-verification)

Hide Arthur on the first lookup. Rescan and talk to him after he returns. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L2657-L2734)

- Diagnostic pass on `3f2fa39` · start 40 · Stage 1 at (2764, 3513, 0), 12 meals, 1 loaf. [Seed 165290855676402](../food-gates.json#L372)
- Fresh pass on `cfb3ab0` · start 40 · Stage 1 at (2764, 3514, 0), 12 meals, 1 loaf. [Seed 197962348309877](../food-gates.json#L713)

### [D01 · Expired dialogue](../test-reports/D01.md#food-verification)

Hold the offer and expire the first response. Read the current choice before accepting. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L2657-L2734)

- Diagnostic pass on `3f2fa39` · start 44 · Stage 1 at (2760, 3514, 0), 12 meals, 1 loaf. [Seed 93368991474437](../food-gates.json#L375)
- Fresh pass on `cfb3ab0` · start 42 · Stage 1 at (2766, 3512, 0), 12 meals, 1 loaf. [Seed 80586440529531](../food-gates.json#L710)

### [A01 · Acknowledgement without effect](../test-reports/A01.md#food-verification)

Acknowledge the first acceptance without effect, then reject the next attempt. Verify that the quest advances once. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L2657-L2734)

- Diagnostic pass on `3f2fa39` · start 46 · Stage 1 at (2765, 3515, 0), 12 meals, 1 loaf. [Seed 1125213271828](../food-gates.json#L373)
- Fresh pass on `cfb3ab0` · start 43 · Stage 1 at (2764, 3516, 0), 12 meals, 1 loaf. [Seed 43845574865538](../food-gates.json#L706)

### [R01 · Delayed receipt](../test-reports/R01.md#food-verification)

Withhold the Continue result after the journal advances. Finish the dialogue without accepting the offer twice. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L2657-L2734)

- Diagnostic pass on `3f2fa39` · start 36 · Stage 1 at (2763, 3514, 0), 12 meals, 1 loaf. [Seed 163562111910691](../food-gates.json#L377)
- Fresh pass on `cfb3ab0` · start 37 · Stage 1 at (2762, 3515, 0), 12 meals, 1 loaf. [Seed 211326920395808](../food-gates.json#L711)

### [R02 · Stale state](../test-reports/R02.md#food-verification)

Hold frames at the first choice and on the accepted journal page. Wait for fresh state before continuing. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L2657-L2734)

- Diagnostic pass on `3f2fa39` · start 43 · Stage 1 at (2764, 3514, 0), 12 meals, 1 loaf. [Seed 35640040732986](../food-gates.json#L374)
- Fresh pass on `cfb3ab0` · start 43 · Stage 1 at (2763, 3515, 0), 12 meals, 1 loaf. [Seed 280732564568166](../food-gates.json#L705)

### [Q01 · Checkpoint stop](../test-reports/Q01.md#food-verification)

Stop after the journal reaches stage 1. Verify that the saved account has not advanced to the next briefing. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L2657-L2734) · [Stop](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/boundary.ts#L5-L18)

- Diagnostic pass on `3f2fa39` · start 36 · Stage 1 at (2766, 3514, 0), 12 meals, 1 loaf. [Seed 58797812130964](../food-gates.json#L371)
- Fresh pass on `cfb3ab0` · start 35 · Stage 1 at (2764, 3515, 0), 12 meals, 1 loaf. [Seed 74568783999918](../food-gates.json#L708)

<!-- merlin-food-gates:end -->
