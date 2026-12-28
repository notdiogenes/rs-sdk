# Blue confirmation and expanded Red at safety 50

[Issue 235](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8157996916) · [First Red and Blue study](LEAGUE.md) · [Frontier release](FRONTIER.md)

**Keep Frontier.** Blue’s previous escape win gain of 2.03 percentage points did not repeat on twice as many fresh starts. Blue won 404 of 1,280 against the five earlier releases and Frontier won 413. The paired difference was −0.70 percentage points (95% interval −2.11 to +0.63). Deathmatch differed by one win.

**Keep expanded Red as a specialist test opponent.** In direct escape duels it scored 16 wins, 106 draws and 6 losses against Frontier. Red’s win rate exceeded its opponent’s by 7.81 points (paired 95% interval +0.78 to +14.84). Twelve wins and four losses came at level 30. This was a secondary matchup. Against the frozen Blue it trained to counter, Red won seven times and Frontier won eight. Red dealt 0.544 more direct HP per second than Frontier but also took 0.683 more. Red’s safety-weighted score difference against Blue was −0.027 (95% interval −0.098 to +0.052).

The teams used the local direct engine with unchanged game rules. The [Red model](red_open-model.json) selects tactics by mode and depth. The underlying network weights stayed frozen. No Fleet release changed.

## Blue 2 and Frontier against the five earlier releases

[5,632 starts](confirmation-results.json) on seeds 295,326,000–295,326,255.

| Mode | Fighter | W / D / L | Wins | Survival | Direct DPS dealt / received |
|---|---|---:|---:|---:|---:|
| Escape | Blue 2 | 404 / 864 / 12 | 31.56% | 99.06% | 2.758 / 1.309 |
| Escape | Frontier | 413 / 857 / 10 | 32.27% | 99.22% | 2.721 / 1.281 |
| Deathmatch | Blue 2 | 1185 / 1 / 94 | 92.58% | 92.58% | 2.929 / 1.453 |
| Deathmatch | Frontier | 1184 / 0 / 96 | 92.50% | 92.50% | 2.933 / 1.465 |

Paired differences from Frontier in percentage points, with 95% intervals.

| Mode | Wins | Survival |
|---|---:|---:|
| Escape | -0.70 (-2.11 to +0.63) | -0.16 (-0.86 to +0.55) |
| Deathmatch | +0.08 (-0.86 to +1.02) | +0.08 (-0.86 to +1.02) |

Direct duels against Frontier from Blue 2’s perspective.

| Mode | Fighter | W / D / L | Wins | Survival | Direct DPS dealt / received |
|---|---|---:|---:|---:|---:|
| Escape | Blue 2 | 10 / 240 / 6 | 3.91% | 97.66% | 1.660 / 1.657 |
| Deathmatch | Blue 2 | 130 / 0 / 126 | 50.78% | 50.78% | 1.769 / 1.761 |

### Where the results differed

In the [original sample](LEAGUE.md), Blue gained 13 escape wins in 640 starts. In the new sample it lost six wins at level 1 and three at level 30 relative to Frontier. The table shows Blue wins minus Frontier wins. Each opponent had 128 starts per fighter in the first study and 256 in the new study.

| Rival | Original escape | Fresh escape | Fresh deathmatch |
|---|---:|---:|---:|
| Whip Feint | +9 | +2 | +7 |
| Tactical | −1 | 0 | −2 |
| Classic Tribrid | 0 | −6 | −4 |
| Tick | +6 | −2 | 0 |
| Classic Melee | −1 | −3 | 0 |

The initial gains against Whip Feint and Tick did not repeat at the same scale. The paired intervals for Blue’s direct win margins also include zero in both modes. All 128 direct duels at level 1 escape were draws. The independent [Blue audit](blue_confirm.py) verified the 640 identical policy pairs and 64 mirrored duels at level 30 deathmatch. [Blue decision record](blue_confirm.md)

## Expanded Red and Frontier against frozen Blue 2

[768 starts](expanded-results.json) on seeds 703,269,000–703,269,127.

| Mode | Fighter | W / D / L | Wins | Survival | Direct DPS dealt / received |
|---|---|---:|---:|---:|---:|
| Escape | Expanded Red | 7 / 108 / 13 | 5.47% | 89.84% | 2.144 / 2.249 |
| Escape | Frontier | 8 / 110 / 10 | 6.25% | 92.19% | 1.600 / 1.566 |
| Deathmatch | Expanded Red | 65 / 0 / 63 | 50.78% | 50.78% | 1.751 / 1.717 |
| Deathmatch | Frontier | 65 / 0 / 63 | 50.78% | 50.78% | 1.751 / 1.717 |

Paired differences from Frontier in percentage points, with 95% intervals.

| Mode | Wins | Survival |
|---|---:|---:|
| Escape | -0.78 (-6.25 to +4.69) | -2.34 (-8.59 to +3.91) |
| Deathmatch | +0.00 (+0.00 to +0.00) | +0.00 (+0.00 to +0.00) |

Direct duels against Frontier from expanded Red’s perspective.

| Mode | Fighter | W / D / L | Wins | Survival | Direct DPS dealt / received |
|---|---|---:|---:|---:|---:|
| Escape | Expanded Red | 16 / 106 / 6 | 12.50% | 95.31% | 2.107 / 2.275 |
| Deathmatch | Expanded Red | 64 / 0 / 64 | 50.00% | 50.00% | 1.732 / 1.732 |

## Decisions before scoring

**Blue kept the original checkpoint.** The question was whether [Blue 2's earlier result](LEAGUE.md) would repeat. Retuning on the new sample would change the fighter being tested. Both [Blue's audit](blue_confirm.py) and [the referee](confirm_league.py) compare loaded policies with the original equipment, policy and network fingerprints. The same thresholds apply at both depths in escape.

| Visible enemy HP | Frontier eats at | Blue eats at | Frontier retreats at | Blue retreats at |
|---|---:|---:|---:|---:|
| Hidden or above 75 | 44 | 54 | 28 | 32 |
| 56–75 | 32 | 48 | 20 | 28 |
| 41–55 | 32 | 46 | 18 | 24 |
| 26–40 | 38 | 42 | 20 | 20 |
| 25 or below | 32 | 38 | 28 | 14 |

Entries are the fighter's own HP thresholds. Retreat applies after both sharks are gone. Deathmatch disables retreat. Blue keeps the higher eating thresholds at level 1 and exactly matches Frontier at level 30. The experiment tests eating and retreat together, so it cannot assign the effect to one of them. [Blue policies](blue.py) · [Action order](../../../server/engine/tools/lockstep/tactics.ts)

## Red’s decision record

[Red Open](red_open.py) kept the kit and underlying Q weights fixed. The earlier Red study used five alternatives outside the Frontier hybrid controller. This time Red combined eight hybrid plans with four eating and retreat tables. The plans varied movement, the cues for switching tactics, pressure, protection prayer confirmation, pursuit, Entangle timing, cover and forecast use. Each setting included unmodified Frontier.

The [screen](league/red_open-screen.jsonl.gz) used eight seeds per mode and depth with both seats, 2,048 starts in total. On each plan's 16 starts, the recorded outcomes, death flags, ticks, direct and poison damage produced 28, 30, 28 and 28 distinct sets of results in the order below. The three highest-scoring alternatives in each setting advanced with Frontier. Direct damage differential broke screening score ties.

[Validation](league/red_open-validation.jsonl.gz) used 40 new seeds per mode and depth in both seats. Each plan had 80 starts per setting against Blue. Red required a higher score (wins + 0.8 × survivals) with at least as many wins as Frontier. The table shows selection data, separate from the held-out test. [All candidate scores](red_open-model.json)

| Mode and level | Selected plan | Wins | Survived | Frontier wins | Frontier survived |
|---|---|---:|---:|---:|---:|
| Escape 1 | finish/late | 4 | 80 | 0 | 80 |
| Escape 30 | rush/late | 21 | 68 | 3 | 74 |
| Deathmatch 1 | frontier/base | 41 | 41 | 41 | 41 |
| Deathmatch 30 | frontier/base | 40 | 40 | 40 | 40 |

**Escape 1.** Red chose Finish with late meals. The plan can switch on visible gear or prayer, allows an Entangle attempt at 28 visible enemy HP or below, uses the whip opening from cover and enables forecast-based protection and finisher choices. It earned four more validation wins with no deaths.

**Escape 30.** Red chose Rush with late meals. It uses the catch opening and can close immediately within three tiles. It earned 18 more validation wins at the cost of six fewer survivals. Both selected plans remove the two-frame prayer confirmation. In enemy HP band order from the Blue table, they eat at 40, 34, 30, 26 and 22 HP and retreat at 22, 18, 16, 12 and 8 HP. These changes were tested together.

**Deathmatch.** Red kept Frontier. The strongest alternatives won 38 and 35 validation fights at levels 1 and 30, below Frontier’s 41 and 40. In the independent comparison, matching Frontier here follows from using the same policy.

## What the referee measured

The [registered comparison](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8157996916) required Blue's escape win difference to be positive with a paired 95% interval entirely above zero. The referee reserved two independent seed blocks before training. The [verification script](verify_open.py) checks both commitments, verifies disjoint seeds across all four stages and rebuilds every score from the [outcome logs](league/).

Blue and Frontier each faced Whip Feint, Tactical, Classic Tribrid, Tick and Classic Melee on the same 64 seeds per mode and depth, reversing seats. The direct duels use those seeds separately. For the expanded Red test, both Red and Frontier faced the same Blue on 32 different seeds per mode and depth, again in both seats. Red also fought Frontier directly on this second block.

Wins require a surviving fighter and a dead opponent. Exits, loss of contact and simultaneous deaths count as draws. Simultaneous deaths reduce survival. Direct DPS divides total non-poison damage by elapsed ticks multiplied by 0.4 seconds. The paired intervals resample whole seeds within depth 5,000 times, keeping all opponents and both seats together. The intervals measure evaluation uncertainty for these particular frozen policies. The [scorer](confirm_league.py) does not pool the two test blocks or reuse the original study's fights.

## Verification and reproduction

Use the [benchmark setup](README.md#reproduce) with Bun 1.3.14, Python 3.12 and NumPy. From this directory, verify all 9,728 starts and run the independent Blue audit from the archived files.

```sh
export OPENBLAS_NUM_THREADS=1
python3 verify_open.py
python3 blue_confirm.py .
```

To run all fights again, use a disposable checkout. Training rewrites the Red model in this directory. The scoring commands write fresh JSONL and reports under the output path.

```sh
set -e
export OPENBLAS_NUM_THREADS=1
out=$(mktemp -d)
python3 confirm_league.py "$out" confirmation --first 295326000 --jobs 5
python3 blue_confirm.py "$out"
python3 red_open.py "$out" --jobs 3
python3 confirm_league.py "$out" expanded --first 703269000 --jobs 7
```
