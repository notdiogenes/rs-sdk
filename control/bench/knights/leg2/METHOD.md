# Replaying the second Knights experiment

Use the [district setup](../METHOD.md) from the repository root. Run the tests and check the saved results without starting a game.

```sh
bench=control/bench/knights
bun test "./$bench"
python3 -m unittest discover -s "$bench"
python3 "$bench/leg2/report.py"
```

To replay only the four frozen entries, copy the checkpoints into an empty working directory and run the Referee. A replay uses the published seeds. Choose unused seeds before a new model comparison. [Evaluation runner](evaluate.py)

```sh
work=$(mktemp -d)
for arm in independent collective assisted
do
    mkdir -p "$work/models/$arm"
    cp "$bench/leg2/results/$arm.json" "$work/models/$arm/final.json"
done
python3 "$bench/leg2/evaluate.py" "$work/models" "$work/replay"
```

For a full retrain, the following command creates a new run directory and **replaces the tracked results**. The [driver](train.sh) runs the approximate searches in parallel across arms and caps concurrent native worlds at two. The original run overlapped stages as each arm finished. After memory pressure interrupted some worlds, completed blocks were retained and incomplete blocks restarted from their preceding checkpoint. Only complete runs with successful reloads enter the comparison. Client timing can vary. [World](../world.py) · [Native schedule](continue.py)

```sh
bash "$bench/leg2/train.sh" "$(mktemp -d)/run"
```

## Who chooses orders

The [policy](actor.ts) keeps the 200 learned [pilot weights](../pilot) and adds 116 coefficients for state, options, movement and duration. It scores the [client choices](../policy.ts) and samples an order at temperature 0.1. Its duration is one, two, four, eight or sixteen ticks. A single client scan remembers nearby bank booths. The learned path has no scripted route, food threshold, transfer sequence or demonstration data. The script runs only in its own control worlds. [Controller](../play.ts)

## Learning

All three arms now use the same approximate simulator. They differ in inherited weights, training streams and budget. The assisted arm receives 50% more generations and native time. These are three trajectories with a shared training method. The comparison cannot isolate the effect of pooling or simulation. [First search](search.ts) · [Later search](endurance.ts) · [Training records](results/scores.json)

| Phase | Independent | Collective | Assisted |
| --- | --- | --- | --- |
| Short search | 32 generations | 32, two seed streams | 48 |
| Longer search | 24 | 24, two streams | 36 |
| Online district training | 2 × 1,100 ticks | 4 × 550 ticks alternating accounts on one policy | 3 × 1,100 ticks |
| Late earnings search | 24 | 24, two streams | 36 |
| Low supply search | 16 | 16, two streams | 24 |

The [approximation](fast.ts) varies position, HP, carried coins and supplies. It simplifies movement, collision, target motion, interaction timing and bank operations. Search selects mutations on wealth, bank balances, health change, food use and survival. Starting cash contributes partial credit for safekeeping in the simulator. Later rounds also reward growth in bank holdings above the initial purse and earlier balances. The final phase includes low HP, zero or one shark, and starts with the bank open or closed. The winner comes from 30 simulated finalist trials. The short and longer search field `complete` only counts positive earnings and a positive bank balance. It does not measure a completed return. [Search](search.ts) · [Scoring](endurance.ts)

In native training, the [controller](../play.ts) credits successful steals and new bank highs above starting cash, charges for time and life changes, and updates eight state coefficients per action family via eligibility traces. Only these online updates increment the pilot counter. The three earlier development runs use seed 810028 and the short-search winners. They are excluded from the Referee comparison. [Schedules](continue.py) · [Checkpoints and development records](results/scores.json)

## Referee

Every trial starts at (2654, 3300) with 99 HP, zero GP and 1,000 banked sharks. Two seeds have eight carried sharks and 2,200 action ticks. The third has three sharks and 3,500 ticks. Each model is frozen. [Cases](evaluate.py) · [World settings](../world.py)

The [pilot Referee](../referee.py) counts a new bank high followed by an increase in total GP outside the bank as a return. The [additional check](report.py) requires a visit to close with a new high and a net decrease in banked sharks, followed by an increase in total GP outside the bank. A loss of total GP clears the pending return. The [ledger](results/balances.json.gz) maps each entry and seed to rows of world tick, held GP, bank GP, held sharks, bank sharks and bank-open flag. The observer records changes before each world cycle. [Observer](../observe.ts)

Rates include the 48-tick settling interval and any script checkpoint overrun. The equal-time check separately takes the last balance at or before each common world-tick budget. Gross GP counts bank plus inventory without pricing food. Each entry has one checkpoint or script and three local starts. This is a small district benchmark with the [pilot limitations](../METHOD.md).

The [action logs](results/orders.json.gz) contain learned orders only. Each row gives client tick, X, Z, HP, held GP, held food, bank-open flag, sampled duration and submitted action. An issued command can fail or have no effect. The [verifier](report.py) matches these counts to the controller records and uses only server balances for the return metrics.
