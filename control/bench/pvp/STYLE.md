# Combat style and walk-under at safety 50

[Selected policy](style-champion.json) · [Fitted selector](style-model.json) · [Main data](style-results.json) · [Controls](style-ablation.json) · [History](HISTORY.md) · [#235](https://github.com/notdiogenes/rs-sdk/issues/235)

**Lead with the whip feint. Keep the one-attack return available.** Across [two ordinary panels](style-results.json), the frozen latest won 1,009 of 3,072 starts (32.85%) and survived 2,920 (95.05%). The [previous checkpoint](STRIKE.md) won 613 (19.95%) and survived 2,623 (85.38%). The paired win gain was **12.89 percentage points** (95% interval +10.91 to +14.81). The largest gain came from changing the weapon display between attacks. The [return comparison](style-ablation.json) was much closer. These are local level 30 escape fights against the benchmark rivals. Arena defaults are unchanged.

## Ten frozen policies

[Registered evaluation](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8149100708) · [Panel and paired estimates](style-results.json)

Each row uses the same 768 fresh seeds, both seats and all four reacquisition delays balanced across starts. Score is (wins + 0.8 × survivals) / starts. A win also counts as a survival. A win after impact counts as a conversion. That association alone cannot identify how many wins an Entangle caused. The best checkpoint is the highest observed score on this panel.

| Policy | Wins | Win rate | Alive | Survival | Hits for / against | Wins / impacts | Score |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Whip feint (latest and best) | 528 | 34.38% | 1,463 | 95.25% | 17,026 / 13,758 | 108 / 272 | 1.10573 |
| One attack (previous) | 311 | 20.25% | 1,327 | 86.39% | 18,524 / 17,876 | 103 / 341 | 0.89362 |
| Retreat signals | 315 | 20.51% | 1,338 | 87.11% | 18,578 / 17,911 | 75 / 257 | 0.90195 |
| Early pursuit | 304 | 19.79% | 1,330 | 86.59% | 18,562 / 17,830 | 65 / 207 | 0.89063 |
| Reduced forecasts | 305 | 19.86% | 1,346 | 87.63% | 18,591 / 17,779 | 62 / 249 | 0.89961 |
| Adaptive walking | 307 | 19.99% | 1,336 | 86.98% | 18,571 / 17,932 | 66 / 243 | 0.89570 |
| All five forecasts | 298 | 19.40% | 1,317 | 85.74% | 17,951 / 18,259 | 58 / 269 | 0.87995 |
| Entangle recovery | 308 | 20.05% | 1,329 | 86.52% | 18,567 / 17,915 | 100 / 341 | 0.89271 |
| Post-freeze RL | 308 | 20.05% | 1,329 | 86.52% | 18,567 / 17,915 | 100 / 341 | 0.89271 |
| Press or return | 298 | 19.40% | 1,330 | 86.59% | 18,568 / 17,917 | 90 / 341 | 0.88672 |

Latest gained 347 wins and lost 130 compared with previous, a gain of 14.13 points (95% interval +11.46 to +16.93). Against the strongest older checkpoint, retreat signals, the advantage was 13.87 points (+11.13 to +16.67). [Paired results](style-results.json)

The [independent repeat](style-confirm.json) yielded 481 wins and 1,457 survivals vs 302 and 1,296 for previous across another 1,536 starts. The win gain was 11.65 points (+8.92 to +14.45). The [pooled score](style-results.json) was 1.08887 vs 0.88262. Latest converted 228 of 622 impacts (36.66%) vs 190 of 651 (29.19%). The conversion interval was +2.48 to +12.44 points. The interval for conversion within 30 ticks included zero.

## Where did the extra wins come from?

The [offense controller](../../../server/engine/tools/lockstep/style-offense.ts) uses visible animation starts, including misses. It favors an adjacent whip and strength prayer, shows darts for a tick immediately after a visible whip swing when free, then equips the whip again. At longer range it can cast Flames or chase. [Defense, eating, retreat, walk-under and queued Entangle recovery](../../../server/engine/tools/lockstep/tactics.ts) can take precedence. [Both client observations](lite-policy.mjs) and the [direct view](../../../server/engine/tools/lockstep/pvp.ts) expose the swing. No hidden attack timer is an input.

[Matched offense controls](style-ablation.json) on the same ordinary 1,536 starts show the fraction of non-bind accuracy rolls met by the correct protection prayer. The [referee](../../../server/engine/tools/lockstep/combat-audit.ts) samples prayer at the roll, including misses.

| Choice | Wins | Alive | Protected | Score |
| --- | ---: | ---: | ---: | ---: |
| Previous one attack | 311 | 1,327 | 89.00% | 0.89362 |
| Steady whip + previous return | 275 | 1,326 | 96.22% | 0.86966 |
| Feint + previous return | 513 | 1,457 | 64.15% | 1.09284 |
| Feint + trained selector | 516 | 1,462 | 64.43% | 1.09740 |
| Feint + whip display and return | 521 | 1,465 | 63.88% | 1.10221 |
| Feint + whip display and stay out | 528 | 1,463 | 63.57% | 1.10573 |

Holding the previous return schedule fixed, the display added 238 wins over steady whip (+15.49 points, interval +12.63 to +18.30). Holding the approach fixed, staying out won seven more than returning (+0.46 points, −0.52 to +1.43). With [the winning opening](style_ablate.py), 251 fights reached cover. Each alternative replays those fights and shares the remaining trajectories. Only the preselected policy enters the ranking. [Control plan](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8149294200)

## Does style change the value of returning?

For the [ordinary comparison](style-results.json) the predecessor reached 310 first covers. The [retreat fixture](style-retreat.json) supplied another 310, of which 277 had an actual retreat walk by that decision. The actor never receives that order as a feature. The [audit](style_report.py) matches every command before the decision, the frame through the decision, the queue, observed features, step-out lead and retreat status. It checks the learned choice against its fixed trajectory. All variants start from the predecessor's approach.

[Return and stay-out arms](../../../server/engine/tools/lockstep/walk-under.ts) use the same first step, weapon and estimated readiness. A return attempts to reoccupy the target tile after one observed attack, allowing a final attack if there is too little time to return. Stay-out keeps attacking from outside. The feint arms here show darts two ticks after a visible whip swing when possible, leaving the first tick for the return. These choices apply to the estimated freeze, with interruptions such as a movement or a bind on the actor.

Positive differences favor returning for wins and 24-tick net damage. Cycle columns give the total change in attacks on frozen ticks common to both trajectories, return minus stay-out. Negative enemy counts mean fewer replies. Net damage includes projectiles already in flight. [Measurement code](strike_report.py)

| First covers | Style | Wins return / out | Δ win points | Δ net HP per start | Δ own cycles | Δ enemy cycles |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Ordinary | Flames | 80 / 75 | 1.61 | 3.84 | -66 | -437 |
| Ordinary | Whip | 83 / 89 | -1.94 | 2.28 | -66 | -313 |
| Ordinary | Darts | 74 / 65 | 2.90 | 4.51 | -187 | -471 |
| Ordinary | Whip feint | 94 / 91 | 0.97 | 0.11 | -116 | -326 |
| Confirmed retreat | Flames | 58 / 75 | -6.14 | 1.78 | -62 | -472 |
| Confirmed retreat | Whip | 71 / 83 | -4.33 | 2.94 | -56 | -583 |
| Confirmed retreat | Darts | 44 / 45 | -0.36 | 3.46 | -92 | -698 |
| Confirmed retreat | Whip feint | 79 / 60 | 6.86 | 3.00 | -110 | -629 |

- **Style and return interact most clearly in the retreat sample.** Relative to straight whip, the feint changed the return effect by +11.19 points (95% interval +5.57 to +17.01) on [confirmed retreats](style-retreat.json). In [ordinary fights](style-results.json) it changed by +2.90 (−2.91 to +8.70). All four ordinary return-vs-out win intervals included zero. The interaction was [added after seeing retreat results](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8149452776). Treat this as a lead for replication.
- **Denying attacks did not guarantee a finish.** Against confirmed retreats, returning with darts removed 698 replies yet won one fewer fight. Flames gained 1.78 net HP over 24 ticks but lost 17 wins. [Retreat comparison](style-retreat.json)
- **Opponent weapon splits are small.** Against a visible staff, darts won 19 returning vs 26 out across 96 first covers. Against visible darts, the same choice won 25 vs 16 across 116. Plain whip tied 26–26 against darts. Against visible magic protection, Flames won 34 vs 42 in 131 starts. With no visible magic protection it won 46 vs 33 in 179. These overlapping [subgroups](style-results.json) are descriptive.
- **Reserving the final return matters.** Allowing a late Flames attack added 51 attack cycles in the last four common frozen ticks, with 80 vs 90 wins for reserved Flames across 310 cases (win interval −6.88 to +0.34 points). The fitted selector won 90 and survived 280 vs 90 and 277 for the reserved schedule. [Timing and selector results](style-results.json)

## Where it still struggles

[Ordinary opponents](style-results.json) and [independent repeat](style-confirm.json), pooled within rival. The self-play row has twice as many starts.

| Opponent | Starts | Previous wins | Latest wins |
| --- | ---: | ---: | ---: |
| Darts | 384 | 141 | 274 |
| Rush | 384 | 159 | 254 |
| Self | 768 | 121 | 213 |
| Release | 384 | 54 | 93 |
| Tactical | 384 | 76 | 105 |
| Robes | 384 | 50 | 64 |
| Exit | 384 | 12 | 6 |

The [slower prayer fixture](style-patient.json) requires two consecutive matching recommendations before replacing active protection. Latest won 222 vs 177 of 768, a gain of 5.86 points (+1.82 to +9.90), and survived 709 vs 690. The fraction of protected rolls was actually higher for latest (75.0% vs 69.4%). This comparison changes the entire policy. It does not isolate the display against patient defenders.

The [retreat-on-bind fixture](style-retreat.json) makes the rival try to flee on a visible bind. Latest won 454 vs 292 of 1,536 (+10.55 points, +7.68 to +13.41) and survived 1,471 vs 1,364. This comparison includes every start. Its two policies reached different numbers of impacts (283 vs 339). Only the matched first-cover experiment above conditions on confirmed orders.

**Next experiment.** Retain the feint and randomize return vs pressure at the same first cover behind the feint opening. Oversample exit specialists and vary prayer patience. Compare visible southward movement and distance to safety as predictors of which action wins. Keep confirmed orders for scoring only. [Exit counts](style-confirm.json) · [Return comparison](style-ablation.json)

## Training and checks

[Schedule and training code](style_rl.py) · [Fit and validation](style-results.json) · [Selection before test](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8149294200)

1. The previous policy supplied 562 ordinary decisions from 1,536 seeds starting at 88,000,000 and 135 more from 384 retreat seeds at 88,100,000. Each had the reserved outcome plus six forced weapon/return outcomes. A [routing check](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8149246924) rejected three conflicting labels. Those 2,091 trajectories were regenerated on the original seeds before fitting.
2. The [selector](../../../server/engine/tools/lockstep/cover-style.ts) adds seven visible indicators to the previous 19 features. Ridge regression estimates each action's change in win + 0.8 × survival vs reserve. Five folds grouped by seed chose penalty 256 by wins then score, with the higher penalty breaking ties. A separate 384-seed [screen](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8149082507) at 88,200,000 chose the whole-fight feint.
3. Validation used 768 seeds at 88,300,000. With the feint, previous timing won 510, the trained selector 508, the returning display 518 and staying out 524. Wins then survival selected the [fixed configuration](style-champion.json). The fitted selector remains a [separate model](style-model.json). To replay a returning variant, use `schedule(m, 'bait', model)` with that fitted model.
4. The [test schedule](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8149100708) used 768 seeds at 88,400,000 for the ranking, 768 at 88,500,000 for retreat, 384 at 88,600,000 for slower prayers and 768 at 88,700,000 for the repeat. Every seed runs in both seats. The [analysis](style_report.py) uses 10,000 paired seed bootstrap draws per interval. Intervals are unadjusted for multiple comparisons.

[Verification](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8150000792) covered independent raw recounts on all panels, byte-identical refitting and [12 two-client replays](style_replay.py) matching 1,806 frames. All 110 Python, 56 engine and lockstep, and 55 progression tests passed. Engine type checking produced the same TS2558 and TS2353 diagnostics in `tools/bench/websocket-compression.ts` as the [parent revision](https://github.com/notdiogenes/rs-sdk/commit/cb6e57983535a63da09d94e75d88c5e4e3beb933).

## Reproduce

Follow the [packed engine setup](README.md#reproduce) with Bun 1.3.14, Python 3.10+ and NumPy. Run from the repository root. The default run fits, validates and evaluates. Use `--mode fit` to repeat a fit from saved training trajectories. Keep the raw logs and disposable clients local.

```sh
set -e
p=control/bench/pvp
out=$(mktemp -d)
export OPENBLAS_NUM_THREADS=1 RS_BENCH_LITE_CACHE_DIR="$out/cache"
python3 "$p/style_rl.py" "$out/run" --jobs 6
python3 "$p/style_report.py" "$out/run"
python3 "$p/style_ablate.py" "$out/run" --jobs 6
for name in model champion results confirm retreat patient ablation
do
    cmp "$out/run/style-$name.json" "$p/style-$name.json"
done
python3 "$p/style_replay.py" "$out/run" "$out/lite"
python3 -m unittest discover -s "$p"
(cd server/engine && bun test test/pvp-duel.test.ts test/lockstep.test.ts)
bun run test:progression
```
