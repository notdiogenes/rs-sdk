# v14 · Break Contact

The [frozen checkpoint](unified/model.json) uses one 230-parameter vector and the shared [v13 backbone](../../../server/webclient/src/bot/ice-backbone.ts). [Arena and browser](../../../server/webclient/src/bot/unified-candidate.ts) use the same weights across objectives, safety settings, gear and spellbooks. See the [independent Referee report](UNIFIED-REFEREE.md) for the release decision.

## Browser release

[Full Combat](../../fleet-browser-game.js) uses v14 · Break Contact · Frontier for Wilderness Escape and Deathmatch and for Duel Arena Deathmatch. [Escape safety](../../dashboard-browser-api.ts) defaults to 50. The [Referee](UNIFIED-REFEREE.md) found only 2 command changes in 256 paired starts between 0 and 100 and identical counts of survival and disengagement. Logout in the browser remains manual. The [Arena default](ICE-PURSUIT-V13.md) remains v13 · Ice Pursuit after a [separate direct qualification](UNIFIED-ARENA-REFEREE.md) under Arena rules.

## Four changes

1. **Remember the next turn.** [Route progress](../../../server/engine/tools/lockstep/route-progress.ts) retains a waypoint across lateral detours, recognizes a turn crossed while running and suspends lookahead on an alternating six-position sequence. The [client](../../../server/webclient/src/client/Client.ts) and [fixture](../../../server/engine/tools/lockstep/assistant-fixture.ts) can send both legs in one movement request. The [engine setup](../../../server/engine/tools/lockstep/pvp.ts) loads the additional eastern terrain for the unified Escape fixture. See the [route tests](../../../server/engine/test/unified-route.test.ts) and [blocked-tile packet test](../../../server/webclient/src/bot/PvpAssistant.test.ts).
2. **Separate training and release criteria.** A timeout earns zero in the [terminal objective](tide_study.py). The [trainer](unified_train.py) ranks eligible candidates by the equally weighted mean of Escape and the two Deathmatch venues. The [Referee](UNIFIED-REFEREE.md) still requires zero timeouts across the entire qualification.
3. **Protect both Deathmatch venues.** In each [generation](unified_train.py), the point estimate must stay within five percentage points of both Reversal and the previous adaptive v14 or exceed them, separately in Wilderness and Duel Arena. Escape must exceed Reversal. Qualification uses a stricter confidence bound against Reversal.
4. **Compare matched fights.** The [paired analysis](unified_analysis.py) groups starts by which control won and compares one disabled adjustment at a time. The measured change in wins initializes the sampling probabilities. No action labels, item choices or timing targets enter the training objective. [Trainer](unified_train.py) · [Comparison table](unified/contrast.csv)

## Where the Deathmatch loss showed up

Wins on the same 64 starts per venue, with both seats played on 32 seeds. Each removal leaves the inherited combat behavior available. [Paired results and command counts](unified/contrast.csv) · [Individual starts](unified/contrast.json.gz)

| Variant | Wilderness | Duel Arena |
|---|---:|---:|
| Reversal | 24 | 26 |
| Previous adaptive v14 | 16 | 21 |
| Remove learned offense adjustment | 16 | 20 |
| Remove learned equipment substitution | 16 | 20 |
| Remove learned food adjustment | 24 | 24 |
| Remove learned prayer adjustment | 17 | 21 |
| Remove learned local movement | 16 | 22 |

Removing the food adjustment recovered 5 of 8 Wilderness and 4 of 7 Duel Arena starts won only by Reversal among the two controls. This comparison measures a change across a whole fight. It does not identify a particular meal as the cause. [Paired results](unified/contrast.csv)

## Development and freeze

The [training ledger](unified/training.json) records 9,344 starts on 664 seeds. These include the 896 diagnostic starts, three generations of 1,152, a screen of 2,304 and 2,688 final validation starts. Each generation evaluated six variants and both controls. The [selected vector](unified/model.json) disabled all five optional combat adjustments globally and retained learned route selection and lookahead. The [policy](../../../server/engine/tools/lockstep/tide.ts) can still issue inherited combat orders. Safety affects the learned route scores in Escape. The selected vector has no active learned safety adjustment in Deathmatch.

All four finalists timed out on the same Escape start in the [screen](unified/screen.json.gz). The next stage compared lookahead distances on fresh development seeds. No finalist timed out in that [validation](unified/validation.json.gz). The [Referee](UNIFIED-REFEREE.md) uses a separate schedule.

| Validation arm | Escape score | Wilderness wins | Duel Arena wins |
|---|---:|---:|---:|
| Reversal | 32.81% | 42/128 | 48/128 |
| Previous adaptive v14 | 50.00% | 28/128 | 40/128 |
| 4 tiles | 53.13% | 41/128 | 49/128 |
| 6 tiles | 64.84% | 41/128 | 49/128 |
| 8 tiles | 74.61% | 41/128 | 49/128 |
| 10 tiles | 77.73% | 41/128 | 49/128 |
| 12 tiles (selected) | 82.81% | 41/128 | 49/128 |

[Validation arms, seeds, scores and frozen SHA-256](unified/training.json) · [Selection audit](test_unified_train.py)

## Reproduce locally

After [local setup](README.md), run from this directory. The first command audits the saved evidence. The next two regenerate development artifacts and the paired table. For independent evaluation follow the [Referee instructions](UNIFIED-REFEREE.md#reproduction).

```sh
python3 -m unittest test_unified_train
python3 unified_train.py "$(mktemp -d)"
python3 unified_analysis.py
```
