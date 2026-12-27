# The Tourist Trap

[Issue #230](https://github.com/notdiogenes/rs-sdk/issues/230) · [Shared requirements](https://github.com/notdiogenes/rs-sdk/issues/216) · [Prerequisites](https://github.com/notdiogenes/rs-sdk/issues/227) · [Test reports](test-reports/README.md)

## Agent handoff

Use [the issue](https://github.com/notdiogenes/rs-sdk/issues/230) for current assignments. The [manifest](suite.json) declares the handoffs, successors, representative item sources and unfinished cases. Null applicability and null fixtures remain open. Only the [settled completed login](stage-reports/completed.md) has fresh evidence at this revision. This does not establish an unassisted quest run. See [earlier simulation and loss evidence](../../evidence/dt/outage/README.md).

Run these commands from a clean, pinned checkout on `main` with the [local engine setup](../../../../docs/agents/script-project.md#run-and-replay-a-campaign). The [400 ms login run](stage-reports/completed.md) uses an isolated account and an automatically selected campaign seed.

```sh
bench=control/bench/script-project/main.py
suite=control/bench/projects/tourist-trap/suite.json
python3 "$bench" list "$suite"
python3 "$bench" run "$suite" completed "$(mktemp -d)/run" --candidate . --engine . --realtime
```

## Stage and pair status · 2026-12-27

The wired column counts executable fixtures against currently registered cases in [the manifest](suite.json). A checkpoint with unresolved applicability can gain additional cases. The fresh column counts only passing cases in a complete fresh campaign.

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
| reward | 🟡 Ready for diagnostics | 2 / 4 | 0 | — |
| completed | 🟢 Qualified | 2 / 2 | 2 | [Login report](stage-reports/completed.md) |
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
