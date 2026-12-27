# Troll Stronghold departure to Dad

**Planned diagnostics only.** Neither new case has an engine receipt. The [standalone suite](suite.json) leaves applicability unresolved and the [primary suite](../suite.json) retains its separate gates. [Issue #229](https://github.com/notdiogenes/rs-sdk/issues/229) · [Clock rules](../../../../../docs/agents/lockstep.md#choose-the-clock)

## Entries

Both [fixtures](adapter.py) require one point, completed Death Plateau (314=80), scouted path (315=8), Agility 15, Prayer 43 and full health. The [tests](test_departure.py) compare the seed configurations with the archived accounts.

| Case | Prior fixture and expected behavior |
| --- | --- |
| `clean` | The [empty-bank climb](../../../evidence/dt/troll-climb-empty.json) starts at (2896, 3528, 0) with the rescue already accepted, 20 sharks, 200 coins, a Prayer potion and equipped 1333, 1101 and 3105. Permit the [kit provider](../../../../tasks/melee-kit.ts) to inspect the bank. Reject any withdrawal, re-equipping or repeat Denulth conversation. The [original loss](../../../troll-climb-loss.py) is disabled. |
| `bank-boots` | The [bank fixture](../../../evidence/dt/troll-branches.json) starts at (2809, 3441, 0) before Denulth, holding 16 sharks, 200 coins and a rune scimitar. Require unnoted withdrawals of one pair of climbing boots, four sharks, one Prayer potion and one iron chainbody, then the full worn kit before a single Denulth dispatch. The [original dialogue delay](../../../troll-branches.py) is disabled. |

## Boundary and proof

The [prior audit excerpt](prior-route.json) contains selected fields from the [archived branch run](../../../evidence/dt/troll-branches.json), matched by audit SHA-256. The first action after the Dad phase was a walk from (2897, 3618, 0). Three observed attempts at gate 3782 belong to that trace. The [checks](adapter.py) count retries and require the observed region change.

The [private observer](boundary.mjs) captures the selected item before each bank withdrawal and the loadout at the south route phase. It exits synchronously with code 86 at the [production Dad phase](../../../../tasks/quests/troll-stronghold.ts), before the walk, challenge or attack. Both cases require the northbound stile, rocks 3748, 3790, 3791 and the west arena gate. The [gate script](../../../../../server/content/scripts/quests/quest_troll/scripts/quest_troll.rs2) sets [troll_told at bit 4](../../../../../server/content/scripts/quests/quest_troll/configs/quest_troll.varbit). Verify 317=10, 318=16, the exact entrance tile and the stocked kit after logout and reload. Expect an empty bank for `clean` and 26 banked sharks for `bank-boots`. These [exact-stock controls](adapter.py) fail on food or potion use.

## Replay

The [offline tests](test_departure.py) supply synthetic slot observations, boundary markers and save prefixes. They establish assertion behavior only.

```sh
python3 -B control/bench/projects/troll-stronghold/departure/test_departure.py
node --check control/bench/projects/troll-stronghold/departure/boundary.mjs
```

Run one selected case at a time from a prepared private checkout. Use `clean` first, then `bank-boots` with a fresh directory. The filtered [runner](../../../script-project/main.py) derives a world seed separately from the archived account configuration.

```sh
case_id=clean
python3 -B control/bench/script-project/main.py run \
  control/bench/projects/troll-stronghold/departure/suite.json departure \
  "$(mktemp -d)/departure" --engine . --lockstep --case "$case_id" --seed 216
```
