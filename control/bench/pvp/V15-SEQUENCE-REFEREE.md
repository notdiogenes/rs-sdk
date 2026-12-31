# Local Referee · v16 · Sequence Combat

**Keep v14 · Break Contact as Frontier.** The new candidate scored below v14 in all six grouped comparisons. Every paired 95% interval against the original v16 · Independent Combat included zero. [Scorecard](v15-sequence-referee/qualification.json) · [Frontier](ARENA.md) · [Original v16](V15.md)

The biggest gap was Escape. Sequence Combat survived 90 of 192 Arena starts and 60 of 192 browser starts, all by knockout. It completed no exits or logouts. In the same starts, v14 disengaged 127 times in Arena and 170 times in the browser. [Grouped outcomes](v15-sequence-referee/qualification.json)

## Same openings against both opponents

The three columns score each model in the measured seat against the same mix of v14 and original v16 opponents. Both opponents run in Deathmatch mode during Escape. In the tables, v16 as an opponent always means the original model. The last two columns give Sequence Combat’s change in percentage points, with a paired 95% interval. [Scorecard](v15-sequence-referee/qualification.json) · [Referee](v15_sequence_referee.py)

| Scenario | Starts per model | Sequence | v14 | Original v16 | Change vs v14 | Change vs original v16 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Arena Escape | 192 | 23.4% | 66.1% | 23.2% | -42.7 [-46.1, -39.3] | +0.3 [-0.8, +1.3] |
| Browser Escape | 192 | 15.6% | 88.8% | 15.9% | -73.2 [-79.9, -66.1] | -0.3 [-0.8, +0.0] |
| Arena Deathmatch | 192 | 44.8% | 50.5% | 47.4% | -5.7 [-14.1, +2.6] | -2.6 [-5.7, +0.5] |
| Browser Deathmatch | 192 | 26.6% | 38.0% | 27.6% | -11.5 [-20.8, -2.6] | -1.0 [-4.7, +2.1] |
| Browser Duel | 96 | 30.2% | 42.7% | 30.2% | -12.5 [-25.0, +0.0] | +0.0 [+0.0, +0.0] |
| Water-staff Duel | 64 | 15.6% | 67.2% | 14.1% | -51.6 [-64.1, -40.6] | +1.6 [+0.0, +4.7] |

Escape awards half a point for surviving and half for crossing the boundary yourself or completing a verified logout. Deathmatch and Duel count sole knockout wins. A timeout earns zero. [Scoring](tide_referee.py) · [Logout check](aligned_arena_referee.py) · [Duel results](browser_qualifier.py)

The Referee resampled whole seeds 10,000 times within each level, keeping both seats and both opponents together. Intervals are pointwise, with no adjustment for multiple comparisons. An interval spanning zero leaves the direction uncertain. [Referee](v15_sequence_referee.py)

Browser Deathmatch timed out 19 times for Sequence Combat, 12 times for v14 and 15 times for original v16. Eight timeouts per model had no contact, all against original v16. Both of Sequence Combat’s browser Escape timeouts also had no contact. The scores include these starts. [Per-start records](v15-sequence-referee/starts.json.gz) · [Grouped outcomes](v15-sequence-referee/qualification.json)

## Sequence Combat by opponent

Each row covers 24 seeds in both seats, except the matched staff test with 16. The first column of results counts sole knockout wins. Survival excludes timeouts. [Scorecard](v15-sequence-referee/qualification.json) · [Per-start records](v15-sequence-referee/starts.json.gz)

| Scenario | Opponent | Wins / starts | Survived | Own exits | Logouts | Timeouts | Score |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Arena Escape 30 | v14 | 17/48 | 17 | 0 | 0 | 0 | 17.7% |
| Arena Escape 22 | v14 | 18/48 | 18 | 0 | 0 | 0 | 18.8% |
| Arena Escape 30 | v16 | 28/48 | 28 | 0 | 0 | 0 | 29.2% |
| Arena Escape 22 | v16 | 27/48 | 27 | 0 | 0 | 0 | 28.1% |
| Browser Escape 30 | v14 | 14/48 | 14 | 0 | 0 | 0 | 14.6% |
| Browser Escape 22 | v14 | 9/48 | 9 | 0 | 0 | 0 | 9.4% |
| Browser Escape 30 | v16 | 20/48 | 20 | 0 | 0 | 0 | 20.8% |
| Browser Escape 22 | v16 | 17/48 | 17 | 0 | 0 | 2 | 17.7% |
| Arena Deathmatch 30 | v14 | 21/48 | 21 | 0 | 0 | 0 | 43.8% |
| Arena Deathmatch 22 | v14 | 18/48 | 18 | 0 | 0 | 0 | 37.5% |
| Arena Deathmatch 30 | v16 | 24/48 | 24 | 0 | 0 | 0 | 50.0% |
| Arena Deathmatch 22 | v16 | 23/48 | 23 | 0 | 0 | 0 | 47.9% |
| Browser Deathmatch 30 | v14 | 10/48 | 10 | 0 | 0 | 4 | 20.8% |
| Browser Deathmatch 22 | v14 | 14/48 | 14 | 0 | 0 | 0 | 29.2% |
| Browser Deathmatch 30 | v16 | 13/48 | 13 | 0 | 0 | 10 | 27.1% |
| Browser Deathmatch 22 | v16 | 14/48 | 14 | 0 | 0 | 5 | 29.2% |
| Browser Duel | v14 | 11/48 | 11 | 0 | 0 | 0 | 22.9% |
| Browser Duel | v16 | 18/48 | 18 | 0 | 0 | 0 | 37.5% |
| Water-staff Duel | v14 | 0/32 | 0 | 0 | 0 | 0 | 0.0% |
| Water-staff Duel | v16 | 10/32 | 10 | 0 | 0 | 0 | 31.2% |

## Water staff at melee distance

Both fighters start with the same water staff, standard spellbook, whip, runes and food. Eligible ticks are decisions where the policy could select Snare at distance one. A request is a dispatched spell command. The probe does not measure whether the spell landed or caused separation. [Kit](v15_duel.py) · [Choices](../../../server/engine/tools/lockstep/v15.ts) · [Dispatch probe](../../../server/engine/test/sim/browser-qualification.sim.ts) · [Scorecard](v15-sequence-referee/qualification.json)

| Measured model | Starts | Starts eligible at one tile | Selections / eligible ticks at one tile | Requests at one tile | All Snare requests | Starts requesting Snare |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Sequence | 64 | 64 | 0/3725 | 0 | 0 | 0 |
| v14 | 64 | — | — | 0 | 26 | 26 |
| Original v16 | 64 | 64 | 0/3702 | 0 | 0 | 0 |

Sequence Combat chose 3,879 attacks and three eats in 3,882 staff decision ticks. It had adjacent Snare available in every staff fight and never selected it. Only v16 emits the choice audit. The same dispatch probe covers all three models. [Scorecard](v15-sequence-referee/qualification.json) · [Referee](v15_sequence_referee.py) · [Duel simulator](../../../server/engine/test/sim/browser-qualification.sim.ts)

## Which decisions changed

With all 1,010 coefficients zeroed, the policy sent 0 orders across 160 matched starts. The selected model sent 15,187 on those starts. When both v16 models had at least one decision, their dispatched command histories had different hashes on 382 of 918 starts. This check tests whether the weights affect the commands. It cannot establish which individual decision caused a win. [Scorecard](v15-sequence-referee/qualification.json) · [Referee](v15_sequence_referee.py)

| Scenario | Decision ticks | Attack | Cast | Eat | Walk | Wait | Starts without orders | No contact |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Arena Escape | 16618 | 13271 | 0 | 192 | 0 | 3155 | 0 | — |
| Browser Escape | 19998 | 18701 | 14 | 75 | 3 | 1205 | 8 | 2 |
| Arena Deathmatch | 17060 | 13798 | 0 | 192 | 3067 | 3 | 0 | — |
| Browser Deathmatch | 18027 | 16641 | 22 | 103 | 1011 | 250 | 8 | 8 |
| Browser Duel | 9114 | 8922 | 2 | 54 | 87 | 49 | 0 | 0 |
| Water-staff Duel | 3882 | 3879 | 0 | 3 | 0 | 0 | 0 | 0 |

## Reproduce the benchmark

The Referee recomputed validation fitness from the development outcomes, checked the winning step 2 weights and froze the model hashes. It checked 232 held-out seeds for overlap before simulating 2,944 starts locally, including 192 scored staff starts and 160 zero-weight controls. Arena uses the native kit. Browser uses eight equipment strata plus the separate matched staff fixture. All held-out decisions use greedy inference. [Referee](v15_sequence_referee.py) · [Training ledger](v15-sequence/training.json) · [Loadouts](browser_qualifier.py) · [Policy](../../../server/engine/tools/lockstep/v15-sequence.ts) · [Scorecard](v15-sequence-referee/qualification.json)

Run the first two commands in this directory to verify the saved results. The third regenerates the benchmark in fresh scratch space and writes the receipts to a temporary directory. [Tests](test_v15_sequence_referee.py) · [Referee](v15_sequence_referee.py)

```sh
python3 -m unittest test_v15_sequence_referee
python3 v15_sequence_referee.py
python3 v15_sequence_referee.py --run "$(mktemp -d)" --output "$(mktemp -d)" --jobs 2
```
