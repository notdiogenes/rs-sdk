# Tribrid arena

[Play a match](ARENA.md) or launch locally with `python3 control/bench/pvp/arena.py --group tri`.
Use **New round** to change safety or return to melee. Both fighters get a fresh
[loadout](loadouts.py), with [inventory and rune quantities](../../../server/engine/tools/lockstep/gear.ts)
checked on login. The browser guest controls its own equipment, prayers and magic.

## How it fights

The [controller](../../../server/engine/tools/lockstep/tactics.ts) inherits the
[mixed melee model](tick-model.json)'s five health bands for eating, escaping,
strength and dagger bursts. The style layer is rule-based. It uses visible
head icons, weapon, distance, hitmarks, inventory, prayer state and special
energy. It chooses at most one action per tick. It uses Charge and Flames
of Zamorak with a Mystic top, rune darts with black dragonhide, or whip
and dragon dagger(p). The additional Mystic bottoms are available to the guest
and training candidates. The bot restores its mixed gear outside magic.
It protects against the arena's staff, darts and melee weapons. It can
retry a spell if the rune stack has not changed. It does not read an
opponent's inventory, queued attacks or unobserved healing.

## Local selection

[Search](tribrid.py) ran two generations of 864 fights. Each safety evaluated
six options on the same seeds with both seats, against three archived melee
bots and three current tribrid policies. Options varied style order, commitment
time, robe swaps, dagger threshold and whether to close distance. Selection
used wins plus survival weighted by safety, as in [mobile.py](mobile.py).
The tick model was frozen throughout.


[Validation](tri-validation.json) retained the initial style rules at 50.
A [second comparison](tri-gate.json) also favored the initial rules at 0 and
100. At 50 the candidate in that comparison was already the initial policy.
The [release](tri-model.json) uses the initial style rules at all three settings.
No tuned style variant earned promotion.

## Fresh evaluation

[Results](tri-report.json) use 64 new seeds, two seats and four opponents per
setting. The same opponent, seed and seat are used for each pair. A win
requires a knockout while alive. Both players surviving a boundary exit counts
toward survival only. This compares the complete loadouts and policies.

| Safety | Melee wins | Tribrid wins | Melee survived | Tribrid survived |
| --- | ---: | ---: | ---: | ---: |
| 0 | 34/512 | 84/512 | 307/512 | 409/512 |
| 50 | 21/512 | 62/512 | 501/512 | 500/512 |
| 100 | 7/512 | 48/512 | 512/512 | 512/512 |

The darts-first rival accounted for 157 of 194 tribrid wins. No tribrid
setting scored a KO against melee safety 100. These fights measure performance
against this panel only.

Run from the repository root after the [standard builds](ARENA.md).

```sh
python3 control/bench/pvp/tribrid.py /path/to/new-training-dir --jobs 4
python3 control/bench/pvp/tri_replay.py /path/to/new-replay-dir
```

## Release replay evidence

[Replay checks](tri_replay.py) matched full and trimmed Lite observations,
direct policy inputs, decisions and terminal outcomes in all 524 frames.
Each seat spent runes on Charge and Flames, used darts and spent dagger energy.

| Seed | Safety by seat | Frames | Outcome | Confirmed Flames by seat |
| --- | --- | ---: | --- | --- |
| 382000 | 50 / 0 | 252 | KO | 17 / 18 |
| 382050 | 100 / 50 | 135 | Exit | 9 / 9 |
| 382100 | 0 / 100 | 137 | Exit | 9 / 9 |

The local browser test reached combat in tribrid at safety 50, then loaded
the mixed melee rematch at safety 100. The in-range casting packet test,
engine, SDK and Lite checks passed (42), as did Python PvP tests (41)
and dashboard and management tests (7). Engine type-check retained the
two pre-existing diagnostics in websocket-compression.ts.
