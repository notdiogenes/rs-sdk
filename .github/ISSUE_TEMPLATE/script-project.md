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

## Readiness

| Gate | Status | Evidence |
| --- | --- | --- |
| Local verification | 🟡 Pending | — |
| Release verification | 🟡 Pending | — |

**Status** · 🟢 Passed the applicable gate · 🟡 Pending, ready, running, or waiting · 🔴 Failed, reset, or blocked

### Preparation and supply checkpoints

| Cohort | Status | Kind | Seeded entry | Required observations in order | Fresh passes | Expected blocks | Failures | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| | 🟡 Pending | prep | | | 0/10 | 0 | 0 | — |

### Quest or activity stages

| Cohort | Status | Kind | Seeded entry | Required observations in order | Fresh passes | Expected blocks | Failures | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| | 🟡 Pending | | | | 0/10 | 0 | 0 | — |

### Overlapping checkpoint pairs

| Cohort | Status | Kind | Seeded entry | Required observations in order | Fresh passes | Expected blocks | Failures | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| | 🟡 Pending | pair | | | 0/10 | 0 | 0 | — |

### Completion and rerun

| Cohort | Status | Kind | Seeded entry | Required observations in order | Fresh passes | Expected blocks | Failures | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `end-to-end` | 🟡 Pending | lifecycle | | | — | 0 | 0 | — |

## Coverage and replay

Link the scenario applicability matrix, known failure fixtures, exact cohort command, and pinned runtime and engine setup.

## Test reports

Link one Markdown report per executed test for this script, using `test-reports/<test-id>.md`. Include the clean control and link each report to the relevant run JSON. Add runs for later checkpoints and pairs to the same report for that test. Keep planned tests marked pending until there is a recorded run.

| Test | Report |
| --- | --- |
| Clean control | 🟡 Pending |
| `N01` or another applicable scenario ID | 🟡 Pending |

## Evidence and readiness

- [ ] Record candidate checksums and local receipts, and update the reports for the tests that ran.
- [ ] Verify all required individual cohorts and adjacent pairs.
- [ ] Verify end-to-end completion and a safe rerun.
- [ ] Record local and user-directed release verification.
