# Tribrid v12 · Timed

**Qualified for Fleet Desk at safety 50, levels 22 and 30.** Timed won 1,301 of 2,048 fights against Interceptor (63.5%) and 1,173 of 2,048 against Frozen Range (57.3%). The release required a majority against each rival overall and in Deathmatch, plus all historical checks. Escape used the unchanged v11 controller. [Decision](timed-close/qualification.json) · [Plan on #235](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8209010166) · [Original gates](TIMED-V12.md)

The new casting rule found open targets. It did **not** raise the combined Arena win rate over original Timed. In 2,048 paired Deathmatches, 82 losses became wins and 82 wins became losses. The estimated change was 0.00 percentage points (95% paired interval −1.22 to +1.27). Compared with v11 on the same starts, the gain was 12.70 points (+10.06 to +15.33). [Paired comparisons](timed-close/paired.csv) · [Metric differences](timed-close/differences.csv)

## How the new rule works

At one tile, Timed can cast Ice Barrage on the first tick an opponent switches from Protect from Magic to Protect from Melee. A gap in observations, a different prayer or loss of contact cancels the window. Cooldowns, supplies and pursuit still constrain the action. The change is a fitted combat rule with the existing network weights. [Window](../../../server/engine/tools/lockstep/ice.ts) · [Controller](../../../server/engine/tools/lockstep/saradomin.ts) · [Policy](timed-close/policies.json)

The development screen ran nine variants over 2,592 Deathmatches against four field opponents, Interceptor and Frozen Range. The top three variants that increased field casts without a timeout faced original Timed over 3,072 separate validation fights. The one-tick variant led those refinements, with 506/512 field wins versus 504 and 162/256 Arena wins versus 166. Original Timed had the higher validation reward. Selection required increased field casting and at least the original field wins. [Selection](timed-close/selection.csv) · [Training and seed audit](timed_close.py) · [Scoring formula](dm_pressure.py)

## Referee results

The local qualification covered 16,000 starts on 1,696 fresh seeds, both seats and 1,498,656 ticks with zero timeouts. Original Timed ran 3,712 additional paired Deathmatches, excluded from the gates. Timed and Frozen Range used Goondelf’s Ancient staff, Ancient Magicks and two sharks. Interceptor retained its standard spellbook and Saradomin staff. The verifier checked the staff on all 113,564 qualification Barrage rolls measured for the evaluated side. [Schedule and checks](timed_v12.py) · [Decision](timed-close/qualification.json) · [Staff compatibility](TIMED-V12.md#equipment-and-spellbook-compatibility)

The control is v11 facing the same opponent on the same 512 starts per row. Escape matched all 2,048 v11 records exactly. [Arena starts](timed-close/arena.csv.gz) · [Scores](timed-close/scores.csv)

| Mode | Level | Opponent | v11 wins | Original Timed wins | v12 wins | v12 DPS out / in |
|---|---:|---|---:|---:|---:|---:|
| Deathmatch | 22 | Interceptor | 302 | 349 | 349 | 3.280 / 2.649 |
| Deathmatch | 30 | Interceptor | 300 | 354 | 354 | 3.269 / 2.625 |
| Deathmatch | 22 | Frozen Range | 255 | 327 | 332 | 3.057 / 2.632 |
| Deathmatch | 30 | Frozen Range | 253 | 340 | 335 | 3.098 / 2.622 |
| Escape | 22 | Interceptor | 301 | — | 301 | 2.957 / 2.661 |
| Escape | 30 | Interceptor | 297 | — | 297 | 2.989 / 2.663 |
| Escape | 22 | Frozen Range | 254 | — | 254 | 2.824 / 2.824 |
| Escape | 30 | Frozen Range | 252 | — | 252 | 2.839 / 2.839 |

### What changed in Deathmatch

Of 878 Arena Barrage rolls on the first adjacent Magic → Melee switch tick, 876 came against Frozen Range. Opponents protected against zero of the 878, and 353 passed the accuracy roll. Timed averaged 0.146 fewer attacks per minute than its predecessor (95% interval −0.171 to −0.122). DPS changed by −0.0072 (−0.0251 to +0.0106). [Cast counts](timed-close/casting.csv) · [Paired intervals](timed-close/paired.csv) · [Differences](timed-close/differences.csv)

Each column pools the two Arena opponents over 2,048 starts. Remaining HP includes 20 per unused shark. [Scores](timed-close/scores.csv) · [Definitions](dm_pressure.py)

| Metric | v11 | Original Timed | v12 |
|---|---:|---:|---:|
| Wins | 1,110 | 1,370 | 1,370 |
| Survival | 54.20% | 66.89% | 66.89% |
| Mutual KOs | 12 | 9 | 5 |
| Damage dealt / taken per fight | 122.00 / 115.46 | 128.61 / 106.51 | 128.34 / 106.42 |
| DPS out / in | 3.047 / 2.884 | 3.181 / 2.635 | 3.174 / 2.632 |
| Opening / late DPS | 3.133 / 3.010 | 3.525 / 3.036 | 3.524 / 3.026 |
| Damage per attack | 5.95 | 6.29 | 6.31 |
| Attacks per minute | 30.72 | 30.34 | 30.19 |
| Attack cooldown coverage | 93.76% | 94.33% | 94.34% |
| Barrage rolls | 28,196 | 32,662 | 33,491 |
| Incoming magic protected | 24.96% | 70.18% | 70.27% |
| Freeze holds | 4,961 | 4,639 | 4,686 |
| Shared-tile ticks during holds | 0 | 42,327 | 42,616 |
| Sharks used / opponent used | 1.68 / 1.78 | 1.56 / 1.89 | 1.56 / 1.89 |
| End HP / prayer | 17.90 / 19.24 | 24.33 / 19.76 | 24.41 / 19.74 |
| Remaining HP advantage with food | +6.54 | +22.10 | +21.93 |

## Historical checks

Each row compares 576 field starts, 256 direct starts per policy against v9, and in Escape, 288 runner starts per policy. The field score floor is v9’s score minus 0.02. Timed exceeded the 3.5568 field DPS target in all settings. Escape adds 0.8 per survival to the win score. [Field](timed-close/field.csv.gz) · [Direct](timed-close/direct.csv.gz) · [Runners](timed-close/south.csv.gz) · [Decision](timed-close/qualification.json)

| Setting | Field DPS | Floor | Timed score | Direct wins | Runner crossings v9 → Timed |
|---|---:|---:|---:|---:|---:|
| Deathmatch 22 | 4.946 | 0.95222 | 0.98611 | 193 | — |
| Deathmatch 30 | 4.815 | 0.95743 | 0.98438 | 198 | — |
| Escape 22 | 4.621 | 1.71160 | 1.78021 | 236 | 225 → 14 |
| Escape 30 | 4.721 | 1.75604 | 1.78090 | 241 | 135 → 0 |

On the previous level 22 Deathmatch field, original Timed won 553/576 and fell four wins short. On these fresh seeds, both Timed versions won 568/576 despite a rise from six to 53 Barrage rolls. Across both Deathmatch levels, the refinement traded six gains for seven losses in the field and 26 gains for 28 losses directly against v9. The fresh qualification does not establish a win-rate benefit from the switch rule. [Previous run](TIMED-V12.md#historical-gates) · [Casts](timed-close/casting.csv) · [Pairs](timed-close/paired.csv)

## Fleet Desk and reproduction

The [roster](arena.py) loads the qualified mode policy. Both players receive Ancient Magicks on login and rematches. The [parity test](test_timed_close.py) compares each seat’s gear and full actor against the Referee for all four settings. [Round setup](../../../server/engine/tools/lockstep/manual.ts) · [Pack digest](fleet-runtime.sha256)

The packaged Chromium check switched through all four settings, v11, v10, Pursuit and back to v12. A scripted level 22 Deathmatch showed Magic protection at tick 6 and Melee at tick 10. The bot made seven unprotected Barrage rolls and won by KO. The temporary export passed the 71-frame import check. The browser reported HTTP 410 and 503 during shutdown. This synthetic check is outside qualification and its data was not used to fit the policy. [Receipt](timed-close/browser.json) · [Test](fleet_smoke.py)

From this directory, run `python3 timed_close.py` to audit seeds and rebuild the [271 metrics](timed-close/scores.csv), [198 comparisons](timed-close/differences.csv), [paired intervals](timed-close/paired.csv) and [casting counts](timed-close/casting.csv) from saved records. With the local engine ready, `python3 timed_close.py --run /path/to/empty-directory --jobs 4` replays development and qualification on the published seeds. Use `python3 fleet_smoke.py --chromium /path/to/chromium --timed-only` and repeat with `--capture` for the browser checks. [Runner](timed_close.py) · [Browser checks](fleet_smoke.py)
