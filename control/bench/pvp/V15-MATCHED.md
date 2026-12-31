# v16 · Matched Combat

**Keep v14 · Break Contact as Frontier.** This study continues [v16 · Population Combat](V15-POPULATION.md) with one checkpoint for Arena, the browser assistant, Wilderness and Deathmatch. The released models and player controls are unchanged. [Checkpoints](v15-matched/model.json) · [Referee scorecard](v15-matched-referee/qualification.json) · [Issue #235](https://github.com/notdiogenes/rs-sdk/issues/235)

## Training design

Across eight local updates the trainer sampled 4,096 fights. Half were Deathmatches. Wilderness retained 512 standard-depth starts and assigned 256 fights each to 8, 14 and 20 tiles with fixed kits and 24, 32 and 40 with randomized kits. Each update included the six permanent opponents and two rotating slots from the population study. The trainer replayed each equipment pair on both surfaces. Randomized training included unequal equipment. [Trainer](v15_matched.py) · [Roster and results](v15-matched/training.json) · [Loadout generator](browser_qualifier.py)

Each opening produced eight action streams sharing the opponent stream, seed, seat, loadouts and lane. Each branch received its terminal reward minus the mean of the other seven. The existing action, movement, plan and context heads share this credit. Training retained the terminal and supply rewards, temperature 0.45 and step size 0.035. No action, direction or role was assigned. [Contrast calculation](v15_matched.py) · [Reward and gradient](v15_agency.py)

An opening counts as a contrast if at least one branch ended in a personal escape and another ended in death. Of 256 Wilderness openings, 66 met this definition. The counts at 8, 14 and 20 tiles with fixed kits were 6, 11 and 17. At 24, 32 and 40 tiles with randomized kits they were 8, 16 and 5. At standard depth the counts were zero with fixed kits and three with varied kits. Each count is out of 32 openings. [Branch records](v15-matched/starts.json.gz) · [Ledger](v15-matched/training.json)

## Independent qualification

The local Referee ran 5,120 fights at safety 50 on 128 fresh seeds covering levels 22 and 30. Both fighters received identical loadouts in each test. Fixed kits used the Arena setup. Varied kits used one randomized outfit per seed, copied to both fighters. Both venues shared the kit, seat, opening and v16 sampling stream. The Referee checked 2,560 matched venue pairs. The browser retained its contact requirements. [Referee](v15_matched_referee.py) · [Equipment](v14_study.py) · [Fight records](v15-matched-referee/starts.json.gz)

### Starting distances used in training

The Referee ran 2,048 depth diagnostics with a 320-tick cap, including 14 tiles with varied kits and 24 tiles with fixed kits as additional controls. The six rows below cover the trained combinations only. Each entry shows personal escapes against a v14 hunter before and after retraining, out of 64 fights each. [Depth scores](v15-matched-referee/qualification.json)

| Kit | Tiles | Arena before | Arena after | Browser before | Browser after |
|---|---:|---:|---:|---:|---:|
| Fixed | 8 | 16 | 23 | 17 | 27 |
| Fixed | 14 | 4 | 14 | 5 | 12 |
| Fixed | 20 | 2 | 3 | 1 | 0 |
| Varied | 24 | 17 | 26 | 11 | 24 |
| Varied | 32 | 11 | 18 | 9 | 18 |
| Varied | 40 | 11 | 12 | 6 | 15 |

Across these 768 starts per checkpoint, escapes rose from 110 to 192 (191 boundary exits and one logout), KO wins fell from 236 to 179 and deaths fell from 416 to 394. Paired 95% intervals for the changes in percentage points were +7.8 to +13.7 for escape, −10.7 to −4.0 for KO wins and −6.6 to +0.8 for deaths. The bootstrap sampled seeds within level 10,000 times, keeping both seats, venues, kits and repeated depths together. These intervals describe this run and opponent. The study changed the depths and branch count together. [Pooled estimates](v15-matched-referee/qualification.json) · [Calculation](v15_matched_referee.py)

### Standard-depth benchmark

The Referee ran 2,304 standard fights with a 3,000-tick cap. Each cell has 64 starts against the corresponding v14 opponent. Escape counts only personal boundary crossings or verified logouts against a hunter. Pursuit and Deathmatch count sole knockouts. The v14 pursuit control uses Deathmatch behavior. Browser pursuit recorded no decisions for any arm. [Standard results](v15-matched-referee/qualification.json) · [Fixture definitions](v15_roles_referee.py)

| Venue | Kit | Model | Escapes | Pursuit KOs | Deathmatch KOs |
|---|---|---|---:|---:|---:|
| Arena | Fixed | v14 · Break Contact | 35 | 29 | 32 |
| Arena | Fixed | v16 · Population Combat | 0 | 3 | 25 |
| Arena | Fixed | v16 · Matched Combat | 0 | 0 | 25 |
| Browser | Fixed | v14 · Break Contact | 64 | 0 | 34 |
| Browser | Fixed | v16 · Population Combat | 0 | 0 | 32 |
| Browser | Fixed | v16 · Matched Combat | 0 | 0 | 34 |
| Arena | Varied | v14 · Break Contact | 57 | 7 | 30 |
| Arena | Varied | v16 · Population Combat | 1 | 0 | 12 |
| Arena | Varied | v16 · Matched Combat | 2 | 0 | 12 |
| Browser | Varied | v14 · Break Contact | 49 | 0 | 28 |
| Browser | Varied | v16 · Population Combat | 0 | 0 | 14 |
| Browser | Varied | v16 · Matched Combat | 2 | 0 | 8 |

At standard depth, final v16 managed four escapes in 256 starts, all logouts. The v14 control managed 205, including 181 logouts. Deathmatch fell from 83 to 79 wins in 256 starts, with a paired 95% interval of −9.4 to +6.3 percentage points. Browser Deathmatch with varied kits fell from 14 to eight wins, with an interval of −20.3 to +1.6 points. [Scorecard](v15-matched-referee/qualification.json)

In the 768 separate Wilderness fights where neither fighter had an assigned role, final v16 had no personal escapes or wins. Across both Arena kits, 112 opponents escaped alone and 16 fights ended in mutual separation. All 128 browser opponents escaped before the assistant made a decision. [Role-free records](v15-matched-referee/starts.json.gz)

For the next study, compare trajectories that do and do not reach verified logout eligibility, holding the same kit, opponent and seat. Track Deathmatch retention on the same seeds at every update. Preserve the terminal objective and avoid action targets. [Logout rules](../../../server/engine/tools/lockstep/arena-rules.ts) · [Training objective](v15_agency.py)

## Reproduction

Run from this directory with separate scratch folders. The Referee checks the training and model hashes, seed overlap, loadout equality and paired venue coverage. [Tests](test_v15_matched.py)

```sh
python3 v15_matched.py /tmp/matched-train
python3 v15_matched_referee.py /tmp/matched-referee
python3 -m unittest test_v15_matched
```
