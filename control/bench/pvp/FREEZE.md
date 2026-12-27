# Learning when to use Entangle

These trials used the original level 7 site. Use the [original revision](https://github.com/notdiogenes/rs-sdk/tree/0f5bf71d8812a7775aae4b355a2d7fef6e3467bb) for replays. The [safety 50 replication](SAFETY50.md) uses level 30.

## Question and controls

Does a single Entangle attempt improve the chance of a KO or surviving
compared with continuing to attack? The [timing policy](../../../server/engine/tools/lockstep/freeze.ts)
can interrupt the [existing Q policy](TRI-RL.md) at most once. It casts in
the current gear and resumes pressure after a nature-rune decrease or a
six-tick timeout. Eating, escape, protection prayer and Charge retain priority.
The bot skips the decision when HP is hidden, a special is armed, required
runes are missing or the target is outside the permitted distance.
It can keep attacking for the entire fight.

The [trainer](freeze_rl.py) leaves the lower network and prayer forecasts
fixed. It fits the change in terminal win and survival outcomes from
interrupting pressure. Each training pair uses identical starting conditions,
combat seed, seat and opponent. One copy continues attacking. The other
requests Entangle after crossing a sampled visible HP threshold and skipping
zero to four eligible decisions. A rejected or interrupted spell still counts
toward the return from choosing Entangle. A pair without an intervention
must have matching win and survival outcomes.

The [training log](freeze-training.json) contains 576 pairs in each of two
generations and 1,079 decisions with an intervention. The first generation
used the unmodified Q bot for self-play. The second played the first timing
checkpoint. The other opponents were the arena release, previous tactical
model, darts, robes, rush and escape scripts. Script timings change for
testing. Each block covers both seats, all three safety settings, level 1
and level 7, and rounds with and without escape.

The [fit](freeze_rl.py) uses regularized linear regression for the two
paired outcome changes. The [input vector](../../../server/engine/tools/lockstep/freeze.ts)
uses visible HP, equipment, prayer, food, special energy, relative distance,
location and round rules. The three models combine the predicted changes
with [survival weights](mobile.py) of 0.05, 0.80 and 1.55. A tie keeps
pressure. The decision uses no server-only freeze timer.

## First experiment

[Validation](freeze-validation.json) tested four minimum advantages on
1,920 fights. The [first checkpoint](freeze-model.json) used thresholds
0, 0.12 and 0.05 at safeties 0, 50 and 100. In the [initial test](freeze-test.json)
it requested Entangle in 531 of 576 fights. Pressure won more often and
survived more often at every safety.

| Safety | First model wins / alive | Pressure wins / alive |
| --- | ---: | ---: |
| 0 | 69 / 117 | 96 / 141 |
| 50 | 73 / 144 | 84 / 158 |
| 100 | 75 / 155 | 78 / 159 |

## More selective experiment

After seeing the initial results, I limited when the bot could interrupt
an attack. [New validation](freeze-select.json) compared HP ceilings of
45 and 30, a 55 HP ceiling with the staff already equipped, and pressure
throughout. Each freeze option also required predicted advantage above
0.05, 0.0875 or 0.125 depending on safety. The [validation choices](freeze-choices.json)
favored pressure at 0 and 50 and the 30 HP limit at 100. The
[freeze-capable challenger](freeze-selective-model.json) retained the best
freeze option per safety for direct comparison even where pressure won.

## Final held-out comparison

The [final test](freeze-final.json) used 24 new seeds starting at 76510000.
Each cell gives wins / survivals in 192 fights. Survival includes open-round
escapes and contact draws. Each seed appears in four round settings and
both seats. The 192 fights per cell include repeated seed and opponent
conditions. Compare policies within this test because the self-play
opponents changed between experiments.

| Safety | Selective | Pressure | Prior tactical | Arena release |
| --- | ---: | ---: | ---: | ---: |
| 0 | 79 / 116 | 80 / 116 | 59 / 102 | 77 / 111 |
| 50 | 66 / 144 | 57 / 140 | 63 / 143 | 48 / 133 |
| 100 | 61 / 144 | 67 / 147 | 58 / 146 | 54 / 143 |

| Safety | Requests | Rune-confirmed casts | Visible impacts |
| --- | ---: | ---: | ---: |
| 0 | 115 | 75 | 17 |
| 50 | 158 | 99 | 28 |
| 100 | 90 | 53 | 14 |

**Keep the current arena default.** The [validation-selected policy](freeze-choices.json)
used pressure at 0 and 50 and the 30 HP option at 100. On the [final seeds](freeze-final.json)
that combination produced 80 / 116, 57 / 140 and 61 / 144. The strongest
freeze result came from the 45 HP challenger at safety 50, which validation
had passed over. The 30 HP option at safety 100 lost its validation advantage.
These are offline checkpoints. No Fleet Desk or VPS opponent was promoted.

For safety 50, selective freezing gained 4.7 percentage points in win rate
and 2.1 points in survival over pressure. The paired 95% bootstrap intervals
were −1.0 to +9.9 and −1.6 to +5.2 points, respectively. Both include zero.
These are descriptive intervals for this small panel. To reproduce, take
the 24 [per-seed paired deltas](freeze-final.json) in order, draw an array of
indices with `numpy.random.default_rng(235).integers(0, 24, (10000, 24))`,
sum the 24 deltas in each draw, multiply by 100/192, then take the 2.5th and
97.5th percentiles. Keeping both seats and all four settings together avoids
counting repeated uses of the same seed as independent observations.

The corrected local run covered 11,136 fights and 1,861,662 game ticks
including training, both validations and both tests. The four-worker
simulations averaged 12,101 ticks per second across timed batches including
startup. Validation and test seeds were disjoint from both training ranges.

## Simulator correction

Two fights diverged even though the candidate kept pressure throughout.
Seeds 76510012 and 76510018 first differed by four HP at tick 18 when
run as the first matchup on a worker. The [timer handler](../../../server/engine/src/engine/script/handlers/PlayerOps.ts)
returns the timer's start tick. The [poison script](../../../server/content/scripts/skill_combat/scripts/poison.rs2)
treats a value below one as an unset timer. At tick zero, poisoning from an
early dagger hit could restart the timer. The [direct simulator](../../../server/engine/tools/lockstep/pvp.ts)
now completes an empty world cycle before the first login. The change is local
to the simulator. The game scripts are unchanged.

Both differences disappeared when replaying the 480 affected matchups.
All reported results come from retraining and re-evaluating after this fix.
The [trainer](freeze_rl.py) compares both players' recorded combat events
against the control whenever the adaptive policy skips Entangle.

## Reproduce locally

Use the [local prerequisites](TRI-RL.md) and a fresh output directory.
The [trainer](freeze_rl.py) runs both experiments in order. The
[replay tool](freeze_replay.py) uses the checked-in selective checkpoint.

```sh
OPENBLAS_NUM_THREADS=1 python3 control/bench/pvp/freeze_rl.py freeze-run --jobs 4
python3 control/bench/pvp/freeze_replay.py freeze-check clock
python3 control/bench/pvp/freeze_replay.py freeze-check self-hit
python3 control/bench/pvp/freeze_replay.py freeze-check pass
```

The first-login checks matched for 108 and 126 ticks. Both paired Lite
[replays](freeze_replay.py) matched the full server, trimmed arena and
direct simulator. Seed 76510005 requested Entangle at tick 54 and showed
the impact at tick 57, ending in escape after 91 frames. Seed 76510010
stayed on offense without Entangle through a KO in 145 frames.

The local checks passed 53 Python tests and 49 engine and Lite tests.
Engine type checking matched the existing TS2558 and TS2353 diagnostics
in [websocket-compression.ts](../../../server/engine/tools/bench/websocket-compression.ts).
