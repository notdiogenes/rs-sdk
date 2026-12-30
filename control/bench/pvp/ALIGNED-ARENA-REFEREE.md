# PvP Arena qualification with the browser Escape objective

**Unified v14 qualifies for the Arena under the browser Escape objective.** It gained 20.12 percentage points in the paired Escape field and tied v13 in Deathmatch. The Referee checked 4,096 local starts on 512 fresh seeds across 403,496 ticks, with zero timeouts and zero targeting errors. [Decision and score intervals](aligned-arena-referee/qualification.json) · [Individual starts](aligned-arena-referee/starts.json.gz)

## What changed the decision

The [earlier Arena](UNIFIED-ARENA-REFEREE.md) ended a round at a 12-tile gap and rewarded sole KO wins plus survival. This run kept the opponent active through the [browser verification window](../../../server/engine/tools/lockstep/arena-rules.ts). The same checkpoint now earns equal credit for staying alive and for a verified disengagement. The Referee played new fights under these rules. [Protocol and scoring](aligned_arena_referee.py)

| Paired field | v14 | v13 | Change in percentage points, simultaneous 95% interval |
|---|---:|---:|---:|
| Escape score | 47.27% | 27.15% | +20.12 [+16.02, +24.32] |
| Deathmatch sole-win rate | 49.80% | 49.80% | 0.00 [0.00, 0.00] |

**v14 survived fewer Escape starts overall.** Each policy played 1,024 starts against the same two opponents. Every v14 survivor disengaged, with 476 engine-accepted logouts and eight boundary crossings. The remaining 540 starts ended in death. All 556 v13 survivors scored sole KO wins, earning half credit each. v13 recorded zero disengagements. The score gain is concentrated at level 22. [Field and level breakdowns](aligned-arena-referee/qualification.json)

| Escape field | v14 survivors / 512 | v13 survivors / 512 | v14 logouts | v14 exits | v14 score | v13 score |
|---|---:|---:|---:|---:|---:|---:|
| Level 22 | 318 | 270 | 310 | 8 | 62.11% | 26.37% |
| Level 30 | 166 | 286 | 166 | 0 | 32.42% | 27.93% |

## Direct results against v13

In 512 Escape starts, v14 made **238 verified logouts and four boundary crossings**, suffered 270 deaths and won zero knockouts. Its score was 47.27%. With v13 as the measured player against that same v13 opponent on identical openings, the score was 24.80%. The paired difference was +22.46 percentage points [18.46, 26.56]. Only the measured seat could attempt logout, so these are two sets of measured-player results. [Direct records and mirror baseline](aligned-arena-referee/qualification.json)

In 512 Deathmatch starts, each won 255 times and two ended in a mutual KO. The direct margin was 0.00 percentage points [0.00, 0.00]. Every paired Deathmatch field start matched on both 32-bit action signatures, round duration and outcome indicators. Both seats balanced within each direct seed. This explains the zero-width intervals for this sample. [Recorded signatures](aligned-arena-referee/starts.json.gz) · [Paired comparison](unified_arena_referee.py)

## Protocol fixed before play

Evaluate the [frozen unified v14 checkpoint](unified/model.json) `f56fba1375c477c11f36c981f15f0cebb4c6f06c0df1f7c462ab8c8084b446e0` against [v13 Ice Pursuit](ICE-PURSUIT-V13.md). No training, policy changes, model selection or reuse of the [previous Arena starts](UNIFIED-ARENA-REFEREE.md). [Independent Referee](aligned_arena_referee.py)

- Start at seeds 4,285,100,000 for Escape 30, 4,285,101,000 for Deathmatch 30, 4,285,102,000 for Escape 22 and 4,285,103,000 for Deathmatch 22. Use 128 consecutive seeds in each block. Schedule digest `07546f15026db6e71e7b4ef58cf3c53a28344223dfc44d3c6e5eb4e3da262925`. For each seed run v14 and v13 in both seats against both v13 and Timed v12, totaling 4,096 local starts on 512 fresh seeds. The 1,024 direct v14–v13 matches are a subset.
- Use [native Arena fixtures](unified_arena_referee.py) at safety 50. Both fighters start immediately with matched Ancient Goondelf kits and permission to cast area spells. Deathmatch retains ring resets, with one point for a sole KO win. Timed v12 and v13 share the Deathmatch controller. Keep both labels together in each paired seed.
- Apply the [browser score](tide_referee.py) to Escape. Completed survival earns 0.5 and verified disengagement earns another 0.5. A sole knockout win or rival-only exit scores 0.5. Own boundary crossing below z = 3520, including a simultaneous crossing, or an engine-accepted logout scores 1. A death, mutual KO or 3,000-tick timeout scores zero. No score for separation alone. The [engine](../../../server/engine/tools/lockstep/pvp.ts) verifies a combat lock, then requires 11 consecutive unlocked ticks at a gap of at least 12 tiles before testing logout for the measured seat. KO and boundary take priority. The Referee also checks terminal gap frames and evidence of combat.
- Estimate the v14 minus v13 paired field score change in each mode, weighting both opponents equally. Report direct v14–v13 results. Only the measured fighter can attempt a Referee logout, so the Escape comparison against v13 uses the measured v13 mirror on identical openings as the baseline. The direct Deathmatch margin is v14 sole wins minus v13 sole wins divided by all direct starts. Use 50,000 bootstrap draws within level per mode, resampling whole seeds with both seats, arms and opponents together. Apply two-sided Bonferroni percentile bounds for simultaneous 95% coverage of all four contrasts.
- Promotion requires a positive adjusted lower bound for the Escape field difference, verified v14 disengagement, Deathmatch field mean at least equal to v13 and adjusted lower bound at least −0.05, and zero timeouts or targeting errors across all starts. Escape has no KO-majority requirement.

## Verification and replay

The [reader](aligned_arena_referee.py) checks the model and opponent hashes, the original Arena and browser holdouts, and development seeds. The split audit checks a superset that includes 256 unused seeds. For each start it checks both opening positions, kit identities, terminal results and score. Each accepted logout carries the measured seat, a previously observed combat lock, exactly 11 clear ticks and engine acceptance in the [archived record](aligned-arena-referee/starts.json.gz). The isolated [engine check](../../../server/engine/tools/lockstep/pvp.ts) verifies player removal. The run uses local simulated fighters with matched equipment and gives no logout action to the learned policy.

From this directory, use the [local setup](README.md). The first three commands verify the archive and [tests](test_aligned_arena_referee.py). The final two replay the fixed schedule into a separate directory.

```sh
export OPENBLAS_NUM_THREADS=1
python3 aligned_arena_referee.py
python3 -m unittest test_aligned_arena_referee
scratch=$(mktemp -d)
python3 aligned_arena_referee.py --run "$scratch/raw" --output "$scratch/results" --jobs 2
```
