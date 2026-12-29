# December 29 route planner rollback

All times below are UTC on December 29, 2026. The [Fleet Desk monitor](/control/README.md#shared-toolkit-route-planner)
reported these planner starts in its one-hour history, sampled at 19:33:46.357.

| Time | Revision | Worker PID |
| --- | --- | ---: |
| 18:38:38.644 | [494e8d62](https://github.com/notdiogenes/rs-sdk/commit/494e8d62) | 116544 |
| 18:43:15.305 | [359dda8d](https://github.com/notdiogenes/rs-sdk/commit/359dda8d) | 116708 |
| 19:32:08.310 | [83f9a46e](https://github.com/notdiogenes/rs-sdk/commit/83f9a46e) | 118729 |

## Evidence

The [monitor](../control/dashboard-monitor.ts) sample at 18:43:13.998
(recorded timestamp 1798569793998) reported these values. The original
`GET /bots/activity?view=monitor&window=3600` response is a rolling window.

| Field | Reading |
| --- | ---: |
| host.cpu.elapsedMs | 31,755.816 |
| host.cpu.readMs | 9.641 |
| host.ioFullAvg10 | 41.58% |
| host.memoryFullAvg10 | 0% |
| host.availableBytes | 828,502,016 |
| host.cpu.busyPercent | 9.96% |
| host.stealPercent | 1.37% |
| PID 116544 cpuPercent | 0.126% |

The [shared-route audit](../sdk/navgrid/planner-client.ts) for the 13 runs
overlapping the incident recorded 11 `route_search_unavailable` replies
from PID 116544 between 18:43:14.175 and 18:43:14.179. All reported
zero search milliseconds. The [queue deadline](../sdk/navgrid/planner-service.ts)
expired before those searches began. One other reply waited 29,795 ms and succeeded.

| From → to on level 0 | Queue waits in ms for expired requests |
| --- | --- |
| (2605, 3415) → (2605, 3416) | 31783, 31788, 31781 |
| (2647, 3296) → (2648, 3296) | 31784, 31785, 31360, 31781, 31781, 31783, 31787 |
| (2648, 3295) → (2648, 3296) | 30543 |

The host sampling gap and I/O pressure coincide with the queue delay. The
monitor does not identify an initiating disk operation. The [original counter](https://github.com/notdiogenes/rs-sdk/blob/3b0c2297b/control/planner-rollout.ts#L292-L326)
could reject a release after just three replies from this one backlog.

## Regression checks

The [runtime tests](../control/planner-runtime.test.ts) reproduce the burst,
check separate stalls still trigger rollback, and exercise all three tile pairs
with the real solver. The replay expires 11 requests, reuses 1,100 confirmed
reach checks, then walks from (2611, 3414) to (2655, 3284). The first replay
of the timeout burst against the original counter restored the fallback.
The fixed version keeps the candidate. The [runtime restart](../control/README.md#runtime-health-and-automatic-rollback)
loads the new counter and per-worker cache. The solver can update separately.

## Live worker check

The Fleet Desk monitor still reported PID 118729 at 19:37:38.907,
330.597 seconds after startup. The five-minute history contained only this
toolkit worker PID. The roster showed 13 running activities with no rollback
banner. A sample of 1,517 distinct `toolkit-planner-shared-route` event IDs
from all 13 active runs after startup had 1,517 replies, zero errors, a
maximum queue time of 1,725 ms and a maximum search time of 5 ms. These are
samples from the most recent 100 events per run across multiple reads,
deduplicated by event ID. The last sampled reply was 329.238 seconds after
startup. The live check covered the hot worker replacement. The new runtime
counter and cache were exercised locally. No bot runtime restart was performed.

Local checks passed on the published tree with 60 planner and travel tests,
35 additional dashboard travel and SDK route and catalog tests, the native
HTTP and door-state test, and the root TypeScript check.
