# Regicide bench for Issue #182

[Issue #182](https://github.com/notdiogenes/rs-sdk/issues/182) tracks run order and status. This directory defines and replays the prep cohorts and individual journal stages 0 and 1. The [Fleet Desk bench suite](../../../docs/agents/fleet-desk-bench-suite.md) describes the shared coverage contract.

| Cohort | Controller revision | Cases and assertions | Results |
| --- | --- | --- | --- |
| Empty-bank prep | [`a27db4f3`](https://github.com/notdiogenes/rs-sdk/commit/a27db4f331701719089c362c2225a45a9fc03224) | [Prep runner](prep-182-run.py), cases 0, 5–10, and 32–39 | [Empty-bank receipts](https://github.com/notdiogenes/rs-sdk/issues/182#preparation-results) |
| Funding, supplies, packing, cave entry | [`2dc9d0ff5`](https://github.com/notdiogenes/rs-sdk/commit/2dc9d0ff54ec40479b1b1c1d4d7b45e640417e6f) | [Fixtures and runner](prep-182-run.py), [faults](prep-182-fault.ts), [receipt assertions](prep-182-verify.py) | [Prep receipts](https://github.com/notdiogenes/rs-sdk/issues/182#fix-verification) |
| Journal stage 0, waiting for the courier | [`307e9958`](https://github.com/notdiogenes/rs-sdk/commit/307e9958756f7923eba44d213727c08a3dda5776) | [Fixtures and runner](journal-run.py), [timer setup](stage-0-timer.js), [controller boundary and faults](journal-gate.ts), [reload check](journal-state.ts), [receipt assertions](stage-0-report.py) | [Stage 0 receipts](https://github.com/notdiogenes/rs-sdk/issues/182#stage-0-verification) |
| Journal stage 1, receiving the commission | [Stage 1 candidate](https://github.com/notdiogenes/rs-sdk/issues/182#stage-1-verification) | [Fixtures and runner](journal-run.py), [controller boundary and faults](journal-gate.ts), [reload check](journal-state.ts), [receipt assertions](stage-1-report.py) | [Stage 1 receipts](stage-1-receipts.json) |

Published fixture records retain the inputs, seed, save hash, observations, and verdict for each reported account. The launcher defaults to the complete cohort for the selected stage. Optional trailing fixture IDs select specific replays from the linked case list. [Prep and stage 0 fixture records](receipts.json) · [Stage 1 fixture records](stage-1-receipts.json)

## Run locally

Use Python 3, Bash, curl, Bun 1.3.14, and a local revision 289 engine with dependencies and packed data available. The recorded engine checkout was [`abc2b810`](https://github.com/notdiogenes/rs-sdk/commit/abc2b81069f0822effbd55b12c7faa1d5cd1e888). Both cohorts used a 400 ms tick. Follow [Running the server locally](../../../README.md#running-the-server-locally) to prepare the game files. The launcher starts local engine and gateway processes and connects disposable Lite clients.

From the checkout containing this bench, set `REGICIDE_BENCH_CANDIDATE` to a checkout of the controller revision to verify. Set `REGICIDE_BENCH_ENGINE` to the prepared engine checkout. The candidate defaults to this repository and the engine defaults to the candidate. Each output directory must be new.

```sh
export REGICIDE_BENCH_ENGINE=/path/to/packed-engine-checkout
REGICIDE_BENCH_CANDIDATE=/path/to/prep-candidate \
  bash control/bench/regicide-182/run.sh prep /tmp/regicide-prep-replay
REGICIDE_BENCH_CANDIDATE=/path/to/stage-0-candidate \
  bash control/bench/regicide-182/run.sh stage-0 /tmp/regicide-stage-0-replay
REGICIDE_BENCH_CANDIDATE=/path/to/stage-1-candidate REGICIDE_STAGE1_BATCH=c \
  bash control/bench/regicide-182/run.sh stage-1 /tmp/regicide-stage-1-replay
```

For a targeted replay, pass a numeric case ID after the output directory. Stage 0 case 6 forces two client stalls and verifies recovery after each.

```sh
bash control/bench/regicide-182/run.sh stage-0 /tmp/regicide-courier-stall-replay 6
```

The launcher creates disposable save profiles, logs both revisions, and checks the candidate file hashes again at the end. Set `REGICIDE_BENCH_WORLD_IDS` to a comma-separated list of up to four free world IDs if the default ports are in use. Stage 0 uses default concurrency of four accounts. The natural control uses the game-sampled timer. Other delays are fixture inputs and the game performs each delivery.

## Verify the outputs

These report commands expect complete cohorts. For a targeted replay, read the account's `result.json` in the output directory.

```sh
REGICIDE_BENCH_OUTPUT=/tmp/regicide-prep-replay \
  python3 control/bench/regicide-182/prep-182-report.py
REGICIDE_BENCH_OUTPUT=/tmp/regicide-stage-0-replay \
  python3 control/bench/regicide-182/stage-0-report.py c
REGICIDE_BENCH_OUTPUT=/tmp/regicide-stage-1-replay \
  python3 control/bench/regicide-182/stage-1-report.py c
```

Stage 0 ends at journal stage 1 with one King's message. Verify the journal and inventory after a fresh login. Track expected blocks separately from completed stages. The issue records the seed, initial save hash, candidate revision, fault, and game-state proof. The run writes logs, client cache, local account settings, and disposable saves to its output directory and engine profile.

Stage 1 ends with King Lathas's commission and journal stage 2. Verify the castle landing for ground-floor starts, the preserved summons and inventory, and the same journal and position after a fresh login. The launcher halts before dispatching the Underground Pass route.
