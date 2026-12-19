# Falador steel bars and cannonballs

Bank the requested steel bars or cannonballs at Falador East Bank. For cannonballs, use available steel or smelt it first.

## Agent handoff — start here

[Issue #209](https://github.com/notdiogenes/rs-sdk/issues/209) · [Working branch](https://github.com/notdiogenes/rs-sdk/tree/bench/falador-steel-cannonballs) · [Bench revision](https://github.com/notdiogenes/rs-sdk/commit/07c5fae1a8abc86c915b9d8fde317d714278cf98). Resume from the live issue’s first section. Update it in place after every assignment and merge. Keep the original evidence below it.

First probe the cast checkpoint with one steel bar and an ammo mould. Capture the actual result and reload before writing assertions. The adapter is unwired.

From the repository root, list the project checkpoints with `python3 control/bench/script-project/main.py list 'control/bench/projects/falador-steel-cannonballs/suite.json'`.

- [Contract, fixture inputs, and coverage](suite.json)
- [Initial issue draft](ISSUE.md) · [Mandatory handoff](../../../../docs/agents/script-project.md#mandatory-agent-handoff)
- [Declare checkpoint inputs and verify retained results](../../../../docs/agents/scoped-validation.md)
- [Adapter, fault cases, and receipt contract](../../../../docs/agents/script-project.md)
- Link each stage postmortem under `stage-reports/` from its row in the tracking issue.
- Publish one Markdown report per executed test under `test-reports/` and link it in the tracking issue.
