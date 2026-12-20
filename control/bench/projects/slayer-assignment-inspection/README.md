# Inspect a Slayer assignment through the enchanted gem

Read and report the current Slayer target and remaining count from an enchanted gem without starting combat.

## Agent handoff — start here

Tracking issue: https://github.com/notdiogenes/rs-sdk/issues/212. Working branch: `main`. The issue records the published revision. Resume from the live issue’s first section. Update it in place after every assignment and merge. Keep the original evidence below it.

From the repository root, list the project checkpoints with `python3 control/bench/script-project/main.py list control/bench/projects/slayer-assignment-inspection/suite.json`.

- [Contract, fixture inputs, and coverage](suite.json)
- [Initial issue draft](ISSUE.md) · [Mandatory handoff](../../../../docs/agents/script-project.md#mandatory-agent-handoff)
- [Declare checkpoint inputs and verify retained results](../../../../docs/agents/scoped-validation.md)
- [Adapter, fault cases, and receipt contract](../../../../docs/agents/script-project.md)
- Link each stage postmortem under `stage-reports/` from its row in the tracking issue.
- Publish one Markdown report per executed test under `test-reports/` and link it in the tracking issue.
