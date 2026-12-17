# Heroes’ Quest case coverage

**Historical results across revisions.** Use [Issue #201](https://github.com/notdiogenes/rs-sdk/issues/201) for current qualification. A successful normal route covers one starting condition. It leaves the other cases in that stage open.

| Scope | Matched / distinct | Pass | Expected refusal | Failed only | Untried | Item sources matched | Saves ready / planned | Missing setup |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Individual stages (46) | 229/1,803 | 216 | 13 | 6 | 1,568 | 57/1,167 | 1,023/1,803 | 780 |
| Adjacent pairs (53) | 13/1,052 | 13 | 0 | 0 | 1,039 | 0/470 | 472/1,052 | 580 |
| End-to-end (1) | 1/2 | 1 | 0 | 0 | 1 | — | 2/2 | 0 |

**Matched** counts distinct cases that met their expected outcome at least once. **Failed only** counts distinct cases with attempts but no matching result. **Untried** means no finished receipt matched the case definition. Item sources are a subset of these cases.

**Saves ready** counts planned slots that can construct a starting save. Missing setup counts the rest. The planner can repeat a case to fill the minimum run size, so setup totals can exceed distinct cases.

## Latest failures

- **ice-gloves** · [queen-minimum-prayer](evidence/ice-gloves-prayer2.json) · no matching result
- **eel-oil** · [oil-death-total-empty](evidence/eel-oil-201-campaign-239622659381195.json) · no matching result
- **eel-oil** · [oil-death-partial-empty](evidence/eel-oil-201-campaign-239622659381195.json) · no matching result
- **eel-entry** · [entry-death-total-bank](evidence/eel-entry-201-two-death-48900942955441-failure.json) · no matching result
- **eel-entry** · [entry-death-partial-bank](evidence/eel-entry-201-130456529067022-checkpoint-12.json) · no matching result
- **eel-gate** · [gate-death-total-bank](evidence/eel-gate-201-total-bank-8398819694330-failure.json) · previously matched
- **eel-fish** · [eel-2148-lava-maze](evidence/eel-fish-maze1.json) · no matching result

## Individual stages

| Cohort | Matched / distinct | Pass | Expected refusal | Failed only | Untried | Item sources matched | Saves ready / planned | Missing setup | Latest match |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `preflight` | 15/15 | 10 | 5 | 0 | 0 | — | 15/15 | 0 | [Receipt](evidence/preflight-201-182567721840062.json) |
| `accept` | 14/14 | 14 | 0 | 0 | 0 | — | 14/14 | 0 | [Receipt](evidence/accept-201-270890065512820.json) |
| `ice-kit` | 27/481 | 27 | 0 | 0 | 454 | 18/462 | 481/481 | 0 | [Receipt](evidence/ice-kit-food-baker-retry193.json) |
| `rockslide` | 20/20 | 18 | 2 | 0 | 0 | 3/3 | 20/20 | 0 | [Receipt](evidence/rockslide-201-91319868891400.json) |
| `ice-lair` | 3/33 | 3 | 0 | 0 | 30 | 0/5 | 33/33 | 0 | [Receipt](evidence/ice-lair-mvp.json) |
| `ice-gloves` | 1/20 | 1 | 0 | 1 | 18 | 0/2 | 20/20 | 0 | [Receipt](evidence/ice-gloves-route193.json) |
| `entrana` | 5/25 | 3 | 2 | 0 | 20 | 0/4 | 25/25 | 0 | [Receipt](evidence/entrana-route193.json) |
| `fire-feather` | 18/18 | 15 | 3 | 0 | 0 | 2/2 | 18/18 | 0 | [Receipt](evidence/fire-feather-fresh-219570054184939.json) |
| `sarim-return` | 3/22 | 3 | 0 | 0 | 19 | 1/3 | 22/22 | 0 | [Receipt](evidence/sarim-return-route193.json) |
| `eel-kit` | 1/31 | 1 | 0 | 0 | 30 | 0/4 | 31/31 | 0 | [Receipt](evidence/eel-kit-route193.json) |
| `eel-oil` | 31/361 | 31 | 0 | 2 | 328 | 19/347 | 34/361 | 327 | [Receipt](evidence/eel-oil-201-campaign-239622659381195-eel-229-spawn-m43-52-0-56-15-aba6760.json) |
| `eel-rod` | 1/65 | 1 | 0 | 0 | 64 | 0/51 | 27/65 | 38 | [Receipt](evidence/eel-rod-route193.json) |
| `eel-entry` | 19/21 | 18 | 1 | 2 | 0 | 4/4 | 21/21 | 0 | [Receipt](evidence/eel-entry-201-shield-worn-160916233645386.json) |
| `eel-jail` | 2/20 | 2 | 0 | 0 | 18 | 1/4 | 20/20 | 0 | [Receipt](evidence/eel-jail-route193.json) |
| `eel-key` | 2/21 | 2 | 0 | 0 | 19 | 1/5 | 21/21 | 0 | [Receipt](evidence/eel-key-route193.json) |
| `eel-gate` | 17/17 | 17 | 0 | 0 | 0 | 1/1 | 17/17 | 0 | [Receipt](evidence/eel-gate-201-partial-bank-175330460494894.json) |
| `eel-fish` | 1/45 | 1 | 0 | 1 | 43 | 0/31 | 20/45 | 25 | [Receipt](evidence/eel-fish-route193.json) |
| `eel-cook` | 1/20 | 1 | 0 | 0 | 19 | 0/5 | 20/20 | 0 | [Receipt](evidence/eel-cook-route193.json) |
| `phoenix` | 1/91 | 1 | 0 | 0 | 90 | 0/80 | 11/91 | 80 | [Receipt](evidence/phoenix-route193.json) |
| `phoenix-outbound` | 1/27 | 1 | 0 | 0 | 26 | 0/16 | 3/27 | 24 | [Receipt](evidence/phoenix-outbound-route193.json) |
| `alfonse` | 1/11 | 1 | 0 | 0 | 10 | — | 2/11 | 9 | [Receipt](evidence/alfonse-route193.json) |
| `charlie` | 1/11 | 1 | 0 | 0 | 10 | — | 2/11 | 9 | [Receipt](evidence/charlie-route193.json) |
| `side-key` | 2/15 | 2 | 0 | 0 | 13 | 1/5 | 4/15 | 11 | [Receipt](evidence/side-key-side-key-1586-partner-193.json) |
| `side-room` | 1/10 | 1 | 0 | 0 | 9 | — | 2/10 | 8 | [Receipt](evidence/side-room-route193.json) |
| `grip` | 1/16 | 1 | 0 | 0 | 15 | — | 10/16 | 6 | [Receipt](evidence/grip-post-193.json) |
| `receive-candle` | 2/15 | 2 | 0 | 0 | 13 | 1/5 | 3/15 | 12 | [Receipt](evidence/receive-candle-receive-candle-1577-partner-193.json) |
| `phoenix-return` | 1/25 | 1 | 0 | 0 | 24 | 0/14 | 3/25 | 22 | [Receipt](evidence/phoenix-return-route193.json) |
| `straven` | 1/15 | 1 | 0 | 0 | 14 | 0/4 | 6/15 | 9 | [Receipt](evidence/straven-route193.json) |
| `black-arm` | 1/11 | 1 | 0 | 0 | 10 | — | 2/11 | 9 | [Receipt](evidence/black-arm-route193.json) |
| `disguise` | 1/50 | 1 | 0 | 0 | 49 | 0/39 | 15/50 | 35 | [Receipt](evidence/disguise-route193.json) |
| `black-arm-outbound` | 2/28 | 2 | 0 | 0 | 26 | 0/16 | 4/28 | 24 | [Receipt](evidence/black-arm-outbound-route193.json) |
| `grubor` | 1/11 | 1 | 0 | 0 | 10 | — | 2/11 | 9 | [Receipt](evidence/grubor-route193.json) |
| `papers` | 1/15 | 1 | 0 | 0 | 14 | 0/4 | 6/15 | 9 | [Receipt](evidence/papers-route193.json) |
| `garv` | 1/11 | 1 | 0 | 0 | 10 | — | 2/11 | 9 | [Receipt](evidence/garv-route193.json) |
| `present-papers` | 1/11 | 1 | 0 | 0 | 10 | — | 2/11 | 9 | [Receipt](evidence/present-papers-route193.json) |
| `misc-key` | 2/15 | 2 | 0 | 0 | 13 | 1/4 | 6/15 | 9 | [Receipt](evidence/misc-key-route193.json) |
| `give-key` | 1/10 | 1 | 0 | 0 | 9 | — | 3/10 | 7 | [Receipt](evidence/give-key-route193.json) |
| `cupboard` | 1/14 | 1 | 0 | 0 | 13 | — | 10/14 | 4 | [Receipt](evidence/cupboard-post-193.json) |
| `keyring` | 1/15 | 1 | 0 | 0 | 14 | 0/4 | 5/15 | 10 | [Receipt](evidence/keyring-fast-193.json) |
| `treasure` | 1/10 | 1 | 0 | 0 | 9 | — | 2/10 | 8 | [Receipt](evidence/treasure-route193.json) |
| `chest` | 2/15 | 2 | 0 | 0 | 13 | 1/4 | 6/15 | 9 | [Receipt](evidence/chest-route193.json) |
| `share-candle` | 1/10 | 1 | 0 | 0 | 9 | — | 2/10 | 8 | [Receipt](evidence/share-candle-route193.json) |
| `black-arm-return` | 1/30 | 1 | 0 | 0 | 29 | 0/19 | 3/30 | 27 | [Receipt](evidence/black-arm-return-route193.json) |
| `katrine` | 1/21 | 1 | 0 | 0 | 20 | 0/10 | 7/21 | 14 | [Receipt](evidence/katrine-route193.json) |
| `reward` | 7/31 | 7 | 0 | 0 | 24 | 3/10 | 31/31 | 0 | [Receipt](evidence/reward-banked-full-193.json) |
| `rerun` | 10/10 | 10 | 0 | 0 | 0 | — | 10/10 | 0 | [Receipt](evidence/rerun-201-34097221046192.json) |

## Adjacent pairs

| Cohort | Matched / distinct | Pass | Expected refusal | Failed only | Untried | Item sources matched | Saves ready / planned | Missing setup | Latest match |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `preflight--accept` | 13/13 | 13 | 0 | 0 | 0 | — | 13/13 | 0 | [Receipt](evidence/preflight--accept-201-68803265512077.json) |
| `accept--ice-kit` | 0/35 | 0 | 0 | 0 | 35 | 0/21 | 35/35 | 0 | — |
| `ice-kit--rockslide` | 0/18 | 0 | 0 | 0 | 18 | 0/3 | 18/18 | 0 | — |
| `ice-kit--entrana` | 0/16 | 0 | 0 | 0 | 16 | 0/3 | 16/16 | 0 | — |
| `rockslide--ice-lair` | 0/17 | 0 | 0 | 0 | 17 | 0/3 | 17/17 | 0 | — |
| `ice-lair--ice-gloves` | 0/16 | 0 | 0 | 0 | 16 | 0/2 | 16/16 | 0 | — |
| `ice-gloves--entrana` | 0/12 | 0 | 0 | 0 | 12 | 0/1 | 12/12 | 0 | — |
| `entrana--fire-feather` | 0/13 | 0 | 0 | 0 | 13 | 0/2 | 13/13 | 0 | — |
| `fire-feather--sarim-return` | 0/17 | 0 | 0 | 0 | 17 | 0/2 | 17/17 | 0 | — |
| `sarim-return--eel-kit` | 0/16 | 0 | 0 | 0 | 16 | 0/4 | 16/16 | 0 | — |
| `eel-kit--eel-oil` | 0/13 | 0 | 0 | 0 | 13 | 0/1 | 13/13 | 0 | — |
| `eel-kit--eel-rod` | 0/13 | 0 | 0 | 0 | 13 | 0/2 | 13/13 | 0 | — |
| `eel-kit--eel-entry` | 0/16 | 0 | 0 | 0 | 16 | 0/4 | 16/16 | 0 | — |
| `eel-kit--eel-cook` | 0/12 | 0 | 0 | 0 | 12 | 0/1 | 12/12 | 0 | — |
| `eel-kit--phoenix` | 0/93 | 0 | 0 | 0 | 93 | 0/82 | 15/93 | 78 | — |
| `eel-kit--black-arm` | 0/13 | 0 | 0 | 0 | 13 | 0/2 | 6/13 | 7 | — |
| `eel-oil--eel-rod` | 0/12 | 0 | 0 | 0 | 12 | 0/2 | 12/12 | 0 | — |
| `eel-rod--eel-entry` | 0/16 | 0 | 0 | 0 | 16 | 0/4 | 16/16 | 0 | — |
| `eel-rod--eel-fish` | 0/12 | 0 | 0 | 0 | 12 | 0/3 | 12/12 | 0 | — |
| `eel-entry--eel-jail` | 0/16 | 0 | 0 | 0 | 16 | 0/4 | 16/16 | 0 | — |
| `eel-entry--eel-gate` | 0/13 | 0 | 0 | 0 | 13 | 0/2 | 13/13 | 0 | — |
| `eel-jail--eel-key` | 0/11 | 0 | 0 | 0 | 11 | 0/2 | 11/11 | 0 | — |
| `eel-key--eel-gate` | 0/12 | 0 | 0 | 0 | 12 | 0/1 | 12/12 | 0 | — |
| `eel-gate--eel-fish` | 0/10 | 0 | 0 | 0 | 10 | 0/1 | 10/10 | 0 | — |
| `eel-fish--eel-cook` | 0/12 | 0 | 0 | 0 | 12 | 0/1 | 12/12 | 0 | — |
| `eel-cook--phoenix` | 0/94 | 0 | 0 | 0 | 94 | 0/83 | 16/94 | 78 | — |
| `eel-cook--black-arm` | 0/14 | 0 | 0 | 0 | 14 | 0/3 | 7/14 | 7 | — |
| `phoenix--phoenix-outbound` | 0/90 | 0 | 0 | 0 | 90 | 0/80 | 5/90 | 85 | — |
| `phoenix-outbound--alfonse` | 0/26 | 0 | 0 | 0 | 26 | 0/16 | 3/26 | 23 | — |
| `alfonse--charlie` | 0/10 | 0 | 0 | 0 | 10 | — | 2/10 | 8 | — |
| `charlie--side-key` | 0/15 | 0 | 0 | 0 | 15 | 0/5 | 3/15 | 12 | — |
| `side-key--side-room` | 0/9 | 0 | 0 | 0 | 9 | — | 2/9 | 7 | — |
| `side-room--grip` | 0/15 | 0 | 0 | 0 | 15 | — | 11/15 | 4 | — |
| `grip--receive-candle` | 0/15 | 0 | 0 | 0 | 15 | 0/5 | 2/15 | 13 | — |
| `receive-candle--phoenix-return` | 0/24 | 0 | 0 | 0 | 24 | 0/14 | 3/24 | 21 | — |
| `phoenix-return--straven` | 0/25 | 0 | 0 | 0 | 25 | 0/15 | 4/25 | 21 | — |
| `straven--reward` | 0/11 | 0 | 0 | 0 | 11 | — | 11/11 | 0 | — |
| `black-arm--disguise` | 0/49 | 0 | 0 | 0 | 49 | 0/39 | 4/49 | 45 | — |
| `disguise--black-arm-outbound` | 0/26 | 0 | 0 | 0 | 26 | 0/16 | 2/26 | 24 | — |
| `black-arm-outbound--grubor` | 0/10 | 0 | 0 | 0 | 10 | — | 2/10 | 8 | — |
| `grubor--papers` | 0/14 | 0 | 0 | 0 | 14 | 0/4 | 2/14 | 12 | — |
| `papers--garv` | 0/10 | 0 | 0 | 0 | 10 | — | 1/10 | 9 | — |
| `garv--present-papers` | 0/10 | 0 | 0 | 0 | 10 | — | 1/10 | 9 | — |
| `present-papers--misc-key` | 0/14 | 0 | 0 | 0 | 14 | 0/4 | 2/14 | 12 | — |
| `misc-key--give-key` | 0/10 | 0 | 0 | 0 | 10 | — | 2/10 | 8 | — |
| `give-key--cupboard` | 0/10 | 0 | 0 | 0 | 10 | — | 2/10 | 8 | — |
| `cupboard--keyring` | 0/11 | 0 | 0 | 0 | 11 | — | 1/11 | 10 | — |
| `keyring--treasure` | 0/10 | 0 | 0 | 0 | 10 | — | 1/10 | 9 | — |
| `treasure--chest` | 0/14 | 0 | 0 | 0 | 14 | 0/4 | 2/14 | 12 | — |
| `chest--share-candle` | 0/9 | 0 | 0 | 0 | 9 | — | 2/9 | 7 | — |
| `share-candle--black-arm-return` | 0/29 | 0 | 0 | 0 | 29 | 0/19 | 3/29 | 26 | — |
| `black-arm-return--katrine` | 0/20 | 0 | 0 | 0 | 20 | 0/10 | 3/20 | 17 | — |
| `katrine--reward` | 0/11 | 0 | 0 | 0 | 11 | — | 11/11 | 0 | — |

## End-to-end

| Cohort | Matched / distinct | Pass | Expected refusal | Failed only | Untried | Item sources matched | Saves ready / planned | Missing setup | Latest match |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `end-to-end` | 1/2 | 1 | 0 | 0 | 1 | — | 2/2 | 0 | [Receipt](evidence/end-to-end-full4.json) |

## Method

The [planner](../../script-project/suite.py) expands the [manifest](suite.json) at seed 193. Deduplicate each cohort by case ID and dimension values. Compare the fixture and scenario list exactly against finished records in top-level [campaign files](evidence/) and their linked parts. Passes and expected refusals require a checkpoint hash and a valid CRC when recorded. The latest match column links one example per cohort.

Excluded 99 records with other definitions and 1 unfinished records. The [setup audit](fixture-coverage.md) builds saves without playing. The [source index](item-fallbacks.md#source-index) lists the item cases. No dependency or release checks run here.

Check this report from the repository root. Add `--write` to refresh it after publishing evidence.

```sh
python3 -B control/bench/projects/heroes-quest/case_coverage.py
```
