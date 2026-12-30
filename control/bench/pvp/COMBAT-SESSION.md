# Reactive Full Combat for #235

**Keep the retreat policy for vulnerable Escape starts and the narrower prayer rule for Deathmatch.** The first trades KOs for confirmed exits. The second reduced damage taken from Reversal, with one win in 336 unequal-loadout fights. This is a local model and Referee change. Fleet Desk still uses its existing Assistant. [Results](combat-session/metrics.csv) · [Session](../../../server/engine/tools/lockstep/combat-session.ts) · [Live controller](../../fleet-pvp-assistant.ts)

The [offensive efficiency study](EFFICIENCY.md) compares the next Wilderness session with this version on the same seven equipment sets.

## Reversal and Goondelf's equipment

The exported Arena policy matched Reversal on 9,958 decisions over 96 simultaneous-start fights with Barrage permitted. The check compares ordered extra commands, primary actions and idle ticks. It tests the underlying policy independently of the Assistant's contact requirement. [Parity ledger](combat-session/parity.csv) · [Comparator](../../../server/engine/tools/lockstep/combat-fixture.ts)

In the separate reactive check, Reversal opened against Goondelf's loadout. Previous Full Combat, the new session without prayer memory and the final session all recorded 22/48 Escape wins at 2.8446 DPS given and 3.0873 taken, and 17/48 Deathmatch wins at 2.6739 given and 3.1202 taken. Use `finalGoondelf` for this comparison. The earlier `goondelf` panel used the broader prayer rule. [Final starts](combat-session/finalGoondelf.csv.gz) · [Scorecards](combat-session/metrics.csv) · [Loadout](full_referee.py)

## Escape with few supplies or no weapon

The Referee kept the pursuer active until a KO, an exit or 11 consecutive separation ticks after the combat lock cleared. The final eight ticks model a human reaction delay. Only the Referee submitted the logout click and checked the engine's logout state and player count on the next cycle. The policy issues no logout command. [Engine check](../../../server/engine/tools/lockstep/pvp.ts) · [Session](../../../server/engine/tools/lockstep/combat-session.ts)

Each row pools 96 matched, 96 cross-loadout and 96 Reversal starts. Survival includes KOs won and verified logouts. Native retaliation was enabled. The retreat policy sent no offensive commands. [Pooled and individual results](combat-session/metrics.csv) · [Checks](session_referee.py) · [Local fixture](../../../server/engine/tools/lockstep/mixed-fixture.ts)

| Defender | Survived | Verified logouts | KO wins | Deaths | DPS given / taken | Mean food used | HP plus healing left | Attack uptime |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Retaliate | 201/288 | 191 | 10 | 87 | 0.50 / 2.04 | 0.19 | 65.89 | 37.1% |
| Previous Full Combat | 84/288 | 0 | 84 | 204 | 1.46 / 2.31 | 0.48 | 8.90 | 95.2% |
| Updated session | 202/288 | 191 | 11 | 86 | 0.50 / 2.02 | 0.15 | 66.68 | 36.5% |

The session and Retaliate each recorded 83, 81 and 27 logouts against matched kits, different kits and Reversal respectively. Both lost 69/96 against Reversal. The full seven-kit Escape panels below use ordinary separation draws. Those draws do not verify a logout. [Matched](combat-session/logoutMatched.csv.gz) · [Cross](combat-session/logoutCross.csv.gz) · [Reversal](combat-session/logoutChampion.csv.gz) · [Outcome definitions](full_referee.py)

## Seven mixed loadouts

The Referee ran both seats at safety 50, Wilderness levels 22 and 30, using separate seeds for model selection, validation, comparison, logout checks and the final Deathmatch follow-up. Kits cover melee, bow, bronze dagger with air staff and Wind Bolt, Ancient Magicks, a hybrid, unarmed and depleted. The cross-loadout pairings are fixed. The third opponent uses Reversal in Goondelf's equipment. [Schedules and seed audit](session_referee.py) · [Equipment and pairings](full_referee.py)

Numbers show previous Full Combat followed by the updated session. DPS, food and uptime are for the updated session. Use the Escape rows from `matched`, `cross` and `champion`, and the Deathmatch rows from `repeatMatched`, `repeatCross` and `repeatChampion`. [All kits, levels and controls](combat-session/metrics.csv) · [Paired comparisons](combat-session/paired.csv)

| Mode | Attacker | Starts per arm | KO wins | Survival | DPS given / taken | Mean food used | Attack uptime |
|---|---|---:|---:|---:|---:|---:|---:|
| Escape | Matched | 280 | 128 → 86 | 45.7% → 59.3% | 1.75 / 1.80 | 1.38 | 91.9% |
| Escape | Cross | 280 | 129 → 86 | 46.1% → 59.3% | 1.84 / 1.84 | 1.02 | 90.6% |
| Escape | Reversal | 224 | 0 → 0 | 0.0% → 9.8% | 1.14 / 6.17 | 1.55 | 75.7% |
| Deathmatch | Matched | 336 | 161 → 161 | 47.9% → 47.9% | 1.80 / 1.81 | 1.53 | 95.8% |
| Deathmatch | Cross | 336 | 149 → 150 | 44.3% → 44.6% | 1.85 / 1.87 | 1.16 | 95.3% |
| Deathmatch | Reversal | 336 | 0 → 1 | 0.0% → 0.3% | 1.17 / 5.51 | 1.57 | 85.9% |

## Contact and prayer timing

The session waits for an incoming hit. It accepts a hit within two ticks of facing, or one tick later for an isolated, marked Ice Blitz caster with the matching freeze, unchanged weapon and continuous identity. The two-player cross-loadout panels went from 20 missed contacts to zero in 280 Escape starts and 24 to zero in 336 final Deathmatch starts. A started duel still requires the selected name and slot, a hit and both players inside the ring. [Controller](../../../server/engine/tools/lockstep/combat-session.ts) · [Negative tests](../../../server/engine/test/full-combat.test.ts) · [Contact counts](combat-session/metrics.csv)

Holding the last attack style for three ticks after any attack cost 26 matched Deathmatch wins, from 153 to 127 in 280 starts. The final rule remembers two adjacent melee swings two to six ticks apart when the opponent shows a magic weapon between swings. A visible spell takes precedence. Escape uses zero extra ticks. The validation step selected the durations. The narrower trigger was tested separately on fresh seeds. [Selection](session_referee.py) · [Durations](combat-session/guards.json) · [Original experiment](combat-session/matched.csv.gz) · [Follow-up](combat-session/repeatMatched.csv.gz)

Against Reversal, the final rule raised protection coverage from 5.46% to 22.53% and reduced incoming DPS by 0.667 versus the updated controller without a hold. The paired 95% interval was −1.133 to −0.184 DPS. Prayer use rose from 19.61 to 22.85 points per fight. The win-rate interval included zero improvement. Intervals resample seeds 5,000 times within levels and keep both seats and all kits together. [Estimates](combat-session/paired.csv) · [Resource use](combat-session/metrics.csv) · [Method](full_report.py)

## Duel Arena and Fleet Desk

Two local, no-stakes simulations used the challenge, countdown and game handlers. Both fighters carried a bronze dagger, staff of air, chaos runes and two sharks. Food and prayer were disabled. The defender issued 34 Wind Bolt casts with melee disabled, then 21 attacks in a separate duel with magic and movement disabled. Its first command coincided with the first visible hit at ticks 5 and 1 respectively. These are execution checks only. [Simulation](../../../server/engine/test/sim/combat-session.sim.ts) · [Recorded duels](combat-session/duels.jsonl)

For the RL integration, create one `combatSession` per authorized encounter. Supply the current slot, identity key, map, rules, gear and [Escape policy](breakout/policies.json). Leave the experiment overrides unset. Pass consecutive observations to `step(tick, frame, context)`. Only a qualifying opening on a mapped surface route can select withdrawal. Running out of food mid-fight leaves the original combat plan in control. Call `stop()` on cancellation and discard the session. The caller owns identity, authorization, user input, restriction updates and dispatch. [Session API](../../../server/engine/tools/lockstep/combat-session.ts) · [Action contract](FULL-COMBAT.md) · [Restrictions](../../../server/engine/tools/lockstep/full-combat.ts)

The audit rejects a recorded skull, wrong target, opening attack roll, offensive order before contact or timeout. Native retaliation can roll after the attacker opens and before a visible hit. See `beforeHit` for those counts. Two-player tests cannot establish live multiplayer attribution. [Audit](session_referee.py) · [Measurements](full_referee.py) · [Scorecards](combat-session/metrics.csv)

## Reproduction

Run the verifier from `control/bench/pvp`. The second command replays the published seeds on a built local engine with a new scratch directory. Run the Duel Arena simulation separately from `server/engine` and compare the two JSON lines with the committed records. [Referee](session_referee.py) · [Duel output](combat-session/duels.jsonl)

```sh
python3 session_referee.py
python3 session_referee.py --replay ./session-replay --jobs 3 --write
cd ../../../server/engine
NODE_ENV=test bun test/sim/combat-session.sim.ts
```
