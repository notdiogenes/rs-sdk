# Biohazard quest bench

## Recovered evidence from the original cohort

The prior thread recorded four stocked quest starts and no verified quest completions. Its last observed journals showed that bxready01, bxready02 and bxready03 recovered the distillator. bxready04 had poisoned the stew and resumed at Mourner headquarters. The prior workspace logs, controller and saves were unavailable when this replay began. The preparation code is preserved on [quest-guidance-empty-bank](https://github.com/notdiogenes/rs-sdk/compare/main...quest-guidance-empty-bank).

The prior thread recorded 4/4 uninterrupted preparation at SHA-256 `94040cc00ac5598441e86042b3c999c9971455272e020b4ccd376d079aa2ac9c`. That result covered preparation through the first Biohazard journal stage. The quest attempts needed checkpoint restarts after cupboard, watchtower, shared item spawn and headquarters doorway failures.

## Stocked replay

Each disposable local account starts after Elena accepts the quest, with Plague City complete and an empty bank. Seeded inventory includes both priest garments, eight cakes, the equipped iron sword, and reconstructed coins, bread, chocolate slices and empty cups. Combat and Thieving levels use the surviving run observations. Exact preparation XP, incidental quantities and current HP could not be recovered for every account. The [seed script](seed-biohazard-start.ts) records the values actually used. The bench runs on game revision 289 with headless Lite and the normal tick duration. Local autosaves run every 75 ticks.

See [replay-checkpoints.json](replay-checkpoints.json) for observed progress and outcomes.

## Resume a saved replay

Use the normal local engine and gateway setup from the [quest development guide](../../docs/agents/quest-development.md). Keep the target world offline while restoring. The checkpoint record contains only synthetic gameplay saves. Generate each account's local connection profile with `bun bots/create-bot.ts ACCOUNT --local`.

```sh
python3 control/bench/restore-biohazard-replay.py control/bench/replay-checkpoints.json server/engine/data/players/main
```

Start the local world and one headless Lite client per account. Run the controller from the repository root with `RS_ACTIVITY_AUDIT=1 bun --env-file=bots/ACCOUNT/bot.env control/tasks/quests/biohazard.ts`. The controller reads the live journal and inventory before selecting the next leg. The restore tool validates the save checksums and refuses to overwrite existing profiles. Running from a restored save counts as a resumed attempt.
