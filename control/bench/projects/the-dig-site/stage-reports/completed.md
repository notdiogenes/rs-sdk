# The Dig Site completed journal

## Fresh lockstep guard

The [unfiltered campaign](../evidence/completed/263484970095840/summary.json) passed 2/2 on [7b2c4141](../evidence/completed/263484970095840/revision.json) with seed 263484970095840 and gate `lockstep-pass`. [Dependency digest](../evidence/completed/263484970095840/dependencies.json) `b23cef87159025ffd14f9dea0168f65f566703762f89985dc733d472a252fd9c`. [Plan](../evidence/completed/263484970095840/plan.json) · [Coverage](../evidence/completed/263484970095840/coverage.json) · [Start and finish times](../evidence/completed/263484970095840/timing.json)

Both [clean](../test-reports/clean.md#fresh-lockstep-completed-login-on-7b2c4141) and [Q01](../test-reports/Q01.md#fresh-lockstep-completed-login-on-7b2c4141) verify a new login after settlement. The [guard](../../../dt_terminal.py) requires exactly one completed-journal exit, zero gameplay dispatches and unchanged possessions and experience after reload. This entry has no pending interaction or race to time. No additional 400 ms replay is needed for the settled login. Active stages, turn-in and pairs require separate evidence. [Quest gates](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)
