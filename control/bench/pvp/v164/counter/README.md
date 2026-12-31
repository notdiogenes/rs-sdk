# Counterfactual equipment training

The first challenger beat v16.4 head-to-head, 56 wins to 41 in 96 controlled starts each. The paired 97.5% interval for this difference was +3.13 to +29.17 percentage points. It also gained wins in each matched environment. Native kits regressed and the Duel and combined lower bounds stayed below zero, so this checkpoint did not qualify. [First report](referee/comparison.json) · [Checks](../../v164_equipment_referee.py)

## One decision at a time

For each seed and side, the [trainer](../../v164_counter.py) replayed the fight from its opening. The [decision code](options.ts.in) recorded a rolling checksum of the local observation and order history, the selected decision tick, and both legal proposals. Each alternate run varied a single decision and returned to the same controller. The training signal was the difference in verified win indicators at the end of the fight. No reward depended on the weapon, spell, or number of switches. The probe used a private sampling stream. The learned policy receives combat observations and item attributes.

The nine batches used 6,912 fights. In 2,472 pairs a decision could be varied, with 448 changed outcomes. In 1,678 pairs the weapon changed, with 379 changed outcomes. Other eligible pairs include same-staff spell choices. When a sampled decision did not occur, both arms had to reproduce the same action digest. The 48-fight pilot was excluded from fitting. [Batch counts](training.json) · [Pilot](smoke.json.gz)

In [batch 8](pair-8.json.gz), both weapons were available and the two branches used ordinary melee attacks. Assignment was randomized. Of 161 eligible pairs, the whip alone won 19 times and the dragon longsword alone won 18 times. These trials do not establish a universal preference.

## Selection

The [trainer](../../v164_counter.py) fits paired win differences using regularized least squares on 165 observation and action features. It resamples the pairs to vary the fitted weights and ranks policies by wins. Two tracks, all decisions and weapon changes only, ran three rounds apiece. A shared screen chose the strongest learned entrant over 96 starts. The separate repeats were diagnostic. There were 4,608 development fights across these screens and rounds. [Rankings](training.json) · [Checkpoint](model.json)

The [first Referee](../../v164_counter_referee.py) ran 1,472 fights on 176 new seeds. Each matched venue had 128 starts per policy against v15.3 and v16.3. Wins moved from 63 to 68 in PvP Arena, 69 to 74 in Duel Arena and 56 to 66 in Wilderness. The 20-win combined gain had a paired interval of −0.52 to +10.94 percentage points. Escape and pursuit were held fixed. [Full results](referee/comparison.json)

The [next experiment](../context/README.md) used new fights for inventory-based selection and a larger independent evaluation.

## Replay

From the repository root with Python, NumPy and Bun available, replay saved training and qualification. To regenerate simulations, append `train` to the first command after changing directories and `run` to the second. [Trainer](../../v164_counter.py) · [Referee](../../v164_counter_referee.py)

```sh
cd control/bench/pvp
python v164_counter.py
python v164_counter_referee.py
python -m unittest test_v164_counter
```
