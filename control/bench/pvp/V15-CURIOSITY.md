# v16 · Curiosity

**Keep v14 · Break Contact as Frontier.** Both local runs started at [v16 · Transition Goals](V15-HIERARCHY.md). Each used one policy across Arena, the browser, Deathmatch and Wilderness. The control continued training with the original subgoals. The experiment changed discovery and exploration together. Their individual effects remain unknown. [Curiosity checkpoints](v15-curiosity/model.json) · [Control checkpoints](v15-curiosity-control/model.json) · [#235](https://github.com/notdiogenes/rs-sdk/issues/235)

## Design

Each run used eight updates of 512 fights, including 2,048 Deathmatches, 1,536 shorter Wilderness fights and 512 standard-depth replays. Both used the same first batch, then sampled with their own updated weights on matched schedules. An initial level-22 browser Deathmatch on training seed 4186023005 ended in an invalid boundary exit at tick 188. Both runs used the next four-seed block with matching kit parity in update two. No rejected batch contributed a gradient. [Trainer](v15_curiosity.py) · [Control ledger](v15-curiosity-control/training.json) · [Curiosity ledger](v15-curiosity/training.json)

The experiment fit 48 regions to the parent's 13,038 observed transitions. From regions containing at least 1% of the archive, it chose three centers that maximized their minimum pairwise distance. It mapped them to the existing goal IDs by proximity. Neither actions nor tactical labels entered this selection. Both policy layers received a training-only bonus on completed 24-decision segments, decreasing with prior region visits and revisits within the same fight. The terminal reward and legal moves stayed unchanged. [Discovery and bonus](v15_novelty.py) · [Parent observations](v15_hierarchy.py)

After the shared first update, the 12 least common archive regions accounted for 1,266/11,011 transitions (11.5%) with curiosity versus 967/11,368 (8.5%) for the control. Both visited all 48 regions. The effective number of regions, computed as the exponential of Shannon entropy, was 39.46 versus 40.04. In updates 5–8, selected and reached goals matched 39.4% of the time against 38.8% expected from shuffling within openings. The corresponding control rates were 31.3% and 30.3%. [Exploration and alignment](v15-curiosity-referee/qualification.json)

## Deathmatch retention

Both runs used the same 16 valid monitoring seeds and the same 128 Deathmatches per checkpoint. An update-two browser exit at tick 581 disqualified seed 4294630130 for all checkpoints. The Referee selected the first eight valid seeds at each level. The parent ran once. [Retention](v15-curiosity-referee/retention.json) · [Monitor ledger](v15-curiosity-referee/monitor.json.gz)

| Update | Control wins | Curiosity wins | Curiosity retained /48 | Lost | Gained | Timeouts |
|---|---:|---:|---:|---:|---:|---:|
| 0 | 48 | 48 | 48 | 0 | 0 | 4 |
| 1 | 47 | 44 | 31 | 17 | 13 | 5 |
| 2 | 47 | 52 | 31 | 17 | 21 | 4 |
| 3 | 47 | 59 | 32 | 16 | 27 | 9 |
| 4 | 54 | 48 | 25 | 23 | 23 | 5 |
| 5 | 49 | 54 | 27 | 21 | 27 | 8 |
| 6 | 47 | 54 | 33 | 15 | 21 | 11 |
| 7 | 45 | 53 | 31 | 17 | 22 | 5 |
| 8 | 46 | 44 | 26 | 22 | 18 | 7 |

## Fresh qualification against v14

The Referee scored 7,168 fights on 128 fresh seeds. Across all four models, both venues, seats and kit types, each standard outcome below has 128 starts per row per model. A browser Deathmatch exit invalidates the whole matched seed group. The panel replaced seeds 4294633000 and 4294633004 with the next two level-22 reserves after three such exits. [Referee](v15_curiosity_referee.py) · [Unscored and reserve fights](v15-curiosity-referee/unscored.json.gz) · [Scored fights](v15-curiosity-referee/starts.json.gz)

| Outcome | v14 | Parent | Control | Curiosity |
|---|---:|---:|---:|---:|
| Arena escapes | 96 | 7 | 2 | 8 |
| Browser escapes | 112 | 1 | 2 | 3 |
| Arena Deathmatch wins | 63 | 42 | 57 | 46 |
| Browser Deathmatch wins | 46 | 49 | 51 | 50 |
| Arena pursuit wins | 32 | 0 | 0 | 0 |
| Browser pursuit wins | 0 | 0 | 0 | 0 |

**Keep v14 · Break Contact as Frontier.** At standard depth Curiosity escaped 11/256 times versus 4 for the control, 8 for the parent and 208 for v14. The paired 95% interval for the difference was +0.4 to +5.1 percentage points versus the control and −1.6 to +3.9 versus the parent. Curiosity and the parent each logged out eight times. Curiosity never reached a post-combat gap in 243 starts, reached a gap only while locked in three and had two interrupted clear runs. [Eligibility](v15-curiosity-referee/contrasts.json) · [Results](v15-curiosity-referee/qualification.json)

At the shorter training distances Curiosity escaped 538/768 times versus 441 for the control and 459 for the parent. The gain over the control was 12.6 points with a paired interval of +9.4 to +16.0. Of 538 escapes, 534 were boundary exits. Deathmatch wins were 96/256 versus 108 for the control and 109 for v14. The paired interval versus the control spans −10.9 to +1.6 points. These intervals resample held-out seeds and cover one training run per method. [Pooled results](v15-curiosity-referee/qualification.json)

## Reproduction

Run from this directory with separate scratch folders. The two trainers can run in parallel. The Referee replays every saved checkpoint. [Tests](test_v15_curiosity.py)

```sh
python3 v15_curiosity.py /tmp/curiosity-control control
python3 v15_curiosity.py /tmp/curiosity-train curiosity
python3 v15_curiosity_referee.py /tmp/curiosity-ref
python3 -m unittest test_v15_curiosity
```
