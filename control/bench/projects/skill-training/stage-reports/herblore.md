# Herblore level checkpoint

Observe base Herblore 4 or higher after reload. [Implementation](https://github.com/notdiogenes/rs-sdk/commit/6bdd864aa9e7c84773c32a0222ee932571e2dcd3) · Clean exploratory check passed on 2026-12-20. Full qualification pending.

## [Clean control](../test-reports/clean.md)

The [fixture](../adapter.py) starts with maxed melee. The setup includes a completed Druidic Ritual, an unfinished guam potion and an eye of newt. The [worker](../../../../tasks/train-skill.ts) receives a target of 4. Mix an attack potion. The saved inventory contained item 121.

[Reloaded state](../evidence/level-checks.json) for Herblore — Level 3 → 8, XP 167 → 792. The worker exited successfully in the original life. A second run using the packaged replay gave the same level, XP and inventory. The quest journal handoff and ingredient selection have separate controller checks.

[Replay instructions](../README.md#replay) · [Pending scenarios and transitions](../suite.json)
