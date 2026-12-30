# Deathmatch offense against Interceptor and Frozen Range

**Early delivered the best offensive efficiency.** It increased damage per attack and DPS in all four Deathmatch matchups. Across both levels and opponents, damage per attack rose from 5.79 to 6.52 and DPS from 2.957 to 3.208. Attacks per minute fell from 30.62 to 29.51. Its win rate reached 56.71%, up from 49.87%. [Scores](dm-pressure/confirm/scores.csv) · [Differences](dm-pressure/confirm/differences.csv)

**Timed is the stronger candidate for Arena qualification.** It won 477 of 768 against Interceptor and 512 of 768 against Frozen Range, for 64.39% overall. Against Interceptor, outgoing DPS slipped from 3.165 to 3.123 while incoming DPS fell from 3.055 to 2.724. Against Frozen Range it raised DPS from 2.775 to 3.095 and lowered incoming DPS from 2.775 to 2.613. Timed won 118 more fights than Early on the same starts. The paired win advantage was 7.68 percentage points overall, with a 95% interval of 4.43 to 11.00. The interval against Interceptor alone spans zero. [Scores](dm-pressure/confirm/scores.csv) · [Intervals](dm-pressure/confirm/paired.csv)

## Confirmatory fights

The Referee ran 9,216 local fights with Goondelf equipment, two sharks and safety 50. Each combination of mode and level used 192 fresh seeds, both starting sides, two opponents and three policies. Each row below covers 384 starts. [All scores](dm-pressure/confirm/scores.csv) · [All differences](dm-pressure/confirm/differences.csv) · [Fight records](dm-pressure/confirm/starts.csv.gz)

| Deathmatch | Rival | Policy | Wins | DPS out | DPS in | Damage/attack | Attacks/min | HP advantage incl. food |
|---|---|---|---:|---:|---:|---:|---:|---:|
| 22 | Interceptor | v11 | 190 | 3.147 | 3.068 | 6.28 | 30.07 | 3.00 |
| 22 | Interceptor | Early | 237 | 3.442 | 2.981 | 7.07 | 29.22 | 16.73 |
| 22 | Interceptor | Timed | 238 | 3.150 | 2.743 | 6.38 | 29.65 | 16.39 |
| 22 | Frozen Range | v11 | 190 | 2.785 | 2.785 | 5.36 | 31.19 | 0.00 |
| 22 | Frozen Range | Early | 207 | 3.092 | 2.988 | 6.19 | 29.95 | 4.04 |
| 22 | Frozen Range | Timed | 252 | 3.135 | 2.621 | 6.11 | 30.80 | 21.12 |
| 30 | Interceptor | v11 | 196 | 3.184 | 3.042 | 6.35 | 30.07 | 5.41 |
| 30 | Interceptor | Early | 218 | 3.311 | 3.044 | 6.83 | 29.10 | 10.01 |
| 30 | Interceptor | Timed | 239 | 3.095 | 2.706 | 6.27 | 29.63 | 16.05 |
| 30 | Frozen Range | v11 | 190 | 2.764 | 2.764 | 5.34 | 31.03 | 0.00 |
| 30 | Frozen Range | Early | 209 | 3.010 | 2.949 | 6.07 | 29.74 | 2.44 |
| 30 | Frozen Range | Timed | 260 | 3.056 | 2.606 | 5.93 | 30.91 | 19.15 |

### Both Deathmatch levels combined

| Policy | Wins | Damage/attack | Protected attacks | Incoming spells protected | Cooldown coverage | Sharks eaten | End HP | Prayer spent |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| v11 | 766/1,536 | 5.79 | 46.5% | 25.5% | 93.7% | 1.74 | 16.04 | 50.95 |
| Early | 871/1,536 | 6.52 | 9.4% | 15.9% | 93.5% | 1.68 | 19.22 | 47.69 |
| Timed | 989/1,536 | 6.16 | 15.9% | 70.2% | 94.2% | 1.63 | 22.13 | 50.25 |

Protected attacks are our attacks into matching enemy protection. Incoming spells protected use our own prayer. The following paired changes are in percentage points, with 95% intervals. [Rates](dm-pressure/confirm/scores.csv) · [Intervals](dm-pressure/confirm/paired.csv)

| Win rate change | Interceptor | Frozen Range | Both |
|---|---:|---:|---:|
| Early minus v11 | +8.98 [+4.17, +13.67] | +4.69 [+1.04, +8.33] | +6.84 [+3.84, +9.64] |
| Timed minus v11 | +11.85 [+7.16, +16.54] | +17.19 [+13.80, +20.44] | +14.52 [+11.52, +17.51] |
| Early minus Timed | -2.86 [-7.42, +1.56] | -12.50 [-17.19, -7.68] | -7.68 [-11.00, -4.43] |

### Escape regression

Both finalists matched all recorded v11 metrics in every paired Escape fight. [Checks](dm_pressure.py) · [Differences](dm-pressure/confirm/differences.csv)

| Level | Rival | Wins | Deaths | Own exits | Rival exits | DPS out | DPS in | Damage/attack |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 22 | Interceptor | 204 | 180 | 0 | 0 | 2.840 | 2.740 | 5.295 |
| 22 | Frozen Range | 190 | 194 | 0 | 0 | 2.860 | 2.860 | 5.349 |
| 30 | Interceptor | 196 | 186 | 0 | 0 | 2.773 | 2.710 | 5.181 |
| 30 | Frozen Range | 190 | 192 | 0 | 0 | 2.836 | 2.836 | 5.251 |

## How the policies fight

Both finalists use Frozen Range's network, gear and supplies. In Deathmatch they close the gap while mobile, walk under during eligible holds and step out for the next attack. Both replace v11's freeze spacing rule. Early casts Ice Barrage after one visible tick of melee protection. Timed normally waits for four. The existing counterplay rule can override either threshold. The two use identical v11 behavior in Escape. [Policies](dm-pressure/confirm/policies.json) · [Attack and movement](../../../server/engine/tools/lockstep/ice.ts) · [Counterplay](../../../server/engine/tools/lockstep/saradomin.ts)

Timed anticipates a spell when the opponent has shown a staff for exactly three consecutive observations at contact and our own Protect from Melee has been visible for at least five. This is an extra signal to use Protect from Magic, subject to the existing prayer cooldown. It uses the observed weapon, distance and active prayer. No opponent ID or future roll enters the decision. The two finalists differ in both prayer timing and casting delay, so comparing them does not isolate the effect of prayer alone. [Cue](../../../server/engine/tools/lockstep/ice.ts) · [Prayer selection](../../../server/engine/tools/lockstep/saradomin.ts) · [Tests](../../../server/engine/test/ancient-blue.test.ts)

## First trial and follow-up

The first trial played 8,192 fights. Its walk-under policy won 1,074 of 2,048 Deathmatches against both rivals combined. The v11 control won 1,023. DPS rose from 2.976 to 3.061 overall but fell from 3.154 to 3.044 against Interceptor. That result prompted a separate follow-up. The two trials use different seeds and are reported separately. [Scores](dm-pressure/scores.csv) · [Every difference](dm-pressure/differences.csv) · [Paired intervals](dm-pressure/paired.csv) · [First trial starts](dm-pressure/starts.csv.gz)

This was a search over combat rules with fixed network weights. The first three screens contributed one, two and three distinct finalists to validation. Within each screen, fewer timeouts ranked first, then win fraction + 0.1 × DPS + 0.005 × mean remaining HP advantage including food + 0.05 × damage per attack. Validation required zero timeouts, at least as many wins as v11, higher DPS and higher damage per attack against each rival. The follow-up screen used the same filters and retained the top combined reward and top DPS policies before the fresh test. [Initial selection](dm-pressure/selection.csv) · [Follow-up selection](dm-pressure/confirm/selection.csv) · [Design](dm_pressure.py) · [Pre-test issue update](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8208438689)

### Reading the measurements

Damage includes hits delivered by fight end. DPS divides aggregate damage by elapsed seconds at 0.4 seconds per tick. Damage per attack includes misses. Cooldown coverage counts the union of four ticks per whip roll and five per spell, clipped at fight end. It is a proxy for attack uptime. Remaining HP includes 20 HP for each unused shark. Net stock is our remaining HP including food minus the opponent's. [Damage](encounter_report.py) · [Resources and rates](dm_pressure.py)

The 95% intervals resample whole seeds 5,000 times within each level, keeping both sides, both policies in a comparison and all included opponents together. They are pointwise intervals. A v11 mirror can record fewer than 50% wins because mutual deaths count as deaths on both sides. The results cover Goondelf gear against these two Arena fighters. The experiment leaves Fleet Desk's roster and Assistant defaults unchanged. [Paired results](dm-pressure/confirm/paired.csv) · [Schedule and checks](test_dm_pressure.py) · [Outcomes](encounter_report.py)

## Reproduce locally

From `control/bench/pvp` with the [local engine](ARENA.md#local-launcher) built, the first command checks the saved policies and scorecards. The second plays every stage in a fresh scratch directory. The third runs the focused Python tests. [Driver](dm_pressure.py) · [Checks](test_dm_pressure.py)

```sh
python3 dm_pressure.py
python3 dm_pressure.py --run "$WORK/dm-pressure" --jobs 4
python3 -m unittest test_dm_pressure test_frozen_range_v11 test_interceptor_v10 test_frozen_range
```
