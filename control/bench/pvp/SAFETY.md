# Recovering wins at safety 100

[Issue 235](https://github.com/notdiogenes/rs-sdk/issues/235) · [Selected challenger](cover-model.json) · [Paired results](cover-report.json) · [Former arena model](league-model.json)

## Final evaluation

The challenger won 223 more fights than the former arena policy on the
same 2,880 matchups. Both survived every fight in this sample. The
[arena release](ARENA.md#promoted-policies) uses these safety-100 selections.
BIS at 100 was already identical. Arena comparisons below use the former
model.

| Kit | Fights per policy | Arena wins | Challenger wins | Script wins | Survivals, arena / challenger / script |
| --- | ---: | ---: | ---: | ---: | ---: |
| Steel | 960 | 145 | 280 | 220 | 960 / 960 / 960 |
| BIS | 960 | 222 | 222 | 264 | 960 / 960 / 959 |
| Random | 960 | 172 | 260 | 246 | 960 / 960 / 959 |
| All | 2,880 | 539 (18.72%) | 762 (26.46%) | 730 (25.35%) | 2,880 / 2,880 / 2,878 |

[Final schedule](cover.py) on 2026-12-27 used fresh seeds 990001–990048,
the six [original opponents](league.py), four [additional opponents](guard.py)
and both seats. Kits follow the policy on a side swap. A win requires a
surviving knockout winner. Escapes count only toward survival. Each
[95% paired interval](learn.py) uses 5,000 bootstrap samples of whole seeds,
retaining every kit, opponent and seat within each seed.

The win difference was +7.74 percentage points versus the arena policy
(95% interval +6.56 to +8.99) and +1.11 versus the script (−1.74 to +3.99).
The latter interval includes zero. The sample cannot establish zero risk or
how a human opponent will perform. The ten styles were known at final
evaluation. No player results entered training.

## Training and diagnostics

1. [First challenger](guard.py) used [Monte Carlo control](mobile.py) over
   five openings and four retreat pairs per loadout. Training rotated six
   scripted rivals and the three frozen arena policies on 910001–910054.
   Validation on 920001–920032 rejected any candidate with a death and
   ranked the survivors by wins, keeping the incumbent on a tie. The two
   health-lead states picked identical retreat pairs. Both selected plans
   eat at 34 HP. After exhausting food, steel retreats at 24 HP or 18 if the
   opponent has at most 25 visible HP. Random gear uses 38 or 29 respectively.
2. [First results](guard-report.json) on 930001–930064 recorded 648 wins
   versus 458 for the arena policy per 2,304 fights. A separate set of four
   unfamiliar styles on 940001–940064 gave 430 versus 272 per 1,536. Both
   policies survived every fight in those panels. The random plan also
   survived all 768 original unarmoured regression fights, including the
   [nine previous deaths](LOADOUTS.md), and won 219.
3. [Unequal equipment](mismatch.py) on 950001–950032 put the opponent in BIS.
   The [first model](guard-model.json) lost three steel fights, the arena
   policy one and the script none. No steel fighter won. The random plan won
   10 and survived 384/384. See [mismatch results](mismatch-report.json).
4. [Whip response](cover.py) trained steel with three openings and three
   retreat pairs on 960001–960072 against whip users in BIS and mixed armour.
   On 970001–970032 the three alternatives each survived 768 fights with
   zero wins. The first challenger survived 764. The first tied alternative
   was selected. It eats at 45 HP and retreats at 43 or 38. Only the
   [weapon visible on the first tick](../../../server/engine/tools/lockstep/tactics.ts)
   selects this response. A missing weapon or later switch cannot trigger it.
   It does not estimate equipment value.
5. On 980001–980064 the final steel challenger, arena policy and script each
   survived 1,024 fights against whip users without a win. The replay on
   950001–950032 recovered all three steel deaths. The final panel above
   separately checks normal matchups after this change.

## Verification

[Full Lite, arena Lite and direct](mobile_compare.py) matched inputs,
decisions, outcomes and terminal states over 684 frames for the final
candidate. Seeds 811–813 produced 198, 231 and 122 frames. Seeds 821 and
822 exercised the whip response in opposite seats over 63 and 70 frames.
These checks cover five examples.

A partial original regression run was discarded after overlapping workers
put pressure on memory. A fresh four-worker run completed all 2,304 fights.
The final panel completed 1,716,676 ticks in 60.09 seconds with four workers
(28,569 ticks/s including startup). A six-worker repeat of the whip-response
training and evaluation reproduced the model and report byte for byte. Its
final panel took 37.93 seconds (45,262 ticks/s). Timings vary with local load.

## Reproduce locally

Use the [packed engine setup](README.md#reproduce) and a writable temporary
directory. Run the batches consecutively. Use the frozen model option on
either trainer to skip fitting and evaluate a saved candidate.

```sh
set -e
b=control/bench/pvp
out=$(mktemp -d)
export RS_BENCH_LITE_CACHE_DIR="$out/cache"
python3 "$b/guard.py" "$out/guard" --jobs 4
cmp "$b/guard-model.json" "$out/guard/guard-model.json"
cmp "$b/guard-report.json" "$out/guard/guard-report.json"
python3 "$b/mismatch.py" "$out/mismatch"
cmp "$b/mismatch-report.json" "$out/mismatch/mismatch-report.json"
python3 "$b/cover.py" "$out/cover" --jobs 4
cmp "$b/cover-model.json" "$out/cover/cover-model.json"
cmp "$b/cover-report.json" "$out/cover/cover-report.json"
python3 "$b/league.py" "$out/kits" --verify --model "$b/cover-model.json"
python3 "$b/cover.py" "$out/whip" --verify --model "$b/cover-model.json"
python3 -m unittest discover -s "$b"
```
