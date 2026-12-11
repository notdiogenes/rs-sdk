# Merlin’s Crystal

## Agent handoff — start here

Read [Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184) for the current assignment, acceptance criteria and branch. Base new work on [main](https://github.com/notdiogenes/rs-sdk/tree/main). The [shared bread merge](https://github.com/notdiogenes/rs-sdk/commit/829edf526bba7635a9ac3622def9c304d599ffb2) includes the Port Sarim exit fix. The [old quest branch](https://github.com/notdiogenes/rs-sdk/tree/quest/merlins-crystal) holds historical campaign inputs.

- [Controller](../../../tasks/quests/merlins-crystal.ts) · [Preparation and ritual supplies](../../../tasks/quests/merlins-crystal-supplies.ts) · [Shared supply resolver](../../../tasks/supply-requirements.ts)
- [Ranked requirements](item-fallbacks.md) · [Bread cases](bread-cases.json) · [I02 evidence](test-reports/I02.md) · [Death and recovery](test-reports/C01.md)
- [Project handoff requirements](../../../../docs/agents/script-project.md#mandatory-agent-handoff) · [Quest verification gates](../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)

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

## Historical stage and pair fixtures

The [49-cohort suite and adapter](https://github.com/notdiogenes/rs-sdk/tree/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal) are archived separately. To inspect the original plan from the current checkout, extract the manifest into a temporary directory. This leaves the working tree on the current candidate.

```sh
git fetch origin refs/heads/quest/merlins-crystal
archive=$(mktemp -d "${TMPDIR:-/tmp}/merlin-fixtures.XXXXXXXX")
git show d1eb0156d286bc9b9c03bdc2581725e51f504e8b:control/bench/projects/merlins-crystal/suite.json > "$archive/suite.json"
python3 control/bench/script-project/main.py list "$archive/suite.json"
python3 control/bench/script-project/main.py plan "$archive/suite.json" prepare --seed 7368
```

Expect 49 cohorts and 14 planned fixtures for that seed. A gameplay run also needs the matching adapter and fault helpers. Port the relevant fixtures to the current candidate, include changed dependencies in the checksum list, and wire the new I02 cases before claiming new stage or pair results. Preserve the earlier [campaign reports](https://github.com/notdiogenes/rs-sdk/tree/d1eb0156d286bc9b9c03bdc2581725e51f504e8b/control/bench/projects/merlins-crystal/stage-reports).
