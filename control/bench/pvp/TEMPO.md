# Melee training at safety 0 and 50

[Issue 235](https://github.com/notdiogenes/rs-sdk/issues/235) · [Former arena model](league-model.json) · [Challenger](tempo-model.json) · [Paired report](tempo-report.json) · [Direct duels](tempo-duels.json)

The [arena release](ARENA.md#promoted-policies) uses the first challenger for
steel and BIS at 0 and 50, plus random gear at 0. Random gear at 50 uses
the second challenger. The arena comparisons below refer to the historical
baseline. The second study retained that baseline for BIS at 50 in its
stricter opponent mix. See the [additional RL comparison](ARENA.md#learned-opponents).

## Independent BIS confirmation

The [additional test](tempo-bis.json) compared the frozen first challenger
with the former arena model on 192 fresh seeds (1050001–1050192), ten
opponents and both seats. Each cell covers 3,840 fights. Rates are followed
by the change in percentage points and the paired 95% interval.

| Safety | Metric | Arena | Challenger | Change | Interval |
| --- | --- | ---: | ---: | ---: | ---: |
| 0 | Win | 40.55% | 49.77% | +9.22 | +7.40 to +11.12 |
| 0 | Survival | 73.65% | 74.48% | +0.83 | −1.77 to +3.52 |
| 50 | Win | 41.38% | 44.53% | +3.15 | +1.30 to +4.95 |
| 50 | Survival | 95.70% | 96.46% | +0.76 | −0.18 to +1.72 |

Both BIS win intervals exclude zero. Both survival intervals include zero.
The first challenger opened with an attack, enabled prayers 14 and 11,
kept the whip and ate at 32 HP. Safety 0 fought to the end. Safety 50
retreated at 23/15 HP after running out of food, or 17/6 with a lead.

## First held-out panel

[Paired results](tempo-report.json) from 1,280 fights per kit, policy and
safety, or 3,840 across kits. Counts change from arena to challenger.

| Safety | Kit | Wins | Survivals |
| --- | --- | ---: | ---: |
| 0 | Steel | 509 → 644 | 794 → 1,185 |
| 0 | BIS | 508 → 645 | 932 → 956 |
| 0 | Random | 453 → 510 | 972 → 980 |
| 0 | All | 1,470 → 1,799 | 2,698 → 3,121 |
| 50 | Steel | 460 → 632 | 1,229 → 1,263 |
| 50 | BIS | 537 → 574 | 1,223 → 1,235 |
| 50 | Random | 372 → 414 | 1,280 → 1,279 |
| 50 | All | 1,369 → 1,620 | 3,732 → 3,777 |

The initial BIS safety-50 win difference of +2.89 points had a paired
interval from −0.39 to +6.33. This motivated the independent BIS test.
The [direct duels](tempo-duels.json) answer a different question. In 256
BIS fights per setting the challenger won 146 to the arena policy's 87 at
safety 0, and 9 to 12 at 50. Escapes and double knockouts earn no wins.

With only 21 wins in the first 256 safety-50 duels, we ran 4,096 more
against the same frozen BIS opponent on 1090001–1092048, both seats. The
first challenger won 201 and survived 3,965. The arena model won 127 and
survived 3,891. This larger sample reversed the small sample's win ordering.

## Second safety-50 study

The [second trainer](balance.py) used finer retreat thresholds and six
openings for BIS and random gear. It trained on 1060001–1060060 against six
scripts plus the arena and first-generation models at both settings.
Validation on 1070001–1070032 used all ten opponents. It included both
previous policies and a fixed random 33/29 retreat alternative. The same
validation floor applied.

- BIS retained the arena plan. The first challenger won 213 vs 218 while
  surviving 619 vs 615 in 640 validation fights. On the [fresh test](balance-report.json)
  against the ten original test styles (1080001–1080096), the first
  challenger won 857 vs 837 while surviving 1,846 vs 1,848. Neither
  difference was conclusive. The second BIS result repeats the arena model.
- Random selected the [second challenger](balance-model.json), which eats
  at 35 HP and uses prayers 14 and 10. It won 612 vs 545 for the arena
  model and 593 for the first challenger. All three survived 1,920/1,920.
  The paired win gain over the arena was +3.49 points (95% interval +1.51
  to +5.42). The 19-win difference versus the first challenger remains
  uncertain. The second model also [won the original loss](balance-regression.json)
  at 1030001 versus pressure. That replay is separate from the fresh test.

## Method

[Local training](tempo.py) used the same [Monte Carlo controller and reward](mobile.py)
as the [loadout study](LOADOUTS.md). The new [opening action](../../../server/engine/tools/lockstep/tactics.ts)
can attack on tick zero, then activate each prayer on a separate tick.
Escape and eating retain priority. Existing plans default to the original
action order. The bot uses the same visible observation and action interface
in the simulator and both Lite clients.

- Train on 1010001–1010036. Rotate six scripts and the three frozen arena
  policies for each kit. Try 12 openings for BIS and seven each for steel
  and random gear. Explore five pairs of retreat thresholds. The first HP
  threshold applies normally and the second when visible opponent HP is
  25 or less. Learn separately for a visible HP lead and all other cases
  when food runs out.
- Safety 0 considers 0/0, 12/4 and 17/6. Safety 50 considers 17/6, 23/15
  and 29/23. A surviving knockout win earns one point plus the survival
  reward. Survival earns 0.05 points at 0 and 0.8 at 50. Escapes award no win.
- Validate on 1020001–1020024 against all six scripts, both seats. Consider
  the five highest-return BIS openings and three per other kit for each
  safety. Reject any plan with fewer wins or fewer survivals than the
  corresponding arena policy, then maximize reward and retain the current
  plan on a tie. Freeze before testing.
- Test on 1030001–1030064 against those six scripts and four [additional
  styles](guard.py). Each policy gets the same kit draws, opponents and seats.
  Resample complete seeds 5,000 times for the [paired 95% intervals](learn.py).
  Direct duels use a separate 128 seeds (1040001–1040128) and both seats.
  Each fighter keeps its kit on a side swap. Random gear is drawn independently
  for the two fighters.

## Checks and reproduction

[Both Lite clients matched direct](mobile_compare.py) on 831–836 (1,364
frames) and the two follow-up probes (423 frames). At 1070019 the duelist
took 3 damage at 3 HP, still displayed 1 HP and tried to restore a shield
before the death animation on tick 191. The first validation run stopped
on the unconfirmed shield. The [recorder](../../../server/engine/tools/lockstep/experiment.ts)
now allows the blocked 1 HP shield restore only with confirmed death.
A surviving fighter still fails that check. A complete validation rerun
replaced the interrupted run. Probe 1030001 checks the second random plan.

Use the [packed engine setup](README.md#reproduce) and a writable temporary
directory. Run these local batches consecutively. The second trainer reads
the checked-in first model after the comparison below. Each trainer also
accepts a frozen model with `--model` to skip fitting.

```sh
set -e
b=control/bench/pvp
out=$(mktemp -d)
export RS_BENCH_LITE_CACHE_DIR="$out/cache"
for study in tempo balance
do
    python3 "$b/$study.py" "$out/$study" --jobs 6
    for path in "$out/$study"/"$study"-*.json
    do
        cmp "$b/$(basename "$path")" "$path"
    done
    python3 "$b/$study.py" "$out/$study-lite" --verify --model "$b/$study-model.json"
done
python3 -m unittest discover -s "$b"
```
