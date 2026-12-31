# Weapon selection and special timing experiment

**Patched v16.5 remains Frontier.** The [candidate](validation.json) passed one of six [promotion checks](referee/comparison.json). The opt-in [weapon controller](../../../../../server/engine/tools/lockstep/weapon-plan.ts) is only configured in this experiment. The Browser model roster and [released weights](../model.json) are unchanged.

## Local training

The [trainer](../../weapon_train.py) kept the combat weights and retry schedules fixed. It searched policies using terminal wins, with fewer timeouts taking priority. No reward was attached to a weapon, damage, special use or timing. The [1,664-fight grid](training.json) paired each regular weapon with each special and with conserving energy, plus patched v16.5. Each arm played 128 Duel starts against v15.3 and v16.3 on both seats. Aggregated over four spending options, the longsword won 242, whip 240 and dragon dagger (p) 238.

The [second round](training.json) searched timing for the leading regular weapon on 1,792 additional fights. Each special could spend immediately or use sampled coefficients on observed HP and energy. The leading two whip variants tied at 56 wins against 58 for the parent. Equal scores retain the first tested option.

[Validation](../../weapon_select.py) compared four finalists and patched v16.5 on 288 starts apiece across all three environments. The best challenger used the poisoned dagger for regular attacks and the whip for specials when eligible. It won 128 with one timeout against 136 with two timeouts. This is a finite policy search with a single regular and special pairing per candidate. The previous controller handles situations outside the learned decision, including missing regular equipment.

## Independent Referee

The [Referee](../../weapon_referee.py) used 416 fresh seeds for 3,200 fights, including both seats. Of 251 randomized test kits, 58 also appeared in training or validation. [All comparison records](referee/comparison.json) include paired 97.5% intervals. Direct starts score each controlled side separately.

| Environment | Matched wins, v16.5 | Matched wins, candidate | Direct, v16.5 | Direct, candidate |
|---|---:|---:|---:|---:|
| PvP Arena | 210 | 204 | 33 | 29 |
| Duel Arena | 219 | 216 | 35 | 34 |
| Wilderness | 185 | 184 | 39 | 31 |
| All | 614 | 604 | 107 | 94 |

Each arm had 1,152 matched starts and 192 direct starts. Both had zero matched timeouts. Escape and pursuit were unchanged at 73 and 71 successes per 128 starts respectively. The candidate's matched win-rate difference was −0.87 percentage points (−2.43 to +0.69). Direct play was −6.77 points (−11.46 to −2.60). Nine of ten net matched losses came from competing loadouts. The weapon log counts planned actions, including special requests, without inferring server acceptance.

## Reproduce

From `control/bench/pvp`, run `python weapon_train.py`, `python weapon_select.py` and `python weapon_referee.py` to verify saved data in order. For full local simulations use `python weapon_train.py train`, `python weapon_select.py run` and `python weapon_referee.py run`. Run `python -m unittest test_weapon_search` for regression checks. The historical [retry comparison](../retry/referee/comparison.json) stays pinned to revision 56c4a5a.
