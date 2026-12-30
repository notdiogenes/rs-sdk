# Fleet Desk PvP power ratings

[Play in Fleet Desk](ARENA.md) · [Selector values](arena-ratings.json) · [Scores and matchups](arena-tournament.json) · [Tournament code](arena_ratings.py) · [Issue 235](https://github.com/notdiogenes/rs-sdk/issues/235)

**Pursuit leads Escape and KO Pressure leads Deathmatch at safety 50.** Pursuit's chase activates only in level 30 Escape at safety 50. It uses Feint Switch elsewhere. The default remains Tribrid v01 · Zamorak Flames. [Results](arena-tournament.json) · [Releases and settings](ARENA.md) · [Pursuit qualification](PURSUIT-V8.md)

Elo compares each of the ten opponents against the other nine using the [Arena kits](arena.py). All 216 prior pairing summaries across six pools matched the [nine-opponent ladder](https://github.com/notdiogenes/rs-sdk/blob/5a10a467/control/bench/pvp/arena-tournament.json). Adding a new opponent changes the rating calculation. Use the [permanent benchmark](BENCHMARK.md) for historical comparisons.

## Tournament results

Each row covers 2,304 fights per mode. W / D / L means wins, draws and losses. Escapes count as draws. Parentheses give 95% bootstrap intervals. Each pool averages 1500 before rounding. [Score totals](arena-tournament.json) · [Rating calculation](arena_ratings.py)

### Safety 50

| Opponent | Escape Elo | W / D / L | Deathmatch Elo | W / D / L |
| --- | ---: | ---: | ---: | ---: |
| Tribrid v08 · Pursuit | 1624 (1615–1632) | 967 / 1,198 / 139 | 1706 (1693–1721) | 1,643 / 10 / 651 |
| Tribrid v07 · KO Pressure | 1525 (1518–1531) | 407 / 1,653 / 244 | 1803 (1778–1830) | 1,865 / 5 / 434 |
| Tribrid v06 · Depth Switch | 1558 (1551–1566) | 502 / 1,695 / 107 | 1706 (1684–1731) | 1,645 / 8 / 651 |
| Tribrid v05 · Opening Rush | 1554 (1549–1559) | 471 / 1,727 / 106 | 1706 (1693–1721) | 1,643 / 10 / 651 |
| Tribrid v04 · Feint Switch | 1554 (1549–1559) | 471 / 1,727 / 106 | 1706 (1693–1721) | 1,643 / 10 / 651 |
| Tribrid v03 · Whip Feint | 1479 (1473–1486) | 113 / 1,925 / 266 | 1384 (1363–1405) | 846 / 10 / 1,448 |
| Tribrid v02 · Entangle | 1516 (1509–1523) | 383 / 1,641 / 280 | 1339 (1323–1355) | 741 / 8 / 1,555 |
| Tribrid v01 · Zamorak Flames | 1501 (1496–1506) | 218 / 1,865 / 221 | 1342 (1322–1361) | 747 / 10 / 1,547 |
| Melee v02 · Tick Timing | 1357 (1340–1372) | 42 / 1,261 / 1,001 | 1138 (1116–1160) | 325 / 7 / 1,972 |
| Melee v01 · BIS Duel | 1332 (1319–1345) | 13 / 1,174 / 1,117 | 1169 (1154–1182) | 383 / 0 / 1,921 |

### Safety 0

| Opponent | Escape Elo | W / D / L | Deathmatch Elo | W / D / L |
| --- | ---: | ---: | ---: | ---: |
| Tribrid v08 · Pursuit | 1733 (1719–1748) | 1,710 / 84 / 510 | 1705 (1691–1721) | 1,646 / 12 / 646 |
| Tribrid v07 · KO Pressure | 1485 (1471–1500) | 1,028 / 152 / 1,124 | 1779 (1755–1806) | 1,817 / 16 / 471 |
| Tribrid v06 · Depth Switch | 1729 (1707–1752) | 1,695 / 94 / 515 | 1709 (1686–1735) | 1,660 / 6 / 638 |
| Tribrid v05 · Opening Rush | 1733 (1719–1748) | 1,710 / 84 / 510 | 1705 (1691–1721) | 1,646 / 12 / 646 |
| Tribrid v04 · Feint Switch | 1733 (1719–1748) | 1,710 / 84 / 510 | 1705 (1691–1721) | 1,646 / 12 / 646 |
| Tribrid v03 · Whip Feint | 1426 (1405–1446) | 904 / 79 / 1,321 | 1383 (1358–1405) | 831 / 28 / 1,445 |
| Tribrid v02 · Entangle | 1416 (1399–1432) | 859 / 117 / 1,328 | 1354 (1337–1371) | 775 / 3 / 1,526 |
| Tribrid v01 · Zamorak Flames | 1372 (1354–1391) | 770 / 65 / 1,469 | 1329 (1307–1351) | 715 / 5 / 1,584 |
| Melee v02 · Tick Timing | 1186 (1164–1206) | 332 / 88 / 1,884 | 1160 (1132–1186) | 351 / 15 / 1,938 |
| Melee v01 · BIS Duel | 1187 (1174–1200) | 371 / 15 / 1,918 | 1170 (1156–1184) | 375 / 7 / 1,922 |

### Safety 100

| Opponent | Escape Elo | W / D / L | Deathmatch Elo | W / D / L |
| --- | ---: | ---: | ---: | ---: |
| Tribrid v08 · Pursuit | 1531 (1527–1535) | 231 / 2,064 / 9 | 1700 (1684–1717) | 1,650 / 4 / 650 |
| Tribrid v07 · KO Pressure | 1527 (1522–1531) | 217 / 2,061 / 26 | 1774 (1749–1801) | 1,821 / 7 / 476 |
| Tribrid v06 · Depth Switch | 1534 (1530–1537) | 244 / 2,056 / 4 | 1684 (1660–1711) | 1,610 / 4 / 690 |
| Tribrid v05 · Opening Rush | 1531 (1527–1535) | 231 / 2,064 / 9 | 1700 (1684–1717) | 1,650 / 4 / 650 |
| Tribrid v04 · Feint Switch | 1531 (1527–1535) | 231 / 2,064 / 9 | 1700 (1684–1717) | 1,650 / 4 / 650 |
| Tribrid v03 · Whip Feint | 1502 (1500–1505) | 49 / 2,221 / 34 | 1410 (1387–1435) | 903 / 9 / 1,392 |
| Tribrid v02 · Entangle | 1526 (1522–1531) | 222 / 2,049 / 33 | 1345 (1328–1362) | 743 / 5 / 1,556 |
| Tribrid v01 · Zamorak Flames | 1502 (1499–1505) | 49 / 2,218 / 37 | 1328 (1307–1346) | 700 / 9 / 1,595 |
| Melee v02 · Tick Timing | 1420 (1409–1431) | 1 / 1,730 / 573 | 1196 (1161–1227) | 416 / 1 / 1,887 |
| Melee v01 · BIS Duel | 1395 (1382–1408) | 0 / 1,563 / 741 | 1163 (1143–1181) | 351 / 5 / 1,948 |

## Safety 50 against Feint Switch

Each pairing has 256 starts per mode. [Matchups by Wilderness level](arena-tournament.json)

| Challenger | Escape W / D / L | Deathmatch W / D / L |
| --- | ---: | ---: |
| Tribrid v05 · Opening Rush | 13 / 230 / 13 | 127 / 2 / 127 |
| Tribrid v06 · Depth Switch | 12 / 232 / 12 | 125 / 1 / 130 |
| Tribrid v07 · KO Pressure | 5 / 217 / 34 | 171 / 1 / 84 |
| Tribrid v08 · Pursuit | 62 / 165 / 29 | 127 / 2 / 127 |

## Design

- The [ten-fighter qualification](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8187955177) covers 69,120 scheduled results. It ran 47,936 simulations. The [schedule](arena_ratings.py) shares a result only for an identical ordered pair of policies, networks and kits on the same seed. Safeties 50, 0 and 100 run in that order, each with Escape followed by Deathmatch. Each pool receives 128 consecutive seeds from 89,000,000 through 89,000,767. The first 64 use level 1, the rest level 30. All pairs play both seats on every seed.
- The [schedule](arena_ratings.py) loads the actual opponents from [Fleet Desk](arena.py), including each bot's own starting kit. The arena's deathmatch transformation disables retreat. [Whip Feint](STYLE.md) uses the winning offense and cover choices with the selected safety's base policy, network, freeze thresholds and mode flag. The safety 50 escape configuration matches the training checkpoint. Tactical uses automatic model choice. Manually selected drills are unrated.
- A surviving knockout winner earns one point and the loser zero. Exits, separation draws and simultaneous deaths split a point. All deathmatches ended by KO. The [fit](arena_ratings.py) solves the Elo expected score equation `1 / (1 + 10^((opponent − own) / 400))` for the whole balanced schedule. A single half-point pseudo-game per pair regularizes the fit. The numbers are independent of game order. Score counts exclude pseudo-games.
- Each interval resamples 4,000 times within starting depth, preserving all 45 matchups and both seats for each sampled seed. Ratings are refit on each sample. These intervals quantify variation across seeds for this roster. They do not measure the effect of changing opponents or varying the share of melee fights. [Estimator and validation](arena_ratings.py)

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
