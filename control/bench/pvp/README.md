# Local PvP melee benchmark

Use this to measure the cost of a real engine fight and detect differences between
simulation modes. [Project and handoff](https://github.com/notdiogenes/rs-sdk/issues/235)

Both disposable fighters start with 99 Attack, Strength, Defence and Hitpoints,
each carrying a rune scimitar in slot 3. They stand at (3100, 3540) and (3101, 3540).
Both request stationary player attack option 2 on frame zero. The engine handles
subsequent combat. Stop at the first observed zero HP, before death processing.
A 600-tick fixture with no knockout fails. No player movement, food, gear changes,
prayers, loot, escape decisions or learning are tested.

| Mode | World and controller | What the recorder sees |
| --- | --- | --- |
| full | Original map and spawns, two local Bun Lite sessions | Each client's player, opponent, combat events, equipment, four skills, messages and action results |
| arena | Same clients, terrain and locations from map square 48,55 without static NPC or item spawns | Same fields as full |
| direct | Same square, no shops or exchange, in-memory connections with the real input decoder and player processing | Two HP values and stationary attack targets for comparison only |

The two HP values are evaluator data. Keep them out of the policy. Opponent HP
can be unavailable on Lite. A future policy needs per-player observations with
that visibility preserved. These fights test one scripted opening and cannot
establish general SDK parity or supply examples of tactical choices.

## Reproduce

Follow the [local setup](../../../docs/agents/quest-development.md#bring-up-a-playable-local-account).
Use Bun 1.3.14 and Python 3.9+ from the repository root. Finish packing before
running. Output directories must be new. Keep account names, saves and raw client
traces private. No credentials or hosted accounts are required.

```sh
set -e
out=$(mktemp -d)
export RS_BENCH_LITE_CACHE_DIR="$out/cache"
bench=control/bench/pvp
python3 -m unittest discover -s "$bench"
for seed in 101 102 103; do
    for mode in full arena; do
        python3 "$bench/run.py" "$out/$seed-$mode" --mode "$mode" --seed "$seed"
    done
done
python3 "$bench/run.py" "$out/direct" --mode direct --seed 101 --rounds 64
for seed in 101 102 103; do
    python3 "$bench/compare.py" "$out/$seed-full" "$out/$seed-arena" "$out/direct"
done
python3 "$bench/replay.py" "$out/direct" > "$out/replay.jsonl"
cmp "$out/replay.jsonl" "$bench/melee.jsonl"
```

To test parallelism add `--jobs 2` or `--jobs 4` in direct mode. Each worker
owns a separate engine and a consecutive seed range. Run `replay.py` on the
parent output directory to compare the concatenated results. Each line in
[melee.jsonl](melee.jsonl) records one seed and the starting state followed by
changes as `[tick, first HP, second HP]`. Carry values forward on omitted ticks.
The fixed attack is implicit. Zero-damage hits cannot be reconstructed from HP.

## Timing and fidelity

The bench holds the first login until the other fighter can join on the next
tick. The Lite clients wait for both observations, warm up for twelve ticks,
and age animations and hitmarks by twenty client frames per 400 ms game tick.
The player phase uses a separate per-frame seed starting on attack. This isolates
the comparison from earlier NPC draws. It does not assert the same outcomes
on a live server. See [login timers](../../../server/content/scripts/login_logout/login.rs2)
and [combat checks](../../../server/content/scripts/skill_combat/scripts/pvp/pvp_combat.rs2).

The direct worker reuses the world, loads two new players from the original
save bytes each round and verifies the starting slots, stats, positions and weapon.
The world clock continues. Expanding the fixture to dropped items, projectiles
or world events requires new reset checks. Never count these simulations as
[real-time activity qualification](../../../docs/agents/lockstep.md#choose-the-clock).

## Local measurements on 2026-12-27

Bun 1.3.14, one world at a time for Lite. The two Lite modes matched the
recorded observations and actions at every frame after excluding disposable
names. Direct mode matched the HP and target projection on all 180 frames.
Each figure below is one sample. Combat timing excludes login, warm-up and
trace serialization at the end of the fight.

| Seed | Combat ticks | Final HP | Full ms | Arena ms |
| --- | ---: | --- | ---: | ---: |
| 101 | 42 | 0 / 8 | 4,393 | 1,561 |
| 102 | 42 | 0 / 55 | 4,377 | 1,313 |
| 103 | 93 | 21 / 0 | 9,074 | 2,260 |

Across those 177 combat ticks, full ran at 9.92 ticks/s and arena at 34.48
ticks/s. Static NPC count went from 8,368 to zero. Highest sampled engine RSS
was 595 MiB and 415 MiB respectively, excluding Lite. Samples were ten ticks apart.

The direct batch ran seeds 101–164. Each worker count produced the same 3,444
frames including 64 starting states. The table includes process startup, resets,
trace writes and teardown for 3,380 combat ticks. One worker ran at 236.59
combat ticks/s excluding startup but including resets. This simpler observation
path does less work than the two-client comparison.

| Workers | Total seconds | Combat ticks/s including startup |
| ---: | ---: | ---: |
| 1 | 18.54 | 182.32 |
| 2 | 14.72 | 229.58 |
| 4 | 12.81 | 263.76 |

Use four workers for the next comparable batch on this host. Recheck when the
observation set or policy changes. The proposed 1,000 ticks/s target remains open.
