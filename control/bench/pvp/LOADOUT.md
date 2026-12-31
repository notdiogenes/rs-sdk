# v15.2 · Stride equipment candidate

In the [Browser assistant](../../dashboard-browser-api.ts), choose **Full Combat → v15.2 · Stride · Candidate** before arming. v15 stays Frontier. Download the decision trace in Activity and limits before rearming. The [recorder](../../fleet-pvp-assistant.ts) saves the encounter as `v15.2-decisions.txt`. A request marked `sent` only records dispatch. Look for `confirmed #` on a later frame and the corresponding worn slot. [Dispatch and trace](../../../server/engine/tools/lockstep/duel-combat.ts)

## What changed

1. [Catalog](loadout_catalog.py) reads all eleven wearable positions, the second inventory action, handedness, combat bonuses and the tier scripts for skill and quest requirements. [Generated rows](../../../server/engine/tools/lockstep/equipment-data.ts)
2. [Selection](../../../server/engine/tools/lockstep/loadout.ts) compares inventory with worn items, fills beneficial slots, and keeps the current item on ties. Weapon choices stay with the combat controller. [Ammunition](../../../server/engine/tools/lockstep/combat-loadout.ts) can come from the pack.
3. [Scoring](../../../server/engine/tools/lockstep/loadout.ts) weighs the selected style, incoming threat, defence and prayer. This heuristic does not value special item effects with no numeric bonus. An unknown worn item is preserved.
4. [Execution](../../../server/engine/tools/lockstep/full-combat.ts) preserves food, movement, the four-extra-action budget and existing Stride torso and leg switch timing. [Browser checks](../../../server/webclient/src/bot/PvpAssistant.test.ts) exercise armour and jewelry restrictions separately. A refused optional accessory can leave the attack intact. Weapon and ammunition prerequisites still gate dependent actions.
5. [Reconciliation](../../../server/engine/tools/lockstep/loadout.ts) records observed slots and reasons for skipped gear. It suppresses duplicate requests while waiting, suppresses unconfirmed items after three ticks for the encounter unless observed equipped later, and delays marginal repeat switches. [Focused tests](../../../server/engine/test/loadout.test.ts)

The [candidate](../../../server/webclient/src/bot/guided-candidate.ts) uses the unchanged [Stride weights](stride-stable/model.json) and [v15.1 guidance](guided/model.json). No training or hosted account duel was run for this release.

## Evaluation design

The [local Referee](loadout_referee.py) compares both versions against [frozen v15.1](https://github.com/notdiogenes/rs-sdk/commit/a50f1bbcbc5a8f7bd018ddac9ef53fe5172c8c6d), with separate scripted runner probes. It checks seeds, seats, openings and kits, and reads the server's worn slots independently of the client. The two seats stay together in the [paired 95% bootstrap](freeze_parity_referee.py). Standard, carried and pre-equipped staff fights share the same 64 seeds across all three venues. Each player receives a water staff, whip, two sharks and runes for 20 Snares. The accessory tests add a black cape, amulet of glory(2) and rune square shield to both players. These are controlled examples. The exact item IDs from the reported live duel are unknown. [Kit](guided_bench.py) · [IDs](../../../server/content/pack/obj.pack)

The [first comparison](loadout-first/comparison.json) found two fewer randomized Duel wins and three fewer Wilderness Deathmatch wins. The revision retains Stride's switch timing for torso and legs when both pieces are already covered by its catalog. The final comparison excludes the first 800 seeds and the v15.1 development and assessment seeds. [Final comparison](loadout-referee/comparison.json) · [Raw v15.1](loadout-referee/v15.1.json.gz) · [Raw v15.2](loadout-referee/v15.2.json.gz)

## Final results

The [comparison](loadout-referee/comparison.json) covers 5,248 local starts, 2,624 per arm, on 800 distinct fresh seeds. With accessories in the pack the observer confirmed all three together in 384 of 384 v15.2 starts, against zero for v15.1. It recorded 1,152 accessory requests with no requests for an already worn accessory. Completion occurred by observation frame 3 in Arena, 64 in Duel and 11 in Wilderness. Frame counts include time before contact.

| Staff fixture | v15.1 wins | v15.2 wins | Paired win difference in points, 95% interval |
| --- | ---: | ---: | ---: |
| PvP Arena, carried | 63/128 | 115/128 | +40.6 [35.2, 46.1] |
| Duel Arena, carried | 76/128 | 112/128 | +28.1 [19.5, 36.7] |
| Wilderness, carried | 66/128 | 108/128 | +32.8 [23.4, 42.2] |
| PvP Arena, worn | 64/128 | 64/128 | 0 [0, 0] |
| Duel Arena, worn | 77/128 | 77/128 | 0 [0, 0] |
| Wilderness, worn | 54/128 | 54/128 | 0 [0, 0] |

Every pre-equipped record matched across versions. The [carried trials](loadout-referee/comparison.json) had fewer Snare requests in Arena (1,729 to 1,619), Duel (1,170 to 1,111) and Wilderness (1,191 to 1,122). Both versions requested multiple Snares in all 384 fights. Fights with both a walk-under request and an observed frozen overlap went from 126 to 125, 120 to 120 and 124 to 126 respectively. The two events need not occur on the same tick. The three standard staff panels had identical action digests.

| Standard panel | v15.1 | v15.2 |
| --- | ---: | ---: |
| Arena Deathmatch wins | 127/256 | 127/256 |
| Wilderness Deathmatch wins | 105/256 | 106/256 |
| Randomized Duel wins | 70/192 | 70/192 |
| Arena Escape utility | 95.12% | 95.12% |
| Wilderness Escape utility | 75.59% | 75.59% |
| Immediate pursuit wins | 127/128 | 127/128 |
| Delayed pursuit wins | 127/128 | 127/128 |

Both versions had 232 verified Arena and 192 verified Wilderness disengagements. Wilderness Escape had 10 timeouts and 16 unconfirmed contacts in each version. Unconfirmed contacts scored zero. The Wilderness Deathmatch interval includes zero. [Panel scores, requests, damage and timeouts](loadout-referee/comparison.json)

## Recommendation for v16

Use v15.2 as a teacher for demonstrated equipment decisions. Pair strategy observations with the requested orders and subsequent confirmed worn slots. Keep eligibility, inventory checks and dispatch deterministic. Exclude blocked, unconfirmed or failed demonstrations. Retain v15.1 as a control and evaluate the student independently against both versions and opponents that start fully equipped. The [matched pre-equipped results](loadout-referee/comparison.json) give no evidence of a general tactical gain. Keep Escape and pursuit under separate evaluation.

## Reproduction

With the [local engine setup](GUIDED.md) and the baseline commit available, run these commands from the repository root, one at a time. The final command verifies existing results without simulating new fights.

```sh
python control/bench/pvp/loadout_catalog.py
python control/bench/pvp/loadout_referee.py v15.1
python control/bench/pvp/loadout_referee.py v15.2
python control/bench/pvp/loadout_referee.py report
python control/bench/pvp/loadout_referee.py
```

## Local checks

The candidate replay reproduced the [raw result](loadout-referee/v15.2.json.gz) byte for byte. The [Referee](loadout_referee.py) checks the catalog, frozen inputs, trial pairing, contact flags and control results. Local test counts were 122 engine, 61 web client, 55 Browser and Fleet Desk, 55 progression and 36 runtime compatibility tests. The comparison with the baseline commit reported no shared adapter, resident worker or solver changes. The local comparison does not verify deployment on the hosted fleet.
