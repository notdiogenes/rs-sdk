# Priest in Peril completed journal

## Fresh lockstep guard

The [unfiltered campaign](../evidence/completed/501394935189/summary.json) passed 2/2 on [7b2c4141](../evidence/completed/501394935189/revision.json) with seed 501394935189 and gate `lockstep-pass`. [Dependency digest](../evidence/completed/501394935189/dependencies.json) `4147e67556d11ee5f73992e6997a224e3db25efe2685ab7b75991d9cbb2d3ef3`. [Plan](../evidence/completed/501394935189/plan.json) · [Coverage](../evidence/completed/501394935189/coverage.json) · [Start and finish times](../evidence/completed/501394935189/timing.json)

Both [clean](../test-reports/clean.md#fresh-lockstep-completed-login-on-7b2c4141) and [Q01](../test-reports/Q01.md#fresh-lockstep-completed-login-on-7b2c4141) verify a new login after settlement. The [guard](../../../dt_terminal.py) requires exactly one completed-journal exit, zero gameplay dispatches and unchanged possessions and experience after reload. This entry has no pending interaction or race to time. No additional 400 ms replay is needed for the settled login. Active stages, turn-in and pairs require separate evidence. [Quest gates](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)
