# Wilderness Full Combat · #235

**Full Combat won 117 of 1,792 mixed-loadout starts against Reversal.** The direct model won 116. Retaliate won none. All 117 Full Combat wins came from the darts hybrid and the whip with Ice Blitz. The other five kits earned zero KOs. [Scores](wilderness/metrics.csv) · [Per-fight results](wilderness/starts.csv.gz)

## Fleet Desk controls

In **Browser → PvP Assistant**, turn on in-game Auto Retaliate and turn off autocast. Select **Full Combat**, choose **Escape** or **Deathmatch** and press **Arm** before combat. A fresh incoming hit and a matching turn toward the attacker are required for offensive requests. A turn already active when armed cannot confirm the target. Click **Stop** or type **stop** as the entire public chat draft without Enter. Rearm after the encounter. Existing game actions and native retaliation may continue. [Controls](../../fleet-pvp-assistant.ts) · [Browser input](../../../server/webclient/src/client/Client.ts) · [Tests](../../../server/webclient/src/bot/PvpAssistant.test.ts)

The controller reads visible players, attack cues, equipment, levels and supplies. It checks the Attack option, Wilderness overlay, self slot and the same visible player object, name and slot before each command. Ambiguous threats, a targeting NPC, a conflicting target, an area change or loss of contact disarm it. Only single-target spells are eligible. The Duel Arena keeps Deathmatch and its server-marked opponent. Native retaliation is optional in a duel. [Controller](../../../server/engine/tools/lockstep/duel-combat.ts) · [Mode rules](../../../server/engine/tools/lockstep/combat-session.ts)

Escape can withdraw on vulnerable openings using the mapped surface corridor and detours. Check logout manually. The underground overlay has client tests only. Both local fight levels use surface starts. [Route limits](../../../server/engine/tools/lockstep/assistant.ts) · [Detours](../../../server/engine/tools/lockstep/arena-map.ts) · [Escape settings](breakout/policies.json)

## Local Referee

Reversal opened in Goondelf's equipment. The three controllers shared each seed, seat, level, mode and defender kit at safety 50. Each of four cells used 32 new seeds, both seats and seven loadouts. The 5,376 fights cover 321,782 ticks. Separate pilot and diagnostic seeds were excluded. No model weights were changed. [Schedule and checks](wilderness_referee.py) · [Loadouts](full_referee.py) · [Training study](EFFICIENCY.md)

The comparison uses Retaliate (`support`), the trained session without Fleet Desk dispatch (`model`) and the browser controller with its target and command checks (`fleet`). The Referee translates visible engine updates into controller frames and sends actions through game handlers. The client routefinder, live network timing and multiplayer attribution are outside this two-player simulation. [Fixture](../../../server/engine/tools/lockstep/fleet-fixture.ts) · [Controls](../../../server/engine/tools/lockstep/mixed-fixture.ts) · [Engine](../../../server/engine/tools/lockstep/pvp.ts)

### Results by mode and level

Each row has 448 starts per controller. DPS uses total damage divided by total combat time at 0.4 seconds per tick. Separation is a distance result in the main schedule. The follow-up below checks accepted logouts. [Scorecards](wilderness/metrics.csv) · [Scoring](full_report.py)

| Mode | Level | Retaliate wins | Direct wins | Fleet wins | Fleet separations | Fleet DPS | Incoming DPS | Uptime |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Escape | 22 | 0 | 31 | 30 | 23 | 1.587 | 4.8622 | 81.80% |
| Escape | 30 | 0 | 24 | 28 | 41 | 1.6371 | 4.7491 | 81.91% |
| Deathmatch | 22 | 0 | 34 | 31 | 0 | 1.5929 | 5.0034 | 88.45% |
| Deathmatch | 30 | 0 | 27 | 28 | 0 | 1.6081 | 5.1161 | 88.00% |

### Overall comparison

Against Retaliate, the paired win difference was +6.53 percentage points (95% interval +5.41 to +7.65). Against the direct model it was +0.06 points (−0.39 to +0.50). The DPS difference against the direct model was +0.0012 (−0.0035 to +0.0057). Both intervals against the direct model include zero. The comparison uses 5,000 bootstrap samples of whole seeds within each mode and level, keeping both seats and all kits together. [Paired estimates](wilderness/paired.csv) · [Method](efficiency_referee.py)

| Metric | Retaliate | Direct model | Fleet Desk |
|---|---:|---:|---:|
| Wins | 0 | 116 | 117 |
| Deaths including mutual KOs | 1728 | 1612 | 1611 |
| Mutual KOs | 0 | 3 | 4 |
| Separations | 64 | 64 | 64 |
| Boundary exits | 0 | 0 | 0 |
| Win % | 0.0 | 6.473 | 6.529 |
| Survival % | 3.571 | 10.045 | 10.1 |
| Mean ticks | 50.967 | 64.325 | 64.275 |
| DPS | 0.5195 | 1.6052 | 1.6064 |
| Incoming DPS | 6.3118 | 4.9346 | 4.9308 |
| Net DPS | -5.7922 | -3.3294 | -3.3244 |
| Damage dealt per start | 10.592 | 41.302 | 41.299 |
| Damage taken per start | 128.675 | 126.967 | 126.769 |
| Remaining HP | 1.676 | 3.486 | 3.479 |
| Opponent HP | 88.686 | 66.543 | 66.578 |
| HP plus remaining food | 1.787 | 3.665 | 3.859 |
| Opponent HP plus food | 128.44 | 97.905 | 97.906 |
| Remaining HP and food margin | -126.6529 | -94.24 | -94.0469 |
| Meals used | 1.566 | 1.562 | 1.552 |
| Opponent meals used | 0.012 | 0.432 | 0.434 |
| Died with food % | 0.0 | 0.0 | 0.391 |
| Prayer points used | 15.781 | 25.939 | 25.907 |
| Net special energy used | 0.0 | 13.465 | 13.465 |
| Attack rolls per second | 0.27972 | 0.65327 | 0.65274 |
| Attack uptime % | 44.304 | 85.016 | 85.003 |
| Protected incoming rolls % | 0.21 | 33.352 | 32.835 |
| Accuracy % | 32.723 | 37.16 | 37.203 |
| Rolls into protection % | 69.782 | 34.816 | 35.028 |
| Damage per roll | 1.857 | 2.457 | 2.461 |
| Melee rolls | 7140 | 11037 | 11074 |
| Ranged rolls | 3079 | 14635 | 14565 |
| Magic rolls | 0 | 4449 | 4434 |
| Special rolls | 0 | 2048 | 2048 |
| Freeze effect updates | 0 | 556 | 553 |
| Weapon switches | 0 | 3158 | 3102 |
| Armour change ticks | 0 | 3473 | 3445 |
| Attack requests | 0 | 31670 | 30940 |
| Cast requests | 0 | 6730 | 6715 |
| Prayer requests | 29309 | 47731 | 47182 |
| Walk requests | 584 | 8053 | 7931 |
| Rapid requests | 0 | 512 | 512 |
| Equipment requests | 0 | 10452 | 10337 |
| Skulls recorded | 0 | 0 | 0 |
| Opening rolls | 0 | 0 | 0 |
| Offensive orders before contact | 0 | 0 | 0 |
| Native rolls before first hit, starts | 676 | 676 | 676 |

Uptime covers the first five ticks starting at each server roll, with overlapping ticks counted once. Remaining stock counts HP plus 20 per remaining shark. The ledger tracks requests separately from game rolls and visible changes. [All metrics](wilderness/metrics.csv) · [Definitions](full_referee.py)

### Loadout results

Each loadout has 256 starts per controller across the two modes and levels. [Inventory definitions](full_referee.py) · [All metrics](wilderness/metrics.csv)

| Defender | Direct wins | Fleet wins | Fleet DPS | Taken per start | Stock margin | Contact expirations |
|---|---:|---:|---:|---:|---:|---:|
| Darts hybrid | 78 | 78 | 2.9821 | 129.125 | -18.1055 | 47 |
| Whip and Ice Blitz | 38 | 39 | 2.3235 | 135.602 | -49.793 | 8 |
| Scimitar and dagger | 0 | 0 | 1.8468 | 139.059 | -92.082 | 0 |
| Shortbow | 0 | 0 | 1.0263 | 139.07 | -112.6641 | 0 |
| Dagger and Wind Bolt | 0 | 0 | 0.4369 | 139.035 | -129.4023 | 0 |
| Depleted Wind Bolt | 0 | 0 | 0.2548 | 111.199 | -126.5977 | 0 |
| Unarmed | 0 | 0 | 0.3178 | 94.293 | -129.6836 | 0 |

### Contact and escape checks

Fleet Desk confirmed all 1,792 targets and issued offensive requests in 1,536 starts. The remaining 256 were vulnerable Escape openings. There were no recorded skulls, wrong targets, defender opening rolls, unconfirmed offensive requests or offensive orders before contact. In 676 starts the game's own retaliation rolled after the opponent opened and before the first visible hit. The browser cannot read the server's skull history. These two-player results cannot establish zero skull risk in live multiplayer. [Ledger](wilderness/starts.csv.gz) · [Native retaliation](../../../server/content/scripts/skill_combat/scripts/player/auto_retaliate.rs2) · [Skull rules](../../../server/content/scripts/skill_combat/scripts/pvp/pk_skull.rs2)

The ten-tick contact check disarmed Full Combat in 55 fights, including 47 with the darts hybrid. The Referee kept scoring after disarm. The game can continue native or queued actions. A pre-existing face target cannot confirm a new encounter. A fresh turn observed while armed can persist through a delayed hit as long as the target stays the same. [Dispatch checks](../../../server/engine/tools/lockstep/duel-combat.ts) · [Recorded stops](wilderness/metrics.csv)

A separate 384-start Escape test used fresh seeds with the unarmed and depleted kits. The Referee required 12 tiles of separation and 11 consecutive ticks clear of the server's logout lock, then attempted a logout. Each controller recorded 18 accepted logouts out of 128 starts, 12 at level 30 and six at level 22. Each lost the remaining 110 fights. Full Combat did not improve disengagement in this test. Only the Referee issued logout. [Follow-up rows](wilderness/logout.csv.gz) · [Engine checks](../../../server/engine/tools/lockstep/pvp.ts) · [Scores](wilderness/metrics.csv)

### Verification and reproduction

The 31 webclient, 54 Fleet Desk and 174 engine tests passed, as did repository, webclient and scoped engine typechecks. All eight prior Duel Arena rows matched on replay. A local Chromium check used simulated client data at 320, 390 and 830 pixels. No live account or VPS gameplay was tested. [Client tests](../../../server/webclient/src/bot/PvpAssistant.test.ts) · [Fleet Desk tests](../../dashboard-browser-runtime.test.ts) · [Engine tests](../../../server/engine/test/full-combat.test.ts) · [Duel rows](full-combat/duel-arena.jsonl)

Run `python3 control/bench/pvp/wilderness_referee.py` to audit the seed sets and reproduce the scorecards from the saved rows. With the local engine cache ready, use `--raw /path/to/new-directory --jobs 3` to replay the fights and rebuild the tables. The full output includes every mode, level and loadout, plus differences against both controls. [Referee](wilderness_referee.py) · [Scores](wilderness/metrics.csv) · [Paired estimates](wilderness/paired.csv)
