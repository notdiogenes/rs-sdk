# v16 · Open Combat

**Keep v14 · Break Contact as Frontier.** The final v16 checkpoint stopped one of 64 v14 runners in Arena and none of 64 immediate southbound runners. It made no solo escape in either venue against the v14 hunter. No released behavior or player controls changed. [Scorecard](v15-agency-referee/qualification.json) · [Replay ledger](v15-agency-referee/starts.json.gz) · [Issue #235](https://github.com/notdiogenes/rs-sdk/issues/235)

## What happened when neither fighter had an assigned role?

The same v16 vector plays Wilderness and Deathmatch in Arena and the browser assistant fixture. Each row has 64 fights across levels 22 and 30 and both seats. The fixed opponent is the untrained selector on top of the previous v16 weights. Each fighter can change its own context every six decisions. A win requires a sole knockout. Deaths include double knockouts. Personal escapes, mutual separations and opponent escapes are separate outcomes. Food and prayer are total net units spent over 64 starts. [Referee](v15_agency_referee.py) · [Per-fight records](v15-agency-referee/starts.json.gz)

| Venue and mode | Update | Wins | Deaths | Escaped | Mutual | Opponent escaped | Timeouts | Food | Prayer |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Arena Wilderness | 0 | 31 | 33 | 0 | 0 | 0 | 0 | 128 | 3,736 |
| Arena Wilderness | 8 | 35 | 29 | 0 | 0 | 0 | 0 | 127 | 3,681 |
| Browser Wilderness | 0 | 23 | 34 | 1 | 4 | 2 | 0 | 122 | 2,087 |
| Browser Wilderness | 8 | 29 | 27 | 3 | 4 | 1 | 0 | 115 | 2,111 |
| Arena Deathmatch | 0 | 30 | 34 | 0 | 0 | 0 | 0 | 128 | 3,224 |
| Arena Deathmatch | 8 | 34 | 30 | 0 | 0 | 0 | 0 | 128 | 3,013 |
| Browser Deathmatch | 0 | 24 | 37 | 0 | 0 | 0 | 3 | 122 | 2,164 |
| Browser Deathmatch | 8 | 23 | 38 | 0 | 0 | 0 | 3 | 113 | 2,148 |

The paired 95% intervals for the Wilderness win-rate change span −7.8 to +20.3 percentage points in Arena and −1.6 to +20.3 in browser. The final model switched contexts in all 64 Arena and 59 browser Wilderness fights. Switches alone cannot establish that it learned when to disengage. Against v14 with both fighters free to exit, Arena produced two wins, four personal escapes, six mutual separations and 52 opponent escapes. In browser v14 escaped all 64 times before the candidate made a decision. [Paired scores and action counts](v15-agency-referee/qualification.json) · [Bootstrap by level and seed](v15_sequence_referee.py)

## Separate diagnostics against v14

Each entry covers 64 starts. Escape shows personal escapes against a hunter, pursuit shows sole KOs against a runner and Deathmatch shows sole KOs. The earlier Referee’s Escape utility remains in the scorecard for comparison. The v14 pursuit control uses Deathmatch behavior. Autonomous v16 keeps its Wilderness input on both sides of the diagnostic. [Fixture definitions](v15_agency_referee.py) · [Legacy validation](v15_roles_referee.py) · [Results](v15-agency-referee/qualification.json)

| Policy | Arena escape | Arena pursuit | Arena DM | Browser escape | Browser pursuit | Browser DM |
|---|---:|---:|---:|---:|---:|---:|
| v14 · Break Contact | 36 | 28 | 32 | 48 | 0 | 21 |
| v16 · Open Combat, initial | 0 | 0 | 25 | 1 | 0 | 16 |
| v16 · Open Combat, final | 0 | 1 | 28 | 0 | 0 | 18 |

The playable v14 Escape control moved more than eight tiles west by tick 12 on all 32 level 30 immediate southbound trials. Final v16 did so on zero. Both let all 64 runners get away across levels. The v14 Deathmatch control stopped 63. The final v16 made 41 casts on these trials. Against a v14 runner in browser all three models made zero decisions across 64 starts each. In the separate browser probe with initial contact, final v16 stopped six of 64 runners, down from eight. [South and contact replays](v15-agency-referee/starts.json.gz) · [Runner fixture](../../../server/engine/tools/lockstep/breakaway.ts)

## Learning and exploration

The model starts from [Role Conditioning update 8](v15-roles/model.json) with three zero-initialized context scores. The selector uses the observation every six decisions. The first 290 support weights stay fixed. The remaining heads learn together. There is no assigned role, direction target, spell reward or action imitation. Both fighters use their own observation and random stream. A verified logout requires prior combat, 11 consecutive clear ticks and server acceptance. When both qualify the simulator verifies one disconnect and records both eligible seats as mutual separation. [Model](../../../server/engine/tools/lockstep/v15-sequence.ts) · [Simulator](../../../server/engine/tools/lockstep/pvp.ts) · [Tests](test_v15_agency.py)

Eight local updates cover 2,048 starts at a 320-tick limit. Each pair shares opening, equipment, seat and opponent stream. Only the learner’s sampling seed changes. The reward difference gives the two trajectories opposite credit. Outcomes differed in 372 of 1,024 pairs. The step size is 0.035. Opponents use frozen snapshots from updates 0, 0, 1, 2, 3, 4, 5 and 6 as their sampling temperature falls from 0.90 to 0.27. The schedule reduces noise without certifying opponent strength. [Trainer](v15_agency.py) · [Updates](v15-agency/training.json)

The terminal values chosen for this experiment were +1 for a sole KO, +0.35 for personal escape, +0.20 for mutual separation, +0.10 for an opponent escape, −0.20 for timeout, −0.50 for double KO and −1 for death. Positive outcomes earn up to 0.05 extra for the mean fraction of initial food and prayer remaining. [Reward function](v15_agency.py)

Replaying the previous 3,558 Arena pursuit menus at fixed observations yields 1.84 expected spell selections at 0.15 and 133.76 at 0.45, the temperature used throughout this experiment. The historical run selected one and got no pursuit KOs against v14. These estimates describe action sampling only. [Replay](v15_agency_replay.py) · [Estimates](v15-agency/exploration.json) · [Previous study](V15-ROLES.md)

Standard-depth Wilderness training produced zero personal escapes in 256 Arena starts and two in 256 browser starts. The corresponding counts from varied starts were 47 and 37. The next experiment should measure how often matched trajectories produce different survival outcomes at each distance, with a persistent mix of independently acting opponents. Keep the live browser contact rules and report post-contact tests separately. [Training starts](v15-agency/starts.json.gz) · [Browser results](v15-agency-referee/qualification.json)

## Verification

The Referee accepted 2,752 fights on 384 fresh seeds with a 3,000-tick limit. One browser Deathmatch against the frozen snapshot crossed the Wilderness boundary at tick 477 on seed 4294843088, side 1. The Referee excluded that entire 192-start comparison and repeated all three arms on 32 new seeds. The archive retains the original block marked excluded. The replacement had 185 KOs and seven timeouts. [Archive](v15-agency-referee/starts.json.gz) · [Exclusion and model hashes](v15-agency-referee/qualification.json)

From this directory, use separate scratch folders for the trainer and Referee. The optional replay reads raw results from the previous Role Conditioning trainer. [Training script](v15_agency.py) · [Referee](v15_agency_referee.py) · [Replay](v15_agency_replay.py)

```sh
python3 v15_agency.py /tmp/open-combat-train
python3 v15_agency_referee.py /tmp/open-combat-referee
python3 -m unittest test_v15_agency
python3 v15_agency_replay.py /tmp/roles-train
```
