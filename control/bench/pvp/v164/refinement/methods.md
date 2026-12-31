# v16.4 training and evaluation

The [incumbent](../continued/model.json) uses the [previous pursuit window](../continued/window.ts.in). All changes run in temporary simulator copies. The runner, deathmatch and Duel Arena use the same controllers in both arms. The [Referee](../../v164_recheck.py) compares their complete per-fight records after removing the trial index.

## Selection

1. The [first search](../../v164_refine.py) perturbed the 96 coefficients that rank six choices against keeping the draft. Five populations of seven played 24 level-22 Wilderness starts each. The incumbent and five finalists played 160 additional starts each. Fitness counts clean solo KOs minus twice the timeout count. No action earns points. The [weight finalist](training.json) scored 90 KOs and four timeouts against 83 and five for the control.
2. The [recovery option](recovery.ts.in) tracks repeated attack orders at unchanged positions without line of sight. It can ask the [client pathfinder](../../../../../server/engine/tools/lockstep/assistant-fixture.ts) for a route to the opponent. Movement restrictions, roots, armed specials, missing authorization and other committed actions keep the original choice. A route request does not establish that a path was found.
3. The [second search](../../v164_recovery.py) compared the incumbent and waits of 2, 5, 10, 20 and 40 ticks over 64 starts each. The 2- and 5-tick variants tied on 41 KOs and zero timeouts. Stable ordering selected two ticks. On a separate 192 starts each, the [combined finalist](checkpoint.json) scored 115 KOs and no timeouts. Both routing variants scored 111 and zero. The incumbent scored 104 and five. [Selection records](selection.json) preserve all trials.

## Evaluation

The [combined comparison](../../v164_recheck.py) uses 312 seeds. The [routing-only comparison](../../v164_routing.py) uses a separate 232 seeds. Each hunter plays both seats and both v15.3 and v16.3 opponents. Each comparison is paired internally. The two challengers play different openings, so compare each with its own control. Neither the water-staff probes nor escape and straight combat contribute to the pursuit totals.

The first checkpoint left the [verified map](../../../../../server/engine/tools/lockstep/pvp.ts) at x=3057 on development seed 3782013007 and on Referee seed 3790013007. The weight development comparison and both Referee runs give control back to the inherited orders if either fighter is west of x=3062. The guard applies to both arms in those comparisons. All Referee blocks were rerun on their assigned seeds. The [regression test](../../test_v164_refinement.py) checks both seats on the failed Referee seed. The comparisons measure performance against the previous weights with this common boundary guard.

The [scorer](../../v164_referee.py) gives no credit for timeouts. The [Referee](../../v164_recheck.py) resamples complete seeds 20,000 times within venue and level. Each comparison requires a nonnegative lower bound on the KO difference, a negative upper bound on the timeout difference and no observed KO decline in either venue. Intervals are 97.5% for each of the two metrics within a comparison. Subgroups are descriptive.

## Reproduction

Use the [local setup](../../GUIDED.md#reproduction) from the repository root. The [stall diagnostic](../../v164_stall.py) uses a training opening and stays outside the evaluation.

```sh
export OPENBLAS_NUM_THREADS=1
bench=control/bench/pvp
python "$bench/v164_refine.py"
python "$bench/v164_recovery.py"
python "$bench/v164_stall.py"
python "$bench/v164_recheck.py"
python "$bench/v164_routing.py"
python -m unittest discover -s "$bench" -p 'test_v16*.py'
bun run test:progression
```

To regenerate the simulation records in the same order, append `train` to the first two Python commands and `run` to the next three. These reuse the published seeds. Reserve different seeds for the next round of training and evaluation.
