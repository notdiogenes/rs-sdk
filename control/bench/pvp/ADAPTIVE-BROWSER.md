# v14 · Break Contact — adaptive browser training

The [independent qualification report](ADAPTIVE-REFEREE.md) records the release decision. This page covers development only.

## One policy

The [browser and Arena entry points](../../../server/webclient/src/bot/adaptive-candidate.ts) use one [223-weight checkpoint](adaptive/model.json) with the existing [v13 backbone](ice-pursuit-v13-model.json). The objective, venue, user preference and visible combat state are inputs. There is no checkpoint switch for a different spellbook, loadout, opponent or mode.

The [assistant](../../fleet-pvp-assistant.ts) passes the preference when arming Full Combat. The default is 50 and valid inputs range from 0 to 100. The [controller](../../../server/engine/tools/lockstep/duel-combat.ts) binds the value for one encounter. The [inference code](../../../server/engine/tools/lockstep/tide.ts) adds 56 coefficients to the earlier 167. The new features include preference centered at 50 and its interactions with current HP and available healing. The original six decisions share this representation with a seventh decision about routing distance.

For a route the policy already selected, the seventh decision can request the next waypoint if it lies within the existing 24-tile client limit. The original [route definitions](../../../server/engine/tools/lockstep/arena-map.ts), contact expiration, authorization, spell legality and manual browser logout remain in force. No action or route receives a training reward. The [old checkpoint](tide/model.json) retains its original behavior and is evaluated separately by the [client tests](../../../server/webclient/src/bot/PvpAssistant.test.ts).

## Local training

The [trainer](adaptive_train.py) evaluated 7,584 starts over 624 distinct development seeds. Every candidate played both seats against Reversal through the browser dispatcher. The three panels contributed equal weight. Wilderness Escape used five safety settings. Its reward was the weighted average of completed survival and verified disengagement, with survival weight equal to safety divided by 100. Wilderness and Duel Arena Deathmatch used sole knockout wins at safety 50. [Objectives](tide_study.py) · [Stages, seeds, scores and coefficients](adaptive/training.json)

| Stage | Starts | Selection |
|---|---:|---|
| Four generations | 3,072 | Eight candidates per generation, paired opposite perturbations, top three update the distribution |
| First screen | 1,440 | Four generation winners and the final mean |
| Additional search | 1,536 | Four perturbations paired with opposite routing coefficients |
| Final validation | 1,536 | Top three from the additional search and their coefficient average |

The [first screen](adaptive/screen.json.gz) revealed a shared timeout on seed 4000100006, seat 1, at safety 75. Every finalist stalled. The first screen became development data. The [additional search](adaptive/refine.json.gz) explored both signs for the routing coefficients. All stages subtracted the timeout count divided by starts per panel. In the last two stages a timeout also cost one full point, prioritizing completion. The [Referee](adaptive_browser_referee.py) excluded all seven stages.

| Finalist | Escape score | Wilderness wins | Duel wins | Timeouts |
|---|---:|---:|---:|---:|
| r3_1 | 67.77% | 29/128 | 37/128 | 1 |
| r1_-1 | 48.24% | 31/128 | 38/128 | 0 |
| r2_-1 | 48.63% | 29/128 | 37/128 | 0 |
| Selected average | 49.41% | 32/128 | 38/128 | 0 |

The [final validation](adaptive/validation.json.gz) favored the averaged weights. Its Escape score was 18.36 percentage points below the finalist that timed out. These training scores pool five preference settings. The main qualification comparison uses safety 50. The [verification test](test_adaptive_train.py) recomputes every development score and checks the selected weights and file digest.

## Reproduction

From this directory with the [local environment](README.md) ready, run the first two checks to replay the saved scores. The training command regenerates the development ledgers and model. Use a clean checkout and an empty scratch directory. The [Referee instructions](ADAPTIVE-REFEREE.md) cover the separate evaluation.

```sh
python3 -m unittest test_adaptive_train
python3 adaptive_browser_referee.py
python3 adaptive_train.py "$(mktemp -d)" --jobs 2
```
