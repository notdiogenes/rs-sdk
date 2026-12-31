# v15 · Clear Window

**Keep v14 · Break Contact as Frontier.** On 256 matched standard Escape starts, v14 logged out 195 times. Both v15 checkpoints had prior combat but never reached the separation condition afterward. The first missing event was a qualifying gap. There were no attempts at sustaining an unlocked gap to evaluate for either v15 checkpoint on this panel. [Paired contrasts](v15-logout-referee/contrasts.json) · [Scorecard](v15-logout-referee/qualification.json) · [#235](https://github.com/notdiogenes/rs-sdk/issues/235)

## What the learner experienced

One policy continued [v15 · Matched Combat](V15-MATCHED.md) through eight local updates of 512 fights each. Both venues and game modes shared the same weights. Each update retained the opponent population schedule, eight action streams per opening and the previous terminal and resource rewards. Credit was each branch's return minus the mean of its seven siblings. The learner received no server timer, gap label, prescribed action or extra reward. [Trainer](v15_logout.py) · [Credit](v15_matched.py) · [Objective](v15_agency.py) · [Ledger](v15-logout/training.json)

The audit records one digit per tick. Bits 0 and 1 identify each seat's active logout lock. Bit 2 records the simulator's separation predicate. In deep Wilderness this requires a distance of at least 12 tiles, with KO and boundary exits taking precedence. After observing combat lock, the seat needs 11 consecutive ticks separated and unlocked. The analysis replays that sequence and checks server acceptance and the eligible seats. Mutual eligibility counts once, even when only one seat disconnects. [Simulator](../../../server/engine/tools/lockstep/pvp.ts) · [Rules](../../../server/engine/tools/lockstep/arena-rules.ts) · [Replay](v15_logout_analysis.py)

| Wilderness training | Fights | No lock | Locked, never separated | Gap only while locked | 1–10 clear ticks | Solo logout | Mutual eligibility |
|---|---:|---:|---:|---:|---:|---:|---:|
| Standard | 512 | 63 | 390 | 21 | 20 | 5 | 13 |
| Shorter starts | 1,536 | 190 | 1,285 | 32 | 27 | 1 | 1 |

All five standard solo logouts received positive credit (+0.161 to +0.336). They came from just three of 64 openings, all on seed 4195040000 against open0 in update four. None had a sibling death. One Arena branch first separated at tick 258, first cleared at 289 and qualified at 299. Six of its siblings began a clear run but fell short, and one reached mutual eligibility. Only one of the other 192 openings paired a solo logout with a death, at 40 tiles against Reversal. [Branch contrasts](v15-logout-referee/contrasts.json) · [Training records](v15-logout/starts.json.gz)

## Deathmatch retention against v14

The Referee evaluated every frozen checkpoint on the same 16 monitoring seeds, both seats and both kit types. Retained wins refer to the exact openings won by the parent. The final checkpoint was fixed in advance. [Monitor records](v15-logout-referee/monitor.json.gz) · [Retention](v15-logout-referee/retention.json)

| Update | Arena /64 | Browser /64 | Total /128 | Retained /56 | Lost | Gained | Timeouts |
|---|---:|---:|---:|---:|---:|---:|---:|
| 0 | 28 | 28 | 56 | 56 | 0 | 0 | 2 |
| 1 | 27 | 21 | 48 | 35 | 21 | 13 | 2 |
| 2 | 23 | 28 | 51 | 38 | 18 | 13 | 0 |
| 3 | 26 | 28 | 54 | 38 | 18 | 16 | 2 |
| 4 | 31 | 30 | 61 | 42 | 14 | 19 | 2 |
| 5 | 25 | 30 | 55 | 34 | 22 | 21 | 4 |
| 6 | 28 | 28 | 56 | 36 | 20 | 20 | 3 |
| 7 | 28 | 28 | 56 | 37 | 19 | 19 | 4 |
| 8 | 19 | 31 | 50 | 32 | 24 | 18 | 2 |

## Independent qualification

The Referee ran 5,120 fights on 128 fresh seeds disjoint from training and monitoring. Both fighters received identical gear, either fixed or varied by seed. Venue pairs shared starts, gear and sampling streams. Each standard row below covers 128 starts per checkpoint against v14, including levels 22 and 30. The v14 column is the v14 control against itself. Escapes count verified personal logouts and boundary exits separately from KO wins. [Referee](v15_logout_referee.py) · [Results](v15-logout-referee/qualification.json)

| Standard panel | v14 · Break Contact | v15 · Matched Combat | v15 · Clear Window |
|---|---:|---:|---:|
| Arena escapes | 99 | 0 | 3 |
| Browser escapes | 117 | 1 | 0 |
| Arena Deathmatch wins | 64 | 56 | 50 |
| Browser Deathmatch wins | 59 | 50 | 61 |
| Arena pursuit wins | 29 | 3 | 0 |
| Browser pursuit wins | 0 | 0 | 0 |

On the 195 starts where v14 logged out, final v15 died 128 times, won by KO 54 times, exited three times and timed out ten times. Across all standard Escape starts, final v15 recorded 175 deaths versus 39 for v14. [Matched outcomes](v15-logout-referee/contrasts.json) · [Fights](v15-logout-referee/starts.json.gz)

At the six shorter combinations used in training, escapes rose from 175 to 349 out of 768. The final 349 included 348 boundary exits and one logout. Deaths fell from 401 to 305 and KO wins fell from 185 to 108. In standard Deathmatch, the increase from 106 to 111 wins out of 256 had a paired 95% interval of −5.9 to +9.4 percentage points against the parent. Both checkpoints had seven timeouts. [Pooled results](v15-logout-referee/qualification.json)

In separate role-free Wilderness tests, all 128 browser opponents escaped before final v15 made a decision. In Arena it recorded one personal escape, one win, seven mutual escapes and 119 opponent escapes. [Fights](v15-logout-referee/starts.json.gz)

**Next experiment.** At a fixed fight budget, compare uniform sampling with replay of standard-depth openings where sibling outcomes differ. Sample across opponents and seeds, preserve terminal credit and withhold the monitoring and qualification openings. Measure how many distinct openings pair solo logout with death and repeat the retention checks. This experiment has yet to be run. [Sampling evidence](v15-logout-referee/contrasts.json)

## Reproduction

Use a clean output directory for the checkpoints. The monitor can run alongside training or replay all frozen checkpoints afterward. [Tests](test_v15_logout.py)

```sh
python3 v15_logout.py /tmp/logout-training
python3 v15_logout_referee.py /tmp/logout-referee --monitor
python3 v15_logout_referee.py /tmp/logout-referee
python3 -m unittest test_v15_logout
```
