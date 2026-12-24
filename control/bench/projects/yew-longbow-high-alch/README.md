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

## Fleet Desk activity

The candidate registers **High Alchemy — yew longbows** under Combat, with the
single finish condition **Yew longbows or Nature runes run out**. Launch only
from the Fleet Desk activity picker once the catalog revision is deployed.

Start the bot beside a usable bank with Magic 55 or higher and an equipped
fire-providing staff or existing Fire runes. The activity uses existing Nature
runes and unnoted strung yew longbows; it does not gather or fletch supplies.
The worker must receive verified depletion proof from the actual run, not
merely a successful exit.

## Disposable gameplay

Use the existing [script-project harness](../../../../docs/agents/script-project.md#run-a-cohort)
against a prepared local engine, not a separate CI workflow.

From the repository root, after building the engine per
[local setup](../../../../docs/agents/quest-development.md#bring-up-a-playable-local-account):

```sh
python3 control/bench/script-project/main.py run \
  control/bench/projects/yew-longbow-high-alch/suite.json end-to-end \
  ../yew-alch-end-to-end --engine . --candidate . --jobs 2
```

The two clean stocked cases seed 60 bows / 65 Nature runes and 65 bows /
60 Nature runes respectively. Each requires at least three bow withdrawals,
60 verified casts, the correct combined remaining stock, unchanged protected
inventory, a saved/reloaded checkpoint, and a completed-account rerun with
zero casts. The individual checkpoint and fault-qualification cohorts remain
unwired; these clean end-to-end controls do not qualify those rows.
