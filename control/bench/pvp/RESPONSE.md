# Blue’s response to Red Open at safety 50

**Keep Frontier as the general fighter. Save Rush with learned Entangle as a specialist against Red Open.** The [permanent training pool](league_pool.py) now includes Red in escape. The [selected response](blue-response-model.json) retained Frontier at both escape depths, so the primary score against Red was unchanged by construction. The separately frozen Rush option earned 31 additional wins against Red but lost 26 wins and 17 survivals against the five earlier releases. No Fleet release changed.

[Follow-up on switching from visible behavior](RUSH-GATE.md) · [Full results](response-eval-results.json) · [Previous Red study](RED-OPEN.md) · [Selection rule](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8158469128)

## Escape against Red Open

Each fighter had 512 starts on the same fresh seeds. The selected escape response and Frontier are the same fighter.

| Fighter | W / D / L | Win rate | Survival | Direct DPS dealt / received | Score |
|---|---:|---:|---:|---:|---:|
| Rush with learned Entangle | 60 / 397 / 55 | 11.72% | 89.26% | 2.431 / 2.042 | 0.8313 |
| Previous Blue 2 | 48 / 394 / 70 | 9.38% | 86.33% | 2.365 / 2.178 | 0.7844 |
| Frontier and selected response | 29 / 422 / 61 | 5.66% | 88.09% | 2.315 / 2.203 | 0.7613 |

Rush improved win rate by 6.05 percentage points over Frontier (paired 95% interval +2.73 to +9.57). The safety score rose by 0.070 (+0.021 to +0.120). The gain over Blue 2 was less certain at +0.047 (−0.005 to +0.099). These are exploratory comparisons. The score is wins per start plus 0.8 times the survival rate.

Level 30 accounted for 26 of the 31 additional wins. Rush won 50 and lost 47 there, compared with 24 wins and 58 losses for Frontier. Level 1 gave Rush five additional wins and five additional losses.

## Performance against the five earlier releases

| Mode | Fighter | W / D / L | Win rate | Survival | Direct DPS dealt / received |
|---|---|---:|---:|---:|---:|
| Escape | Selected response and Frontier | 220 / 417 / 3 | 34.38% | 99.53% | 2.795 / 1.292 |
| Escape | Experimental Rush | 194 / 426 / 20 | 30.31% | 96.88% | 2.747 / 1.516 |
| Deathmatch | Selected response | 586 / 5 / 49 | 91.56% | 91.56% | 2.882 / 1.486 |
| Deathmatch | Frontier | 584 / 7 / 49 | 91.25% | 91.25% | 2.893 / 1.493 |
| Deathmatch | Experimental alternatives | 563 / 1 / 76 | 87.97% | 87.97% | 2.876 / 1.538 |

Rush’s escape safety score fell by 0.062 versus Frontier (−0.107 to −0.015). Whip Feint accounted for 14 fewer wins and 12 fewer survivals. In direct duels against Frontier, Rush won 11, drew 115 and lost 2.

The selected deathmatch response gained 0.31 percentage points in panel wins (−1.09 to +1.72). It lost 56–72 to Frontier directly. The experimental deathmatch alternatives lost 41–87 to Frontier. These results favor retaining the existing release.

## Team decisions

**Red kept the specialist fixed.** [Red Open](RED-OPEN.md) won its earlier direct escape matchup with Frontier. Keeping the opponent fixed lets the evaluation compare Blue versions against the same tactics. The [pool](league_pool.py) now includes Red Open’s Finish/Late at level 1 and Rush/Late at level 30 alongside the six releases. Red selected Frontier at both deathmatch depths, so the pool includes just six distinct fighters there. Earlier studies retain their original schedules.

**Blue learned when to request Entangle.** The [screen](blue_response.py) paired an attempt with withholding the spell at the same decision tick on the same seat, opponent and seed. It tested Frontier’s tactics, faster prayer changes with guarded pressure, and a catch opening with a rush. Each opponent saw all five visible enemy HP thresholds (24, 32, 40, 48 and 56). The 780 pairs reached 252 matched opportunities in escape and 217 in deathmatch. The terminal score changed in 41 and 56 pairs respectively. The remaining 311 pairs had no eligible opportunity.

The screen fitted a separate linear estimate for each mode using 25 [visible features](../../../server/engine/tools/lockstep/freeze.ts). The target was the difference in final score between the two actions. Ridge regression used a penalty of 12, with the intercept unpenalized. The fitted rule requests a spell above an estimated gain of 0.03 up to 56 visible HP, retaining the existing early interception exception. The broader combat network stayed fixed. The fighter receives no rival label or seed.

**The referee froze two choices before opening the test sets.** Training scored wins plus 0.8 times survivals. Each Red fight had triple weight in escape. A replacement needed a strictly higher weighted score than Frontier, at least as many total wins, and no lower score against either Red or the six other releases. The primary response uses the winner or falls back to Frontier. The [secondary challenger](blue-response-model.json) is the strongest distinct experimental option in each setting, even if rejected. It is an exploratory comparison.

| Mode and level | Selected response | Experimental challenger | Why the challenger did not replace Frontier |
|---|---|---|---|
| Escape 1 | Frontier | Rush with learned Entangle | Against the six releases, one extra win came with three fewer survivals. |
| Escape 30 | Frontier | Rush with learned Entangle | Against the six releases, one fewer win and five fewer survivals offset the specialist improvement under the selection rule. |
| Deathmatch 1 | Blue 2 | Frontier with learned Entangle | It tied Frontier at 81/96 wins. Blue 2 won 82. |
| Deathmatch 30 | Frontier | Rush with inherited Entangle | It won 77/96. Rush with the fitted rule won 75 and Frontier won 81. |

### What changed with Entangle timing alone

This comparison uses the [validation fights](league/blue-response-validation.jsonl.gz) that selected the tactics. Rush is fixed in both columns. The inherited and learned versions faced the same opponents, seeds and seats. These counts are descriptive because the validation set influenced selection.

| Escape opponent | Starts per option | Learned wins / survived | Inherited wins / survived |
|---|---:|---:|---:|
| Red Open at level 1 | 32 | 1 / 32 | 0 / 31 |
| Red Open at level 30 | 32 | 8 / 27 | 6 / 25 |
| Six releases at level 1 | 192 | 32 / 189 | 33 / 190 |
| Six releases at level 30 | 192 | 78 / 184 | 82 / 181 |

At level 1 against Red, the learned version logged zero Entangle decisions from the freeze controller versus 32 with the inherited rule. The log records the controller’s decision, not proof of a successful freeze. The [held-out comparison](response-eval-results.json) tests the full combination of rushing and learned spell timing against Frontier.

## Independent evaluation and reproduction

The [registered plan](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8158448826) committed to two separate first seeds. Against Red Open in escape, the primary measure was the change in wins per start + 0.8 × survival rate compared with Frontier. This block uses seeds 1897289000–1897289255, 128 per depth. The five earlier releases and direct duels use 1226875000–1226875127, 32 per mode and depth. Every matchup includes both seats. The earlier releases are Whip Feint, Tactical, Classic Tribrid, Tick and Classic Melee. The six-release **training** pool also includes Frontier.

The [referee](response_eval.py) simulated 4,832 games. Another 1,568 of the 6,400 requested results used identical ordered actors on the same seed. In a mirror match the scorer reversed the scoring perspective. Reuse does not add independent observations. The 95% intervals use 5,000 paired resamples of seeds within depth, keeping opponents and seats together. A win requires surviving the rival’s death. Mutual deaths, exits and separation count as draws. Direct DPS excludes poison and uses 0.4 seconds per tick.

The [screen](league/blue-response-screen.jsonl.gz), [validation](league/blue-response-validation.jsonl.gz) and [evaluation](league/response-eval.jsonl.gz) logs store combat results. Verify all 8,760 simulated starts from this directory without replaying them.

```sh
export OPENBLAS_NUM_THREADS=1
python3 verify_response.py
python3 -m unittest test_league_pool test_blue_response test_response_eval
```

For a full rerun, use a disposable checkout with the [local engine setup](README.md#reproduce), Python 3.12, NumPy and Bun 1.3.14. Training overwrites the model in this directory.

```sh
set -e
export OPENBLAS_NUM_THREADS=1
out=$(mktemp -d)
python3 blue_response.py "$out" --jobs 7
python3 response_eval.py "$out" --history-first 1226875000 --red-first 1897289000 --jobs 7
```
