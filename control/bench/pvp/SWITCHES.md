# v15.3 · Stride equipment switches

Choose **Full Combat → v15.3 · Stride · Candidate** in the [Browser](../../dashboard-browser-api.ts). v15 remains Frontier. The [candidate](../../../server/webclient/src/bot/guided-candidate.ts) keeps the [v15.2 weights](stride-stable/model.json) and [guidance](guided/model.json). [Download decisions](../../fleet-pvp-assistant.ts) records the observed weapon, energy, animation, planned actions, requests and confirmations.

## Five execution changes

1. [Quest checks](../../../server/engine/tools/lockstep/loadout.ts) distinguish unavailable client information from a known unmet requirement. A hidden prerequisite allows one legal attempt. A dependent attack waits for the worn slot. Three ticks without confirmation suppress the item until it appears equipped. Known level, quest and duel restrictions still apply.
2. [Armour selection](../../../server/engine/tools/lockstep/loadout.ts) ranks gear for the next attack and observed threat. A staff swing counts as melee. A cast can switch to the mystic top and remove a penalizing shield and helmet if space and the four extra actions permit. A useful lone shield can stay when the staff offsets its penalty. [Browser dispatch](../../../server/engine/tools/lockstep/duel-combat.ts) allows the spell to proceed after an optional removal fails.
3. [Cooldown preparation](../../../server/engine/tools/lockstep/loadout.ts) starts while underneath or during the last two recovery ticks at distance one when a confirmed hold lasts beyond recovery. A weapon requiring confirmation or a change of armour can start early. Simple weapon swaps can wait for the attack tick. Eating and movement retain priority.
4. [Attack timing and Cleave](../../../server/engine/tools/lockstep/full-combat.ts) coalesce spell animations and delayed rune changes within one recovery window. Cleave requires a worn dragon longsword, an adjacent target in sight, legal melee and specials, at least 25% energy and an inactive special bar. A bind takes priority. Against melee protection, Cleave also requires a live hold. The [client](../../../server/webclient/src/bot/SpecialAttack.ts) checks bar visibility. The [roll audit](../../../server/engine/tools/lockstep/combat-audit.ts) recognizes the longsword special.
5. The [local Referee](switch_referee.py) limits quest information in both arms to the Browser view. It evaluates against [frozen v15.2](https://github.com/notdiogenes/rs-sdk/commit/d9038fb7dec561b598d209e6e52d818510ad31c9) and uses separate runner probes. An independent observer records worn slots, overlap during a hold, requests, animation 1058 and special energy changes. [Browser tests](../../../server/webclient/src/bot/PvpAssistant.test.ts) · [Engine tests](../../../server/engine/test/loadout.test.ts)

## Local test design

The [reconstructed kit](switch_referee.py) starts both players unequipped with the eleven equipment IDs from the decision trace. These cover a ring of dueling, Zamorak cape, rune kiteshield, amulet of glory, staff of water, climbing boots, rune full helm, dragon chainbody, mystic robe top, dragon longsword and ancient staff. [Item IDs](../../../server/content/pack/obj.pack)

The [fixture](switch_referee.py) assumes a standard spellbook, 70 Prayer, 80 nature runes, 100 earth runes, no food and server-side quest unlocks for the sword and ancient staff. It can cast Entangle. The [separate Magic 50 fixture](guided_bench.py) has a water staff, whip, two sharks and supplies for Snare. Its carried variant adds a rune square shield, cape and amulet. Live quest completion, exact rune stock and network timing remain unverified.

[Development results](switch-development.json) record two earlier schedules. The first candidate won 183/384 reconstructed fights against 197/384. After stabilizing armour and allowing Cleave during a hold, the second won 249 against 200 but lost ground on carried accessories, 158 against 190. The final revision delays a simple weapon switch and weighs the defensive value of a lone shield. Both earlier schedules are excluded from the [final comparison](switch-referee/comparison.json).

## Final paired results

The [Referee](switch_referee.py) checks seed, side, opening and kit across 2,624 starts per version, 5,248 total. There are 864 unique seed values. Both seats run for each seed, and the staff panels reuse seeds across venues. The [paired bootstrap](freeze_parity_referee.py) keeps both seats together and reports 95% intervals within each panel. The table gives wins per 128 starts. The intervals describe the change in percentage points.

| Reconstructed kit | v15.2 | v15.3 | Change | 95% interval |
| --- | ---: | ---: | ---: | ---: |
| PvP Arena | 63 | 83 | +15.6 | +7.8 to +23.4 |
| Duel Arena | 75 | 75 | 0.0 | −11.7 to +12.5 |
| Wilderness | 80 | 91 | +8.6 | −3.1 to +20.3 |

Across the three venues, wins moved from 218 to 249 out of 384. Only the PvP Arena interval excludes zero. The [v15.3 observer](switch-referee/v15.3-trace.json.gz) saw the sword, chainbody, water staff and mystic top at least once each in every fight and zero ancient staff equips. The [v15.2 observer](switch-referee/v15.2-trace.json.gz) saw neither the sword nor the chainbody. These counts measure slot use at some point during a fight.

The [raw observations](switch-referee/v15.3-trace.json.gz) include 3,088 sword or chainbody requests during recovery, 1,954 while sharing the opponent's tile. In 383 of 384 starts the bot requested a walk-under and the observer recorded overlap during a hold. These are fight-level events. There were 1,599 Cleave requests, 1,593 animations and 1,593 observed energy drops with the sword worn. Six knockout fights each had one extra request. The counters do not establish whether those requests executed.

## Broader checks

The [full comparison](switch-referee/comparison.json) shows identical action digests in all 384 standard Snare starts. With accessories carried, both versions equipped all three together in 384 of 384 starts. The table gives wins except where labeled utility.

| Panel | Starts per version | v15.2 | v15.3 |
| --- | ---: | ---: | ---: |
| Standard Snare, PvP Arena / Duel Arena / Wilderness | 128 each | 64 / 81 / 68 | 64 / 81 / 68 |
| Carried accessories, same order | 128 each | 64 / 76 / 59 | 61 / 76 / 59 |
| Randomized Duel Arena | 192 | 76 | 73 |
| PvP Arena Deathmatch | 256 | 126 | 126 |
| Wilderness Deathmatch | 256 | 99 | 102 |
| PvP Arena Escape utility | 256 | 95.31% | 95.31% |
| Wilderness Escape utility | 256 | 76.37% | 75.20% |
| Short / immediate runner probes | 128 each | 126 / 126 | 126 / 126 |

Each version recorded 233 verified PvP Arena escapes. Verified Wilderness escapes fell from 191 to 188, with 18 unconfirmed contacts scored zero and two timeouts per version. No target errors, premature contacts, unexpected Wilderness skulls or requests for already worn items were recorded. The Wilderness Escape utility difference has a paired 95% interval of −3.13 to 0 percentage points. Keep v15.3 available for equipment testing. Duel transfer and escape still need validation before promotion. [Panel results](switch-referee/comparison.json) · [Scoring](freeze_parity_referee.py)

## Reproduction

Use the [local engine setup](GUIDED.md) and a checkout containing the [v15.2 commit](https://github.com/notdiogenes/rs-sdk/commit/d9038fb7dec561b598d209e6e52d818510ad31c9). From the repository root run each arm separately. The last command alone verifies stored results against the source, model hashes, schedules and paired input checks.

```sh
python control/bench/pvp/switch_referee.py v15.2
python control/bench/pvp/switch_referee.py v15.3
python control/bench/pvp/switch_referee.py report
python control/bench/pvp/switch_referee.py
```

[Baseline standard](switch-referee/v15.2-standard.json.gz) · [Candidate standard](switch-referee/v15.3-standard.json.gz) · [Baseline carried](switch-referee/v15.2-carried.json.gz) · [Candidate carried](switch-referee/v15.3-carried.json.gz)
