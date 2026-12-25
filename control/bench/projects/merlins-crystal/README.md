# Merlin’s Crystal

## Agent handoff — start here

Read [Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184) for the current assignment, acceptance criteria and branch. Resume the [item fallback branch](https://github.com/notdiogenes/rs-sdk/tree/codex/184-food-fallbacks) for [source and exchange verification](test-reports/I02.md#remaining-supplies). The [shared bread merge](https://github.com/notdiogenes/rs-sdk/commit/829edf526bba7635a9ac3622def9c304d599ffb2) includes the Port Sarim exit fix. The [old quest branch](https://github.com/notdiogenes/rs-sdk/tree/quest/merlins-crystal) holds historical campaign inputs.

- [Controller](../../../tasks/quests/merlins-crystal.ts) · [Preparation and ritual supplies](../../../tasks/quests/merlins-crystal-supplies.ts) · [Shared supply resolver](../../../tasks/supply-requirements.ts)
- [Ranked requirements](item-fallbacks.md) · [Bread cases](bread-cases.json) · [Meal cases](food-cases.json) · [I02 evidence](test-reports/I02.md) · [Death and recovery](test-reports/C01.md)
- [Project handoff requirements](../../../../docs/agents/script-project.md#mandatory-agent-handoff) · [Quest verification gates](../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)

For new work, use the [shared quest development loop](../../../../docs/agents/lockstep.md#choose-the-clock). Wire the relevant archived case into the current quest adapter. Develop in lockstep and qualify the affected cohorts with fresh `--realtime` runs. The custom probes below reproduce earlier conditions at their original clock speeds.

## Local replay on main

From the repository root use Python 3 and the [CI version of Bun](../../../../.github/workflows/ci.yml). For a fresh checkout, follow the [quest setup](../../../../docs/agents/quest-development.md#bring-up-a-playable-local-account) through the engine build. The [bread runner](bread-runs.py) starts its own disposable game, gateway and Lite account.

```sh
bun run typecheck
bun test control/requirements.test.ts control/tasks/bread*.test.ts control/tasks/supply-requirements.test.ts control/tasks/quests/
out=$(mktemp -d "${TMPDIR:-/tmp}/merlin-184.XXXXXXXX")
python3 control/bench/projects/merlins-crystal/bread-runs.py "$out" baker-empty baker-missing
```

Each case starts without banked bread. Confirm a visible row at zero or a missing row respectively, a 0 → 1 loaf change, the prepared kit and `start` at journal 1. Check `result.json`, `task.log` and `checksums.json` under each case. Publish only sanitized evidence. The 140 ms probes stop at the handoff. The full [400 ms stage and pair gates](../../../../docs/agents/quest-development.md) include saved-state verification.

### Baker replays on the merged controller

Both cases ran through the bakery stall in one invocation each with the [829edf5 controller](https://github.com/notdiogenes/rs-sdk/blob/829edf526bba7635a9ac3622def9c304d599ffb2/control/tasks/quests/merlins-crystal.ts). These are additional local checks, separate from the [34-case campaign](test-reports/I02.md#bread-results).

| Case | Baker observation | Loaves | Prepared tick | Start tick | Initial save SHA-256 |
| --- | --- | --- | --- | --- | --- |
| `baker-empty` | Row present, zero stock | 0 → 1 | 1382 | 1561 | `fec472f7477c0e258a679c352f65ead3683ed43b469969aa523ea9ac81095438` |
| `baker-missing` | Row absent | 0 → 1 | 257 | 436 | `d6a1f017f161c8e71cc0b8f6cb274fa4535702df7ab219e6952208c74ab99521` |

## Supply and exchange replays

Use the [local setup](#local-replay-on-main) above. The [ranked cases](supply-cases.json) and [supply runner](supply-runs.py) cover equipment, tools, coins, bat bones and wax. The [exchange runner](exchange-runs.py) starts at a saved candle, ritual or replacement checkpoint. It checks the exact inventory after reload. Reward cases also verify the quest-point delta and invoke the controller on the completed account.

```sh
project=control/bench/projects/merlins-crystal
out=$(mktemp -d "$PWD/../merlin-items.XXXXXXXX")
bun test sdk/test/execution-cancellation.test.ts control/tasks/quests/ control/tasks/food*.test.ts control/tasks/bread*.test.ts control/tasks/merlin-*.test.ts control/tasks/supply-requirements.test.ts control/requirements.test.ts control/bench/projects/merlins-crystal/supply-cases.test.ts sdk/test/toolkit-travel.test.ts sdk/test/travel-route.test.ts
python3 "$project/supply-runs.py" "$out/supply" all --plan
python3 "$project/supply-runs.py" "$out/supply" bones-bank tinderbox-empty bucket-catherby
python3 "$project/supply-runs.py" "$out/supply" bones-bank tinderbox-empty bucket-catherby --verify
python3 "$project/exchange-runs.py" "$out/exchange" trade-no-request sword-lost
python3 "$project/exchange-runs.py" "$out/exchange" trade-no-request sword-lost --verify
python3 "$project/supply-receipts.py" "$out" -o "$out/reports"
```

Use a new output directory for each attempt. Pass `all` in place of the selected case IDs to run each suite in full. Start serially on a resource-limited host. A planned stop uses [the audited handoff](exchange-boundary.ts) with exit 75. Each launch records the seed, checksums, events, outcome and reload when available. Preserve failed attempts in the [sanitized reports](supply-receipts.py) by passing all campaign directories to the exporter. Keep account files local.

The 140 ms probes isolate each source. [Stage and pair verification](#stage-and-pair-verification) uses 400 ms and separate fresh accounts. [Observed coverage and open cases](test-reports/I02.md#remaining-supplies)

## Meal replay

Use the [local setup](#local-replay-on-main) above. The [meal runner](food-runs.py) launches a disposable engine, gateway and Lite account for each case. The [fixture list](food-cases.json) orders the sources. The [I02 report](test-reports/I02.md#meal-recovery) distinguishes 140 ms supply probes from [400 ms qualification](../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results).

```sh
project=control/bench/projects/merlins-crystal
out=$(mktemp -d "$PWD/../merlin-food.XXXXXXXX")
python3 "$project/food-runs.py" "$out" all --plan
python3 "$project/food-runs.py" "$out" all
python3 "$project/food-runs.py" "$out" all --verify
python3 "$project/food-receipts.py" "$out" -o "$out/food-receipts.json"
```

For a shorter run, replace `all` with case names such as `baker-empty baker-missing baker-one mixed-bank consume board death death-twice death-no-meals`. Run each new trial in a fresh directory. Use the [exporter](food-receipts.py) with multiple output directories to retain failed attempts and reruns. Keep raw account files and logs local. [Fixture assertions](food-runs.py#L202-L298) check the first kit, gains, ordered skips, observed handoffs, engine login stage and reloaded state.

### Stage and pair verification

The following commands document the historical qualification workflow. Use the matching archived runner for reproduction. The [gate runner](gates.py) reads [archived fixtures](#historical-stage-and-pair-fixtures) from Git, copies their assertions into a temporary directory and uses the current checkout as the controller and engine. The [empty-bank check](gate_audit.py) compares the meal charge with the purchase. Run from the repository root on the same revision throughout.

```sh
git fetch --depth=1 origin d1eb0156d286bc9b9c03bdc2581725e51f504e8b
gates=control/bench/projects/merlins-crystal/gates.py
out=$(mktemp -d "$PWD/../merlin-gates.XXXXXXXX")
python3 "$gates" prepare --plan
python3 "$gates" prepare "$out/prepare" --jobs 2
python3 "$gates" start "$out/start"
python3 control/bench/projects/merlins-crystal/board-gate.py "$out/board"
python3 "$gates" prepare--start "$out/pair" --jobs 2 --qualified "$out/prepare" "$out/start"
```

For boarding, the [fixture runner](board-gate.py) loads the archived save generator into the temporary suite to seed [12 current HP](stage-reports/board-outbound.md#food-verification) independently of the base skill. The default generator writes the [full skill level](../../../../sdk/test/utils/save-generator.ts#L308-L320). The same controller and engine run throughout.

To reproduce only the initial health check with the fixed fixture, use [the original campaign and fixture seeds](stage-reports/board-outbound.md#food-verification). Preserve the full campaign separately.

```sh
project=control/bench/projects/merlins-crystal
python3 "$project/board-gate.py" "$out/health-replay" --seed 194671741534355 --fixture-seed 274201609618618
python3 "$project/gate-receipts.py" --fresh "$out/prepare" --fresh "$out/start" --fresh "$out/board" --fresh "$out/pair" --replay "$out/health-replay" -o "$out/food-gates.json"
```

The [pair guard](gates.py#L99-L114) checks both fresh standalone results, revision and input hashes. Use `--seed` for a diagnostic replay only. The [campaign runner](../../script-project/main.py#L151-L219) records the plan, each fixture receipt and the final summary. The [local verification rules](../../../../docs/agents/quest-development.md#close-out-verification) keep full-quest and user-started VPS verification separate.

## Historical stage and pair fixtures

The [49-cohort suite and adapter](https://github.com/notdiogenes/rs-sdk/tree/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal) are archived separately. To inspect the original plan from the current checkout, extract the manifest into a temporary directory. This leaves the working tree on the current candidate.

```sh
git fetch origin refs/heads/quest/merlins-crystal
archive=$(mktemp -d "${TMPDIR:-/tmp}/merlin-fixtures.XXXXXXXX")
git show d1eb0156d286bc9b9c03bdc2581725e51f504e8b:control/bench/projects/merlins-crystal/suite.json > "$archive/suite.json"
python3 control/bench/script-project/main.py list "$archive/suite.json"
python3 control/bench/script-project/main.py plan "$archive/suite.json" prepare --seed 7368
```

The [archived manifest](https://github.com/notdiogenes/rs-sdk/blob/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/suite.json) defines 49 cohorts. The [current runner](gates.py) supports `prepare`, `start`, `board-outbound` and `prepare--start`.
