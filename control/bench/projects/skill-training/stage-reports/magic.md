# Magic level checkpoint

Observe base Magic 2 or higher after reload. [Implementation](https://github.com/notdiogenes/rs-sdk/commit/6bdd864aa9e7c84773c32a0222ee932571e2dcd3) · Clean exploratory check passed on 2026-12-20. Full qualification pending.

## [Clean control](../test-reports/clean.md)

The [fixture](../adapter.py) starts with maxed melee. The setup includes 20 air and 20 mind runes near the chicken pen. The [worker](../../../../tasks/train-skill.ts) receives a target of 2. Cast Wind Strike on a chicken. The saved inventory had 19 runes of each type.

[Reloaded state](../evidence/level-checks.json) for Magic — Level 1 → 2, XP 0 → 137. The worker exited successfully in the original life. The first attempt failed with “No valid interaction tile for Chicken.” The trainer now approaches the pen and temporarily skips rejected targets. A later worker finished but the client timed out at logout. Waiting until out of combat and at least 35 ticks after the worker ended allowed the replay to save and reload. Shop replenishment was outside this fixture.

[Replay instructions](../README.md#replay) · [Pending scenarios and transitions](../suite.json)
