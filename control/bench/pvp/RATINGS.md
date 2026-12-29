# Fleet Desk PvP power ratings

[Play in Fleet Desk](ARENA.md) · [Selector values](arena-ratings.json) · [Scores and matchups](arena-tournament.json) · [Tournament code](arena_ratings.py) · [Issue 235](https://github.com/notdiogenes/rs-sdk/issues/235)

**Depth leads Escape and Reaper leads Deathmatch at safety 50.** Rush and Frontier had the same win, draw and loss counts in both safety-50 pools. Rush uses Frontier outside level 30 Escape. [Results](arena-tournament.json) · [Releases and settings](ARENA.md)

Elo compares each of the nine opponents against the other eight using the [Arena kits](arena.py). The default remains Tribrid v1 · Classic at safety 50. The [previous six-way ladder](https://github.com/notdiogenes/rs-sdk/blob/8ce1f8ee0e2facac9a90a78cf9800535c7817a57/control/bench/pvp/RATINGS.md) used a different opponent mix. Use the [permanent safety-50 benchmark](BENCHMARK.md) for historical comparisons.

## Tournament results

Each row covers 2,048 fights per mode. W / D / L means wins, draws and losses, counting escapes as draws. Parentheses give 95% bootstrap intervals. Each pool averages 1500 before rounding. [Score totals](arena-tournament.json) · [Rating calculation](arena_ratings.py)

### Safety 50

| Opponent | Escape Elo | W / D / L | Deathmatch Elo | W / D / L |
| --- | ---: | ---: | ---: | ---: |
| Tribrid v7 · Reaper | 1542 (1536–1548) | 397 / 1,509 / 142 | 1819 (1795–1844) | 1,694 / 4 / 350 |
| Tribrid v6 · Depth | 1570 (1564–1577) | 478 / 1,526 / 44 | 1729 (1709–1750) | 1,520 / 7 / 521 |
| Tribrid v5 · Rush | 1565 (1559–1570) | 442 / 1,562 / 44 | 1727 (1712–1743) | 1,516 / 8 / 524 |
| Tribrid v4 · Frontier | 1565 (1559–1570) | 442 / 1,562 / 44 | 1727 (1712–1743) | 1,516 / 8 / 524 |
| Tribrid v3 · Whip Feint | 1492 (1486–1498) | 107 / 1,775 / 166 | 1398 (1380–1417) | 792 / 9 / 1,247 |
| Tribrid v2 · Tactical | 1531 (1524–1537) | 359 / 1,515 / 174 | 1366 (1352–1380) | 721 / 7 / 1,320 |
| Tribrid v1 · Classic | 1516 (1511–1521) | 203 / 1,735 / 110 | 1367 (1350–1384) | 723 / 8 / 1,317 |
| Melee v2 · Tick | 1372 (1357–1387) | 40 / 1,184 / 824 | 1167 (1146–1187) | 322 / 7 / 1,719 |
| Melee v1 · Classic | 1348 (1335–1360) | 13 / 1,102 / 933 | 1200 (1185–1213) | 383 / 0 / 1,665 |

### Safety 0

| Opponent | Escape Elo | W / D / L | Deathmatch Elo | W / D / L |
| --- | ---: | ---: | ---: | ---: |
| Tribrid v7 · Reaper | 1517 (1505–1530) | 1,010 / 123 / 915 | 1796 (1773–1820) | 1,656 / 13 / 379 |
| Tribrid v6 · Depth | 1753 (1733–1774) | 1,569 / 88 / 391 | 1730 (1708–1752) | 1,530 / 5 / 513 |
| Tribrid v5 · Rush | 1759 (1743–1776) | 1,583 / 82 / 383 | 1726 (1710–1743) | 1,518 / 12 / 518 |
| Tribrid v4 · Frontier | 1759 (1743–1776) | 1,583 / 82 / 383 | 1726 (1710–1743) | 1,518 / 12 / 518 |
| Tribrid v3 · Whip Feint | 1446 (1428–1465) | 858 / 72 / 1,118 | 1397 (1376–1417) | 779 / 22 / 1,247 |
| Tribrid v2 · Tactical | 1438 (1423–1452) | 825 / 97 / 1,126 | 1383 (1367–1397) | 756 / 3 / 1,289 |
| Tribrid v1 · Classic | 1396 (1380–1412) | 741 / 58 / 1,249 | 1354 (1334–1373) | 691 / 4 / 1,353 |
| Melee v2 · Tick | 1213 (1193–1232) | 329 / 77 / 1,642 | 1188 (1163–1212) | 347 / 14 / 1,687 |
| Melee v1 · Classic | 1219 (1206–1231) | 371 / 15 / 1,662 | 1201 (1188–1214) | 375 / 7 / 1,666 |

### Safety 100

| Opponent | Escape Elo | W / D / L | Deathmatch Elo | W / D / L |
| --- | ---: | ---: | ---: | ---: |
| Tribrid v7 · Reaper | 1530 (1526–1535) | 217 / 1,810 / 21 | 1790 (1767–1815) | 1,659 / 6 / 383 |
| Tribrid v6 · Depth | 1537 (1533–1541) | 242 / 1,802 / 4 | 1704 (1682–1728) | 1,487 / 3 / 558 |
| Tribrid v5 · Rush | 1534 (1530–1539) | 230 / 1,810 / 8 | 1721 (1703–1740) | 1,522 / 4 / 522 |
| Tribrid v4 · Frontier | 1534 (1530–1539) | 230 / 1,810 / 8 | 1721 (1703–1740) | 1,522 / 4 / 522 |
| Tribrid v3 · Whip Feint | 1503 (1501–1506) | 47 / 1,974 / 27 | 1429 (1408–1450) | 853 / 8 / 1,187 |
| Tribrid v2 · Tactical | 1529 (1525–1534) | 220 / 1,797 / 31 | 1372 (1358–1387) | 724 / 4 / 1,320 |
| Tribrid v1 · Classic | 1503 (1500–1505) | 48 / 1,969 / 31 | 1352 (1334–1369) | 677 / 9 / 1,362 |
| Melee v2 · Tick | 1426 (1415–1436) | 1 / 1,565 / 482 | 1218 (1186–1247) | 399 / 1 / 1,648 |
| Melee v1 · Classic | 1403 (1390–1414) | 0 / 1,425 / 623 | 1193 (1173–1211) | 351 / 5 / 1,692 |

## Safety 50 against Frontier

Each pairing has 256 starts per mode. [Matchups by Wilderness level](arena-tournament.json)

| Challenger | Escape W / D / L | Deathmatch W / D / L |
| --- | ---: | ---: |
| Tribrid v5 · Rush | 13 / 230 / 13 | 127 / 2 / 127 |
| Tribrid v6 · Depth | 12 / 232 / 12 | 125 / 1 / 130 |
| Tribrid v7 · Reaper | 5 / 217 / 34 | 171 / 1 / 84 |

## Design

- [Nine-fighter release](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8172726488). The local lockstep tournament reran all 55,296 fights from the same [schedule](arena_ratings.py). Safeties 50, 0 and 100 run in that order, each with escape followed by deathmatch. Each pool receives 128 consecutive seeds from 89,000,000 through 89,000,767. The first 64 use level 1, the rest level 30. All pairs play both seats on every seed.
- The [schedule](arena_ratings.py) loads the actual opponents from [Fleet Desk](arena.py), including each bot's own starting kit. The arena's deathmatch transformation disables retreat. [Whip Feint](STYLE.md) uses the winning offense and cover choices with the selected safety's base policy, network, freeze thresholds and mode flag. The safety 50 escape configuration matches the training checkpoint. Tactical uses automatic model choice. Manually selected drills are unrated.
- A surviving knockout winner earns one point and the loser zero. Exits, separation draws and simultaneous deaths split a point. All deathmatches ended by KO. The [fit](arena_ratings.py) solves the Elo expected score equation `1 / (1 + 10^((opponent − own) / 400))` for the whole balanced schedule. A single half-point pseudo-game per pair regularizes the fit. The numbers are independent of game order. Score counts exclude pseudo-games.
- Each interval resamples 4,000 times within starting depth, preserving all 36 matchups and both seats for each sampled seed. Ratings are refit on each sample. These intervals quantify variation across seeds for this roster. They do not measure the effect of changing opponents or varying the share of melee fights. [Estimator and validation](arena_ratings.py)

## Reproduce locally

Use the [arena build setup](ARENA.md#local-launcher) and [benchmark dependencies](README.md#reproduce). The tournament needs Python 3.10+, NumPy, and the packed game engine. Fleet Desk only reads the [compact ratings](arena-ratings.json). No training or rating computation runs on a player's match.

```sh
set -e
p=control/bench/pvp
out=$(mktemp -d)
export OPENBLAS_NUM_THREADS=1
python3 "$p/arena_ratings.py" "$out/league" --jobs 6
cmp "$out/league/arena-ratings.json" "$p/arena-ratings.json"
cmp "$out/league/arena-tournament.json" "$p/arena-tournament.json"
python3 -m unittest discover -s "$p"
bun test control/dashboard-pvp.test.ts
(cd server/engine && bun test test/pvp-duel.test.ts test/lockstep.test.ts)
```

Use `--report-only` with the same output directory to regenerate both reports from local fight records. When changing a deployed policy or kit, rerun the entire [schedule](arena_ratings.py) and update both JSON files together. Rebuild [the Fleet package](pack-fleet.sh) whenever bundled engine or client code changes.
