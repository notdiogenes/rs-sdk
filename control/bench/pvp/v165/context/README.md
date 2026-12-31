# Contextual weapon selection

Patched v16.5 remains Frontier. The [first Referee panel](referee/comparison.json) passed one of six checks. The [follow-up](followup/referee/comparison.json) passed three. Neither qualified for v16.6.

## What the policy learned from

The [trainer](../../context_train.py) compares eight continuations from matched starts. Keep the parent order, use a regular poisoned dragon dagger, dragon longsword or abyssal whip, or request a special with any of those three or the granite maul. Training holds the intervention for the remaining fight and fits regularized linear estimates of the difference in terminal wins against keeping the parent order. There are no weapon preference labels or tactical rewards.

The opt-in [selector](../../../../../server/engine/tools/lockstep/context-weapons.ts) rescores eligible melee decisions and adjacent cooldowns using observations such as health, opponent appearance, weapons, shield, freeze, food, cooldown and special energy. The parent order stands when no eligible alternative has positive estimated advantage. Since the policy can reconsider after equipping, a selection need not lead to a button request.

The [initial run](training.json) used 3,072 training fights and 1,152 validation fights. Validation wins were 144 vs 137 per 288. The [second run](followup/training.json) added 2,304 training fights with randomized opening decisions before the matched branches and used another 1,152 validation fights (139 vs 133 per 288). Of 89 additional decision contexts, only five had a maul equipped and nine had partial energy. Neither fit used Referee outcomes as training samples.

## Referee results

Each [initial](referee/comparison.json) and [follow-up](followup/referee/comparison.json) panel used 416 distinct fresh seeds and 3,200 fights, including both seats, matched opponents v15.3 and v16.3, direct play, escape and pursuit. The columns use different seeds. Each cell shows candidate wins vs patched v16.5 within that panel.

| Panel | Fights per arm | Initial | Follow-up |
| --- | ---: | ---: | ---: |
| PvP Arena | 384 | 194 vs 196 | 201 vs 196 |
| Duel Arena | 384 | 219 vs 218 | 222 vs 229 |
| Wilderness | 384 | 198 vs 207 | 207 vs 195 |
| Matched total | 1,152 | 611 vs 621 | 630 vs 620 |
| Direct | 192 | 89 vs 99 | 98 vs 97 |

The [follow-up](followup/referee/comparison.json) cleared the kit, direct and timeout checks. It lost Duel Arena and missed both positive lower bounds. The paired intervals in percentage points were −1.04 to +2.69 overall and −4.69 to +1.04 in Duel. Escape and pursuit stayed level at 65 and 68 successes per arm. Fresh seeds can repeat kits (88 of 367 in this panel).

## Granite maul

The [controlled maul arm](training.json) recorded 294 Quick Smash requests and 275 observed energy deductions with the maul equipped. These are separate counters. In matched Referee combat, the [initial](referee/comparison.json) and [follow-up](followup/referee/comparison.json) selectors chose the maul 61 and three times respectively, with zero Quick Smash requests. Follow-up wins on maul kits were 131 vs 134.

In [eight selected Duel replays](maul.json) from initial validation, the maul was equipped in all eight. Across 21 subsequent decisions while wearing it, the policy never chose it again. The four adjacent attack decisions chose three ordinary whip attacks and one ordinary longsword attack. These replays demonstrate changed intent in this sample. They do not establish a best special weapon.

## Local verification

From `control/bench/pvp` run the following against the saved records.

```sh
python context_train.py
python context_maul.py
python context_referee.py
python context_followup.py
python context_confirm.py
python -m unittest test_context_weapons
```

To regenerate the five reports in order, append `train`, `run`, `run`, `train` and `run` respectively to the first five commands.
