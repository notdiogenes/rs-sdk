# v15 · Population Combat

**Keep v14 · Break Contact as Frontier.** With a persistent opponent pool, the unified v15 still made zero personal escapes in 128 standard-depth fights against a v14 hunter across Arena and browser. All three personal escapes during training from 96 tiles or farther were verified logouts. [Referee](v15-population-referee/qualification.json) · [Training depth breakdown](v15-population/depth.json) · [Issue #235](https://github.com/notdiogenes/rs-sdk/issues/235)

## What the learner could compare

Each pair starts with the same seed, seat, gear, depth and opponent stream. Only the learner’s sampling stream changes. The pair supplies opposite credit from the difference in terminal return. These are training counts across both venues. A personal escape excludes mutual separation and an opponent leaving. A survival difference requires one death and a resolved, nonfatal ending in the other branch. [Training records](v15-population/starts.json.gz) · [Comparison code](v15_population_depth.py)

| Tiles from boundary | Fights | Personal crossings | Personal logouts | Pairs | Survival differed | Escape vs death | KO win vs death |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 6 | 512 | 194 | 0 | 256 | 27 | 18 | 7 |
| 24 | 512 | 71 | 1 | 256 | 64 | 11 | 39 |
| 96 | 512 | 0 | 1 | 256 | 80 | 0 | 80 |
| 169 | 256 | 0 | 0 | 128 | 43 | 0 | 43 |
| 233 | 256 | 0 | 2 | 128 | 43 | 0 | 43 |

At 96 tiles and beyond, all 166 survival differences came from winning a fight versus dying. No pair showed the learner an escape versus death at those distances. Other pairs can still contribute credit through different outcomes or supplies saved. [Pair counts](v15-population/depth.json) · [Objective](v15_agency.py)

## Fresh depth trials against the v14 hunter

The separate 320-tick trials use both frozen checkpoints on the same openings. Entries show personal escapes before and after retraining. Starts are per checkpoint per venue. Each trial uses the same seed, gear and opponent across depths, with a walkable starting lane for each custom distance. Terrain and X coordinates can vary. The 169 and 233 tile starts are standard levels 22 and 30. [Depth fixtures](v15_population_referee.py) · [Scorecard](v15-population-referee/qualification.json)

| Tiles | Starts | Arena before | Arena after | Browser before | Browser after |
|---:|---:|---:|---:|---:|---:|
| 6 | 64 | 21 | 28 | 42 | 41 |
| 24 | 64 | 0 | 1 | 10 | 12 |
| 96 | 64 | 0 | 0 | 1 | 0 |
| 169 | 32 | 0 | 0 | 0 | 0 |
| 233 | 32 | 0 | 0 | 0 | 0 |

From 96 tiles, mean net progress toward the edge by tick 24 was 3.81 tiles in Arena and 1.45 in browser for the final checkpoint. At tick 48, Arena averaged 5.15 tiles of progress, 1.27 tiles of separation and 67.3 HP across 62 remaining observations. Browser averaged 5.39 tiles of progress, 1.55 tiles of separation and 74.4 HP across 64. The means include only fights reaching each observation. Stored path columns are tick, own X, own depth, opponent X, opponent depth, own HP, opponent HP, own food and own prayer. [Summaries](v15-population-referee/qualification.json) · [Trajectories](v15-population-referee/starts.json.gz)

## Standard Referee results

The Referee scored 1,984 standard and replay fights with a 3,000-tick limit, plus 1,024 depth diagnostics, on 320 fresh seeds. Each entry below covers 64 starts. Escape counts personal escapes against a v14 hunter. Pursuit and Deathmatch count sole KOs against v14. The v14 pursuit control uses Deathmatch behavior. The v15 candidate receives the Wilderness map input in both diagnostics and chooses its own context. [Referee](v15_population_referee.py) · [Results](v15-population-referee/qualification.json)

| Model | Arena escape | Arena pursuit | Arena DM | Browser escape | Browser pursuit | Browser DM |
|---|---:|---:|---:|---:|---:|---:|
| v14 · Break Contact | 36 | 28 | 32 | 53 | 0 | 23 |
| v15 · Open Combat | 0 | 0 | 19 | 1 | 0 | 14 |
| v15 · Population Combat | 0 | 0 | 22 | 0 | 0 | 17 |

Both Deathmatch gains were 4.69 percentage points. The paired 95% intervals span −9.38 to +18.75 points in Arena and −6.25 to +17.19 in browser. Against the hunter, final v15 had 23 wins and 41 deaths in Arena, plus 13 wins, 49 deaths and two timeouts in browser. The separate browser pursuit test recorded zero decisions for every arm. After initial contact with a scripted runner, v15 stopped seven of 64, up from five. [Scorecard](v15-population-referee/qualification.json)

In role-free Arena Wilderness against v14, final v15 had one win, one personal escape, five mutual separations and 57 opponent escapes. In browser, v14 left all 64 times before the assistant made a decision. Against the immediate southbound replay, final v15 stopped one of 64, while the playable v14 Escape control stopped zero and the v14 Deathmatch control stopped 64. [Replay ledger](v15-population-referee/starts.json.gz)

## Training and reproduction

One vector continued from [Open Combat update 8](v15-agency/model.json) for eight updates of 512 local fights each. Half were Deathmatches. Every update retained v14, v13, Reversal and Open Combat updates 0, 4 and 8. Two rotating slots used additional Open Combat checkpoints and frozen snapshots from this run, including the most recent one after update one. Each of eight active opponents received 64 fights per update. The complete archive supplied 15 distinct opponent entries. [Trainer](v15_population.py) · [Roster by update](v15-population/training.json) · [Checkpoints](v15-population/model.json)

The learner kept the existing terminal and resource rewards, temperature 0.45 and step size 0.035. Training prescribed no roles or actions. The budget and mix of starting distances also changed from the previous study, so the comparison cannot isolate the effect of the population alone. [Prior study](V15-AGENCY.md) · [Training objective](v15_agency.py)

For the next experiment, sample intermediate distances between 24 and 96 tiles and repeat matched openings with more independent branches. Measure how often personal escape and death occur on the same opening before increasing the full-depth budget. [Depth evidence](v15-population/depth.json)

Run from this directory with separate scratch folders. [Tests](test_v15_population.py)

```sh
python3 v15_population.py /tmp/population-train
python3 v15_population_depth.py
python3 v15_population_referee.py /tmp/population-referee
python3 -m unittest test_v15_population
```
