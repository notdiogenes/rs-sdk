# Learned equipment selection on v16.4

**Keep v16.4.** The candidate won five fewer matched fights overall and two fewer controlled starts in the direct comparison. The Duel Arena gain was inconclusive. [Referee results](referee/comparison.json)

## Fresh-seed evaluation

Each matched start used the same seed, side, opening, inventory and opponent for both policies. Opponents were v15.3 and v16.3. Intervals show the candidate minus v16.4 in percentage points, from 20,000 paired seed resamples stratified by environment and scenario. [Design](../../v164_equipment_referee.py) · [Scoring and intervals](../../v164_recheck.py) · [Counts](referee/comparison.json)

| Matched wins | Starts per policy | v16.4 | Candidate | 97.5% interval |
|---|---:|---:|---:|---:|
| PvP Arena | 128 | 61 | 60 | −11.72 to +9.38 |
| Duel Arena | 128 | 64 | 67 | −6.25 to +11.72 |
| Wilderness | 128 | 64 | 57 | −16.41 to +4.69 |
| Combined | 384 | 189 | 184 | −7.29 to +4.69 |
| Both weapons available, subset | 192 | 90 | 83 | −12.50 to +5.21 |

In the competing subset, the candidate wore the abyssal whip in 120 starts versus 80, for 4,753 observed ticks versus 4,776. It wore the dragon longsword in six starts versus 14. Direct transitions from longsword to whip numbered five versus zero. Neither policy went directly from whip to longsword. Observed weapon changes rose from 1,904 to 11,679, including first equips. The candidate revised 9,014 cooldown decisions. These counters do not isolate which decisions caused losses. [Equipment counters](referee/comparison.json) · [Observer](../../v164_equipment_referee.py)

The 176 fresh seeds covered 1,472 fights. In 192 direct fights with assignments reversed, v16.4 won 47 of its 96 controlled starts and the candidate won 45 of 96. Escape and pursuit each scored 81/128 for both policies. The 512 role checks required identical records apart from trial index. The scorer was disabled for these roles. [Validation](../../v164_equipment_referee.py) · [Results](referee/comparison.json)

Promotion required positive lower bounds for Duel and combined combat, a direct lead, no loss by venue or kit type and no extra combat timeouts. Only the timeout check passed. The Duel fixture isolates the opponent's equipment counters because both fighters share an observer. The direct Duel blocks were rerun on the same seeds after that correction. [Checks](referee/comparison.json) · [Regression tests](../../test_v164_equipment.py)

## Local training and replay

Five rounds of 168 fights evolved 84 weights against the frozen incumbent. A separate 256-fight selection round chose the best learned finalist at 33/64 wins, behind the incumbent at 36/64. Only verified wins ranked policies. The 140 distinct randomized evaluation kits were checked against the training and selection inventories. [Training code](../../v164_equipment.py) · [Round results](training.json) · [Separation checks](../../v164_equipment_referee.py)

The [scorer](choice.ts.in) compares legal weapons, special activation, cooldown preparation and compatible slot upgrades using equipment statistics, style, current gear and combat state. The inherited controller supplies the attack intent and legal actions. Slot upgrades are scored individually in context. This is a local experiment with no change to Browser selection. [Fixture](../../v164_equipment.py)

Replay the stored rankings and Referee report from the repository root with Python, NumPy and Bun available.

```sh
cd control/bench/pvp
python v164_equipment.py
python v164_equipment_referee.py
python -m unittest test_v164_equipment
```

To regenerate the saved fights, use `python v164_equipment.py train` followed by `python v164_equipment_referee.py run`. [Trainer](../../v164_equipment.py) · [Referee](../../v164_equipment_referee.py)
