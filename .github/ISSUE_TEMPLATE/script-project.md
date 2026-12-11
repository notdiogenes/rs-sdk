---
name: Script project
about: Start a quest or activity script with checkpoint and bench coverage
title: "Script project — "
labels: ""
assignees: ""
---

## Script goal

Describe the script, supported options, observable finish condition, and user-requested scope.

## Context and sources

Link the normal entry point, catalog and finish rules, relevant game sources, audit replays, and the published project suite. Use the [script project workflow](https://github.com/notdiogenes/rs-sdk/blob/main/docs/agents/script-project.md) to generate the executable manifest and copy its issue body here.

## Item fallback specifications

List every required item, replacement and dependency, including fees, tools and ingredients. Give each usable source a row in priority order. Link the game evidence for eligibility, exclusions and single-source limits. Mark each shared helper **reuse**, **extend** or **new** and link its implementation and regression tests. [Fallback workflow](https://github.com/notdiogenes/rs-sdk/blob/main/docs/agents/script-project.md#specify-and-test-item-fallbacks) · [Requirement planner](https://github.com/notdiogenes/rs-sdk/blob/main/control/requirements.ts) · [Shared supplies](https://github.com/notdiogenes/rs-sdk/blob/main/control/tasks/supply-requirements.ts)

| Cohort | Item, ID × count | Shared resolver and limits | Rank and source ID | Prerequisites and proof | Forced condition | I02 case | Required handoff | Status and receipt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Pending item review | — | — | — | — | — | — | — | 🟡 Pending |

If no items are required, replace the pending row with a sourced explanation.

## Readiness

| Gate | Status | Evidence |
| --- | --- | --- |
| Local verification | 🟡 Pending | — |
| Release verification | 🟡 Pending | — |

**Status** · 🟢 Passed the applicable gate · 🟡 Pending, ready, running, or waiting · 🔴 Failed, reset, or blocked

### Preparation and supply checkpoints

| Cohort | Status | Kind | Seeded entry | Required observations in order | Fresh passes | Expected blocks | Failures | Evidence | Stage report |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| | 🟡 Pending | prep | | | 0/10 | 0 | 0 | — | — |

### Quest or activity stages

| Cohort | Status | Kind | Seeded entry | Required observations in order | Fresh passes | Expected blocks | Failures | Evidence | Stage report |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| | 🟡 Pending | | | | 0/10 | 0 | 0 | — | — |

### Overlapping checkpoint pairs

| Cohort | Status | Kind | Seeded entry | Required observations in order | Fresh passes | Expected blocks | Failures | Evidence | Stage report |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| | 🟡 Pending | pair | | | 0/10 | 0 | 0 | — | — |

### Completion and rerun

| Cohort | Status | Kind | Seeded entry | Required observations in order | Fresh passes | Expected blocks | Failures | Evidence | Stage report |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `end-to-end` | 🟡 Pending | lifecycle | | | — | 0 | 0 | — | — |

Link the run JSON in **Evidence** and the Markdown postmortem in **Stage report** on the same row. Use `stage-reports/<cohort-id>.md` for the report. For each test, explain the sourced runtime condition it represents, how the fixture creates it, the expected recovery, and the exact observed outcome. Describe earlier failures, the recorded cause, and what the retest verified.

## Coverage and replay

Link the scenario applicability matrix, known failure fixtures, exact cohort command, and pinned runtime and engine setup.

## Test reports

Link one Markdown report per executed test for this script, using `test-reports/<test-id>.md`. Include the clean control and link each report to the relevant run JSON. Add runs for later checkpoints and pairs to the same report for that test. Keep planned tests marked pending until there is a recorded run.

| Test | Report |
| --- | --- |
| Clean control | 🟡 Pending |
| I02 · Item acquisition and replacement | 🟡 Pending · Link each source receipt in the table above |
| `N01` or another applicable scenario ID | 🟡 Pending |

## Evidence and readiness

- [ ] Specify every feasible source and its dependencies per item. Reuse shared requirements, add missing sources globally with regression tests and link the changes here.
- [ ] Pass an `I02` case per source with earlier routes unavailable. Force depleted, missing and short stock, contention and single-source restock where applicable. Verify the exact remaining quantity and the next handoff in the same run. Link receipts for each row.
- [ ] Prove any no-source block separately. A temporary shortage, a stocked success or an expected block cannot satisfy a fallback case.
- [ ] Verify death and catastrophic loss recovery in one invocation, including repeated deaths, replacement supplies and the next handoff. Exiting on death fails this check.
- [ ] Verify there is no scheduled timeout in the script or gameplay harness. Confirm a delayed effect still advances the run.
- [ ] Record candidate checksums and local receipts. Update the stage report and the reports for the tests that ran.
- [ ] Verify all required individual cohorts and adjacent pairs.
- [ ] Verify end-to-end completion and a safe rerun.
- [ ] Record local and user-directed release verification.
