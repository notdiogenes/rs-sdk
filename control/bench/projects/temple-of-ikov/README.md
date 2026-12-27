# Temple of Ikov

[Issue #231](https://github.com/notdiogenes/rs-sdk/issues/231) · [Shared requirements](https://github.com/notdiogenes/rs-sdk/issues/216) · [Prerequisites](https://github.com/notdiogenes/rs-sdk/issues/227) · [Test reports](test-reports/README.md)

## Agent handoff

Use [the issue](https://github.com/notdiogenes/rs-sdk/issues/231) for current assignments. The [manifest](suite.json) declares the handoffs, successors, representative item sources and unfinished cases. Null applicability and null fixtures remain open. Fresh campaigns are limited to the [settled completed login](stage-reports/completed.md). This does not establish an unassisted quest run. See [earlier simulation and loss evidence](../../evidence/dt/outage/README.md).

Run these commands from a clean, pinned checkout on `main` with the [local engine setup](../../../../docs/agents/script-project.md#run-and-replay-a-campaign). The [400 ms login run](stage-reports/completed.md) uses an isolated account and an automatically selected campaign seed.

```sh
bench=control/bench/script-project/main.py
suite=control/bench/projects/temple-of-ikov/suite.json
python3 "$bench" list "$suite"
python3 "$bench" run "$suite" completed "$(mktemp -d)/run" --candidate . --engine . --realtime
```

## Stage and pair status · 2026-12-27

The wired column counts runnable fixtures against current cases in [the manifest](suite.json). Unresolved applicability can add further cases. The fresh column counts qualifying results on the revised adapter. Seeded diagnostics never increase it.

| Checkpoint or pair | Status | Wired | Fresh | Report |
| --- | --- | --- | --- | --- |
| train | 🟡 Planned | 0 / 1 | 0 | — |
| light | 🟡 Planned | 0 / 3 | 0 | — |
| lucien | 🟡 Planned | 0 / 1 | 0 | — |
| bridge | 🟡 Planned | 0 / 1 | 0 | — |
| warrior | 🟡 Planned | 0 / 1 | 0 | — |
| winelda | 🟡 Planned | 0 / 3 | 0 | — |
| guardian | 🟡 Planned | 0 / 1 | 0 | — |
| armadyl | 🟡 Diagnostics | 5 / 5 | 0 | [Report](stage-reports/armadyl.md) |
| staff | 🟡 Diagnostics | 2 / 2 | 0 | [Report](stage-reports/staff.md) |
| completed | 🟢 Qualified | 2 / 2 | 2 | [Report](stage-reports/completed.md) |
| train--light | 🟡 Planned | 0 / 1 | 0 | — |
| light--lucien | 🟡 Planned | 0 / 1 | 0 | — |
| lucien--bridge | 🟡 Planned | 0 / 1 | 0 | — |
| bridge--warrior | 🟡 Planned | 0 / 1 | 0 | — |
| warrior--winelda | 🟡 Planned | 0 / 1 | 0 | — |
| winelda--guardian | 🟡 Planned | 0 / 1 | 0 | — |
| winelda--staff | 🟡 Planned | 0 / 1 | 0 | — |
| guardian--armadyl | 🟡 Planned | 0 / 1 | 0 | — |
| end-to-end | 🟡 Ready for diagnostics | 2 / 2 | 0 | — |

## Release status

| Check | Evidence |
| --- | --- |
| 🟡 Exploratory gameplay | [Local simulation and recovery receipts](../../evidence/dt/outage/README.md) |
| 🟡 Local qualification | [Completed login](stage-reports/completed.md), with other stages, adjacent pairs and full routes pending |
| 🟡 Integration and deployment | [Pending in the parent issue](https://github.com/notdiogenes/rs-sdk/issues/227) |

## Evidence and history

The [first fresh campaign](stage-reports/completed.md) passed both login cases on `3f7ae82e`. [Revision 958fc473](https://github.com/notdiogenes/rs-sdk/commit/958fc473) added native death fixtures and updated the adapter to distinguish dispatched dialogue options from rejected stale validations. [Revision c52709c0](https://github.com/notdiogenes/rs-sdk/commit/c52709c0) records a source tick and exact quantity for each replacement. Treat earlier results as historical. The changed adapter affects the project, including adjacent pairs. No earlier pair has fresh credit.

The [test reports](test-reports/README.md) record seeded replays, their exact inputs and reloads when available. To replay one case, use its checkpoint and case ID from [the manifest](suite.json) with `--realtime --seed 216 --case` followed by that case ID. The [runner](../../script-project/main.py) records these separately from a fresh campaign.

## Next runs

Use the [source case queue](supply/README.md) for full-route supply diagnostics. Only the dedicated [primary manifest](suite.json) can earn its checkpoint and pair results. Replays in a different scope cannot fill its pending entries.
