# Fire feather

## Fresh campaign 219570054184939

Credit the Fire Bird kill, collect one fire feather wearing ice gloves, and confirm possession in the journal.

**Fresh campaign passed.** 15 fresh passes, 3 expected refusals, 0 failures and 0 incomplete cases.

[Receipts and checksums](../evidence/fire-feather-fresh-219570054184939.json) · [Candidate `af0bb25`](https://github.com/notdiogenes/rs-sdk/commit/af0bb25d27e02531ea9624b6b61424f5d4dbbe59) · [Engine checkout `af0bb25`](https://github.com/notdiogenes/rs-sdk/commit/af0bb25d27e02531ea9624b6b61424f5d4dbbe59) · Campaign `219570054184939` · Bun 1.3.14 · Python 3.12.16 · 400 ms ticks

[Handoff and saved profile checks](../heroes_feather.py) · [Fixture observations](../feather_probes.py)

### A01

Suppress the first interaction or return an acknowledgement without its expected effect. Observe the retry and the actual handoff. Recorded 2 successful cases and 0 expected refusals, with 0 failures. [Case results](../test-reports/A01.md#fire-feather-campaign-219570054184939)

### C01

Inject death during the route. Verify the new life, replacement supplies and the next handoff in the original invocation. Recorded 4 successful cases and 0 expected refusals, with 0 failures. [Case results](../test-reports/C01.md#fire-feather-campaign-219570054184939)

### I01

Vary free slots and protected supplies. Verify that the controller either makes the required space, crosses with the item held, or takes the planned safe refusal. Recorded 2 successful cases and 2 expected refusals, with 0 failures. [Case results](../test-reports/I01.md#fire-feather-campaign-219570054184939)

### I02

Exercise each listed source or replacement condition. Verify the observed item gain or retention through the next handoff and reload. Recorded 6 successful cases and 0 expected refusals, with 0 failures. [Case results](../test-reports/I02.md#fire-feather-campaign-219570054184939)

### N01

Withhold the effect of the first walk or plank interaction. Verify that the controller sends the follow-up action. Recorded 1 successful case and 0 expected refusals, with 0 failures. [Case results](../test-reports/N01.md#fire-feather-campaign-219570054184939)

### N02

Keep the player in the original position after the first interaction. Observe arrival at the required position after retry. Recorded 1 successful case and 0 expected refusals, with 0 failures. [Case results](../test-reports/N02.md#fire-feather-campaign-219570054184939)

### Q01

Exercise a saved route position or prerequisite. Verify the next legal handoff or the exact refusal for an invalid starting state. Recorded 1 successful case and 1 expected refusal, with 0 failures. [Case results](../test-reports/Q01.md#fire-feather-campaign-219570054184939)

### R01

Interrupt the controller after an observed route effect. Resume it with the saved progress and verify the next effect. Recorded 1 successful case and 0 expected refusals, with 0 failures. [Case results](../test-reports/R01.md#fire-feather-campaign-219570054184939)

### R02

Hold the observed frame stale. Verify the controller waits for fresh state before issuing the action. Recorded 1 successful case and 0 expected refusals, with 0 failures. [Case results](../test-reports/R02.md#fire-feather-campaign-219570054184939)

### T01

Hide the bird or monk. Require the target to return before the controller retries the interaction. Recorded 1 successful case and 0 expected refusals, with 0 failures. [Case results](../test-reports/T01.md#fire-feather-campaign-219570054184939)

### clean

Follow the normal controller from the declared starting checkpoint. Recorded 1 successful case and 0 expected refusals, with 0 failures. [Case results](../test-reports/clean.md#fire-feather-campaign-219570054184939)

The [controller](../../../../tasks/quests/heroes-quest/fire-feather.ts) checks for ice gloves in slot 9, tracks Fire Bird 139, observes the feather drop and checks the gain of 1583 against the journal. After an interruption with the feather held, the [quest entry point](../../../../tasks/quests/heroes-quest.ts) verifies that item again.

## Local plan

[Campaign 193](../feather_cases.py) defines 15 positive cases and three expected blocks. Seed 214902736819431 starts at the bird. Seed 156948856320874 starts on shore. Seed 24876176528144 restarts after pickup. The incoming pair from Entrana has 13 cases. [Verification](../heroes_feather.py) includes the saved checkpoint and the [scenario evidence](../feather_probes.py). No fresh passes are credited by a plan or a fixed seed.

## Published diagnostics

The [ordinary start](../evidence/fire-feather-bird2.json) and [interrupted start](../evidence/fire-feather-birdrestart2.json) on [7557432](https://github.com/notdiogenes/rs-sdk/commit/7557432d3e88e6e5340cfd723d7dc756474d2da3) both passed the checkpoint and reload. The second case restarted after the actual feather pickup. Both are seed replays before this stage was added to the dependency manifest. The [comparison with 87e43ac](../feather-impact.json) requires a new qualification.

## Surface route replays

[Build e14d70e](https://github.com/notdiogenes/rs-sdk/commit/e14d70e1c20ba586507fcfd7fffe115fad9c8786) · Campaign seed 193 · Verified replays · Zero fresh passes

[Fire Bird](../evidence/fire-feather-bird3.json) · [Restart](../evidence/fire-feather-birdrestart3.json) · [Shore](../evidence/fire-feather-shorebird3.json)
