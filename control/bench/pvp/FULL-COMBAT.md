# Full Combat model and Referee results for #235

**Reversal parity passed for Goondelf's loadout. Mixed-gear Escape still has a survival regression.** Fleet Desk continues to use its existing Assistant. The model and the local Referee are the scope of this change. [Parity records](full-combat/parity.csv) · [Scorecards](full-combat/metrics.csv) · [Fleet Desk controller](../../fleet-pvp-assistant.ts)

The [follow-up study](COMBAT-SESSION.md) covers vulnerable Escape starts, delayed Ice Blitz contact, prayer timing and two local Duel Arena simulations.

## Goondelf parity

The Referee first ran 288 local fights against Reversal, Adaptive and an opponent that turns back after retreating. Both seats used Goondelf's kit at safety 50 in Escape and Deathmatch, levels 22 and 30. The exported controller issued the actions. The original Arena controller evaluated each observation independently. Any difference in ordered extra commands, primary action or idle decision aborts the run. All 30,500 decisions matched, including 32,100 extra commands and 12,510 non-idle primary actions. This check uses a simultaneous start and permits Ice Barrage. [Fixture](../../../server/engine/tools/lockstep/combat-fixture.ts) · [Schedule](full_referee.py) · [Results](full-combat/parity.csv)

A separate test required incoming contact before the defender could issue commands. Both sides wore Goondelf's kit and the opponent used Reversal. The first reactive test recorded 75/160 wins with the Arena policy and 1/160 through generic single-target translation. The follow-up kept Reversal's combat decisions and changed its ice spell to Blitz when area spells were unavailable. [Reactive records](full-combat/reactive.csv.gz) · [Fresh follow-up](full-combat/blitz.csv.gz)

| Reactive defender | Escape wins | Deathmatch wins | Escape DPS given / taken | Deathmatch DPS given / taken |
|---|---:|---:|---:|---:|
| Generic translation, single target | 2/96 | 0/96 | 2.14 / 5.22 | 1.99 / 5.52 |
| Reversal, Ice Blitz | 45/96 | 34/96 | 2.87 / 2.90 | 2.55 / 2.99 |
| Reversal, Ice Barrage | 50/96 | 46/96 | 3.00 / 2.93 | 2.70 / 2.94 |

The paired 95% intervals for Blitz minus Barrage were −18.75 to +8.33 percentage points in Escape and −22.92 to −2.06 in Deathmatch. Barrage parity does not establish parity for Blitz, reactive starts or arbitrary equipment. [Paired estimates](full-combat/paired.csv)

## Mixed-loadout benchmark

The local Referee ran 5,376 held-out fights at safety 50. Each mode includes levels 22 and 30, both seats, seven kits, and three defenders on the same seeds. Native Auto Retaliate was enabled for all defenders. The attacker opened. The two arms below show the existing Retaliate helper and Full Combat with the validated choices. The third arm uses the generic translation before training. [Schedule and gear](full_referee.py) · [All metrics by kit, mode and level](full-combat/metrics.csv)

| Opponent | Mode | Starts per arm | Win % | Survival % | DPS given | DPS taken | Attack uptime % |
|---|---|---:|---:|---:|---:|---:|---:|
| Matched kit | Escape | 336 | 15.8 → 51.5 | 44.3 → 51.5 | 1.24 → 1.80 | 1.89 → 1.78 | 70.3 → 95.5 |
| Matched kit | Deathmatch | 336 | 24.1 → 50.9 | 24.1 → 50.9 | 1.35 → 1.80 | 1.93 → 1.80 | 77.4 → 95.7 |
| Different kit | Escape | 336 | 25.0 → 42.3 | 53.6 → 42.6 | 1.58 → 1.92 | 1.94 → 2.00 | 79.2 → 95.2 |
| Different kit | Deathmatch | 336 | 45.5 → 47.3 | 45.5 → 47.3 | 1.69 → 1.96 | 1.83 → 1.93 | 86.2 → 95.3 |
| Goondelf Reversal | Escape | 224 | 0 → 0 | 5.4 → 0 | 0.49 → 1.18 | 6.27 → 6.34 | 42.0 → 84.4 |
| Goondelf Reversal | Deathmatch | 224 | 0 → 0 | 0 → 0 | 0.48 → 1.07 | 6.51 → 6.41 | 47.3 → 83.4 |

The seven defender kits were rune scimitar with dragon dagger, shortbow with bronze arrows, bronze dagger with air staff and Wind Bolt, whip with Ancient staff and Ice Blitz, rune darts with melee and Fire Wave switches, unarmed with no supplies, and a depleted Wind Bolt kit. Matched and cross-kit attackers used a fixed translation. The final opponent used the original Reversal policy with Goondelf's loadout and Barrage. Mixed defenders had single-target spells only. [Kit definitions and pairings](full_referee.py) · [Fixture](../../../server/engine/tools/lockstep/mixed-fixture.ts)

- With the bronze dagger, air staff, Wind Bolt and two sharks, Full Combat won 48/96 matched starts against 3/96 for Retaliate. In all matched kits combined, Full Combat recorded 3,184 magic rolls, 768 dagger special rolls, 6,802 observed weapon changes and 1,730 body or leg changes. [Matched starts](full-combat/matched.csv.gz)
- With depleted or bare kits, matched Escape survival fell from 96/96 to 49/96. Retaliate recorded 96 separation draws. The Referee counts a twelve-tile break as a draw. It did not verify logout. Cross-kit survival fell 11.01 points overall, with a 95% paired interval of −15.48 to −6.25. [Matched starts](full-combat/matched.csv.gz) · [Outcome rules](../../../server/engine/tools/lockstep/tactics.ts) · [Paired results](full-combat/paired.csv)
- No mixed defender beat Goondelf Reversal. The learned policy protected against 5.6% of incoming attack rolls across those 448 starts. Equipment, opening initiative, permitted spells and controller all differ in this comparison. [Reversal starts](full-combat/champion.csv.gz)
- The bow defender missed contact in 48 cross-kit starts against Blitz, all in the same seat. Those losses remain included. In a separate two-player diagnostic on fresh seeds, binding the only possible attacker and waiting for a hit increased activations from 64/128 to 128/128 and wins from 1/128 to 2/128. This exception exists only in the local fixture. [Cross-kit starts](full-combat/cross.csv.gz) · [Delayed hits](full-combat/delay.csv.gz)

## Training and measurement

The Arena network and Reversal plan stayed frozen. Training selected one of five combat options for each starting kit family and mode using 1,680 paired fights. Options covered the base translation, close contact, distance, freeze and retreat control, and earlier specials with later eating. The independent 448-fight validation retained a change only on a strict improvement. Deathmatch rewards a win with five points. Escape adds four for survival. Fewer timeouts take priority. Both modes kept the burst option for melee, and Deathmatch also kept it for standard magic. [Export](combat_model.py) · [Training](full-combat/fit.csv.gz) · [Validation](full-combat/validation.csv.gz) · [Selections](full-combat/policy.json)

On held-out matched gear, training changed win rates by −0.30 points in Escape and +3.87 in Deathmatch relative to the base translation. On different gear those differences were 0 and −0.30. The larger gains against Retaliate include the change to active combat. The paired intervals use 5,000 bootstrap draws stratified by starting level, keeping both seats and all kits of a seed together. [Calculations](full_report.py) · [Intervals](full-combat/paired.csv)

DPS uses direct damage from landed hitmarks over all fight ticks at 0.4 seconds per tick. Uptime is the fraction of ticks covered by a server attack roll on that tick or in the previous four ticks. Stock counts current HP plus 20 per remaining shark. The Referee tracks the rival's actual resources after decisions. The mixed agent uses visible HP and damage and accepts an explicit healing estimate when available. Scorecards separate issued commands, observed swaps and attack rolls. A dagger special can produce two rolls. [Metrics](full_report.py) · [Per-fight ledger](full_referee.py) · [Audit](../../../server/engine/tools/lockstep/combat-audit.ts)

The measured defender never opened combat, acquired a recorded skull or issued a wrong-target command in these panels. Native retaliation could occur after the opponent attacked and before the first visible hit. The `beforeHit` column counts those starts. The Referee rejects an early offensive command or an opening roll. Local two-player observations cannot establish multiplayer attribution. [Checks](full_report.py) · [Results](full-combat/metrics.csv)

## Fleet Desk handoff

Use [fullCombat](../../../server/engine/tools/lockstep/full-combat.ts) once per authorized encounter. Provide the opponent index, seat, mode, walk and sight checks, and duel bounds where applicable. Call `step(tick, frame)` with consecutive observations and fresh authorization. Dispatch extras in order, then the primary command. Revalidate inventory slots and the target before dispatch. Call `stop()` on cancellation. A stale frame, authorization loss, changed target, death or leaving the supplied duel bounds latches the controller off. The caller owns identity, permission, input cancellation and packet dispatch. [Controller tests](../../../server/engine/test/full-combat.test.ts)

Supply the current worn slots and backpack, spellbook and Magic level, base Prayer level, equipment eligibility, applicable restrictions and observed swings or casts. Permit area spells only when appropriate for the encounter. The trained gear path keeps the Arena policy. The mixed path translates its intent using current weapons, worn ammunition, elemental and binding spells, ice spells, torso and leg switches, recognized food and dragon dagger specials. Other special attacks and arbitrary spell families remain unqualified. The benchmark used Wilderness maps, with separate unit tests at Duel Arena coordinates. [Capabilities](../../../server/engine/tools/lockstep/combat-loadout.ts) · [Generated catalogue](../../../server/engine/tools/lockstep/combat-items.ts) · [Tests](../../../server/engine/test/full-combat.test.ts)

## Reproduction

From `control/bench/pvp`, run `python3 full_report.py` to check the committed results and generated tables. With a built local engine, run these commands in order for a fresh replay of the published schedule. Use a new scratch directory. [Runner](full_referee.py) · [Checks](full_report.py)

```sh
python3 combat_model.py
python3 full_referee.py ./full-combat-replay --jobs 3
python3 full_report.py --write
python3 full_report.py
```
