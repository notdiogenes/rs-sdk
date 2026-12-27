# Mobile Wilderness melee

[Experiment handoff](https://github.com/notdiogenes/rs-sdk/issues/235) · [Frozen policies](mobile-model.json) · [Results by opponent and side](mobile-report.json)

## Held-out results

Local, 2026-12-27. Each setting faced the same three scripted opponents
on 128 previously unused seeds from both starting positions (768 fights).
The baseline is a mobile script with access to the same actions. Both players
surviving a boundary crossing earn survival and neither earns a win. A sole
survivor after a knockout earns both. A knockout takes precedence over a
boundary crossing. The evaluation stops there.

| Safety | Script wins | Learned wins | Script survival | Learned survival |
| --- | ---: | ---: | ---: | ---: |
| 0 | 288 (37.50%) | 320 (41.67%) | 483 (62.89%) | 636 (82.81%) |
| 50 | 271 (35.29%) | 289 (37.63%) | 727 (94.66%) | 759 (98.83%) |
| 100 | 208 (27.08%) | 289 (37.63%) | 768 (100%) | 759 (98.83%) |

Differences below are learned minus script, in percentage points. Intervals
are paired 95% bootstrap estimates from 5,000 resamples of whole seeds,
keeping all opponents and seats together. They describe this fixture only.

| Safety | Win difference (interval) | Survival difference (interval) |
| --- | ---: | ---: |
| 0 | +4.17 (+1.30 to +7.16) | +19.92 (+15.49 to +24.22) |
| 50 | +2.34 (+0.13 to +4.69) | +4.17 (+2.47 to +5.86) |
| 100 | +10.55 (+7.94 to +13.28) | −1.17 (−1.95 to −0.52) |

Keep the model opt-in. At safety 100 the additional 81 wins came with nine
deaths versus zero for the script. The selected policies at 50 and 100 are
identical. The survival weight is a preference, with no minimum survival
constraint. Supply use and item prices have no penalty.

## What the controller can do

The [controller](../../../server/engine/tools/lockstep/tactics.ts) handles
level-99 Attack, Defence, Strength and Hitpoints, 70 Prayer, two sharks,
a rune scimitar and a rune two-handed sword. Start at (3090, 3525) and
(3093, 3525). The trimmed arena keeps terrain and locations in 48,55 and
48,54. Players stay within the initial visibility area during direct runs.

- Advance one tile or open with prayers. Follow an opponent using a player
  attack. Once out of food, run south if the selected threshold is reached.
  Confirm the observed crossing to z < 3520. Pursuit and damage continue
  during the retreat.
- Eat a shark at the chosen HP threshold, with at least three ticks between
  requests. Reactivate combat after eating and switching gear.
- Switch once to the two-handed sword at a visible enemy HP threshold and
  switch back after seven ticks if still fighting. Find the current spare
  slot again after each switch.
- Activate a chosen sequence drawn from Protect from Melee, Ultimate Strength,
  Incredible Reflexes and Steel Skin. Read the active state and remaining
  prayer points. Stop requesting prayers at zero points.

The fixed script advances, activates all four prayers, eats at 18, 46 or 74 HP
and tries to finish at 30 enemy HP. Its retreat thresholds are 0, 17 and 38 HP
respectively, reduced to 0, 6 and 19 if the opponent shows 25 HP or less.
The three rival scripts use distinct openings, food thresholds, prayer sets,
switches and retreat rules in [mobile.py](mobile.py).

## Verification and training

[The comparator](mobile_compare.py) reconstructs the input from raw Lite fields,
checks dispatched actions against decisions and verifies next-frame effects.
It also compares both Lite recordings after removing disposable names.
An earlier fixture encountered an NPC during a single-combat check. Another
had a blocked approach. The current location passed these specific cases.

| Phase | Seeds | Fights | Evidence |
| --- | --- | ---: | --- |
| Before training | 701, 702, 703 | 3 per mode | Two exits and a KO, 88, 55 and 116 matching frames |
| Scripted opponents | 310001–310016 | 1,728 | Six openings × three retreat options × three rivals × both seats |
| Frozen self-play | 310101–310116 | 1,728 | Same exploration against the three first-generation settings |
| Validation | 410001–410024 | 864 | Choose the generation per safety against the scripted pool |
| Paired test | 510001–510128 | 4,608 | Frozen candidate and scripted baseline at each safety |
| Frozen Lite checks | 710001, 710002 | 2 per mode | 142 and 111 matching frames, one replay per distinct policy |

Training uses two-stage tabular Monte Carlo control over scripted options.
The return is `win + (0.05 + 1.5 × safety / 100) × survival`. With food
exhausted, distinguish visible opponent HP at or below own HP from higher
or unknown HP. Estimate each retreat option's mean return within each state,
then evaluate the opening with the best continuation. Earlier endings count
once. New training data comes from the local engine. No gradients or live
updates run in a fight.

First-generation safety 50 and 100 converged on the same policy, so two of
the three frozen self-play slots were identical. Validation selected self-play
at safety 0, tied at 50 and selected the first generation at 100. Ties retain
the first generation. Self-play opponents do not appear in the held-out pool.

## Throughput and reproducibility

Six local workers with compact event recording, including startup, resets,
result writes and teardown. Fitting and bootstrap calculations are excluded.

| Batch | Combat ticks | Seconds | Ticks/s |
| --- | ---: | ---: | ---: |
| Scripted opponents | 162,468 | 37.307 | 4,355 |
| Frozen self-play | 189,668 | 43.051 | 4,406 |
| Validation | 91,919 | 21.828 | 4,211 |
| Held-out test | 479,761 | 41.574 | 11,540 |
| Held-out repeat | 479,761 | 57.691 | 8,316 |

The repeat reproduced every held-out outcome, event record and report value
after excluding per-fight timing. Only one batch exceeded 10,000 ticks/s
end to end. The original 64-fight stationary control still matched.

## Reproduce locally

Use the [packed local engine setup](README.md#reproduce) with Bun 1.3.14.
Choose fresh directories and keep raw recordings private. The first command
runs all three verification cases before training. Use `--verify-only` for
those cases alone. Both model replay commands run direct and both Lite modes.

```sh
set -e
out=$(mktemp -d)
b=control/bench/pvp
export RS_BENCH_LITE_CACHE_DIR="$out/cache"
python3 "$b/mobile.py" "$out/study" --jobs 6
cmp "$b/mobile-model.json" "$out/study/mobile-model.json"
cmp "$b/mobile-report.json" "$out/study/mobile-report.json"
python3 "$b/mobile.py" "$out/low" --replay-model "$b/mobile-model.json" \
    --seed 710001 --safety 0 --rival guard
python3 "$b/mobile.py" "$out/high" --replay-model "$b/mobile-model.json" \
    --seed 710002 --safety 100 --rival pressure --side 1
python3 -m unittest discover -s "$b"
```

The separate [stationary benchmark](README.md) retains its previous defaults.
This experiment covers the specified melee loadout and short Wilderness path.
It does not qualify tribrid combat, long-distance navigation or live execution.
