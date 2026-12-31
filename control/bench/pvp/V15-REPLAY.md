# v16 · Contrastive Replay

**Keep v14 · Break Contact as Frontier.** This study compares two unified v16 policies, Contrastive Replay and Uniform Replay, starting from [v16 · Clear Window](V15-LOGOUT.md). Each uses one set of weights in Arena and the browser across Wilderness and Deathmatch. [Contrastive checkpoints](v15-replay-contrast/model.json) · [Uniform checkpoints](v15-replay-uniform/model.json) · [#235](https://github.com/notdiogenes/rs-sdk/issues/235)

## Controlled replay experiment

Each run trained locally for eight updates of 512 fights. The shared fresh schedule covered 2,048 Deathmatches and 1,536 shorter Wilderness fights. The other 512 fights replayed 64 standard-depth openings with eight new learner action streams per opening. The trainer restored each archived opponent, loadout, seed and seat, then recomputed credit from the current learner's new trajectories. No action was prescribed. Server logout traces were collected after the policy update for analysis. [Trainer](v15_replay.py) · [Terminal reward](v15_agency.py) · [Credit](v15_matched.py)

The pool contained 128 openings from the Matched Combat and Clear Window training ledgers. Both samplers selected paired Arena and browser starts without replacement, balanced by kit type and Wilderness level. Uniform used a seeded shuffle. Contrastive ranked pairs by the higher of the two venue priorities, with seeded tie breaks. Solo logout with a sibling death ranked first, then solo logout, escape with death, mutual escape with death, KO win with death and distinct outcome count. [Sampler](v15_replay.py)

| Standard-depth training metric | Uniform | Contrastive |
|---|---:|---:|
| Selected openings with an archived solo logout | 4 | 9 |
| Reproduced a prior solo logout | 3 | 6 |
| First solo logout on that opening | 1 | 5 |
| Openings with both solo logout and death | 0 | 4 |
| Solo logouts in 512 replays | 6 | 20 |
| Distinct seeds producing solo logouts | 2 | 4 |
| KO wins | 194 | 166 |
| Timeouts | 27 | 49 |

Nine of the 20 contrastive solo logouts came against open0. This is a selected training sample. The held-out results below measure transfer. [Contrastive fights](v15-replay-contrast/starts.json.gz) · [Uniform fights](v15-replay-uniform/starts.json.gz) · [Coverage](v15-replay-referee/qualification.json)

## Deathmatch retention

The Referee evaluated 128 Deathmatches per checkpoint against v14 on 16 dedicated seeds across both venues, both seats, two kit types and levels 22 and 30. The shared parent ran once. Retained wins count the same openings won by the parent. Both final checkpoints were fixed in advance. [Monitor records](v15-replay-referee/monitor.json.gz) · [Retention](v15-replay-referee/retention.json)

| Update | Uniform wins | Contrastive wins | Uniform retained /45 | Contrastive retained /45 | Contrastive timeouts |
|---|---:|---:|---:|---:|---:|
| 0 | 45 | 45 | 45 | 45 | 5 |
| 1 | 54 | 51 | 28 | 29 | 2 |
| 2 | 46 | 48 | 25 | 25 | 4 |
| 3 | 53 | 54 | 33 | 30 | 5 |
| 4 | 47 | 48 | 27 | 25 | 9 |
| 5 | 45 | 44 | 26 | 21 | 5 |
| 6 | 53 | 57 | 26 | 27 | 6 |
| 7 | 47 | 48 | 21 | 25 | 7 |
| 8 | 55 | 50 | 30 | 27 | 9 |

## Independent qualification

The Referee used 128 fresh seeds disjoint from training and monitoring. Each fighter received the same loadout in each trial. The table shows standard results out of 128 fights per row and model. Escape counts verified personal logouts and boundary exits. Knockouts are scored separately. [Referee](v15_replay_referee.py) · [Fights](v15-replay-referee/starts.json.gz)

| Outcome | v14 | Clear Window | Uniform | Contrastive |
|---|---:|---:|---:|---:|
| Arena escapes | 96 | 5 | 4 | 3 |
| Browser escapes | 117 | 1 | 0 | 0 |
| Arena Deathmatch wins | 63 | 40 | 49 | 52 |
| Browser Deathmatch wins | 51 | 42 | 49 | 42 |
| Arena pursuit wins | 32 | 0 | 2 | 0 |
| Browser pursuit wins | 0 | 0 | 0 | 0 |

Contrastive Replay never reached the post-combat gap in 246 of 256 standard Escape starts. Four reached separation only while locked, four began an interrupted clear run, and two qualified for logout. One further escape was a boundary exit. v14 recorded 190 logouts and 23 exits. In the separate role-free browser panel, all 128 opponents escaped before Contrastive Replay made a decision. [Eligibility](v15-replay-referee/contrasts.json) · [Fights](v15-replay-referee/starts.json.gz)

At the six shorter training distances, Contrastive Replay escaped 334/768 times, entirely by boundary exit. Uniform Replay escaped 236 times and Clear Window 354. The paired 95% interval for the difference was +9.1 to +16.1 percentage points versus Uniform Replay and −7.2 to +1.6 versus Clear Window. [Scorecard](v15-replay-referee/qualification.json)

Deathmatch timeouts fell from 23 to 13 against the parent. The win-rate difference versus uniform was −1.6 points with a paired interval of −9.4 to +6.3 points. The Referee resampled seeds within level, keeping seats, venues and kits together. These intervals describe held-out variation for one training run per method. [Paired scoring](v15_matched_referee.py) · [Results](v15-replay-referee/qualification.json)

## Reproduction

Run from this directory. Both training runs can proceed in parallel. The monitor can replay the frozen checkpoints after training. [Tests](test_v15_replay.py)

```sh
python3 v15_replay.py /tmp/contrast contrast
python3 v15_replay.py /tmp/uniform uniform
python3 v15_replay_referee.py /tmp/replay-ref --monitor
python3 v15_replay_referee.py /tmp/replay-ref
python3 -m unittest test_v15_replay
```
