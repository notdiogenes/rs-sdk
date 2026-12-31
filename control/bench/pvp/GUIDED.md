# v15.1 · Stride

**Keep v15 as Frontier.** v15.1 is an opt-in Browser Full Combat candidate. On fresh seeds, mixed Wilderness Deathmatch had more fights with a walk-under request and a frozen overlap (91 to 100 of 256) and three fewer wins. No paired score interval establishes a gain. These are local simulations. No hosted duel between A Pirate and A Nomad was run. [Comparison](guided-referee/comparison.json) · [Browser selector](../../dashboard-browser-api.ts)

## What changed

[Guided execution](../../../server/engine/tools/lockstep/guided-execution.ts) runs on translated Deathmatch loadouts, including Duel Arena. It preserves the [v15 weights](stride-stable/model.json), exact Arena loadout and Escape routing. It keeps inherited holds and movement. For an adjacent opponent without Magic protection it can request a legal hold after five eligible opportunities pass. An observed hold can trigger a missing walk-under during cooldown with a reachable exit. The selected exit threshold is one tick. Food, movement restrictions and self-freeze take priority. [Controller](../../../server/engine/tools/lockstep/full-combat.ts) · [Checkpoint](guided/model.json)

Choose **Full Combat → v15.1 · Stride · Candidate** before arming. In **Activity and limits**, download the decision trace before rearming. The current window keeps the last 30 entries on screen. The download includes the encounter's recorded decisions, visible effects and distance, selected actions, blocked prerequisites and dispatch results. A sent request does not confirm a hit. [Recorder](../../fleet-pvp-assistant.ts) · [Dispatch](../../../server/engine/tools/lockstep/duel-combat.ts) · [Client tests](../../../server/webclient/src/bot/PvpAssistant.test.ts)

## Training decisions

[Local Monte Carlo training](guided_train.py) selected one of six timing pairs per episode. Each round played paired starts for all remaining options, updated their mean returns and retained the top three, then two, then one. Wins paid 1, a walk-under request and frozen overlap in the same fight paid 0.08 once, and observed damage paid up to 0.04. Timeouts, violations, premature actions or target errors returned −1. Training tuned these two parameters only.

- [First training](guided-first/guided/training.json) used 2,592 starts and selected 3 and 1. The first version replaced existing moves and casts more aggressively. Arena staff wins fell from 63 to 41 of 128. The paired difference was −17.19 points [−23.44, −10.94]. Staff Duel wins fell from 81 to 71. [First evaluation](guided-first/guided-referee/comparison.json)
- [Revised training](guided/training.json) preserved inherited orders, included the Arena staff kit in development and used another 1,728 starts. The last round favored five opportunities over three, 144 wins versus 139 across 288 starts each. The revised Referee used a separate set of seeds. [Schedule](guided-referee/v15.1-input.json)

## Final independent comparison

The [Referee](guided_referee.py) ran 3,712 local starts on 800 seeds. Both measured arms faced the frozen [released v15](https://github.com/notdiogenes/rs-sdk/commit/cd85ca1805f519365ff3d431f8d6c4f706f74528) except for the scripted runner probes. Matching checks cover seed, seat, kit and opening within each scenario. The three staff panels share 64 seeds and equipment across venues. Duel spawns follow their own ring rules. Intervals are paired 95% bootstrap estimates in percentage points, resampling seeds with both seats together within each level. [Raw v15](guided-referee/v15.json.gz) · [Raw v15.1](guided-referee/v15.1.json.gz) · [Scores](guided-referee/comparison.json)

| Scenario | Starts per arm | v15 | v15.1 | Difference interval |
|---|---:|---:|---:|---:|
| Arena Deathmatch wins | 256 | 127 | 127 | [0, 0] |
| Arena Escape utility | 256 | 94.14% | 94.14% | [0, 0] |
| Immediate pursuit wins | 128 | 127 | 127 | [0, 0] |
| Delayed pursuit wins | 128 | 127 | 127 | [0, 0] |
| Wilderness Deathmatch wins | 256 | 110 | 107 | [−3.52, +1.17] |
| Wilderness Escape utility | 256 | 77.54% | 77.54% | [0, 0] |
| Randomized Duel wins | 192 | 78 | 77 | [−1.56, 0] |
| Arena staff wins | 128 | 64 | 61 | [−5.47, +0.78] |
| Wilderness staff wins | 128 | 58 | 58 | [0, 0] |
| Duel staff wins | 128 | 84 | 83 | [−3.91, +1.56] |

Both versions recorded 230 verified Arena and 196 verified Wilderness disengagements. Wilderness Escape had three timeouts and 20 unconfirmed contact records scored zero per arm. Each randomized Duel arm timed out once. The standard Arena and both Escape panels and runner probes had identical action digests. [Outcomes](guided-referee/comparison.json)

## Execution and efficiency

The [staff fixture](guided_bench.py) gives both fighters Magic 50, a water staff, a whip, two sharks and runes for 20 Snares. Both arms requested multiple Snares in all 128 starts per venue. In Duel, total requests increased from 1,141 to 1,158, including 984 to 1,001 at melee distance. [Spell costs](../../../server/engine/tools/lockstep/combat-data.ts) · [Action counts](guided-referee/comparison.json)

Each cell shows v15 → v15.1. Holds count newly observed server freezes. Windows count entries into adjacency with more than three hold ticks left, over one cooldown tick remaining and no self-freeze. Requests count adjacent moves onto a held opponent. The last movement column counts fights with both a request and observed frozen overlap, without assuming a particular packet caused it. [Observer](guided_bench.py) · [Raw counters](freeze_parity_referee.py) · [Results](guided-referee/comparison.json)

| Panel | Holds | Windows | Requests | Fights with both | Damage per 100 ticks |
|---|---:|---:|---:|---:|---:|
| Arena staff | 509 → 524 | 512 → 534 | 582 → 605 | 126 → 126 | 93.95 → 93.82 |
| Wilderness staff | 398 → 400 | 548 → 551 | 620 → 623 | 125 → 125 | 98.92 → 98.86 |
| Duel staff | 440 → 444 | 435 → 435 | 445 → 468 | 116 → 118 | 94.80 → 93.92 |
| Wilderness Deathmatch | 320 → 350 | 420 → 516 | 394 → 492 | 91 → 100 | 57.02 → 56.55 |
| Randomized Duel | 346 → 347 | 36 → 41 | 41 → 46 | 12 → 13 | 47.38 → 47.25 |

The [scorecard](guided-referee/comparison.json) also includes survival, observed damage, rising attack-delay cycles, damage per cycle, and adjacent ready ticks outside freeze immunity. These ticks measure timing alone. Spell legality still depends on the kit, line of sight and rules. The raw spent field is a nature-rune snapshot for the staff fixture only. [Loadout rules](../../../server/engine/tools/lockstep/combat-loadout.ts)

## Reproduce locally

Follow the [local setup](README.md#reproduce) with Bun 1.3.14 and Python with NumPy. Keep Git commit cd85ca1 available for the original controller. Run these checks from the repository root. [Tests](test_guided.py) · [Engine tests](../../../server/engine/test/stride-freeze.test.ts)

```sh
STRIDE_STABLE=1 bun test ./server/engine/test/stride-freeze.test.ts ./server/webclient/src/bot/PvpAssistant.test.ts
cd control/bench/pvp
python3 guided_referee.py --first
python3 guided_referee.py
python3 -m unittest test_guided.py test_freeze_parity_referee.py
```

To regenerate the local receipts in a disposable checkout, run these commands in this directory. Add `--first` to each to replay the first revision. A fresh qualification needs a new schedule. [Training](guided_train.py) · [Evaluation](guided_referee.py)

```sh
python3 guided_train.py
python3 guided_referee.py v15
python3 guided_referee.py v15.1
python3 guided_referee.py report
python3 guided_referee.py
```
