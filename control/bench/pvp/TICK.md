# Tick-level melee league · 2026-12-27

[Issue 235](https://github.com/notdiogenes/rs-sdk/issues/235) · [Frozen checkpoint](tick-model.json) · [Paired evaluation](tick-report.json) · [Timing experiment](tick-timing.json)

The [arena](ARENA.md) stays on its prior release. This offline league uses three
[contender kits](loadouts.py) with a whip, dragon dagger(p) and completed Zamorak book.
Monk uses robe top and bottom. Hide uses black dragonhide body and chaps.
Mixed replaces the chaps with dragon platelegs. Every match starts with two
sharks, full special energy and 70 Prayer. [Disposable saves](seed.mjs) include
Lost City completion and 99 Ranged. Steel remains a legacy regression fixture.
All attacks here are melee. Ranged switches, overhead changes between damage
styles and god spells need their own fixtures and Lite checks.

## What changed

[Tick control](../../../server/engine/tools/lockstep/tactics.ts) looks up a row
on every actionable tick using visible opponent HP (unknown or above 75,
56–75, 41–55, 26–40, 1–25). Each row specifies burst mode (whip, dagger on
a visible lead or tie, or dagger regardless of lead), eating HP, escape HP
without food, and the strength prayer toggle. A controller enforces one action
per tick, chases gaps, protects against melee, adds defence against a visible
dagger and checks the weapon, bar and energy before requesting a special. It
waits through the [second hit](../../../server/content/scripts/skill_combat/scripts/pvp/specs/scripts/pvp_dragon_dagger.rs2).
The policy receives no opponent food count, private HP, seed or future actions.
Only the tick rows are learned. The execution rules are fixed.

[Training](tick_league.py) uses evolutionary policy search with terminal rewards.
Each kit and safety has seven candidates per generation, including the incumbent.
The opponents rotate between a mirror, another current safety, a historical
snapshot, frozen arena 100, a scripted early escape policy and a rotating script.
Each candidate plays the same 18 seeds in both seats. The best competes with
the incumbent on 24 different seeds, again in both seats. A win requires a
surviving KO. An exit earns survival alone. The [utility](mobile.py) is
win + (0.05 + 1.5 × safety / 100) × survival. Both early escape opponents
carry double weight. Ties retain the incumbent and safety 100 must also
preserve the unweighted survival count on validation. A completed generation
atomically replaces the checkpoint, retaining up to eight prior populations.

## Four local generations

12,528 training and validation fights. The [checkpoint](tick-model.json)
retained the starting table for monk 100 and hide 50. The other seven changed.
The [evaluation](tick-report.json) froze both rosters and used 64 fresh seeds
(2350001–2350064), both seats and identical kits. Each actor faced arena
0/50/100, generation-four 0/50/100 and the scripted guard. The reference is
the promoted **BIS policy on each new kit**. This measures the whole controller
change including access to specials. The starting arena scripts never request
a dagger special. These figures do not estimate performance against humans.

| Safety | Wins, arena → tick | Survival, arena → tick | 95% win difference (points) | 95% survival difference (points) |
| --- | --- | --- | --- | --- |
| 0 | 352 → 468 | 1,474 → 2,014 | +2.46 to +6.21 | +15.81 to +24.40 |
| 50 | 262 → 324 | 2,651 → 2,674 | +0.82 to +3.79 | +0.30 to +1.45 |
| 100 | 132 → 203 | 2,688 → 2,688 | +1.45 to +3.87 | 0 to 0 |

Each cell uses 2,688 fights per version. Intervals resample paired seeds 5,000
times, keeping seats, equipment and opponents together. The six workers ran
1,662,058 ticks in 52.12 seconds including startup (31,892 ticks/s).

The overall gain comes mainly against aggressive opponents. Mixed safety 50
fell from 98 to 92 wins per 896 (paired interval −2.90 to +1.45 points).
Against the arena 50 opponent, wins fell from 15 to 11 at safety 0 and
7 to 4 at safety 50. Each actor recorded **zero wins in 768 fights against
the two safety-100 opponents**. Survival includes escapes, including those
by the opponent. The report counts a foe crossing even when both cross.

## Can saved specials stop an escape?

The [diagnostic](tick-timing.json) holds the final policy fixed except for the
burst column. It repeats both seats against arena and tick 50 and 100 on
2351001–2351064. Each entry is wins / survivals over 1,536 fights.

| Safety | Trained | Wait for ≤40 HP | Wait for ≤25 HP |
| --- | --- | --- | --- |
| 0 | 26 / 1276 | 33 / 1207 | 29 / 1150 |
| 50 | 7 / 1527 | 5 / 1529 | 10 / 1523 |
| 100 | 3 / 1536 | 3 / 1536 | 8 / 1536 |

All wins here came against safety 50. The experiment did not feed back into
selection. The next test should record the last swing, visible healing and
distance before a boundary crossing, then train on attack readiness and
pursuit against more varied retreat thresholds. Reevaluate on fresh seeds
before considering an arena release.

## Reproduce from the repository root

Use the [local benchmark prerequisites](README.md#reproduce) and a fresh
private directory for each run. One trainer owns each directory.

```sh
out=$(mktemp -d)
bench=control/bench/pvp
python3 "$bench/tick_league.py" "$out" --jobs 6 --generations 4
python3 "$bench/tick_league.py" "$out" --jobs 6 --evaluate 2350001
python3 "$bench/tick_league.py" "$out" --jobs 6 --timing 2351001
```

To resume from the checked-in population, copy the checkpoint to another
private directory. Continuous training advances until stopped. Interrupting
a generation leaves the last completed checkpoint available on restart.

```sh
next=$(mktemp -d)
cp "$bench/tick-model.json" "$next/checkpoint.json"
python3 "$bench/tick_league.py" "$next" --jobs 6 --continuous
```

The [replays](tick_replay.py) use the checked-in policies. Full Lite, trimmed
Lite and direct agreed on 652 frames across six fights (three KOs, three
exits), with 37 special requests. Seed 2350038 verifies the blocked escape
after a lethal hit and regeneration to 1 HP. The movement exception requires
a lethal observed hit and death within three ticks. A failed login before
the first frame on 906 was rerun in a fresh directory.

```sh
replays=$(mktemp -d)
for seed in 902 903 904 905 906 2350038
do
    python3 "$bench/tick_replay.py" "$replays" "$seed" || exit 1
done
python3 -m unittest discover -s "$bench"
```
