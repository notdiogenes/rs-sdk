# v15 · Transition Goals

**Keep v14 · Break Contact as Frontier.** One unified checkpoint serves Arena and browser simulations in Wilderness and Deathmatch. The flat parent is [v15 · Contrastive Replay](V15-REPLAY.md). The initial hierarchy preserves its weights and changes the manager period from 6 to 24 decisions. Update eight was the planned endpoint. [Checkpoints](v15-hierarchy/model.json) · [Policy](../../../server/engine/tools/lockstep/v15-sequence.ts) · [#235](https://github.com/notdiogenes/rs-sdk/issues/235)

## What the hierarchy learned

The first local batch yielded 1,923 complete 24-decision transitions. K-means discovered three clusters from scaled changes in ten observable features across both modes and venues. The trainer froze these targets. Every 24 decisions a learned manager selects a cluster ID. The worker can renew a latent plan every six decisions and chooses legal actions each decision. The manager learns from each branch's terminal return relative to seven siblings. The worker also receives a bounded score of up to ±0.25 for relative closeness to the selected cluster at the end of a complete segment. Incomplete segments receive only terminal credit. No tactical labels, logout clocks or Referee scores enter the policy. [Trainer](v15_hierarchy.py) · [Cluster definitions](v15-hierarchy/training.json)

Across 4,096 local fights, the 13,038 complete segments fell into the following groups. Each value is the mean change in a normalized observation for segments reaching that cluster. Distance is capped at 12 tiles and divided by 12. The clusters differ most visibly in health and supplies. [Segment records](v15-hierarchy/starts.json.gz) · [Features](../../../server/engine/tools/lockstep/v15.ts)

| Cluster | Segments | Own HP | Opponent HP | Prayer | Food | Distance |
|---|---:|---:|---:|---:|---:|---:|
| 0 | 3,919 | −0.006 | −0.126 | −0.113 | −0.298 | −0.012 |
| 1 | 5,664 | −0.197 | −0.167 | −0.114 | −0.016 | −0.019 |
| 2 | 3,455 | −0.143 | −0.066 | −0.007 | −0.014 | +0.014 |

For sibling trajectories at the same segment index with different selected goals, the Referee compared observed matches with the expected count under random reassignment within that group. In updates 1–4, 29.4% matched against 29.5% expected. In updates 5–8, 32.7% matched against 31.5% expected. This is a descriptive association. Siblings can enter the segment in different states. [Method](v15_hierarchy_referee.py) · [Alignment](v15-hierarchy-referee/qualification.json)

## Deathmatch retention

Ten frozen checkpoints including the original parent faced v14 on the same 128 Deathmatches each. Retention tracks the identical seed, seat, venue and kit for the parent's 54 wins. Update zero measures the timing change before training. [Retention scorecard](v15-hierarchy-referee/retention.json) · [Monitor records](v15-hierarchy-referee/monitor.json.gz)

| Update | Wins | Retained | Lost | Gained | Timeouts |
|---|---:|---:|---:|---:|---:|
| 0 | 47 | 27 | 27 | 20 | 7 |
| 1 | 45 | 23 | 31 | 22 | 13 |
| 2 | 47 | 24 | 30 | 23 | 5 |
| 3 | 54 | 29 | 25 | 25 | 8 |
| 4 | 53 | 31 | 23 | 22 | 9 |
| 5 | 53 | 29 | 25 | 24 | 9 |
| 6 | 52 | 31 | 23 | 21 | 6 |
| 7 | 50 | 27 | 27 | 23 | 12 |
| 8 | 45 | 25 | 29 | 20 | 8 |

## Independent qualification

The Referee scored 7,168 local fights on 128 fresh seeds, disjoint from the training and monitoring panels. In the original level-22 browser Deathmatch on seed 4294663014, the opponent crossed the Wilderness boundary at tick 530 against the untrained hierarchy. The exit reproduced on replay. The Referee rejected that entire 32-fight seed group and used the next unused seed 4294663016 across all four checkpoints, both seats, both kits and both venues. The counts below include the replacement. [Excluded group](v15-hierarchy-referee/excluded.json) · [Scored fights](v15-hierarchy-referee/starts.json.gz)

| Standard panel per 128 starts | v14 | Flat parent | Timing only | Trained |
|---|---:|---:|---:|---:|
| Arena escapes | 95 | 0 | 1 | 3 |
| Browser escapes | 112 | 0 | 0 | 1 |
| Arena Deathmatch wins | 64 | 50 | 47 | 46 |
| Browser Deathmatch wins | 53 | 51 | 49 | 52 |
| Arena pursuit wins | 33 | 1 | 0 | 0 |
| Browser pursuit wins | 0 | 0 | 0 | 0 |

At standard depth, v15 reached no post-combat separation in 251 of 256 fights. Three had gaps only while locked, two qualified for logout. The four escapes comprised two exits and two logouts, compared with 19 exits and 188 logouts for v14. Deathmatch wins changed from 101 to 98 against the flat parent, with a paired 95% interval of −7.8 to +5.5 percentage points. [Results](v15-hierarchy-referee/qualification.json) · [Eligibility](v15-hierarchy-referee/contrasts.json)

The six shorter training distances yielded 519 escapes in 768 starts, up from 395 for the parent and 402 for the timing-only control. The increase versus the parent was 16.1 points with a paired 95% interval of +12.4 to +19.8 points. Boundary exits accounted for 518 of the 519 escapes. Deaths fell from 258 to 186 and KO wins from 108 to 56. In separate role-free browser tests the opponent escaped before the trained assistant made a decision in all 128 starts. [Scorecard](v15-hierarchy-referee/qualification.json) · [Fight records](v15-hierarchy-referee/starts.json.gz)

## Reproduction

Run from this directory. The monitor can evaluate saved checkpoints after training. The final schedule already includes the replacement seed. [Tests](test_v15_hierarchy.py)

```sh
python3 v15_hierarchy.py /tmp/goals-train
python3 v15_hierarchy_referee.py /tmp/goals-ref --monitor
python3 v15_hierarchy_referee.py /tmp/goals-ref
python3 -m unittest test_v15_hierarchy
```
