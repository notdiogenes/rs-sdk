# Eel Gate

## Issue 201 · 202625483837401

**Interrupted.** 12 saved passes, 0 expected refusals, 4 failed, 1 outstanding. [Receipts](../evidence/eel-gate-201-202625483837401.json) · [Candidate](https://github.com/notdiogenes/rs-sdk/commit/65c092e5a24545b36851ff53d594e295af569f90)

| Case | Fixture seed | Result | Live and saved outcome |
| --- | ---: | --- | --- |
| room-1 | 250765570022644 | pass | eel-gate at tick 42. Reloaded at [2923, 9803, 0] with 55 quest points. |
| room-0 | 255673366067175 | pass | eel-gate at tick 27. Reloaded at [2923, 9803, 0] with 55 quest points. |
| gate-death-partial-empty | 279085696989832 | fail | The first native coin gain reached the planned boundary. The verifier read inventory from a compact food event. |
| gate-zero | 275541928773232 | pass | eel-gate at tick 30. Reloaded at [2923, 9803, 0] with 55 quest points. |
| gate-stale | 154148725859046 | pass | eel-gate at tick 41. Reloaded at [2923, 9803, 0] with 55 quest points. |
| clean | 166410700349243 | pass | eel-gate at tick 29. Reloaded at [2923, 9803, 0] with 55 quest points. |
| gate-west | 41971700040185 | pass | eel-gate at tick 23. Reloaded at [2923, 9803, 0] with 55 quest points. |
| gate-rejected | 127530141255150 | pass | eel-gate at tick 30. Reloaded at [2923, 9803, 0] with 55 quest points. |
| gate-death-partial-bank | 33655281179399 | fail | The recovered controller crossed and saved. The reload engine reused the old fault marker and killed the reloaded player. |
| gate-restart | 203240804258490 | fail | The resumed controller crossed on the same life. The bench treated the restart marker as a death-recovery stop and failed before save. |
| gate-side | 232928377474377 | pass | eel-gate at tick 30. Reloaded at [2923, 9803, 0] with 55 quest points. |
| eel-1590-held | 220426050809301 | pass | eel-gate at tick 24. Reloaded at [2923, 9803, 0] with 55 quest points. |
| gate-walk | 257179073190341 | pass | eel-gate at tick 41. Reloaded at [2923, 9803, 0] with 55 quest points. |
| gate-target | 80499215848182 | pass | eel-gate at tick 28. Reloaded at [2923, 9803, 0] with 55 quest points. |
| room-2 | 88562010436351 | pass | eel-gate at tick 36. Reloaded at [2923, 9803, 0] with 55 quest points. |
| gate-death-total-empty | 71543197316932 | fail | The first native coin gain reached the planned boundary. A confirmed meal eaten before death changed the native pre-loss stock. |
