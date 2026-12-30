# v14 · Break Contact research candidate

[Referee results](TIDE-REFEREE.md) · [Checkpoint](tide/model.json) · [Earlier Cross-Kit experiment](V14.md) · [Issue #235](https://github.com/notdiogenes/rs-sdk/issues/235)

## Decision

**Keep v13 · Ice Pursuit as the Arena Frontier and Reversal as the browser default.** Break Contact failed overall qualification. No release, fleet restart or live account action was performed. [Qualification](tide/referee/study.json) · [Roster](arena-roster.json) · [Browser default](../../fleet-browser-game.js)

The candidate recorded 116 verified logouts in 128 simulated browser Escape starts. Ice Pursuit and Reversal recorded 24 each. Their survival totals were 79 and 81. In the original Arena, the candidate's Escape score improved even though it survived eight fewer starts than Ice Pursuit. The score rewards disengagement. The original Arena Deathmatch win rate fell 16.41 percentage points against Ice Pursuit, with an adjusted interval of −32.03 to −1.56 points. [Outcomes](tide/referee/scores.csv) · [Adjusted comparisons](tide/referee/paired.csv)

The browser policy recorded 460 Entangle and 526 Ice Blitz rolls across both modes, with no Ice Barrage or dagger special rolls. Random Arena Deathmatch recorded 36 dagger special rolls. The compatibility fix preserves valid requests. It does not require the candidate to issue them. [Counters](tide/referee/scores.csv) · [Attack selector](../../../server/engine/tools/lockstep/cross-kit.ts)

## What changed

The [Arena and browser entry points](../../../server/webclient/src/bot/tide-candidate.ts) use one set of 167 weights on the [frozen Ice Pursuit policy](ice-pursuit-v13-model.json). The objective is an input. No checkpoint is selected by surface, loadout or opponent. The [old candidate](../../../server/webclient/src/bot/cross-kit-candidate.ts) retains its original 59-weight behavior for replay.

- The [attack selector](../../../server/engine/tools/lockstep/cross-kit.ts) preserves compatible special and rapid requests on same-weapon attacks. Casts and switches discard incompatible commands. [Command tests](../../../server/webclient/src/bot/cross-kit-candidate.test.ts)
- [Six learned scores](../../../server/engine/tools/lockstep/tide.ts) over 18 observed features control whether to use direct or alternate mapped paths, step away locally, change meal timing, suppress proposed prayer orders or reconsider the proposed offense. The other 59 coefficients rank legal attacks. The policy can retain the inherited order. All coefficients start from a zero-centered distribution. The optimizer sees terminal results only. [Trainer](tide_train.py)
- Movement uses [existing navigation primitives](../../../server/engine/tools/lockstep/arena-map.ts). The frozen controller still proposes actions and the simulator enforces legal actions. The policy learns when to select from that menu. It does not invent map routes or learn the entire controller from scratch. The browser candidate disables the opening-only retreat override. [Fixture](tide_study.py) · [Controller](../../../server/engine/tools/lockstep/full-combat.ts)

## Objective and fixtures

At safety 50 the [Escape score](tide_study.py) is 0.5 for a completed survival plus 0.5 for verified disengagement. The two terms are weighted by safety / 100 and its complement. Only safety 50 was trained and evaluated. Deathmatch rewards sole KO wins. A timeout earns zero in either objective. A rival crossing the boundary alone cannot earn the measured fighter disengagement credit. The previous [Cross-Kit win scores](V14.md) used a different objective and sample mix.

The [engine](../../../server/engine/tools/lockstep/pvp.ts) requires combat lock followed by 11 consecutive clear separation ticks and server acceptance for logout. The simulated player can also cross the Wilderness boundary. Logout is a manual opportunity in the browser. The live client never receives the bench logout operation. Two development starts reached the edge of loaded terrain at x = 3135 and x = 3072. The verified Escape guard now includes those tiles. The affected batches restarted with the same seeds. No failed partial batch counts. [Loaded map columns](../../../server/engine/src/engine/GameMap.ts)

Each block of eight randomized seeds has two matched pairs, two independently sampled pairs, and one each with an advantage, disadvantage, unarmed opening or depleted opening. Advantage compares armor, prayer and food with the same initial weapon and spellbook. The unarmed fighter has food only. The depleted fighter retains worn gear and starts with an empty pack and zero prayer. Rival packs are hidden from inference. The original Arena panel keeps release gear. [Fixture generator](tide_study.py) · [Base sampler](v14_study.py) · [Tests](test_tide.py)

## Training and selection

The [local search](tide_train.py) sampled eight vectors per generation across six generations, alternating Reversal and Ice Pursuit. The three highest scores updated the shared distribution. Each candidate faced both seats, levels 22 and 30, both objectives and all three panels. The best vectors from generations 1, 3 and 5 (zero-based) and the final mean then faced both opponents on 96 separate seeds. Selection maximized the mean of the two objective scores over the three panels. [Weights and scores](tide/training.json) · [Finalist scores](tide/validation.json)

Across all 9,216 training fights, 4,608 tested Escape. Counts below pool the full population, including discarded candidates. [Generation 0](tide/g0.json.gz) · [1](tide/g1.json.gz) · [2](tide/g2.json.gz) · [3](tide/g3.json.gz) · [4](tide/g4.json.gz) · [5](tide/g5.json.gz)

| Escape panel | Verified logouts | Own boundary exits | Knockouts | Timeouts |
|---|---:|---:|---:|---:|
| Original Arena | 567 | 5 | 963 | 1 |
| Random Arena | 714 | 169 | 644 | 9 |
| Simulated browser | 842 | 82 | 608 | 4 |
| Total | 2,123 | 256 | 2,215 | 14 |

Each finalist played 192 Escape and 192 Deathmatch starts. The mean of the final search distribution won selection. These are model-selection results. The [independent Referee](TIDE-REFEREE.md) alone determines qualification. [Selection ledger](tide/validation.json.gz)

| Vector | Survived Escape | Disengaged | Deathmatch wins | Timeouts across both | Mean score |
|---|---:|---:|---:|---:|---:|
| Generation 1 | 124 | 124 | 59 | 2 | 0.4766 |
| Generation 3 | 146 | 142 | 55 | 0 | 0.5182 |
| Generation 5 | 147 | 143 | 76 | 0 | 0.5755 |
| **Final mean** | **154** | **148** | **79** | **0** | **0.5990** |

The [packet test](../../../server/webclient/src/bot/PvpAssistant.test.ts) covers authorization, dispatch and stop. The simulated Wilderness session benchmarks local decisions. They exclude live latency and the outer client's separate native-turn confirmation and contact-expiry checks. [Browser client](../../../server/engine/tools/lockstep/duel-combat.ts)

## Reproduction

From this directory with the [local engine setup](README.md), check the committed records with the first three commands. The last two regenerate the results in this checkout. Use fresh scratch directories for independent simulations.

```sh
python3 -m unittest test_tide test_tide_referee
python3 tide_referee.py
(cd ../../../server/webclient && bun test src/bot/PvpAssistant.test.ts src/bot/cross-kit-candidate.test.ts)
python3 tide_train.py "$(mktemp -d)" --jobs 2
python3 tide_referee.py --run "$(mktemp -d)" --jobs 2
```
