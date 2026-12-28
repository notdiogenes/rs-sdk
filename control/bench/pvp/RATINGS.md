# Fleet Desk PvP power ratings

[Play in Fleet Desk](ARENA.md) · [Selector values](arena-ratings.json) · [Scores and matchups](arena-tournament.json) · [Tournament code](arena_ratings.py) · [Issue 235](https://github.com/notdiogenes/rs-sdk/issues/235)

**[Tribrid v4 · Frontier](FRONTIER.md) leads all six pools.** At safety 50, Frontier won 1,175 of 1,280 deathmatches. It won 383 escape fights, drew 883 and lost 14. At safety 100 in escape, Frontier's four-point lead over Tactical is small relative to the uncertainty. [Results](arena-tournament.json)

Versions track [arena releases](arena.py) within melee and tribrid. Elo measures each fighter with its own kit against the other five bots in that pool. Human matches are outside this tournament. The default remains Tribrid v1 · Classic at safety 50. The [previous five-way ratings](https://github.com/notdiogenes/rs-sdk/blob/1cd2ab190b49ec0155b37ccfb56ae1dc009e52df/control/bench/pvp/RATINGS.md) used a different opponent mix.

## Tournament results

Each row covers 1,280 fights per mode. W / D / L means wins, draws and losses, counting escapes as draws. Parentheses give 95% bootstrap intervals. Each pool averages 1500 before rounding.

### Safety 50

| Opponent | Escape Elo | W / D / L | Deathmatch Elo | W / D / L |
| --- | ---: | ---: | ---: | ---: |
| Tribrid v4 · Frontier | 1588 (1581–1596) | 383 / 883 / 14 | 1863 (1836–1893) | 1,175 / 4 / 101 |
| Tribrid v3 · Whip Feint | 1502 (1496–1508) | 84 / 1,120 / 76 | 1480 (1464–1497) | 624 / 7 / 649 |
| Tribrid v2 · Tactical | 1564 (1557–1572) | 345 / 859 / 76 | 1507 (1495–1518) | 676 / 2 / 602 |
| Tribrid v1 · Classic | 1529 (1523–1534) | 169 / 1,063 / 48 | 1498 (1481–1513) | 657 / 6 / 617 |
| Melee v2 · Tick | 1418 (1408–1428) | 36 / 865 / 379 | 1306 (1288–1323) | 312 / 7 / 961 |
| Melee v1 · Classic | 1398 (1390–1407) | 13 / 830 / 437 | 1346 (1333–1359) | 383 / 0 / 897 |

### Safety 0

| Opponent | Escape Elo | W / D / L | Deathmatch Elo | W / D / L |
| --- | ---: | ---: | ---: | ---: |
| Tribrid v4 · Frontier | 1820 (1798–1846) | 1,123 / 45 / 112 | 1862 (1834–1894) | 1,173 / 8 / 99 |
| Tribrid v3 · Whip Feint | 1486 (1469–1502) | 604 / 52 / 624 | 1480 (1462–1497) | 623 / 10 / 647 |
| Tribrid v2 · Tactical | 1544 (1531–1558) | 715 / 48 / 517 | 1521 (1507–1533) | 701 / 3 / 576 |
| Tribrid v1 · Classic | 1473 (1458–1488) | 589 / 34 / 657 | 1472 (1455–1489) | 612 / 3 / 665 |
| Melee v2 · Tick | 1328 (1308–1345) | 321 / 40 / 919 | 1322 (1300–1342) | 335 / 11 / 934 |
| Melee v1 · Classic | 1349 (1337–1363) | 371 / 15 / 894 | 1344 (1330–1357) | 375 / 7 / 898 |

### Safety 100

| Opponent | Escape Elo | W / D / L | Deathmatch Elo | W / D / L |
| --- | ---: | ---: | ---: | ---: |
| Tribrid v4 · Frontier | 1551 (1544–1557) | 224 / 1,051 / 5 | 1852 (1825–1883) | 1,169 / 2 / 109 |
| Tribrid v3 · Whip Feint | 1507 (1504–1510) | 39 / 1,233 / 8 | 1515 (1497–1535) | 688 / 5 / 587 |
| Tribrid v2 · Tactical | 1547 (1542–1554) | 216 / 1,054 / 10 | 1502 (1491–1515) | 665 / 3 / 612 |
| Tribrid v1 · Classic | 1507 (1504–1510) | 45 / 1,221 / 14 | 1472 (1457–1487) | 607 / 8 / 665 |
| Melee v2 · Tick | 1452 (1446–1459) | 1 / 1,070 / 209 | 1327 (1305–1349) | 348 / 1 / 931 |
| Melee v1 · Classic | 1436 (1426–1445) | 0 / 1,001 / 279 | 1330 (1312–1347) | 351 / 5 / 924 |

## Frontier at safety 50

Each column shows wins / draws / losses for Frontier in 256 matches. The [full results](arena-tournament.json) break down all 15 pairings by depth, including exits, separation draws and mutual knockouts.

| Rival | Escape | Deathmatch |
| --- | ---: | ---: |
| Tribrid v3 · Whip Feint | 28 / 228 / 0 | 201 / 1 / 54 |
| Tribrid v2 · Tactical | 24 / 226 / 6 | 235 / 1 / 20 |
| Tribrid v1 · Classic | 15 / 235 / 6 | 230 / 2 / 24 |
| Melee v2 · Tick | 152 / 102 / 2 | 253 / 0 / 3 |
| Melee v1 · Classic | 164 / 92 / 0 | 256 / 0 / 0 |

## Design

- [Registered plan](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8150511285) and [separate pilot](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8150554942). The local lockstep tournament has 23,040 fights. The extension reused 15,360 archived fights after matching each previous pool summary exactly and added 7,680 Frontier fights. Safeties 50, 0 and 100 run in that order, each with escape followed by deathmatch. Each pool receives 128 consecutive seeds from 89,000,000 through 89,000,767. The first 64 use level 1, the rest level 30. All pairs play both seats on every seed.
- The [schedule](arena_ratings.py) loads the actual opponents from [Fleet Desk](arena.py), including each bot's own starting kit. The arena's deathmatch transformation disables retreat. [Whip Feint](STYLE.md) uses the winning offense and cover choices with the selected safety's base policy, network, freeze thresholds and mode flag. The safety 50 escape configuration matches the training checkpoint. Tactical uses automatic model choice. Manually selected drills are unrated.
- A surviving knockout winner earns one point and the loser zero. Exits, separation draws and simultaneous deaths split a point. All deathmatches ended by KO. The [fit](arena_ratings.py) solves the Elo expected score equation `1 / (1 + 10^((opponent − own) / 400))` for the whole balanced schedule. A single half-point pseudo-game per pair regularizes the fit. The numbers are independent of game order. Score counts exclude pseudo-games.
- Each interval resamples 4,000 times within starting depth, preserving all 15 matchups and both seats for each sampled seed. Ratings are refit on each sample. These intervals quantify variation across seeds for this roster. They do not measure the effect of changing opponents or varying the share of melee fights. [Estimator and validation](arena_ratings.py)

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
