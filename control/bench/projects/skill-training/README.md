# Shared skill training

## Agent handoff — start here

Resume from [#216](https://github.com/notdiogenes/rs-sdk/issues/216) on [feature/216-skill-providers](https://github.com/notdiogenes/rs-sdk/tree/feature/216-skill-providers). [PR #218](https://github.com/notdiogenes/rs-sdk/pull/218) contains the [implementation](https://github.com/notdiogenes/rs-sdk/commit/6bdd864aa9e7c84773c32a0222ee932571e2dcd3). Keep quest stages in their controllers. Use [the shared dispatcher](../../../tasks/skill-training.ts) for the requested base level.

The automatic Slayer trainer has retired. Its earlier results below are historical.

## Results on 2026-12-20

[Magic supply results and replays](test-reports/I02.md) cover essence mining, Air, Mind and Law crafting, lost talismans, Wizard rune drops and Camelot teleports. Use `--runes two-essence` for the shortest two-altar check.

The [controller tests](../../../tasks/skill-training.test.ts) check coverage of all 20 Fleet Desk skills. For the five additions they compare direct and inserted work, reject boosted levels and resume a 50-coal target with its original mining site. The plan manager test uses a simulated backend to check that Slayer exits before the next task starts. [239 checks passed across 14 files](https://github.com/notdiogenes/rs-sdk/issues/216#issuecomment-7889683541).

The [local game runs](test-reports/clean.md) start near the action with known stock and end at a saved level increase. [Level and inventory observations](evidence/level-checks.json) are exploratory evidence. [The suite](suite.json) records pending fallback and transition cases. No stage, pair or campaign is marked qualified from these checks.

## Replay

Run from the repository root with Bun 1.3.14 and the [local game prerequisites](../../../../docs/agents/script-project.md). Give the replay a new output directory. Use Prayer, Magic, Firemaking, or Herblore.

```sh
bun run typecheck
bun test control/tasks/skill-training.test.ts control/tasks/resolve-activity.test.ts control/tasks/quests/artisan-training.test.ts control/tasks/falador-*.test.ts control/tasks/supply-*.test.ts control/tasks/shop-supply.test.ts control/requirements.test.ts control/quest-objectives.test.ts control/dashboard-activity-compatibility.test.ts control/dashboard-plan.test.ts
python3 control/bench/script-project/main.py list control/bench/projects/skill-training/suite.json
python3 control/bench/projects/skill-training/replay.py Herblore ./skill-herblore-run
```

The [adapter](adapter.py) checks 99 Attack, Strength, Defence, Hitpoints and current HP, starts the planned worker at one level above the seed, checks the same life and an XP increase, then verifies the level and XP after reload. Combat fixtures wait for the logout delay. The replay writes `result.json` alongside local game state. The output directory contains temporary account files and stays local.


## Combat food reserve regression

Run the cold Fleet SDK worker test (no prior import of the fishing provider) and the fresh level-1 fishing/cooking controller case:

```sh
bun test control/runtime-task-host.test.ts control/fishing-bank-target.test.ts
python3 control/bench/projects/skill-training/combat_food_replay.py full-reserve ./combat-full-reserve
```

The worker test invokes the actual Hill Giants controller from the bank, catches and cooks a full 250-shark reserve through the shared resolver, verifies the bank return and four-shark withdrawal, then stops at the next dungeon journey. A second worker starts with an outstanding reserve and 225 banked sharks to prove it produces only the remaining deficit before returning to combat. Its SDK is a deterministic fixture. The disposable game replay instead starts with 250 banked raw sharks, no cooked sharks, and maxed melee/Fishing/Cooking; it requires exactly 250 cooked sharks at the original bank, four in the backpack, and 246 in the persisted bank after reload. It uses live game interactions, including fishing more if cooking burns part of the input. The separate `fresh` and `harry-empty` replays exercise training and unavailable tackle. See the [verified full-reserve game evidence](evidence/combat-full-reserve.json).


- [Current tracking and limitations](ISSUE.md)
- [Test index](test-reports/README.md)
- [Scoped validation](../../../../docs/agents/scoped-validation.md)
