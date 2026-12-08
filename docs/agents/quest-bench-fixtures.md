# Quest Bench Fixtures

For Regicide, use the [Issue #182 bench](../../control/bench/regicide-182/README.md) for the exact prep and courier fixtures, fault triggers, receipt assertions, and commands. The [published fixture records](../../control/bench/regicide-182/receipts.json) give the per-account inputs and observations for the reported runs.

## Launch a local cohort

Prepare the accounts and attach their local Lite clients. From the repository root, pass the quest script basename without `.ts`, followed by one `account:offset-seconds` argument per account. Choose offsets for the contention being tested.

~~~bash
bash control/bench/run-quest-cohort.sh biohazard questlow:0 questtrained:0 questfull:20
~~~

The launcher prints the log directory before starting the controllers. Each account log records its assigned offset, actual start and finish times, and process exit code. The launcher exits nonzero if any controller exits nonzero. Inspect each result against its fixture's expected outcome. [Launcher](../../control/bench/run-quest-cohort.sh)

## Fixture setup

Use the save generator for synthetic checkpoints. Use staff commands only on an isolated non-production engine and record the exact state they change. The default debug prefix is `~`. Standalone logins start at staff level 0. Provision staff on the disposable engine when a fixture needs it. The commands `::~maxme` and `::~quests` are available at staff level 4. Prefer narrow commands such as `::setstat <skill> <level>`, `::give <item-debugname> <amount>`, and `::tele <plane>,<map-x>,<map-z>,<tile-x>,<tile-z>`. [Save generator](../../sdk/test/utils/save-generator.ts) · [Command handler](../../server/engine/src/network/game/client/handler/ClientCheatHandler.ts) · [Default prefix](../../server/engine/src/util/WorldConfig.ts) · [Standalone login](../../server/engine/src/server/login/LoginThread.ts) · [Quest commands](../../server/content/scripts/_test/scripts/cheats/cheat_quest.rs2)

## Temple of Ikov

- Search an open ice chest once and wait for an ice-arrow inventory increase or a new empty-chest message. Capture the message baseline before dispatch. [Chest logic](../../control/tasks/quests/temple-of-ikov.ts)
- Test the walkable tile beside the ladder and start a bot on the locked south gate's tile to confirm it steps clear before routing to the bank. Use a reachable wall's **Push** action for the Guardian exit and confirm the landing. If the direct interaction fails, rescan and try a nearby approach. Record a successful crossing even if the replay later fails to equip the pendant at Lucien. [Movement and handoffs](../../control/tasks/quests/temple-of-ikov.ts)
- Verify that the bot wears a useful melee weapon while gathering roots, keeps the ranged bow for the Fire Warrior, and carries 20 unnoted roots before talking to Winelda. After the dialogue, confirm both the inventory decrease and the lava landing. Exercise partial supplies, such as a save that needs one more root or has fired arrows available to recover. [Supplies](../../control/tasks/quests/temple-of-ikov-supplies.ts) · [Handoffs](../../control/tasks/quests/temple-of-ikov.ts)

The [Ikov benchmark revision](https://github.com/notdiogenes/rs-sdk/blob/543cf4f098cb8ce9def007791132af62f78ce0a7/sdk/test/benchmarks/temple-of-ikov.sh) provides `stocked-start` and `empty-bank` for full runs and `guardian-exit` for the saved failure position. From that checkout, pack the game data and run the checkpoint. Use the status command from another terminal.

~~~bash
IKOV_PORT_OFFSET=100 IKOV_BENCH_ACCOUNT=ikovexit \
    bash sdk/test/benchmarks/temple-of-ikov.sh guardian-exit ./ikov-exit-bench
bash sdk/test/benchmarks/temple-of-ikov.sh status ./ikov-exit-bench
~~~

## Biohazard

The [bench recovery notes](https://github.com/notdiogenes/rs-sdk/blob/3c9a81384c65c54b787c6ebcc0e7f5f31e185d0a/control/bench/biohazard-quest-bench.md) describe the reconstructed stocked starts. The [Fleet Desk validation record](../../control/bench/biohazard-fleet-validation.json) records the empty-bank acquisition, full-backpack run, and final reward handoff alongside their script and helper checksums.
