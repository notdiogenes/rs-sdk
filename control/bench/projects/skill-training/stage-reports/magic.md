# Magic level checkpoint

Observe base Magic 2 or higher after reload. [Implementation](https://github.com/notdiogenes/rs-sdk/commit/6bdd864aa9e7c84773c32a0222ee932571e2dcd3) · Clean exploratory check passed on 2026-12-20. Full qualification pending.

## [Clean control](../test-reports/clean.md)

The [fixture](../adapter.py) starts with maxed melee. The setup includes 20 air and 20 mind runes near the chicken pen. The [worker](../../../../tasks/train-skill.ts) receives a target of 2. Cast Wind Strike on a chicken. The saved inventory had 19 runes of each type.

[Reloaded state](../evidence/level-checks.json) for Magic — Level 1 → 2, XP 0 → 137. The worker exited successfully in the original life. The first attempt failed with “No valid interaction tile for Chicken.” The trainer now approaches the pen and temporarily skips rejected targets. A later worker finished but the client timed out at logout. Waiting until out of combat and at least 35 ticks after the worker ended allowed the replay to save and reload. [The original shop check](https://github.com/notdiogenes/rs-sdk/issues/216#issuecomment-7889939704) failed during NPC planning. Automatic rune purchases have been removed from the Magic trainer.

## [Rune production and drops](../test-reports/I02.md)

The [supply planner](../../../../../sdk/strike-runes.ts) checks stock, uses essence, and requests Rune Mysteries and mining when needed. The [gameplay checks](../evidence/strike-runes.json) record the failed first approach to the Mind altar and the verified recovery. The [Wizard replay](../evidence/strike-runes.json#L726) confirmed acquisition of the reusable Mind talisman, crafting at the altar, a Wind Strike cast and persistence after reload.

[Automatic method selection](../test-reports/I02.md#automatic-magic-training) covers lost talismans, Wizard rune stacks and teleport training. The [local game results](../evidence/magic-methods.json) record the two-cast Camelot checkpoint with banked runes, a Law altar trip and a Dunstan replacement.

[Replay instructions](../README.md#replay) · [Pending scenarios and transitions](../suite.json)
