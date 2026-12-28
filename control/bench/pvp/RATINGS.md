# Fleet Desk PvP power ratings

[Play in Fleet Desk](ARENA.md) · [Selector values](arena-ratings.json) · [Scores and matchups by depth](arena-tournament.json) · [Tournament code](arena_ratings.py) · [Issue 235](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8150816330)

**Tribrid v2 · Tactical led all six pools.** In their direct safety 50 deathmatches, **Tribrid v3 · Whip Feint beat Tactical 230–26**. Tactical won 509 of 512 deathmatches against the two melee entries combined. Whip Feint won 140 of those 512 matchups. Opponent mix matters. [Match data](arena-tournament.json)

Versions follow the [arena releases](arena.py) within melee and tribrid. Elo measures performance of the bot with its usual kit against these four other opponents. A higher rating indicates a higher fitted score in the selected pool. It does not predict a win rate against a human. The default is still Tribrid v1 · Classic at safety 50. The previous [checkpoint comparison](STYLE.md) used a different opponent panel, safety objective and starting depth.

## Tournament results

Each row covers 1,024 fights per mode. W / D / L means wins, draws and losses, including escapes as draws. Parentheses show 95% bootstrap intervals. Each safety and mode has its own 1500 average before rounding. The five-point gap between the top two in the safety 100 deathmatch is small compared with the uncertainty. [Scores](arena-tournament.json)

### Safety 50

| Opponent | Escape Elo (95%) | W / D / L | Deathmatch Elo (95%) | W / D / L |
| --- | ---: | ---: | ---: | ---: |
| Tribrid v3 · Whip Feint | 1510 (1504–1516) | 84 / 892 / 48 | 1535 (1521–1550) | 570 / 6 / 448 |
| Tribrid v2 · Tactical | 1581 (1573–1589) | 339 / 633 / 52 | 1584 (1574–1595) | 656 / 1 / 367 |
| Tribrid v1 · Classic | 1536 (1529–1543) | 163 / 828 / 33 | 1571 (1555–1587) | 633 / 4 / 387 |
| Melee v2 · Tick | 1446 (1437–1454) | 34 / 763 / 227 | 1383 (1367–1399) | 309 / 7 / 708 |
| Melee v1 · Classic | 1427 (1420–1434) | 13 / 738 / 273 | 1426 (1413–1439) | 383 / 0 / 641 |

### Safety 0

| Opponent | Escape Elo (95%) | W / D / L | Deathmatch Elo (95%) | W / D / L |
| --- | ---: | ---: | ---: | ---: |
| Tribrid v3 · Whip Feint | 1539 (1524–1556) | 558 / 45 / 421 | 1535 (1519–1550) | 571 / 4 / 449 |
| Tribrid v2 · Tactical | 1607 (1594–1621) | 681 / 28 / 315 | 1600 (1586–1613) | 682 / 3 / 339 |
| Tribrid v1 · Classic | 1535 (1520–1550) | 560 / 27 / 437 | 1544 (1529–1560) | 588 / 2 / 434 |
| Melee v2 · Tick | 1395 (1377–1412) | 318 / 29 / 677 | 1398 (1378–1417) | 331 / 10 / 683 |
| Melee v1 · Classic | 1423 (1411–1436) | 371 / 15 / 638 | 1423 (1411–1436) | 375 / 7 / 642 |

### Safety 100

| Opponent | Escape Elo (95%) | W / D / L | Deathmatch Elo (95%) | W / D / L |
| --- | ---: | ---: | ---: | ---: |
| Tribrid v3 · Whip Feint | 1510 (1507–1513) | 37 / 986 / 1 | 1574 (1558–1592) | 638 / 4 / 382 |
| Tribrid v2 · Tactical | 1557 (1549–1564) | 214 / 802 / 8 | 1579 (1568–1590) | 646 / 2 / 376 |
| Tribrid v1 · Classic | 1510 (1506–1513) | 44 / 972 / 8 | 1544 (1529–1560) | 584 / 8 / 432 |
| Melee v2 · Tick | 1468 (1463–1472) | 1 / 905 / 118 | 1395 (1374–1414) | 331 / 1 / 692 |
| Melee v1 · Classic | 1456 (1449–1462) | 0 / 863 / 161 | 1408 (1391–1425) | 351 / 5 / 668 |

## Whip Feint head-to-head at safety 50

Each column shows wins / draws / losses for Whip Feint in 256 games. The [full report](arena-tournament.json) lists all ten pairings with separate counts for each start, the first named opponent's wins and losses, exits, contact draws and mutual knockouts.

| Rival | Escape | Deathmatch |
| --- | ---: | ---: |
| Tribrid v2 · Tactical | 32 / 213 / 11 | 230 / 0 / 26 |
| Tribrid v1 · Classic | 16 / 230 / 10 | 200 / 1 / 55 |
| Melee v2 · Tick | 17 / 218 / 21 | 72 / 5 / 179 |
| Melee v1 · Classic | 19 / 231 / 6 | 68 / 0 / 188 |

## Design

- [Registered plan](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8150511285) and [separate pilot](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8150554942). The local lockstep tournament has 15,360 fights. Safeties 50, 0 and 100 run in that order, each with escape followed by deathmatch. Each pool receives 128 consecutive fresh seeds from 89,000,000 through 89,000,767. The first 64 use level 1, the rest level 30. All pairs play both seats on every seed.
- The [schedule](arena_ratings.py) loads the actual opponents from [Fleet Desk](arena.py), including each bot's own starting kit. The arena's deathmatch transformation disables retreat. [Whip Feint](STYLE.md) uses the winning offense and cover choices with the selected safety's base policy, network, freeze thresholds and mode flag. The safety 50 escape configuration matches the training checkpoint. Tactical uses automatic model choice. Manually selected drills are unrated.
- A surviving knockout winner earns one point and the loser zero. Exits, separation draws and simultaneous deaths split a point. All deathmatches ended by KO. The [fit](arena_ratings.py) solves the Elo expected score equation `1 / (1 + 10^((opponent − own) / 400))` for the whole balanced schedule. A single half-point pseudo-game per pair regularizes the fit. The numbers are independent of game order. Score counts exclude pseudo-games.
- Each interval resamples 4,000 times within starting depth, preserving all ten matchups and both seats for each sampled seed. Ratings are refit on each sample. These intervals quantify variation across seeds for this roster. They do not measure the effect of changing opponents or varying the share of melee fights. [Estimator and validation](arena_ratings.py)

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
