# One attack per step-out

[Main data](strike-results.json) · [Retreat data](strike-retreat.json) · [Weights](strike-model.json) · [History](HISTORY.md) · [#235](https://github.com/notdiogenes/rs-sdk/issues/235)

**Keep the new model as an experimental checkpoint.** On ordinary opponents it won 11 more fights and survived eight more than the previous policy. In a separate fixture with confirmed retreat attempts it won 33 fewer fights. Early pursuit had the highest observed safety score on the ordinary panel. Arena defaults are unchanged.

## Fresh seeds at safety 50

Each model played the same 3,072 starts. The latest won 564 and survived 2,654. The previous model won 553 and survived 2,646. Early pursuit won 615 and survived 2,638. [Independent count](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8138360966)

| Policy | Hits for / against | KOs / freezes | Conversion | Win | Survival | Score |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| One attack (latest) | 36,795 / 35,600 | 145 / 606 | 23.93% | 18.36% | 86.39% | 0.87474 |
| Press or return (previous) | 36,808 / 35,611 | 134 / 606 | 22.11% | 18.00% | 86.13% | 0.86908 |
| Early pursuit (best score) | 36,874 / 35,667 | 123 / 394 | 31.22% | 20.02% | 85.87% | 0.88717 |
| Reduced forecasts | 36,913 / 35,710 | 111 / 480 | 23.13% | 18.88% | 86.04% | 0.87708 |
| Adaptive walking | 36,727 / 35,717 | 102 / 441 | 23.13% | 18.36% | 86.33% | 0.87422 |
| Retreat signals | 36,796 / 35,689 | 105 / 449 | 23.39% | 18.49% | 86.13% | 0.87396 |
| All five forecasts | 36,085 / 36,253 | 141 / 529 | 26.65% | 18.59% | 85.84% | 0.87259 |
| Prayer recovery | 36,770 / 35,626 | 133 / 606 | 21.95% | 17.97% | 86.13% | 0.86875 |
| Post-freeze | 36,770 / 35,626 | 133 / 606 | 21.95% | 17.97% | 86.13% | 0.86875 |

Compared with the previous model, the latest gained 61 wins and lost 50. The win rate changed by +0.36 percentage points (paired 95% interval −0.326 to +1.042). The score rose 0.00566 (−0.002865 to +0.014388). Against early pursuit, the latest scored 0.01243 lower (−0.031056 to +0.006250). Both score intervals include zero.

## What happened once the fighter was underneath?

[Matched data](strike-results.json) · [Counting rules](#how-to-read-the-results)

The learner reached 565 first covers. It chose to leave at readiness 295 times, one tick early 98 times and two ticks early 172 times. In 73 of these fights it never stepped out under the new rule.

| Policy | Wins | Survived | KO by +30 | Rival exits | Separation draws after retreat | Net damage +24 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| One attack | 132 | 520 | 23 | 21 | 227 | 1896 |
| Press or return | 121 | 512 | 29 | 15 | 228 | 1695 |
| Always press | 136 | 520 | 30 | 16 | 228 | 1355 |
| Post-freeze | 120 | 512 | 25 | 17 | 229 | 1834 |
| One tick early | 129 | 511 | 23 | 24 | 220 | 1857 |
| Two ticks early | 140 | 512 | 23 | 23 | 207 | 1450 |
| At readiness | 134 | 523 | 22 | 21 | 233 | 2629 |

A fixed departure two ticks early recorded the most wins at first cover. Leaving at readiness recorded the most survivals and highest 24-tick net damage. The learned timing did not lead those controls. Against the previous model the learner gained 201 net damage, dealing 1,405 less and receiving 1,606 less. It recorded six fewer early finishes and six more rival exits. The paired interval for the change in rival exits was −0.90 to +3.05 percentage points.

- **Low opponent HP.** In 208 decisions the learner won 62 and survived 203, versus 55 and 198. Wins rose by 3.37 percentage points (95% interval −2.68 to +9.45). KOs by +30 fell from 25 to 19.
- **Retreat.** Only ten ordinary first covers had a confirmed retreat order. Both policies won six of those ten. Among 44 forecast cues the learner won 19 versus 21. No first cover had a recent visible southward step.
- **Execution.** The fighter stepped out 1,234 times. Five had no attack, 1,229 had one and none had multiple attacks during the maneuver. There were 1,219 return orders, each following a single roll. Of these, 955 went out on the next tick, 1,205 reached the tile on the next frame after the command and 1,169 reached it while the rival was still frozen.
- **Missed returns.** Of the 14 that did not regain the tile, 13 had a zero freeze timer by the next frame. On seed 87,501,503 in seat 1 the fighter cast at tick 92. The rival landed Entangle at 93, the same tick as the attempted return. At 94 the gap was one tile, one frozen tick remained on the rival and the fighter stopped the maneuver.

## Confirmed retreat orders

[Retreat data](strike-retreat.json) · [Matched observations](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8138194811)

The extra fixture produced 301 eligible fights. In 267 the rival had already attempted to retreat. None showed recent visible southward progress at first cover. These are confirmed inputs against a deliberately retreating rival. The actor never saw the commands. The following counts are restricted to those 267.

| Policy | Wins | Survived | KO by +30 | Rival exits | Separation draws after retreat | Net damage +24 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| One attack | 54 | 267 | 43 | 1 | 208 | 3776 |
| Press or return | 87 | 265 | 69 | 2 | 175 | 4346 |
| Always press | 87 | 264 | 67 | 3 | 173 | 4049 |
| Post-freeze | 83 | 267 | 69 | 0 | 181 | 4496 |
| One tick early | 53 | 267 | 45 | 1 | 212 | 3842 |
| Two ticks early | 51 | 267 | 42 | 0 | 214 | 3672 |
| At readiness | 53 | 267 | 43 | 1 | 209 | 3452 |

Relative to the previous model, the learner won 33 fewer fights (−12.36 percentage points, paired 95% interval −18.64 to −6.18) and survived two more. Separation draws rose by 33. One rival crossed the boundary against the learner and two against the predecessor. The learner dealt 4,329 damage and took 553 versus 5,647 and 1,301 previously. Net damage fell by 2.13 per decision (95% interval −3.91 to −0.34).

The learner made 618 single-attack returns in the confirmed group. All regained the tile, 612 while the opponent was still frozen. Across the full extra fixture it made 712 departures, six without a roll. The other 706 produced one attack each and an observed return, 698 while still frozen. Prayer switches delayed 31 of the 706 return commands and food delayed one.

## The final four ticks

[Ordinary panel](strike-results.json) · [Confirmed orders](strike-retreat.json) · [Exploratory check](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8138281989)

Changes below are attack cycles for the learner minus the predecessor on shared frozen ticks. The final four are a subset of the full window.

| Group | Shared ticks | Our change | Rival change | Shared final ticks | Our change at end | Rival change at end |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Ordinary first covers | 9,789 | −424 | −539 | 2,170 | −235 | −209 |
| Extra confirmed orders | 4,438 | −170 | −344 | 943 | −134 | −93 |

In the final four ticks the learner made 226 attacks versus 461 on ordinary starts, and 67 versus 201 on confirmed orders. The controller requires time to attack **and** return. Its current rule can leave the fighter underneath until thaw.

**Next test.** Keep the one-attack return while another cycle fits. Compare it with stepping out for a final attack without reserving a return when the estimated freeze is nearly over. Test a fixed at-readiness control and a learned choice on new seeds. Score finishes, exposure to counterattacks, separation draws and escapes separately.

## What the fighter learned

[Actor](../../../server/engine/tools/lockstep/single-strike.ts) · [Footwork](../../../server/engine/tools/lockstep/walk-under.ts) · [Training script](strike_rl.py) · [Previous checkpoint](RELEASE.md)

The fighter keeps prayer-switch Entangle recovery and the post-freeze choice at impact. When it first shares the held opponent's tile, the new policy chooses a departure time for this freeze. It can leave at estimated readiness, one tick early or two ticks early. It uses that lead for each attack until cover ends. The model chooses the timing. The controller enforces the one-attack limit.

1. Equip the staff underneath and wait until the selected lead. Allow enough estimated time for a step out, attack and return. If time runs short, stay underneath until the estimated end.
2. Step to the adjacent tile. A cast request alone does not count. Observe rune consumption for Flames or the visible [staff swing](../../../server/content/scripts/areas/area_mage_arena/configs/mage_arena.obj) for melee retaliation. Both count even on a miss.
3. Return on the first available input after the attack. Eating, prayer and escape keep priority. Repeat from cover. Stop if the rival moves, the fighter gets caught or the estimated duration ends.

The 19 inputs include visible HP and missing HP, food availability, overhead prayer, weapons, recent hitmarks, an incoming spell, southward movement, the retreat forecast and estimated timing. The actor cannot see the rival’s command, hidden reaction delay, actual freeze timer, attack clock or future results.

## Training and correction

[Plan](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8137989697) · [Repair](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8138127300) · [Frozen model](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8138162020) · [Fit statistics](strike-results.json)

Training used 4,608 ordinary starts (87,100,000–87,102,303) and 1,536 extra starts (87,200,000–87,200,767). Every impact received all three timing replays. The 1,137 first covers comprised 852 ordinary and 285 extra examples. At decision time, 395 had a visible opponent at 1–35 HP and 271 had confirmed retreat inputs (15 ordinary and 256 extra).

For each timing, the reward was win + 0.8 × survival + 0.25 × KO within 30 ticks + 0.01 × net damage in ticks +1 through +24, anchored to first cover. This includes previously launched projectiles landing during the window. A ridge regression estimates each timing's advantage relative to leaving one tick early. Ties prefer one tick, then two, then zero. Five folds grouped by seed selected penalty 64 from 1, 4, 16, 64, 256 and 1,024. The summed validation gain against the predecessor was −35.95. Fixed leads of one, two and zero scored −51.60, −47.12 and −22.57 respectively.

The initial actor could receive a melee roll while changing weapons after stepping out, then cast. The stricter check caught this in 11 preliminary retreat fights. The evaluation stopped. The revised actor prepares the staff under cover and uses visible animation 401 for an automatic swing. All three training branches were rerun on the original starts and the model was refit. Neither the preliminary ordinary block starting at 87,300,000 nor the preliminary retreat block at 87,400,000 contributes to the reported comparisons. The corrected checkpoint SHA-256 is `c4ddbcfe31f01ae6e344940f04f28c8cd48c69b5a4bbc35dfd7ba364648666a7`.

## How to read the results

[Schedule](strike_rl.py) · [Counting rules](strike_report.py) · [Combat audit](../../../server/engine/tools/lockstep/combat-audit.ts) · [Clock matching](postfreeze_report.py)

The ordinary panel used seeds 87,500,000–87,501,535 at level 30, escape enabled, safety 50. All nine policies played both seats. Each ran 768 starts against a frozen self-play opponent and 384 each against release, darts, robes, rush, exit and tactical. Reacquisition delays zero through three appear equally often. Win requires a surviving fighter and a dead rival. Survival includes exits and draws. Conversion counts wins after a confirmed freeze divided by confirmed freezes. Hits for and against count positive combat hitmarks across each fight.

The extra panel used 87,600,000–87,600,767. It changes only the rival's policy to try to escape after seeing the bind animation. All 1,536 starts use the new policy on our side. At every confirmed freeze the script replays the other six actions, including the previous policy. An order is confirmed only if the opponent's first retreat command occurred by first cover and the recorded input is a walk. The rival may still be immobilized. An opponent exit requires crossing the boundary in an exit outcome. A separation draw after a retreat order is counted separately.

For the conditional comparisons, every branch has the same recorded observations and inputs up to the first cover decision. The learner must reproduce its selected fixed timing. “Always press” commits to sustained pressure at the previous policy's first opportunity to return. “Post-freeze” keeps the older return and adaptive response. Neither the controls nor the extra fixture enter the model ranking. KO by +30 and net damage over +1 to +24 are measured from first cover. Low HP means 1–35 visibly estimated opponent HP at that point.

Return success requires zero separation on the next frame. The stricter count also requires a positive freeze timer on that frame. The audit checks for exactly one attack roll before each return command. Separate counts retain departures interrupted by the end of combat, an escape, a counter-freeze or a moving target. An attack cycle is a tick with at least one roll. Comparisons use the same live ticks when both branches still have a positive freeze timer and a gap of at most ten tiles. The exploratory last-four-tick breakdown uses the predecessor's remaining timer within that intersection.

Paired intervals resample whole seeds 10,000 times with both sides together. Subgroups need 20 contributing seeds for an interval. Intervals are pointwise. Subgroups overlap. “Best” is the highest observed win rate + 0.8 × survival rate in this panel.

## Verification

The [analysis](strike_report.py) checked 30,072 ordinary and 3,426 retreat-test fights including controls. Independent counts from the raw logs agreed for all nine policies on wins, survival, hits for and against, freezes and conversions. A refit on the saved trajectories reproduced both weights and training summary byte for byte.

[Two-client replays](strike_replay.py) matched all 628 frames. Confirmed retreat seeds were 87,600,017 and 87,600,001. Ordinary seeds 87,501,043 and 87,500,140 exercised staff swings. All 106 [Python tests](test_strike_rl.py), 53 [engine tests](../../../server/engine/test/pvp-duel.test.ts) and 55 progression tests passed. Engine type checking matched [the parent revision](https://github.com/notdiogenes/rs-sdk/commit/e3ccac6d47096ff6f6118c8982cf6d02b8a1f911) with TS2558 at line 20 and TS2353 at line 64 in `tools/bench/websocket-compression.ts`.

## Reproduce

Follow the [packed-engine setup](README.md#reproduce) with Bun 1.3.14, Python 3.10+ and NumPy. Run these commands from the repository root. The default mode runs training and both evaluation panels. Use `--mode train` and then `--mode test` to split the run, or `--mode fit` to refit on saved training trajectories. Keep raw traces and disposable clients private.

```sh
set -e
p=control/bench/pvp
out=$(mktemp -d)
export OPENBLAS_NUM_THREADS=1 RS_BENCH_LITE_CACHE_DIR="$out/cache"
python3 "$p/strike_rl.py" "$out/run" --jobs 6
cmp "$out/run/strike-model.json" "$p/strike-model.json"
python3 "$p/strike_report.py" "$out/run" --retreat
python3 "$p/strike_report.py" "$out/run"
cmp "$out/run/strike-retreat.json" "$p/strike-retreat.json"
cmp "$out/run/strike-results.json" "$p/strike-results.json"
python3 "$p/strike_replay.py" "$out/run" "$out/lite"
python3 -m unittest discover -s "$p"
(cd server/engine && bun test test/pvp-duel.test.ts test/lockstep.test.ts)
bun run test:progression
```
