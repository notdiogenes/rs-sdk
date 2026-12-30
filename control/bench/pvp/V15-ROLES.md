# v15 · Role Conditioning

**Keep v14 · Break Contact as Frontier.** No v15 checkpoint stopped the v14 runner in the standard Arena or browser trials. The final checkpoint also failed all 64 immediate southbound chases. This study leaves the released Arena and browser selections unchanged. [Referee scorecard](v15-roles-referee/qualification.json) · [All starts](v15-roles-referee/starts.json.gz) · [Issue #235](https://github.com/notdiogenes/rs-sdk/issues/235)

## What the policy learned from

One vector covers Escape, Pursuit and Deathmatch in both venues. Step 0 expands [Parallel Starts update 18](v15-parallel/model.json) with zero-initialized role features. Each of the 16 decision heads sees the same 56 prior inputs plus three groups of eight features. Only the current role’s group is active. It includes relative position, distance, observed opponent displacement, health and movement restriction. The first 290 equipment and support coefficients stay fixed. Movement comes from the policy’s legal directional choices. The v14 route tables are absent from v15 action selection. [Inputs](../../../server/engine/tools/lockstep/v15-sequence.ts) · [Actions](../../../server/engine/tools/lockstep/v15.ts) · [Parity tests](../../../server/engine/test/v15-roles.test.ts)

Each of eight local updates used 288 starts, split equally between objectives, venues and seats. The Red/Blue pairs reversed the measured role against the same opponent on the same seed. Half of the opponents were frozen copies of the policy entering that update and half were v14. Half of the asymmetric starts used standard depths, with the other half split across 4–7, 16–31 and 64–127 tiles. Deathmatches used standard starts. Training was limited to 320 ticks. Gradients from all three roles were averaged with a step size of 0.035 and sampling temperature of 0.15. [Trainer](v15_roles.py) · [Ledger](v15-roles/training.json) · [Checkpoints](v15-roles/model.json)

Escape awards half credit for surviving and half for a personal boundary crossing or verified logout. Pursuit rewards only a sole knockout of the runner. Deathmatch rewards a sole knockout of the opponent. Timeouts and mutual knockouts earn zero. The runner’s seat owns the logout check in either orientation. The trainer provides no reward for a spell, direction, distance or other action. [Terminal rewards](v15_roles.py) · [Logout verification](../../../server/engine/tools/lockstep/pvp.ts)

## Pursuit training signal

Each row covers 192 starts. Decisions with spells counts decisions where at least one legal cast was offered. Every pursuit win came against a snapshot. Within the v14 pursuit groups, every return was zero, so subtracting the group mean yielded zero direct pursuit credit there. The browser assistant never made a decision in these 192 starts against v14. [Decision counts](v15-roles/starts.json.gz) · [Gradient and grouping](v15_roles.py)

| Venue | Runner | Pursuit KOs | No decisions | Decisions with spells | Casts |
|---|---|---:|---:|---:|---:|
| Arena | v14 | 0 | 0 | 3,558 | 1 |
| Arena | Snapshot | 51 | 0 | 15,276 | 38 |
| Browser | v14 | 0 | 192 | 0 | 0 |
| Browser | Snapshot | 31 | 61 | 5,684 | 114 |

## Independent Referee

The local Referee simulated 4,288 fights on 192 fresh seeds across levels 22 and 30, safety 50, with both seats and a 3,000-tick cap. Each standard cell below has 64 starts. Escape and Pursuit share openings and reverse roles. The v14 Pursuit control uses the Deathmatch policy previously used by the Referee. Every v15 checkpoint faces v14. Scores are mean Escape credit or sole knockout rates. Parentheses show how many of step 0’s Deathmatch wins were retained on the same seed and seat. The scorecard includes paired bootstrap intervals. [Fixture design](v15_roles_referee.py) · [Results](v15-roles-referee/qualification.json)

| Model | Arena Escape | Pursuit | DM | Browser Escape | Pursuit | DM |
|---|---:|---:|---:|---:|---:|---:|
| v14 | 56.2% | 43.8% | 50.0% | 78.9% | 0.0% | 29.7% |
| step0 | 16.4% | 0.0% | 45.3% (29) | 14.8% | 0.0% | 28.1% (18) |
| step1 | 21.9% | 0.0% | 46.9% (19) | 22.7% | 0.0% | 17.2% (9) |
| step2 | 21.9% | 0.0% | 45.3% (16) | 18.0% | 0.0% | 26.6% (14) |
| step3 | 21.1% | 0.0% | 32.8% (12) | 19.5% | 0.0% | 20.3% (12) |
| step4 | 24.2% | 0.0% | 43.8% (14) | 19.5% | 0.0% | 20.3% (11) |
| step5 | 22.7% | 0.0% | 29.7% (10) | 14.8% | 0.0% | 23.4% (11) |
| step6 | 26.6% | 0.0% | 40.6% (15) | 19.5% | 0.0% | 26.6% (14) |
| step7 | 25.0% | 0.0% | 42.2% (12) | 18.8% | 0.0% | 25.0% (13) |
| step8 | 25.8% | 0.0% | 45.3% (15) | 21.1% | 0.0% | 25.0% (12) |

## Southbound runner

The immediate runner uses the [existing evaluation fixture](../../../server/engine/tools/lockstep/breakaway.ts). West counts level 30 starts more than eight tiles west of the opening X by the tick 12 observation. The first row uses v14 with the playable Arena Escape objective. We counted prevention outcomes for comparison, although this setting gives v14 its own Escape objective. The other rows assign the pursuer role. The runner is excluded from training. [Arena selection](../../../server/engine/tools/lockstep/manual.ts) · [Replay records](v15-roles-referee/starts.json.gz) · [Scoring](v15_roles_referee.py)

| Arena policy | West / 32 | KOs / 64 | Runner exits | Runner logouts | Casts |
|---|---:|---:|---:|---:|---:|
| v14 Escape | 32 | 0 | 64 | 0 | 0 |
| v14 Deathmatch | 0 | 64 | 0 | 0 | 413 |
| v15 step 0 | 0 | 0 | 17 | 47 | 0 |
| v15 step 8 | 0 | 0 | 23 | 41 | 0 |

In the standard browser pursuit trials all three comparison policies issued zero orders against the v14 runner. In a separate fixture the opponent engaged before starting its run at tick 12. All three policies issued orders in all 64 starts. Knockouts totaled four for v14, two for step 0 and three for step 8. The browser contact checks remained enabled. [Browser controller](../../../server/engine/tools/lockstep/fleet-fixture.ts) · [Scorecard](v15-roles-referee/qualification.json)

## Reproduction

From this directory with the [local benchmark setup](README.md), verify the archived results or repeat the two runs. The full simulation reads the committed training bank after the comparison. [Tests](test_v15_roles.py)

```bash
export OPENBLAS_NUM_THREADS=1
python3 -m unittest test_v15_roles
python3 v15_roles_referee.py
scratch=$(mktemp -d)
python3 v15_roles.py "$scratch/train" --output "$scratch/bank"
cmp v15-roles/model.json "$scratch/bank/model.json" || exit 1
python3 v15_roles_referee.py --run "$scratch/bench" --output "$scratch/results"
```
