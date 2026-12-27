# Unlock the equipment room

The [short control](../test-reports/clean.md#checkpoint-controls) starts beside the stone mechanisms. Five ordered placements at the correct coordinates must leave both documents in the pack and the door unlocked in the journal. [Assertions](../stages.py) · [Next handoff](equipment--report.md)

An [accepted request with no effect](../test-reports/A01.md) stopped the controller before the repair. Targeted lockstep trials now pass for both an ignored and a rejected native request. [Controller](../../../../tasks/quests/death-plateau.ts) · [Private engine fixture](../faults.mjs)

The [earliest stocked entry](../test-reports/clean.md#earliest-stocked-entries) completed the entire guard chain from the castle entrance, including a wager and the five stone placements. The [standalone payout](../test-reports/clean.md#correcting-the-staged-wager) used a zero purse for Harold. A [missing roll](applicability.md#wager-applicability) is distinct from a normal post-special roll.

The [native timing check](../test-reports/A01.md#targeted-400-ms-replay) passed with a single retry on the original target. The repaired controller then placed all five stones and reloaded the two documents.

The [corrected pair](path--equipment.md#both-routes-from-acceptance) verifies the normal 101 stake and 100-coin payout with the purse initialized. [Saved state and roll checks](../test-reports/clean.md#stocked-route-to-equipment-with-the-corrected-purse)

## Primary equipment cases awaiting gameplay

The [primary plan](../suite.json) adds 15 starts at equipment 20 through 60 with route 8. [Offline tests](../test_equipment_plan.py) check registration and reject early stops, missing placements, wrong payouts, repeated IOU reads and changed saved rolls. These cases still need gameplay. The [earlier Tostig](../harold/evidence/ale/buy/228/events.json) and [Grand Tree](../harold/evidence/special/buy/228/events.json) receipts end at drink delivery. Neither reaches the equipment door.

| [Cases](../suite.json) | [Entry](../equipment.py) and required observations |
| --- | --- |
| `first-harold`, `second-eohric` | 20 or 30, stocked map, both drinks and 3,450 coins. Observe the remaining guard contacts in order. |
| `clean-ale`, `bank-ale`, `buy-ale` | 40, retain the special. Start with one ale carried, one banked or none. For the purchase, require Tostig's quote, purchase, debit and return to Harold. |
| `clean-special`, `bank-special`, `buy-special` | 50, start with one special carried, one banked or none. Preserve the wager reserve when buying from the Grand Tree bar. |
| `bank-coins`, `earn-coins` | 50, special held and 999 coins. Withdraw the one banked coin or verify citizen earnings after a bank shortage. Require at least 1,000 coins before serving Harold. |
| `clean-iou`, `bank-iou`, `replace-iou` | 55, settled wager, 1,150 coins and map. Read one held IOU, withdraw one or reclaim one from Harold after an empty bank. Verify item 3103 read before stage 7. |
| `bank-combination`, `replace-combination` | 60, same settled purse. Verify one combination from the bank or Harold before the puzzle. Reject any new wager or IOU read. |

[Service checks](../harold/adapter.py) bind the initial one-unit deficit to the actual source and stock before consumption. [Wager checks](../equipment.py) require a single submitted stake of 101 at entries 20–40 or 1,000 at 50, a dispatched Roll Dice on interface 6675, a 100-coin gain and the IOU. [Door checks](../stages.py) require five ordered placements, the door journal and both documents. [Saved flags](../equipment.py) must show 70/8 and settled dice. A 55/60 recovery must preserve both prior rolls.

For a [seeded diagnostic](../../../script-project/main.py), run from a pinned candidate with a fresh output path. Replace `clean-iou` with the selected case. The [full gate](../../../../../docs/agents/script-project.md) still requires unresolved rows below to be implemented and reviewed, then a fresh unfiltered `--lockstep --qualify-lockstep` campaign.

```sh
python3 control/bench/script-project/main.py run control/bench/projects/death-plateau/suite.json equipment "$(mktemp -d)/run" --candidate . --engine . --lockstep --seed 228 --case clean-iou
```

## Remaining fault triggers

Use the [equipment matrix](applicability.md#equipment) and [scenario definitions](../../../../../docs/agents/fleet-desk-bench-suite.md) for these pending fixtures. The 10 I02 source cases leave partial puzzles and exceptional funding paths open. Existing A01 stone cases do not cover dice.

* **A01, R01, R02, Q01** — At 40, use both drinks and a purse sufficient to cover a missed 101 stake. Record the count submission, dice interface and [queued settlement](../../../../../server/content/scripts/quests/quest_death/scripts/death_guard_equiproom.rs2). Suppress one accepted Roll Dice request, then test refusal separately. A zero roll counts as a loss only after the actual debit and corresponding Harold balance increase. A 100-coin starting purse plus a 101-coin loss leaves Harold with 201, making 202 the [next known-purse stake](../../../../tasks/quests/death-plateau.ts). Reject a repeated charge for an unresolved stake. Separately freeze before submission, freeze during resolution, and restart after a committed IOU before its receipt. Recheck the purse, IOU, journal and fresh living ticks before further dispatch. Use a targeted 400 ms replay for queue timing and stale observations, with explicit trigger and release ticks. Stable stock, saved flags and ordinary progression need only lockstep.
* **D01, Q01** — Replace a read drink choice with the [gamble page](../../../../../server/content/scripts/quests/quest_death/scripts/death_guard_equiproom.rs2), then release the matching page. Require no wrong click. Resume after special service using the [actual saved flag](../harold/evidence/special/clean/228/001-clean.json) and no spare drink. Check that the controller avoids duplicate procurement or service.
* **N01, N02, T01** — Begin on the other side of an inn transition, withhold one accepted landing and release a reachable route. Require the [room and plane checks](../../../../tasks/quests/death-plateau.ts). Separately let a second account take the expected stone before pickup, then verify reacquisition after it returns.
* **I01, I02, C01** — Exercise full and one-free-slot inventory around IOU receipt and stone pickup. Stop after a real placement and resume while the [stone is still on the mechanism](../../../../../server/content/scripts/quests/quest_death/scripts/quest_death.rs2). Verify only missing placements. Interrupt a placement or wager twice by death, with replenishment available in bank and separately absent. Require same-run recovery and no duplicated effect.
* **I02 funding** — Keep the [101-coin opening threshold](../harold/suite.json) separate from the 1,000-coin wager reserve. Also test a quote above spendable cash, funded return and fresh quote before buying. A citizen gain provides no evidence for distinct [ground pickup or gated coin routes](../../../../tasks/coin-supply.ts). Link matching shared proof or run the missing branches before declaring coverage.
