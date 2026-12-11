# Merlin’s Crystal · Outbound crate

<!-- merlin-food-gates:start -->

## Food verification

**Passed on `cfb3ab0` · 11 fresh passes.** 11/11 verified, 0 expected blocks, 0 failures, 0 without receipts. [Summary](../food-gates.json#L717-L744) · [Gate rules](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)

At journal 3 in Catherby, hide in crate 63 and verify the interior at (2778, 9839, 0). Reload there before the voyage advances. [Controller](../../../../tasks/quests/merlins-crystal.ts#L215-L276) · [Fixture matrix](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/suite.json#L2364-L2430) · [Reload](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L3883-L3887)

These synthetic fixtures run locally at 400 ms per tick. The runner reloads each saved checkpoint after restarting the world. [Local runner](../gates.py#L37-L95)

| Campaign seed | Candidate | Result | Pass | Block | Fail | No receipt | Current credit |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| [194671741534355](../food-gates.json#L381-L421) | `3f2fa39` | Earlier revision · fail | 10 | 0 | 1 | 0 | 0 |
| [194671741534355](../food-gates.json#L425-L454) | `3f2fa39` | Replay · diagnostic | 1 | 0 | 0 | 0 | 0 |
| [187493002596](../food-gates.json#L458-L497) | `3f2fa39` | Earlier revision · pass | 11 | 0 | 0 | 0 | 0 |
| [132593397230687](../food-gates.json#L717-L756) | `cfb3ab0` | Passed | 11 | 0 | 0 | 0 | 11 |

### [clean · Clean control](../test-reports/clean.md#food-verification)

Board from a mapped approach. Confirm the interior and the saved destination. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L1427-L1533)

- mapped · Diagnostic pass on `3f2fa39` · board-outbound 23 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 147960812439101](../food-gates.json#L412)
- alternate · Diagnostic pass on `3f2fa39` · board-outbound 26 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 229541212678468](../food-gates.json#L417)
- alternate · Diagnostic pass on `3f2fa39` · board-outbound 22 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 88757624911673](../food-gates.json#L491)
- mapped · Diagnostic pass on `3f2fa39` · board-outbound 21 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 48434785130980](../food-gates.json#L493)
- alternate · Fresh pass on `cfb3ab0` · board-outbound 23 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 201615818099758](../food-gates.json#L750)
- mapped · Fresh pass on `cfb3ab0` · board-outbound 24 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 52538516079401](../food-gates.json#L752)

### [N01 · Rejected approach](../test-reports/N01.md#food-verification)

Reject the first Hide-in action. Retry from the other approach and verify entry. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L1427-L1533)

- Diagnostic pass on `3f2fa39` · board-outbound 26 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 95359616367495](../food-gates.json#L415)
- Diagnostic pass on `3f2fa39` · board-outbound 28 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 8052364981373](../food-gates.json#L497)
- Fresh pass on `cfb3ab0` · board-outbound 28 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 32930032164792](../food-gates.json#L751)

### [N02 · Movement with no effect](../test-reports/N02.md#food-verification)

Acknowledge Hide-in without opening the prompt. Retry from the alternate approach and confirm entry. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L1427-L1533)

- Diagnostic pass on `3f2fa39` · board-outbound 33 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 69971627195630](../food-gates.json#L421)
- Diagnostic pass on `3f2fa39` · board-outbound 32 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 134893885709374](../food-gates.json#L487)
- Fresh pass on `cfb3ab0` · board-outbound 33 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 277489853049176](../food-gates.json#L748)

### [T01 · Target temporarily unavailable](../test-reports/T01.md#food-verification)

Hide the crate from the first interaction. Use the restored target from the other approach. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L1427-L1533)

- Diagnostic pass on `3f2fa39` · board-outbound 26 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 72810481771347](../food-gates.json#L413)
- Diagnostic pass on `3f2fa39` · board-outbound 27 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 183198106440701](../food-gates.json#L494)
- Fresh pass on `cfb3ab0` · board-outbound 28 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 103929229998143](../food-gates.json#L747)

### [D01 · Expired dialogue](../test-reports/D01.md#food-verification)

Expire the first Yes response. Read the current page and verify the boarding choice. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L1427-L1533)

- Diagnostic pass on `3f2fa39` · board-outbound 26 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 62005431931405](../food-gates.json#L414)
- Diagnostic pass on `3f2fa39` · board-outbound 29 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 205427739086984](../food-gates.json#L488)
- Fresh pass on `cfb3ab0` · board-outbound 28 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 274658282624148](../food-gates.json#L746)

### [A01 · Acknowledgement without effect](../test-reports/A01.md#food-verification)

Acknowledge Yes without effect, then reject it. Verify the real dialogue sequence before boarding. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L1427-L1533)

- Diagnostic pass on `3f2fa39` · board-outbound 40 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 131278703797227](../food-gates.json#L419)
- Diagnostic pass on `3f2fa39` · board-outbound 38 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 33905113098695](../food-gates.json#L495)
- Fresh pass on `cfb3ab0` · board-outbound 38 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 229389936711870](../food-gates.json#L749)

### [R01 · Delayed receipt](../test-reports/R01.md#food-verification)

Withhold the response after the player enters the crate. Verify the interior and the saved Catherby destination without repeating the crossing. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L1427-L1533)

- Diagnostic pass on `3f2fa39` · board-outbound 22 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 220046167624126](../food-gates.json#L411)
- Diagnostic pass on `3f2fa39` · board-outbound 23 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 230344932023350](../food-gates.json#L492)
- Fresh pass on `cfb3ab0` · board-outbound 24 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 2322164181992](../food-gates.json#L753)

### [R02 · Stale state](../test-reports/R02.md#food-verification)

Hold state before Hide-in and after the boarding dialogue. Wait for fresh state at both cuts. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L1427-L1533)

- Diagnostic pass on `3f2fa39` · board-outbound 29 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 154849430229922](../food-gates.json#L418)
- Diagnostic pass on `3f2fa39` · board-outbound 30 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 9273377269372](../food-gates.json#L490)
- Fresh pass on `cfb3ab0` · board-outbound 30 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 222614979653531](../food-gates.json#L756)

### [C01 · Food reserve and health](../test-reports/C01.md#food-verification)

Seed 12 HP. Eat one lobster to reach 24 HP before boarding and keep the bread. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L1427-L1533)

- Diagnostic failure on `3f2fa39` · — · Unverified. [Seed 274201609618618](../food-gates.json#L420)
- Diagnostic replay pass on `3f2fa39` · board-outbound 24 · Stage 3 at (2778, 9839, 0), 11 meals, 1 loaf, destination 45911409. [Seed 274201609618618](../food-gates.json#L454)
- Diagnostic pass on `3f2fa39` · board-outbound 25 · Stage 3 at (2778, 9839, 0), 11 meals, 1 loaf, destination 45911409. [Seed 175189401472191](../food-gates.json#L489)
- Fresh pass on `cfb3ab0` · board-outbound 25 · Stage 3 at (2778, 9839, 0), 11 meals, 1 loaf, destination 45911409. [Seed 81899797825781](../food-gates.json#L755)

The first C01 launch requested 12 HP and loaded at 45 HP. The entry check stopped it before dispatch. [Fixture and observed health](../food-gates.json#L420) The [baseline generator](../../../../../sdk/test/utils/save-generator.ts#L308-L320) writes the skill level. The [boarding runner](../board-gate.py) uses the [archived generator](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/sdk/test/utils/save-generator.ts#L319-L326) for setup and records its checksum separately. [The same seed](../food-gates.json#L454) then loaded 12 HP, reached 24 HP and passed reload.

### [Q01 · Checkpoint stop](../test-reports/Q01.md#food-verification)

Stop at the crate interior. Confirm the saved destination before starting the voyage. [Assertions](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/adapter.py#L1427-L1533) · [Stop](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/boundary.ts#L5-L18)

- Diagnostic pass on `3f2fa39` · board-outbound 24 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 280210858673529](../food-gates.json#L416)
- Diagnostic pass on `3f2fa39` · board-outbound 23 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 189666702414117](../food-gates.json#L496)
- Fresh pass on `cfb3ab0` · board-outbound 23 · Stage 3 at (2778, 9839, 0), 12 meals, 1 loaf, destination 45911409. [Seed 224348133726557](../food-gates.json#L754)

<!-- merlin-food-gates:end -->
