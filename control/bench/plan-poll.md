# Fleet Desk polling CPU

The controller reads milestone history every 2.5 seconds. A plan cursor
advances on a matching milestone. On a long run with few matches, SQLite
was scanning all later events for each run on every poll. The same query
now uses the existing `audit_events_run_name` index to seek each milestone
name and orders the matches by event ID. No database migration is needed.

For a running shared-adapter task whose only finish condition requires a
supply receipt, the controller checks the authenticated local gateway status
and the advancing Lite feed between full observations. At most three such
checks can succeed in succession. A missing or stale sample, a pending
operation, a task exit or a changed step returns to full observation.
Level and time repeat goals, alternative finish conditions and inserted
work use full observations. The controller still reads milestone events on
each poll. Milestones inferred from a full world snapshot may refresh less
often during steady supply work. An immediate update refreshes full state
before testing safety. The receipt and handoff checks remain authoritative.

## Reproduce locally

Run from the repository root with Bun 1.3.14. Both benchmarks use temporary
data and 14 synthetic accounts.

- Run `bun control/bench/audit-poll.ts` in each checkout. For older code,
  copy just this benchmark into that checkout. It interleaves unrelated
  actions across accounts, warms up once and reports median process CPU
  milliseconds for seven sweeps of all 14 runs.
- Run `bun control/bench/plan-poll.ts` in the updated checkout. It starts a
  loopback gateway in a child process and compares full reads with three
  status calls per full read. It alternates ordering across seven measured
  rounds of 40 sweeps after warmup. Each synthetic scene has 170 NPCs.

| Local CPU ms per 14-account sweep | Before | After |
| --- | ---: | ---: |
| Milestone query, 1,000 events per account | 15.339 | 0.156 |
| Milestone query, 5,000 events per account | 95.710 | 0.152 |
| Milestone query, 15,000 events per account | 328.617 | 0.165 |
| Controller HTTP polling | 3.079 | 1.188 |
| Adapter HTTP polling | 2.780 | 0.950 |

The audit baseline is commit `57342821`. HTTP timings cover the two request
patterns on the same gateway. They exclude normal game traffic, SDK frame
cloning, task logic and actual game execution. The measurements cannot
predict total VPS CPU. The running controller picks up the changes on its
next start.
