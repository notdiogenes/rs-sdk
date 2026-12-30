# v14 · Break Contact · Independent Referee

## Decision

**Break Contact did not qualify as the unified successor.** It achieved a higher Escape score in all six comparisons. On original Arena equipment, however, v13 survived eight more Escape fights and won 21 more Deathmatches. The adjusted Deathmatch difference against v13 on original equipment was −16.41 percentage points, with an interval from −32.03 to −1.56. All other Deathmatch score intervals included zero. [Decision](tide/referee/study.json) · [Adjusted comparisons](tide/referee/paired.csv)

Across 384 Escape starts, v14 survived 283 times. It recorded 266 verified logouts, 16 boundary crossings and one knockout win. Every recorded boundary exit followed an attack roll. Across all 2,304 starts there were no timeouts, target errors, pre-contact browser commands or browser skulls. [Scorecards](tide/referee/scores.csv) · [Per-start results](tide/referee/starts.jsonl.gz)

### Paired comparisons

Each cell counts results out of 128 starts against the same field of two opponents. Escape cells give **survivals / verified disengagements**. Deathmatch cells give **wins**. The last two columns show differences in mean objective score with adjusted intervals. [Scorecards](tide/referee/scores.csv) · [Intervals](tide/referee/paired.csv)

| Panel | Objective | v14 | v13 | Reversal | Δ vs v13 | Δ vs Reversal |
|---|---|---:|---:|---:|---:|---:|
| Native | Escape | 69 / 68 | 77 / 0 | 50 / 0 | +0.234 [+0.098, +0.375] | +0.340 [+0.207, +0.469] |
| Arena | Escape | 98 / 98 | 46 / 0 | 46 / 0 | +0.586 [+0.430, +0.734] | +0.586 [+0.430, +0.734] |
| Browser | Escape | 116 / 116 | 79 / 24 | 81 / 24 | +0.504 [+0.336, +0.668] | +0.496 [+0.328, +0.656] |
| Native | Deathmatch | 58 | 79 | 49 | −0.164 [−0.320, −0.016] | +0.070 [−0.055, +0.203] |
| Arena | Deathmatch | 45 | 60 | 60 | −0.117 [−0.281, +0.016] | −0.117 [−0.281, +0.016] |
| Browser | Deathmatch | 44 | 50 | 53 | −0.047 [−0.234, +0.109] | −0.070 [−0.273, +0.102] |

### Direct v14 matchups

Each row covers 64 starts per objective against the specified opponent. [Results by rival](tide/referee/scores.csv)

| Panel | Rival | Escape survived | Verified logout | Boundary exit | Deathmatch won |
|---|---|---:|---:|---:|---:|
| Native | v13 | 34 | 34 | 0 | 27 |
| Native | Reversal | 35 | 34 | 0 | 31 |
| Arena | v13 | 49 | 41 | 8 | 22 |
| Arena | Reversal | 49 | 41 | 8 | 23 |
| Browser | v13 | 58 | 58 | 0 | 22 |
| Browser | Reversal | 58 | 58 | 0 | 22 |

### Which equipment changed the result?

Each triple gives v14, v13 and Reversal in that order. The first two numeric columns count Escape survivors. The last two count Deathmatch wins. In both randomized panels every v14 Escape survivor disengaged. Each row covers four or eight distinct seeds per panel and objective. [Results by stratum](tide/referee/scores.csv)

| Loadout | Starts per policy | Arena Escape | Browser Escape | Arena Deathmatch | Browser Deathmatch |
|---|---:|---:|---:|---:|---:|
| Matched | 32 | 30 / 16 / 16 | 32 / 16 / 18 | 11 / 16 / 16 | 6 / 10 / 11 |
| Independently sampled | 32 | 24 / 10 / 10 | 28 / 23 / 23 | 12 / 24 / 24 | 14 / 14 / 16 |
| Disadvantaged | 16 | 8 / 0 / 0 | 12 / 0 / 0 | 2 / 0 / 0 | 0 / 2 / 2 |
| Advantaged | 16 | 14 / 16 / 16 | 14 / 16 / 16 | 16 / 16 / 16 | 16 / 16 / 16 |
| Unarmed | 16 | 10 / 0 / 0 | 14 / 10 / 10 | 0 / 0 / 0 | 0 / 0 / 0 |
| Depleted | 16 | 12 / 4 / 4 | 16 / 14 / 14 | 4 / 4 / 4 | 8 / 8 / 8 |

Fresh seeds can repeat equipment. Across both objectives, 23 of 64 Arena seeds and 29 of 64 browser seeds reused a defender kit seen on either side during training or selection. The check compares the starting equipment, prayer points, spellbook and pack contents. [Overlap counts](tide/referee/study.json) · [Calculation](tide_referee.py)

In browser Escape, v14 survived 46 of 48 Standard starts and 70 of 80 Ancient starts. In browser Deathmatch, it won 20 of 64 on Standard and 24 of 64 on Ancients. The engine recorded 6 and 454 Entangle rolls, 88 and 438 Ice Blitz rolls and no Ice Barrage rolls in browser Escape and Deathmatch respectively. Dagger special rolls totaled 36 for v14 in randomized Arena Deathmatch and zero for v14 in both browser objectives. [Spellbook and weapon counts](tide/referee/scores.csv)

## Qualification rule

The [Referee](tide_referee.py) evaluates the [frozen selection](tide/model.json) at safety 50. The candidate must meet all four criteria.

- Its two native Arena mean scores must match or exceed both references.
- For each objective in each randomized panel, the adjusted lower bound on its mean score difference must be positive against each reference.
- It must demonstrate a verified disengagement in both randomized Escape panels.
- It must have zero timeouts and authorization violations. These include target errors, pre-contact browser orders, browser skulls and logouts without evidence of contact.

For Escape, a sole knockout win earns 0.5. Leaving the Wilderness alive or completing a verified logout earns 1. A rival-only exit earns the survivor 0.5. When both cross the boundary together, both crossed and the measured player earns 1. Deathmatch awards 1 for a sole knockout win. Deaths, mutual knockouts and timeouts earn zero. Every scheduled start counts. [Scoring tests](test_tide_referee.py) · [Trainer](tide_study.py)

The [engine](../../../server/engine/tools/lockstep/pvp.ts) keeps the rival active until a knockout, exit, timeout or 11 consecutive ticks of separation after the combat lock clears. Only the isolated Referee tries the logout and verifies player removal on the following cycle. The candidate receives neither a logout command nor the server clock. The [independent check](tide_referee.py) requires at least 11 terminal frames at a gap of 12 tiles or more for a logout. A boundary exit requires the measured player's final z coordinate below [3520](../../../server/engine/tools/lockstep/arena-map.ts). The separate early-exit count flags boundary crossings with no attack roll by either player.

## Design

[Seed blocks and checksums](tide/referee/study.json) cover 192 distinct held-out seeds across three panels, two objectives and two Wilderness levels, 22 and 30. Each block contains 16 fresh seeds. Each seed pairs both player seats and both opponents across three measured policies for 192 starts per block and 2,304 starts overall. The [split audit](tide_referee.py) checks historical studies, the earlier candidate and the new training and selection ledgers.

| Panel | Starts | Conditions |
|---|---:|---|
| Native Arena | 768 | Both can act immediately. Original Goondelf equipment, including spare 4675 for v13 and v14, 2415 for Reversal. |
| Random Arena | 768 | Both can act immediately, with area spells allowed. |
| Simulated browser | 768 | Measured player waits for contact, with native retaliation enabled and area spells disabled. |

For each randomized start the [fixture](tide_study.py) gives the same defender and opponent equipment to all measured policies. One quarter are matched, one quarter independently sampled. The remaining four strata each represent one eighth. The weaker matched-weapon kit has no body or leg armor, one shark and ten prayer points. The stronger kit has armor, four sharks and 70 prayer points. Unarmed defenders carry only food. Depleted defenders start with an empty pack and zero prayer. Spellbook splits include accounts without casting supplies. [Equipment dictionary](tide/referee/kits.json.gz) · [Fixture validation](tide_referee.py)

The [browser simulation](../../../server/engine/tools/lockstep/mixed-fixture.ts) exercises the Wilderness combat session. The references retain their existing rescue option. The candidate controls movement through its learned policy with the automatic rescue option disabled. The local benchmark calls the session directly. The [browser dispatcher](../../../server/engine/tools/lockstep/duel-combat.ts) also checks native turn confirmation, contact expiry and client state before sending packets. No live account, dedicated Duel Arena tournament or network latency is involved. [Session](../../../server/engine/tools/lockstep/combat-session.ts) · [Candidate](../../../server/engine/tools/lockstep/tide.ts)

The [paired analysis](tide_referee.py) resamples complete seeds within level, retaining both seats, both rival identities and all three measured policies. The 12 score differences use 50,000 bootstrap draws and Bonferroni-adjusted percentile intervals targeting 95% family coverage. Each panel and objective has 32 independent seeds. Loadout and spellbook splits are descriptive.

## Reproduce

From this directory, use the [local setup](README.md). The first two commands check the saved results offline. The last command reruns all starts and regenerates the records.

```sh
python3 tide_referee.py
python3 -m unittest test_tide_referee
python3 tide_referee.py --run "$(mktemp -d)" --jobs 2
```
