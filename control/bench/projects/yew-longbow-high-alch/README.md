# Yew longbow High Alchemy

Bankstand and High Alchemy strung yew longbows using existing supplies until the combined held and banked stock of either strung bows or Nature runes is empty. No gathering, fletching, shared resolver integration, or travel route.

## Agent handoff — start here

Working branch: [script-project/yew-longbow-high-alch](https://github.com/notdiogenes/rs-sdk/tree/script-project/yew-longbow-high-alch). Tracking issue: [#222](https://github.com/notdiogenes/rs-sdk/issues/222). Controller baseline: [9cb1afaf7fc8ef03b9948d85f2848dd5ea58f443](https://github.com/notdiogenes/rs-sdk/commit/9cb1afaf7fc8ef03b9948d85f2848dd5ea58f443). Resume from the live issue’s first section. Update it in place after every assignment and merge. Keep the original evidence below it.

From the repository root, list the project checkpoints with `python3 control/bench/script-project/main.py list control/bench/projects/yew-longbow-high-alch/suite.json`.

- [Contract, fixture inputs, and coverage](suite.json)
- [Initial issue draft](ISSUE.md) · [Mandatory handoff](../../../../docs/agents/script-project.md#mandatory-agent-handoff)
- [Declare checkpoint inputs and verify retained results](../../../../docs/agents/scoped-validation.md)
- [Adapter, fault cases, and receipt contract](../../../../docs/agents/script-project.md)
- Link each stage postmortem under `stage-reports/` from its row in the tracking issue.
- Publish one Markdown report per executed test under `test-reports/` and link it in the tracking issue.

## Quick run

Start an existing attached client beside a usable bank, with Magic 55 or higher, a fire-providing staff equipped or banked/carried Fire runes, and held or banked strung yew longbows and Nature runes.

From the repository root:

```sh
RS_ACTIVITY_AUDIT=1 bun control/tasks/high-alch-yew-longbows.ts BOT_NAME
bun test control/tasks/yew-longbow-alchemy.test.ts
```

The controller accepts only bow ID 855 and uses unnoted bank withdrawals. The stop condition is the first exhausted combined bank/inventory bow or Nature stock. It leaves unrelated inventory intact and does not gather supplies or fletch. Fire shortage is a prerequisite block. No Fleet Desk catalog/resolver changes.

Five mocked logic cases passed in a local Node harness. The live engine, reload, death recovery, and fixture qualification are pending. The generated adapter is a scaffold, not a runnable gameplay suite.
