# Offensive efficiency against Reversal · #235

**The updated Wilderness session won 115 of 1,792 fights, up from six.** The darts hybrid earned 87 wins and the whip-and-Blitz kit earned 28. The other five kits recorded no wins. The Referee ran 7,168 held-out fights across four controllers at safety 50 on fresh seeds at levels 22 and 30. Reversal opened in Goondelf's gear. [Metrics](efficiency/metrics.csv) · [All held-out starts](efficiency/test.csv.gz) · [Schedule](efficiency_referee.py)

The previous and updated sessions both recorded 48 separation draws in Escape. The entire survival increase came from 55 additional wins. Mean prayer use increased by 6.91 points in Escape and 2.42 points in Deathmatch. In Deathmatch, offense alone increased wins from 6 to 42. Prayer alone gave 10 wins. Together they gave 60. [Scorecards](efficiency/metrics.csv) · [Paired results](efficiency/paired.csv)

The separate Goondelf regression check matched all 128 paired fight records. Both versions won 30/64 Escape fights and 37/64 Deathmatches. The local two-player audit found no recorded defender skulls, opening rolls, wrong-target attacks or offensive commands before contact. These results cover the local model and engine. The [Fleet Desk integration and separate mixed-loadout comparison](WILDERNESS.md) followed. [Goondelf check](efficiency/goondelf.csv.gz) · [Audit](efficiency_referee.py) · [Fleet Desk](../../fleet-pvp-assistant.ts)

## Results by mode and starting level

Each line covers the same seven kits and both seats. The arrow goes from previous Full Combat to the updated session. DPS uses the total damage and duration in each group. [Scorecards](efficiency/metrics.csv) · [Starts](efficiency/test.csv.gz)

| Mode | Level | Starts each | Wins | Survival | DPS given | DPS taken | Damage given | Damage taken |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Escape | 22 | 448 | 0 → 26 | 4.9% → 10.7% | 1.10 → 1.62 | 6.67 → 5.16 | 21.06 → 39.58 | 127.53 → 125.86 |
| Escape | 30 | 448 | 0 → 29 | 5.8% → 12.3% | 1.09 → 1.64 | 6.47 → 5.04 | 21.92 → 41.48 | 129.50 → 127.79 |
| Escape | all | 896 | 0 → 55 | 5.4% → 11.5% | 1.10 → 1.63 | 6.57 → 5.10 | 21.49 → 40.53 | 128.52 → 126.82 |
| Deathmatch | 22 | 448 | 1 → 31 | 0.2% → 6.9% | 1.20 → 1.59 | 5.44 → 4.85 | 28.81 → 42.13 | 130.41 → 128.53 |
| Deathmatch | 30 | 448 | 5 → 29 | 1.1% → 6.5% | 1.30 → 1.62 | 5.39 → 5.08 | 31.44 → 41.12 | 130.35 → 128.76 |
| Deathmatch | all | 896 | 6 → 60 | 0.7% → 6.7% | 1.25 → 1.60 | 5.42 → 4.96 | 30.12 → 41.62 | 130.38 → 128.64 |

The following changes compare the two policies across both levels. Parentheses show paired 95% intervals. [All comparisons](efficiency/paired.csv)

| Mode | Win rate, points | DPS given | DPS taken | Damage per fight |
| --- | ---: | ---: | ---: | ---: |
| Escape | +6.14 (+4.80 to +7.48) | +0.53 (+0.48 to +0.59) | −1.47 (−1.64 to −1.31) | +19.04 (+17.38 to +20.66) |
| Deathmatch | +6.03 (+4.69 to +7.48) | +0.35 (+0.31 to +0.40) | −0.46 (−0.58 to −0.34) | +11.50 (+9.80 to +13.22) |

## Which changes helped

Each line covers 896 starts. Offense includes positioning and equipment changes. Guard changes the prayer decision alone. The counts are separate paired replays. [Metrics and actions](efficiency/metrics.csv) · [Controller settings](efficiency_referee.py)

| Mode | Controller | Wins | DPS given / taken | Rolls per second | Accuracy | Uptime | Protected | Food used | Prayer spent | HP plus food left |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Escape | Previous | 0 | 1.10 / 6.57 | 0.50 | 33.6% | 74.5% | 5.3% | 1.56 | 18.32 | 1.93 |
| Escape | Offense | 9 | 1.47 / 6.06 | 0.59 | 36.6% | 77.6% | 15.1% | 1.56 | 20.49 | 2.27 |
| Escape | Guard | 11 | 1.30 / 5.30 | 0.53 | 35.5% | 79.5% | 30.5% | 1.56 | 24.27 | 2.24 |
| Escape | Combined | 55 | 1.63 / 5.10 | 0.63 | 38.0% | 81.1% | 35.7% | 1.56 | 25.23 | 3.78 |
| Deathmatch | Previous | 6 | 1.25 / 5.42 | 0.57 | 33.6% | 86.2% | 23.0% | 1.57 | 23.71 | 0.15 |
| Deathmatch | Offense | 42 | 1.57 / 5.15 | 0.66 | 36.1% | 87.7% | 27.7% | 1.57 | 25.18 | 1.41 |
| Deathmatch | Guard | 10 | 1.28 / 5.22 | 0.57 | 34.1% | 86.7% | 27.9% | 1.57 | 24.89 | 0.28 |
| Deathmatch | Combined | 60 | 1.60 / 4.96 | 0.67 | 36.5% | 88.2% | 31.7% | 1.57 | 26.14 | 1.97 |

## Results by equipment

Each kit has 128 starts per mode per controller. The table gives previous and updated KO wins, DPS and damage per fight. The last column is the updated defender’s mean remaining HP plus healing minus the opponent’s. [Per-kit scorecards](efficiency/metrics.csv) · [Exact gear and rune supplies](full_referee.py)

| Mode | Kit | Wins | DPS given | DPS taken | Damage given | HP plus food difference |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Escape | Darts hybrid | 0 → 46 | 1.85 → 3.03 | 5.55 → 3.52 | 46.28 → 109.73 | -18.05 |
| Escape | Whip and Blitz | 0 → 9 | 1.72 → 2.27 | 6.28 → 3.80 | 38.06 → 82.81 | -55.55 |
| Escape | Shortbow | 0 → 0 | 0.72 → 1.07 | 7.20 → 5.44 | 13.88 → 27.40 | -111.65 |
| Escape | Scimitar and dagger | 0 → 0 | 1.91 → 1.96 | 6.69 → 5.33 | 39.68 → 51.25 | -87.84 |
| Escape | Wind Bolt | 0 → 0 | 0.39 → 0.39 | 7.15 → 7.15 | 7.57 → 7.57 | -131.43 |
| Escape | Depleted | 0 → 0 | 0.08 → 0.08 | 6.65 → 6.65 | 1.35 → 1.35 | -129.39 |
| Escape | Unarmed | 0 → 0 | 0.26 → 0.26 | 6.87 → 6.87 | 3.60 → 3.60 | -130.18 |
| Deathmatch | Darts hybrid | 4 → 41 | 2.13 → 3.01 | 4.17 → 3.55 | 70.90 → 109.87 | -20.01 |
| Deathmatch | Whip and Blitz | 2 → 19 | 1.82 → 2.33 | 4.78 → 3.68 | 52.97 → 85.68 | -49.80 |
| Deathmatch | Shortbow | 0 → 0 | 0.81 → 1.08 | 5.77 → 5.32 | 19.49 → 28.32 | -110.76 |
| Deathmatch | Scimitar and dagger | 0 → 0 | 1.83 → 1.83 | 5.64 → 5.64 | 45.14 → 45.14 | -93.90 |
| Deathmatch | Wind Bolt | 0 → 0 | 0.44 → 0.44 | 5.75 → 5.75 | 10.72 → 10.72 | -128.34 |
| Deathmatch | Depleted | 0 → 0 | 0.39 → 0.39 | 6.23 → 6.23 | 7.41 → 7.41 | -131.59 |
| Deathmatch | Unarmed | 0 → 0 | 0.30 → 0.30 | 7.00 → 7.00 | 4.23 → 4.23 | -134.77 |

## What changed

The new policy chooses settings from the opening equipment and mode. It rechecks legal weapons, ammunition, spells, food and restrictions each tick. A Goondelf match still uses the original Arena policy. The fallback for a depleted or unarmed Escape opening runs before these settings apply. The new defaults are scoped to Wilderness sessions. [Controller](../../../server/engine/tools/lockstep/full-combat.ts) · [Session](../../../server/engine/tools/lockstep/combat-session.ts) · [Selected settings](efficiency/policy.json)

| Opening kit | Escape | Deathmatch |
|---|---|---|
| Bow or darts hybrid | Rapid, spacing on cooldown, melee guard | Same |
| Whip and Ice Blitz | Step away on cooldown, restore magic defence between casts, prefer melee at contact between freezes, take a ready hit before eating above 34 HP, melee guard | Same |
| Scimitar and dagger | Step away on cooldown and use the melee guard | Previous policy |
| Wind Bolt, depleted or unarmed | Previous policy | Previous policy |

Rapid uses the observed weapon's style button before the attack. Selecting a style clears the pending action. The model skips that button when Rapid is active, the current style is unavailable, the weapon is changing or the shot is illegal. Only bow and thrown weapons appeared in these fights. The new steps require a walkable destination and line of sight, stay within six tiles of contact and avoid moving north of that starting tile. A staff displayed after an adjacent melee read can retain melee protection for three ticks. Visible magic and ranged attack cues override the guard. [Style buttons](../../../server/content/scripts/skill_combat/scripts/player/player_attackstyles.rs2) · [Ranged timing](../../../server/content/scripts/skill_combat/scripts/pvp/pvp_ranged.rs2) · [Action translation](../../../server/engine/tools/lockstep/combat-efficiency.ts) · [Tests](../../../server/engine/test/full-combat.test.ts)

## Training and comparison

The Referee ran a 112-fight pilot, 2,480 individual tests, 2,688 combination tests and 1,120 validation fights. During development, repeated movement left the verified arena. The pilot, individual tests and combinations were rerun with the six-tile limit. The score uses outgoing DPS plus the difference in remaining HP and food value divided by 60, plus the existing fight utility divided by eight. A candidate had to improve that score by more than 0.015. Validation rejected lower outgoing DPS, less damage dealt, more deaths or fewer wins for its equipment family and mode. The Reversal network weights stayed fixed. [Runner and selection](efficiency_referee.py) · [Individual tests](efficiency/fit.csv.gz) · [Combinations](efficiency/combine.csv.gz) · [Validation](efficiency/validation.csv.gz) · [Reversal](../../../server/engine/tools/lockstep/reversal-model.ts)

Each held-out seed appears with both seats and seven loadouts. The attacker always uses Reversal in Goondelf's gear. Native retaliation is on for the defender. The two middle comparisons isolate the equipment, timing and movement changes together (`offense`) and the additional prayer rule (`guard`). The published `updated` arm uses the exported defaults. `changed` in the scorecards restricts results to the equipment families selected before the held-out run. [Schedule](efficiency_referee.py) · [Equipment](full_referee.py) · [Fight ledger](efficiency/test.csv.gz)

DPS is total landed damage divided by combat seconds at 0.4 seconds per tick. Uptime counts ticks within the first five ticks of an attack roll. Remaining stock is current HP plus 20 per uneaten shark. Ordinary separation draws count toward Escape survival. No logout probe ran in these fights. Paired 95% intervals use 5,000 draws of whole seeds within each starting level, keeping both seats, all kits and all compared controllers together. [Metrics](full_report.py) · [Definitions](full_referee.py) · [Intervals](efficiency/paired.csv)

## Reproduce

From `control/bench/pvp`, the first command verifies the saved schedules, policy and results. The second command reruns the published seeds with a built local engine and a new scratch directory. [Referee](efficiency_referee.py)

```sh
python3 efficiency_referee.py
python3 efficiency_referee.py --replay ./efficiency-replay --jobs 3 --write
```
