# Tribrid v11 · Frozen Range

Frozen Range won **1,041 of 2,048** starts against [v10 Interceptor](INTERCEPTOR-V10.md). The 50.83% win rate cleared the [announced majority rule](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8207687112). Its 95% interval spans 48.78% to 52.93%, so the test does not establish a reliable overall advantage. The [historical qualification](REVERSAL.md#historical-qualification) passed in every setting. [Decision](frozen-range-v11/qualification.json) · [Scores](frozen-range-v11/scores.csv) · [All starts](frozen-range-v11/starts.csv.gz)

## Play in Fleet Desk

Under [PvP Arena](ARENA.md), choose **Tribrid v11 · Frozen Range**. Both sides use Goondelf's gear with an Ancient staff in place of the Saradomin staff. Each has two sharks, Ancient Magicks and identical Ice Barrage rune supplies. The [current gear replay](TIMED-V12.md) is separate from the historical release scores below. Frozen Range can move outside melee range during a freeze. Try changing your protection prayer while frozen. The learned rule also considers staff or ice cues and the estimated HP and food difference. [Positioning policy](FROZEN-RANGE.md) · [Game setup](../../../server/engine/tools/lockstep/manual.ts)

## Frozen Range against Interceptor

Each row uses 256 fresh seeds with both starting positions, safety 50 and simultaneous starts. Each side used its own spellbook (the historical model benchmarks retain this asymmetry; the manual Arena now gives both seats Ancient Magicks). Outright wins use all starts as the denominator. Draws here are separations. Interceptor won 994 fights outright. [Starts](frozen-range-v11/starts.csv.gz) · [Seed intervals](ice_duel_referee.py#L132-L142)

| Rules | v11 wins | v10 wins | Double KOs | Draws | v11 win rate | DPS given / taken | Sharks used by v11 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Escape 22 | 272 | 234 | 3 | 3 | 53.13% | 2.93 / 2.75 | 1.67 |
| Escape 30 | 267 | 241 | 1 | 3 | 52.15% | 2.85 / 2.71 | 1.69 |
| Deathmatch 22 | 248 | 261 | 3 | 0 | 48.44% | 3.05 / 2.99 | 1.70 |
| Deathmatch 30 | 254 | 258 | 0 | 0 | 49.61% | 3.07 / 3.08 | 1.75 |


The spacing rule issued movement orders in all 1,024 Escape fights and 735 of 1,024 Deathmatches. While Interceptor was frozen and more than one tile away, Frozen Range dealt 26.29 damage and took 8.01 on average per Escape start. In Deathmatch the corresponding averages were 14.51 and 9.67. These are observations from the fights. Isolating the value of movement would require a separate control. [Measurements](range_referee.py#L18-L53) · [Scores](frozen-range-v11/scores.csv)

## Historical qualification

Across all panels the Referee verified 9,856 starts on 1,696 seeds and 855,212 ticks with zero timeouts. The nine-opponent field used 576 starts per arm per setting. The field requirements were DPS above 3.5568 and score at least v9's score minus 0.02. The other requirements were an outright majority against v9, fewer southbound crossings than v9 in Escape, and no timeouts. [Rules](fixed_referee.py#L146-L159) · [Schedule](frozen_range_v11.py) · [Decision](frozen-range-v11/qualification.json)

| Setting | Field DPS | Score floor | Field score | Direct wins vs v9 | Runner crossings v9 → v11 |
|---|---:|---:|---:|---:|---:|
| Escape 22 | 4.550 | 1.72514 | 1.76007 | 239/256 | 221 → 11 |
| Escape 30 | 4.404 | 1.73972 | 1.75833 | 230/256 | 135 → 1 |
| Deathmatch 22 | 4.927 | 0.97306 | 0.99479 | 229/256 | — |
| Deathmatch 30 | 5.190 | 0.95396 | 0.98264 | 229/256 | — |

Across 576 southbound starts Frozen Range recorded 557 KOs, 12 escapes and seven separation draws. The v9 control recorded 220 KOs and 356 escapes. [Per-fight outcomes](frozen-range-v11/starts.csv.gz)

## Packaged Arena checks

Local Chromium switched among v11, Interceptor and Pursuit in a single world over seven rounds. Separate level 22 Deathmatch tests completed a v11 KO with Barrage and melee and a v10 KO with Saradomin Strike and melee. The importer accepted each synthetic fight. These checks are outside the qualification sample. [Browser results](frozen-range-v11/browser.json) · [Test](fleet_smoke.py)

The Arena resets the spellbook before login and assigns a new player ID on each rematch so that damage resolves against the new character. The Referee reads the resolved spell database row for ordinary spells, including Entangle. A replay of the first 16 seeds per v10 setting matched the saved 219 fields for all 128 starts. [Rematches](../../../server/engine/tools/lockstep/manual.ts) · [Combat audit](../../../server/engine/tools/lockstep/combat-audit.ts) · [Starts](frozen-range-v11/starts.csv.gz)

## Reproduce locally

Run from `control/bench/pvp` with the [local engine and client](ARENA.md#local-launcher) built. The first command verifies the archived scores. For new simulations set `WORK` to a fresh scratch directory. The browser commands use the packaged runtime. [Referee](frozen_range_v11.py) · [Browser](fleet_smoke.py)

```sh
python3 frozen_range_v11.py
python3 frozen_range_v11.py --run "$WORK/v11" --jobs 4
python3 -m unittest test_frozen_range_v11 test_interceptor_v10 test_arena_ratings test_league_pool test_frozen_range
python3 fleet_smoke.py --frozen-only
python3 fleet_smoke.py --frozen-only --capture
python3 fleet_smoke.py --capture
```
