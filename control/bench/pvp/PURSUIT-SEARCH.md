# Pursuit and spell selection benchmark

The first finalist was **rejected**. The search retained patched v16.5. It did not run a combat release evaluation or change a deployed policy. See the [recorded scores, checks and digests](pursuit-benchmark.json) and [selection rules](AUTONOMOUS.md#autonomous-pursuit-and-spell-selection).

## Hunter knockouts

| Matched starts per hunter | Patched v16.5 | Finalist | Difference |
| --- | ---: | ---: | ---: |
| Validation against v15.3 and v16.3 | 145/256 | 157/256 | +4.69 pp |
| Independent test against v15.3 and v16.3 | 294/512 | 275/512 | −3.71 pp |
| Independent test against v15 Escape | 501/768 | 513/768 | +1.56 pp |

The paired 97.5% interval on the primary independent test was −7.81 to +0.20 percentage points. Knockouts fell from 120 to 114 in PvP Arena and from 174 to 161 in Wilderness. Only the v15 Escape advantage and timeout checks passed. Duel has no pursuit test in this schedule.

## What changed

The finalist changed pursuit weights and retained all 67 spell coefficients at zero. During search the variants requested a freeze on the first observed frame in 20 to 64 of 64 starts per round. The incumbent requested one in 60. The training arrays list the incumbent, two spell variations, two pursuit variations and two joint variations, in that order.

In the independent 512-start test both hunters requested a freeze immediately in 480 starts. The observer detected immobilization at some point in 483 starts for patched v16.5 and 486 for the finalist. Mean ticks to first immobilization were 7.72 and 7.63 respectively, conditional on immobilization. These counts do not establish whether the opening cast landed. The search gives no points for requesting or landing a freeze.

## Reproduce locally

From a prepared checkout in `control/bench/pvp`, run the following with a fresh `runs/pursuit-benchmark` destination.

```sh
PVP_PURSUIT_REPLAY=1 python -m unittest test_pursuit_search
python -I -B pursuit_search.py benchmark --workers 3
```

Reserved cycle 2799 ran 1,792 search fights, 1,280 validation fights and 2,560 independent fights. The measured run took 227.73 seconds for 5,632 fights at 24.73 fights/s on three local workers. Scores and fight record hashes matched the pilot in all seven stages. The repeat checks reproducibility on the same seeds and adds no independent evidence of improvement.
