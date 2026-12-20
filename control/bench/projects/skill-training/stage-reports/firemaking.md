# Firemaking level checkpoint

Observe base Firemaking 2 or higher after reload. [Implementation](https://github.com/notdiogenes/rs-sdk/commit/6bdd864aa9e7c84773c32a0222ee932571e2dcd3) · Clean exploratory check passed on 2026-12-20. Full qualification pending.

## [Clean control](../test-reports/clean.md)

The [fixture](../adapter.py) starts with maxed melee. The setup includes a tinderbox and three ordinary logs in Lumbridge. The [worker](../../../../tasks/train-skill.ts) receives a target of 2. Light one log. The tinderbox and two logs remained.

[Reloaded state](../evidence/level-checks.json) for Firemaking — Level 1 → 10, XP 0 → 1000. The worker exited successfully in the original life. The axe and log shortage routes were outside this fixture.

[Replay instructions](../README.md#replay) · [Pending scenarios and transitions](../suite.json)
