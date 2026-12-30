# Independent PvP Arena qualification · unified v14

**Historical result under the former draw rule.** The [subsequent qualification](ALIGNED-ARENA-REFEREE.md) used the browser Escape objective and promoted v14.

**Under the original rules, v13 Ice Pursuit retained the Arena Frontier.** The frozen v14 had no sole knockout wins in Arena Escape and matched v13 in Deathmatch. This qualification covers the two matched-kit Arena modes. The [browser qualification](UNIFIED-REFEREE.md) evaluated a different Escape objective. [Decision and intervals](unified-arena-referee/qualification.json)

## Local results

The Referee verified 4,096 starts on 512 fresh seeds across 343,319 ticks. There were zero timeouts and zero target errors. Each direct comparison covers 512 starts against v13. Each field score covers 1,024 starts per policy against the same two releases. Direct matches are included in the field. The intervals below use the simultaneous 95% procedure specified below. [Full results](unified-arena-referee/qualification.json) · [Paired starts](unified-arena-referee/starts.json.gz)

| Direct v14 vs v13 | v14 wins | v13 wins | Mutual KOs | Draws | v14 sole-win margin, percentage points |
|---|---:|---:|---:|---:|---:|
| Escape | 0 | 15 | 0 | 497 | −2.93 [−4.88, −1.37] |
| Deathmatch | 251 | 251 | 10 | 0 | 0.00 [0.00, 0.00] |

| Paired field | v14 score | v13 score | Difference, score units |
|---|---:|---:|---:|
| Escape | 0.77656 | 1.01230 | −0.23574 [−0.28359, −0.18799] |
| Deathmatch | 0.49023 | 0.49023 | 0.00000 [0.00000, 0.00000] |

In Escape, v14 survived 994 field starts and all 994 ended in lost-contact draws. It crossed the boundary zero times. Its opponents registered attacks in every start, while v14 recorded zero attack rolls in 658. Ice Pursuit survived 577 starts including 575 sole KO wins and two draws. Wins receive an additional point, so the greater survival count did not offset the lost wins. [Fight records](unified-arena-referee/starts.json.gz) · [Arena scoring](ZERO-ESCAPE.md)

| Mode and level | Direct v14 wins / losses / mutual KOs / draws | v14 field score | v13 field score | Matching paired signatures |
|---|---:|---:|---:|---:|
| Escape 30 | 0 / 3 / 0 / 253 | 0.79063 | 1.02305 | 0 / 512 |
| Escape 22 | 0 / 12 / 0 / 244 | 0.76250 | 1.00156 | 0 / 512 |
| Deathmatch 30 | 126 / 126 / 4 / 0 | 0.49219 | 0.49219 | 512 / 512 |
| Deathmatch 22 | 125 / 125 / 6 / 0 | 0.48828 | 0.48828 | 512 / 512 |

The paired signature diagnostic compares both fighters’ 32-bit action digests, elapsed ticks, terminal result and KO indicators on identical fixtures. Every observed Deathmatch pair matched. In each direct Deathmatch seed the two seats also balanced exactly. Resampling those whole seeds gives a zero-width interval in this sample. The digest check does not establish controller equivalence on other kits or seeds. [Per-level counts](unified-arena-referee/qualification.json) · [Action logging](../../../server/engine/tools/lockstep/mixed-fixture.ts) · [Paired analysis](unified_arena_referee.py)

## Protocol fixed before play

The sole candidate is the [unmodified browser checkpoint](unified/model.json), SHA-256 `f56fba1375c477c11f36c981f15f0cebb4c6f06c0df1f7c462ab8c8084b446e0`. Compare it with [v13 Ice Pursuit](ICE-PURSUIT-V13.md) in local Arena rules, without training, model selection or a browser logout test. [Referee](unified_arena_referee.py)

- Use 128 consecutive seeds starting at 4,270,100,000 for Escape 30, 4,270,101,000 for Deathmatch 30, 4,270,102,000 for Escape 22 and 4,270,103,000 for Deathmatch 22. Each seed tests v14 and v13 in both seats against both v13 and Timed v12. That gives 512 seeds and 4,096 starts, including 1,024 direct v14–v13 matches. Timed v12 and v13 share a Deathmatch controller. Keep both labels in the paired field and resample them together.
- Start both fighters immediately on Ancient Goondelf kits with identical supplies, safety 50 and area spells available. Apply [Arena rules](../../../server/engine/tools/lockstep/manual.ts). Deathmatch resets positions outside the ring and ends only on KO. Escape ends on KO, loss of contact at 12 tiles (draw) or crossing below z = 3520, in that order. Score Escape as sole KO win + 0.8 × survival, following the [v13 release comparison](ZERO-ESCAPE.md). A draw or exit is survival, never a win. Deathmatch scores only a sole KO win. A 3,000-tick timeout scores zero in either mode.
- For each mode compute the equal-weight paired field score change (v14 minus v13 against the same opponents) and the direct v14–v13 sole-win margin (v14 wins minus v13 wins divided by all direct starts). Retain both seats, arms and opponents for every seed in 50,000 bootstrap resamples within level per mode. Use Bonferroni-adjusted two-sided percentile intervals for simultaneous 95% coverage across all four contrasts.
- Require zero timeouts and target errors across all starts. Both field means must at least match v13, with both adjusted lower bounds at least −0.05 score units. To replace v13, at least one mode must also have a positive adjusted field lower bound and outright wins in more than half of all starts against each rival in that mode. Report direct intervals and per-level breakdowns regardless of the decision. Equal scores alone do not qualify as an improvement.

The [schedule audit](unified_arena_referee.py) verifies a superset of the four played blocks against previous studies, development and browser qualification. The extra 256 seeds in the split check are unused. The [local engine](../../../server/engine/tools/lockstep/pvp.ts) runs both actors in lockstep, with the [release policies](arena.py) and no human player. The [reader](full_referee.py) checks frame counts, HP and side identity. The Referee checks the opening equipment, resources and positions and independently reconstructs the finish from KO flags, terminal coordinates and elapsed ticks.

## Reproduction

From this directory, follow the [local setup](README.md). Verify the archive and [tests](test_unified_arena_referee.py) with the first three commands. The final two commands replay this fixed schedule in a fresh directory.

```sh
export OPENBLAS_NUM_THREADS=1
python3 unified_arena_referee.py
python3 -m unittest test_unified_arena_referee
scratch=$(mktemp -d)
python3 unified_arena_referee.py --run "$scratch/raw" --output "$scratch/results" --jobs 2
```
