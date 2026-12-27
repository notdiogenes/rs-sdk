# The Tourist Trap

[Issue #230](https://github.com/notdiogenes/rs-sdk/issues/230) · [Shared requirements](https://github.com/notdiogenes/rs-sdk/issues/216) · [Prerequisites](https://github.com/notdiogenes/rs-sdk/issues/227) · [Test reports](test-reports/README.md)

## Agent handoff

Use [the issue](https://github.com/notdiogenes/rs-sdk/issues/230) for current assignments. The [manifest](suite.json) declares the handoffs, successors, representative item sources and unfinished cases. Null applicability and null fixtures remain open. Fresh campaigns are limited to the [settled completed login](stage-reports/completed.md). This does not establish an unassisted quest run. See [earlier simulation and loss evidence](../../evidence/dt/outage/README.md).

Run these commands from a clean, pinned checkout on `main` with the [local engine setup](../../../../docs/agents/script-project.md#run-and-replay-a-campaign). The [fresh lockstep login](stage-reports/completed.md) uses an isolated account and an automatically selected campaign seed.

```sh
bench=control/bench/script-project/main.py
suite=control/bench/projects/tourist-trap/suite.json
python3 "$bench" list "$suite"
python3 "$bench" run "$suite" completed "$(mktemp -d)/run" --candidate . --engine . --lockstep --qualify-lockstep
```

## Stage and pair status · 2026-12-27

The wired column counts runnable fixtures against current cases in [the manifest](suite.json). Unresolved applicability can add further cases. The fresh column counts qualifying results on the revised adapter. Seeded diagnostics never increase it.

| Checkpoint or pair | Status | Wired | Fresh | Report |
| --- | --- | --- | --- | --- |
| prepare | 🟡 Planned | 0 / 3 | 0 | — |
| accept | 🟡 Planned | 0 / 1 | 0 | — |
| captain | 🟡 Planned | 0 / 1 | 0 | — |
| disguise | 🟡 Planned | 0 / 1 | 0 | — |
| plans | 🟡 Planned | 0 / 1 | 0 | — |
| forge | 🟡 Planned | 0 / 3 | 0 | — |
| fletch | 🟡 Planned | 0 / 3 | 0 | — |
| rescue | 🟡 Planned | 0 / 1 | 0 | — |
| lift | 🟡 Planned | 0 / 1 | 0 | — |
| reward | 🟡 Diagnostics | 4 / 4 | 0 | [Report](stage-reports/reward.md) |
| completed | 🟢 Qualified | 2 / 2 | 2 | [Report](stage-reports/completed.md) |
| prepare--accept | 🟡 Planned | 0 / 1 | 0 | — |
| accept--captain | 🟡 Planned | 0 / 1 | 0 | — |
| captain--disguise | 🟡 Planned | 0 / 1 | 0 | — |
| disguise--plans | 🟡 Planned | 0 / 1 | 0 | — |
| plans--forge | 🟡 Planned | 0 / 1 | 0 | — |
| forge--fletch | 🟡 Planned | 0 / 1 | 0 | — |
| fletch--rescue | 🟡 Planned | 0 / 1 | 0 | — |
| rescue--lift | 🟡 Planned | 0 / 1 | 0 | — |
| lift--reward | 🟡 Planned | 0 / 1 | 0 | — |
| end-to-end | 🟡 Ready for diagnostics | 2 / 2 | 0 | — |

## Release status

| Check | Evidence |
| --- | --- |
| 🟡 Exploratory gameplay | [Local simulation and recovery receipts](../../evidence/dt/outage/README.md) |
| 🟡 Local qualification | [Completed login](stage-reports/completed.md), with other stages, adjacent pairs and full routes pending |
| 🟡 Integration and deployment | [Pending in the parent issue](https://github.com/notdiogenes/rs-sdk/issues/227) |

## Evidence and history

The [first fresh campaign](stage-reports/completed.md) passed both login cases on `3f7ae82e`. [Revision 958fc473](https://github.com/notdiogenes/rs-sdk/commit/958fc473) added native death fixtures and updated the adapter to distinguish dispatched dialogue options from rejected stale validations. [Revision c52709c0](https://github.com/notdiogenes/rs-sdk/commit/c52709c0) records a source tick and exact quantity for each replacement. Treat earlier results as historical. The changed adapter affects the project, including adjacent pairs. No earlier pair has fresh credit.

The [test reports](test-reports/README.md) record seeded replays, their exact inputs and reloads when available. To replay one case, use its checkpoint and case ID from [the manifest](suite.json) with `--lockstep --seed 216 --case` followed by that case ID. Reserve `--realtime` for a specific timing check. The [runner](../../script-project/main.py) records these separately from a fresh campaign.

## Next runs

Use the [source case queue](supply/README.md) for full-route supply diagnostics. Only the dedicated [primary manifest](suite.json) can earn its checkpoint and pair results. Replays in a different scope cannot fill its pending entries.

1. Run `reward / earn-pass` from the empty bank, checking fresh funding after both interruptions. Recheck `reward / clean` and `reward / one-choice` under the same adapter. [Reward fixture and prior tests](stage-reports/reward.md).
2. Run `end-to-end / empty` and `end-to-end / clean` on the revised [anvil and dart controller](../../../tasks/quests/tourist-trap.ts). Retain the terminal journal, both choices and reload. These are seeded diagnostics while the remaining scenarios are open.
3. Wire the outstanding stage and adjacent-pair fixtures in the [manifest](suite.json). Resolve every remaining applicability decision, then run fresh campaigns without a case filter or fixed seed.
