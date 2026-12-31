# Learning weapon switches through attack completion

## Local experiment

The [trainer](../../sequence_train.py) uses the patched v16.5 weights and bounded retry schedule. Only the experimental weapon controller changes. There are eight choices at a decision point. Keep the inherited orders, make a regular attack with the poisoned dragon dagger, dragon longsword or abyssal whip, or try a special with any of those three or the granite maul. The maul is a special-only option. No weapon or special gets a preference bonus.

The [option controller](../../../../../server/engine/tools/lockstep/sequence-weapons.ts) keeps a legal choice pending for up to eight frames. A special requires an observed equipped weapon, an adjacent opponent and a melee attack. Mask changes or expiry cancel pending choices. Other combat actions, including eating, continue through the parent controller. Completion means a ready attack was requested. The independent execution counters below check what reached the server.

## Two rounds of policy improvement

The [training results](training.json) cover 1,152 screened starts. Five energy settings, four prepared weapons and delayed decisions sample intermediate states. Both players start at 99 HP. Health and cooldown vary during real combat. Inverse square-root frequency weights account for uneven coverage across weapon, energy, health and cooldown bins. These are marginal bins, with no guarantee of covering every combination.

For 233 and 232 reachable branches respectively, the trainer replays all eight arms. The simulator verifies the kit, opening, branch frame, features, action mask, prefix choices, observed gear, energy and damage history, and prior logged equipment and special requests. Illegal interventions fall back to the parent and are excluded from that action's fit. The 3,720 continuations include 40 branch points with Quick Smash immediately available, compared with zero in the [previous experiment](../context/README.md).

The learning target is the paired difference in terminal wins plus net observed damage over the next 12 frames divided by 198. The damage window covers all combat, including incoming damage. It is not a per-weapon damage attribution. Weighted ridge regression estimates the advantage of each legal option over keeping the parent order. Round one resumes the parent after a single option. Round two resumes the learned first policy. Both use the same bounded option execution as evaluation.

Validation covered 384 fresh fights per policy. Ranking minimizes timeouts before maximizing wins, consistent with the [previous selection rule](../../context_train.py). The first update won 192 with two timeouts. The second won 186 with zero and was selected. Its more conservative variant won 181 with zero. Patched v16.5 won 191 with one timeout. Only the selected challenger went to the Referee.

## Independent qualification

[Referee results](referee/comparison.json) on 416 fresh seeds and 3,200 fights, using both seats. The matched panel uses common opponents v15.3 and v16.3. The [six pre-existing checks](../../v164_equipment_referee.py) apply without modification.

| Matched environment | Patched v16.5 | Challenger | Quick Smash rolls |
| --- | ---: | ---: | ---: |
| PvP Arena | 200 | 209 | 9 |
| Duel Arena | 207 | 206 | 6 |
| Wilderness | 210 | 201 | 91 |
| Total per 1,152 fights | 617 | 616 | 106 |

The candidate passed only the timeout check (one vs two in matched combat). Its paired 97.5% intervals in percentage points were −2.17 to +2.00 overall and −1.56 to +1.04 in Duel Arena. It lost two venues, competing kits (267 vs 272), reconstructed kits (91 vs 95), and direct play (94 vs 96 per 192). Escape and pursuit each remained at 77 successes per arm. Patched v16.5 remains Frontier.

The candidate chose Quick Smash 241 times in matched fights. It cancelled 109 choices and sent 106 requests. There were 106 observed energy deductions and 106 server rolls, 56 accurate, totalling 579 rolled damage. Maul kits finished 133 vs 138. The other weapons also produced special rolls. Ordinary explicit choices favored the longsword (5,906) over the whip (1,291) and dagger (339). Those counts exclude inherited decisions. The kit results do not isolate a causal effect of using one weapon.

## Diagnostic definitions

The [Referee report](referee/comparison.json) separates option selections from dispatched button requests, actual equipment changes observed within three frames, energy deductions, and server damage rolls. An equip request can be repeated. A dagger special may produce multiple rolls. Energy is observed on successive frames and a fight can end before a final update. Rolled damage is the server roll capped by target health, not a guaranteed change in final HP. The Duel observer uses the [field auditor's rule for successful zero-damage binds](../../../../../server/engine/tools/lockstep/combat-audit.ts).

## Reproduction

From `control/bench/pvp`, verify the saved data with the following commands.

```sh
python sequence_train.py
python sequence_referee.py
python -m unittest test_sequence_weapons
```

To regenerate locally run `python sequence_train.py train`, followed by `python sequence_referee.py run`. From the repository root run `bun test server/webclient/src/bot/SequenceWeapons.test.ts`.
