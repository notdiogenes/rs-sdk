# Slayer level checkpoint

Observe base Slayer 2 or higher after reload. [Implementation](https://github.com/notdiogenes/rs-sdk/commit/6bdd864aa9e7c84773c32a0222ee932571e2dcd3) · Clean exploratory check passed on 2026-12-20. Full qualification pending.

## [Clean control](../test-reports/clean.md)

The [fixture](../adapter.py) starts with maxed melee. The setup includes an enchanted gem, an assignment of two Otherworldly Beings in Zanaris, 99 Prayer and banked equipment and food. The [worker](../../../../tasks/train-skill.ts) receives a target of 2. Use the existing assignment controller to reach the level goal before the assignment ends. The gem remained in the saved inventory.

[Reloaded state](../evidence/level-checks.json) for Slayer — Level 1 → 7, XP 0 → 660. The worker exited successfully in the original life. The plan manager exit boundary and Bronze Dragons selection have separate controller tests. This fixture did not run the Bronze Dragons encounter.

[Replay instructions](../README.md#replay) · [Pending scenarios and transitions](../suite.json)
