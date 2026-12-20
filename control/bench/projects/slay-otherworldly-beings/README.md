# Finish otherworldly beings Slayer task in Zanaris

Prepare at Zanaris Bank, safely defeat assigned otherworldly beings and verify the Slayer assignment is complete.

## Agent handoff — start here

Tracking issue: https://github.com/notdiogenes/rs-sdk/issues/213. Working branch: `main`. The issue records the published revision. Resume from the live issue’s first section. Update it in place after every assignment and merge. Keep the original evidence below it.

From the repository root, list the project checkpoints with `python3 control/bench/script-project/main.py list control/bench/projects/slay-otherworldly-beings/suite.json`.

- [Contract, fixture inputs, and coverage](suite.json)
- [Initial issue draft](ISSUE.md) · [Mandatory handoff](../../../../docs/agents/script-project.md#mandatory-agent-handoff)
- [Declare checkpoint inputs and verify retained results](../../../../docs/agents/scoped-validation.md)
- [Adapter, fault cases, and receipt contract](../../../../docs/agents/script-project.md)
- Link each stage postmortem under `stage-reports/` from its row in the tracking issue.
- Publish one Markdown report per executed test under `test-reports/` and link it in the tracking issue.
