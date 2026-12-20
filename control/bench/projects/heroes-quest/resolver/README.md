# Heroes’ Quest resolver handoffs

The [#216 integration](https://github.com/notdiogenes/rs-sdk/issues/216) uses the [#201 controller](https://github.com/notdiogenes/rs-sdk/tree/2aba8b4ada0f161a7e9922b3b74cf0a6962a48f8/control/tasks/quests/heroes-quest). The controller owns the dialogue, gang tasks, unique items and recovery. Fleet Desk selects prerequisites and passes the partner name.

## Diagnostic results

Each local client started with 99 Attack, Strength, Defence and Hitpoints, four prerequisite journals complete and a 100 ms tick. The [adapter](adapter.py) checked the live journal, quest points and carried reward items again after reload.

| Handoff | Observed result |
| --- | --- |
| [Prepare](evidence/prepare.json) | Preflight left the journal unstarted at 55 points. |
| [Join](evidence/join.json) | Acceptance moved the journal to in progress at 55 points. |
| [Carried items](evidence/reward.json) | The controller handed in all three items and finished at 56 points. |
| [Banked items](evidence/supplies.json) | The controller withdrew all three items and finished at 56 points. |
| [Already complete](evidence/complete.json) | The controller dispatched no action and retained 56 points. |

The [controller tests](../../../../quest-objectives.test.ts) cover partner selection, opposing gangs, separate gateway URLs, point selection and restart. The partner test uses two local file clients. Two-player gameplay and the intermediate quest stages remain tracked in [#201](https://github.com/notdiogenes/rs-sdk/issues/201).

## Replay

From the repository root with the local game and Bun available, run each checkpoint independently.

```sh
for stage in prepare join reward supplies complete; do
    python3 control/bench/projects/heroes-quest/resolver/probe.py "$stage" || exit 1
done
```
