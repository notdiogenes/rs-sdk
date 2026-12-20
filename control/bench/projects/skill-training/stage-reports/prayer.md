# Prayer level checkpoint

Observe base Prayer 2 or higher after reload. [Implementation](https://github.com/notdiogenes/rs-sdk/commit/6bdd864aa9e7c84773c32a0222ee932571e2dcd3) · Clean exploratory check passed on 2026-12-20. Full qualification pending.

## [Clean control](../test-reports/clean.md)

The [fixture](../adapter.py) starts with maxed melee. The setup includes two big bones in the bank, empty inventory. The [worker](../../../../tasks/train-skill.ts) receives a target of 2. Withdraw and bury a big bone. One remained in inventory.

[Reloaded state](../evidence/level-checks.json) for Prayer — Level 1 → 5, XP 0 → 375. The worker exited successfully in the original life. The cow fallback was outside this fixture.

[Replay instructions](../README.md#replay) · [Pending scenarios and transitions](../suite.json)
