# Local PvP melee benchmark

Use this to measure the cost of a real engine fight and detect differences between
simulation modes. [Project and handoff](https://github.com/notdiogenes/rs-sdk/issues/235)

Both disposable fighters start with 99 Attack, Strength, Defence and Hitpoints,
each carrying a rune scimitar in slot 3. They stand at (3100, 3540) and (3101, 3540).
Both request attack option 2 on frame zero. Stop on the first observed zero HP
or the human death animation (836). The latter handles a lethal hit followed
by regeneration to 1 HP. A 600-tick fixture without a knockout fails.

| Mode | World and controller | What the recorder sees |
| --- | --- | --- |
| full | Original map and spawns, two local Bun Lite sessions | Player, opponent, inventory, combat events, equipment, four skills, messages and action results |
| arena | Same clients, terrain and locations from map square 48,55 without static NPC or item spawns | Same fields as full |
| direct | Same square, no shops or exchange, in-memory connections using the game input decoder and player processing | Policy inputs and decisions for both fighters plus evaluator HP |

[The scripted policy](../../../server/engine/tools/lockstep/duel.ts) receives
one fighter's HP, maximum HP, death flag, weapon ID, shark slots, current damage
events and the opponent's index, distance, weapon and visible health. Each fighter
has private decision state. Evaluator HP stays outside this interface.

Use `--food 0` (default) for the opening attack control. With `--food 2 --safety 25 75`,
both start with two sharks. A eats at 32 HP or below and B at 60 HP or below.
The threshold is `18 + round(0.56 × safety)`, with 0 the riskiest and 100 the most
conservative. Request the first available shark, resume attacking next tick and
wait at least three ticks between meals. There is no supply cost. These thresholds
are a baseline for later learning. Movement, gear switches, prayers, other foods
and model inference are outside this test.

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

## Eating replay

Use the same shell setup as above. The four workers own consecutive seed ranges.
The comparison takes the individual worker directory for the selected seed.

```sh
python3 "$bench/run.py" "$out/food" --mode direct --seed 101 --rounds 512 --jobs 4 --food 2 --safety 25 75
python3 "$bench/audit.py" "$out/food" > "$out/eating.jsonl"
cmp "$bench/eating.jsonl" "$out/eating.jsonl"
for seed in 101 102 103 251 378; do
    for mode in full arena; do
        python3 "$bench/run.py" "$out/eat-$seed-$mode" --mode "$mode" --seed "$seed" --food 2 --safety 25 75
    done
    worker=$(( (seed - 101) / 128 ))
    python3 "$bench/compare.py" "$out/eat-$seed-full" "$out/eat-$seed-arena" "$out/food/$worker"
done
```

[The compact replay](eating.jsonl) records seed, combat ticks, final HP, death flags,
safety, initial sharks per fighter and meals as `[tick, zero-based fighter, slot]`.
Use the death flags for results. Each meal requires removal from the observed
inventory on the next frame. The local `frames.jsonl` files preserve each input
and decision, including waits and zero-damage hits.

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

## Eating measurements on 2026-12-27

With two sharks and safety 25/75, [compare.py](compare.py) checked both Lite
recordings after removing disposable names, independently rebuilt the policy
inputs from client fields, and matched the direct inputs and decisions on every
frame. The 441 frames include five openings and terminal observations.
That is 882 fighter observations per mode. The check covers this fixed adjacent
melee fixture and the fields listed above.

| Seed | Frames | Meals | Final HP | Knocked out |
| ---: | ---: | ---: | --- | --- |
| 101 | 76 | 4 | 43 / 0 | B |
| 102 | 77 | 4 | 0 / 42 | A |
| 103 | 104 | 4 | 40 / 0 | B |
| 251 | 92 | 3 | 35 / 1 | B |
| 378 | 92 | 3 | 49 / 1 | B |

On seed 101, B ate on tick 25. On tick 26 B saw 75 HP and A still saw 55 for B.
The direct observer reads damage masks before cleanup and expires the last
visible health after 20 game ticks. After initial visibility setup the direct
worker skips client publication, spectator output and associated buffer cleanup.
It skips periodic saves for disposable players. Empty entity lists skip iteration.
The worker rejects position drift.

Four local workers, Bun 1.3.14, seeds starting at 101. Aggregate wall time
includes startup, fresh player resets, trace writes and teardown. The early
sample logged periodic save errors with the old in-memory stub. Treat it as
diagnostic only. Host load and batch size affect these rates.

| Direct run | Fights | Combat ticks | Seconds | Ticks/s |
| --- | ---: | ---: | ---: | ---: |
| Before optimization, diagnostic | 64 | 5,256 | 13.437 | 391 |
| Optimized | 64 | 5,256 | 7.005 | 750 |
| Optimized | 512 | 42,938 | 19.481 | 2,204 |
| Repeat | 512 | 42,938 | 21.978 | 1,954 |

Both long runs produced byte-identical traces with 43,450 frames and 1,960
confirmed meals. The 1,000 ticks/s target was met on these four-worker batches.
Neither measurement establishes single-worker, Lite or trained model throughput.
The 64 no-food fights still reproduce the original [control](melee.jsonl).

## Local measurements on 2026-12-27

Historical no-food measurements from [4f28786](https://github.com/notdiogenes/rs-sdk/commit/4f2878610e515607fed7adac961557d5f8ca5a00).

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
