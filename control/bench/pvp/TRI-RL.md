# Learning tribrid decisions locally

The [challenger](tri-rl-model.json) is an offline checkpoint for each safety setting.
The [arena](arena.py) still serves the [frozen tribrid release](tri-model.json).
Both use the same kit, healing and escape rules. Both choose at most one client action per tick.

## What the model controls

The [controller](../../../server/engine/tools/lockstep/tactics.ts) chooses among
whip pressure, darts, Flames of Zamorak and a dragon dagger special. Choosing the
same option continues pressure. A switch takes actual gear and spell actions.
An option holds through equipment changes and a short attack window. Food,
disengagement, protection and the dagger's second hit can take precedence.
The model learns when to spend special energy, including when to attack before
a visible HP bar would normally trigger a finisher. It has no access to a
hidden HP value, opponent food, queued attacks or future state.

The [forecaster](../../../server/engine/tools/lockstep/forecast.ts) predicts the
opponent's protection icon two ticks ahead and weapon style one tick ahead.
Its inputs are the visible overhead, both weapon styles and time since that
combination changed. The seven probabilities feed the option values alongside
22 current features, including visible HP bands, distance, food, energy and
whether a special is armed. A masked option cannot be selected. The predicted
weapon determines which protection prayer to request, with the existing
three-tick minimum between prayer changes.


## Local training and selection

[Trainer](tri_rl.py) used four local workers. Each safety has a separate linear
action-value model, fitted by ridge regression with 14 Bellman backups over
accumulated transitions. Each target uses the best legal next option discounted
by 0.98 per elapsed tick. Terminal states have no continuation value. The
training reward includes damage dealt less safety-weighted damage received,
scaled by 100, plus one for winning and a death penalty of 0.05, 0.8 or 1.55.
Only training computes the reward from simulator HP. Frozen actors receive
the same observations as Lite. Exploration rates were 100%, 45%, 25% and 15%,
with a separate random stream for exploration. Evaluation uses greedy actions.

| Generation | Fights | Ticks | Cumulative decisions |
| --- | ---: | ---: | ---: |
| 1 | 1,152 | 171,244 | 32,362 |
| 2 | 1,152 | 164,060 | 62,558 |
| 3 | 1,152 | 163,330 | 92,339 |
| 4 | 1,152 | 160,640 | 121,759 |

Training rotated through eight frozen rivals, all three current safety
policies and a lagged safety 50 snapshot. The first generation used zero
initial values. Each generation used 192 paired seeds starting at
72,100,000 plus 10,000 per generation from zero. The same seed and reversed
seats were used for both sides. Validation scored each checkpoint over 16
new seeds from 72,200,000 against eight opponents on both sides, 3,072 fights
total. Generation four maximized wins plus safety-weighted survival at every
setting. [Validation counts](tri-rl-model.json)


## Forecasts

In the [first test](tri-rl-first.json), the most likely next weapon was
always the visible weapon. That missed every weapon change. The revised
defensive predictor also considers the previous weapon style and how
long the current style has been visible. It uses only first-generation
training histories. A switch must beat a three-count preference for
staying put. This additional predictor changes defensive prayers only.
The Q weights and two-tick overhead predictor stayed frozen.

[Final test](tri-rl-report.json) on 283,309 eligible player observations,
including ticks when a prayer could not be changed. The comparison repeats
the most recent observation. These are correlated ticks from 2,304 fights.

| Forecast | Accuracy | Repeat last | Changes predicted correctly | False switches on unchanged ticks |
| --- | ---: | ---: | ---: | ---: |
| Opponent protection, two ticks ahead | 91.89% | 83.33% | 25,493 / 47,231 | 1,252 |
| Opponent weapon, one tick ahead | 86.64% | 81.23% | 32,503 / 53,168 | 17,196 |

Prediction arrays in the report are total predictions, correct predictions,
correct repeats, actual changes and correctly anticipated changes. Option
counts are whip, darts, Flames and dagger special, in that order. They
measure choices. Actual execution can be interrupted by the opponent,
disengagement or a terminal state.


## Held-out comparison

Both tests used 48 seeds, eight frozen opponents and both seats for
each policy and safety. The first used seeds 72,300,000–72,300,047.
The revised test used 72,310,000–72,310,047. The opponents include
the release at 50 and 100, melee at 0 and 100 and four alternate
tribrid plans with different opening and retreat behavior. A win means
surviving the opponent's death. Escaping alive counts toward survival.

[Final counts](tri-rl-report.json) per 768 fights. Intervals in parentheses
are 95% paired bootstrap intervals for the change in percentage points
using 5,000 resamples of seeds with all seats and opponents kept together.

| Safety | Wins, live → RL | Survival, live → RL |
| --- | --- | --- |
| 0 | 195 → 219 (+0.26 to +5.99) | 582 → 661 (+6.51 to +14.19) |
| 50 | 134 → 166 (+1.17 to +7.29) | 760 → 762 (−0.78 to +1.43) |
| 100 | 86 → 126 (+2.60 to +7.94) | 768 → 768 (0 to 0) |

The first test had one safety 100 death. Zero deaths on the revised
sample does not guarantee survival. Against aggressive melee, the revised
bot gained 20, 31 and 32 wins respectively. Against the safety 100 release,
safety 100 melee and the early-exit tribrid, neither policy scored a knockout.
Directly against the safety 50 release, the challenger won 3, 2 and 2 of
96 per setting. Most of the improvement came from aggressive opponents.


[Removing the weapon-history override](tri-rl-ablation.json) on the same
final seeds isolated its effect on the learned actor. The earlier version
won 217, 167 and 133 fights and survived 664, 760 and 768. The override
improved weapon prediction but cost six wins and one survival in total.
These two variants share the same weights. Remove the optional `anticipate`
field from a copy of the network for the earlier variant. Neither was
promoted. The next experiments should separate prayer timing from attack
timing and target knockouts against opponents that leave early.

## Reproduction

Use the [local build](ARENA.md), Bun 1.3.14, Python 3.12.16 and NumPy
(tested with 2.3.5). The training directory must be new. Only training
requires NumPy. From the repository root run

```sh
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python3 control/bench/pvp/tri_rl.py /path/to/training --jobs 4
python3 -m unittest discover -s control/bench/pvp
for safety in 0 50 100; do
    python3 control/bench/pvp/tri_rl_replay.py "/path/to/replay-$safety" "$safety"
done
```

The [replay script](tri_rl_replay.py) uses the checked-in checkpoint and
both seats. The [comparison](mobile_compare.py) checks raw full and trimmed
Lite frames plus observations, decisions, HP and outcomes in the direct
worker. The following counts include the terminal observation.

| Seed | Challenger safety | Opponent | Frames as seat 0 / 1 | Outcome |
| --- | ---: | --- | --- | --- |
| 72400000 | 0 | Release 50 | 154 / 154 | Opponent escaped twice |
| 72400050 | 50 | Release 50 | 146 / 144 | Opponent escaped twice |
| 72400100 | 100 | Release 50 | 118 / 127 | Challenger escaped as seat 0, opponent escaped as seat 1 |
| 72400500 | 0 | Rush | 211 / 200 | Challenger lost twice |

All 1,254 frames matched. These are replay checks outside the scored seeds.
The Python suite passed 46 tests and the engine, Lite and SDK suite passed
43. Engine type-check retained the two baseline errors in
`tools/bench/websocket-compression.ts`.
