# Waterfall Quest completed journal

## Fresh lockstep guard

The [unfiltered campaign](../evidence/completed/149337578885034/summary.json) passed 2/2 on [7b2c4141](../evidence/completed/149337578885034/revision.json) with seed 149337578885034 and gate `lockstep-pass`. The [input checksums](../evidence/completed/149337578885034/summary.json) identify this run. The [manifest](../suite.json) declares no dependency scopes. [Plan](../evidence/completed/149337578885034/plan.json) · [Coverage](../evidence/completed/149337578885034/coverage.json) · [Start and finish times](../evidence/completed/149337578885034/timing.json)

Both [clean](../test-reports/clean.md#fresh-lockstep-completed-login-on-7b2c4141) and [Q01](../test-reports/Q01.md#fresh-lockstep-completed-login-on-7b2c4141) verify a new login after settlement. The [guard](../../../dt_terminal.py) requires exactly one completed-journal exit, zero gameplay dispatches and unchanged possessions and experience after reload. This entry has no pending interaction or race to time. No additional 400 ms replay is needed for the settled login. Active stages, turn-in and pairs require separate evidence. [Quest gates](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)
