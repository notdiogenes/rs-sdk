# Merlin’s Crystal · Sir Mordred fight

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#sir-mordred-fight-evidence) · [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json)

**Required checkpoint**. Defeat level-39 Sir Mordred and select Morgan's rescue-information choice, advancing to journal 4. [Fixture coverage](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/suite.json)

## Gate result

**13/13 fresh passes, 1 expected block, 0 failures.** Candidate [`51b246e`](https://github.com/notdiogenes/rs-sdk/commit/51b246e933af1a95bf836990c1189855c0f6e317) and campaign seed `258714262311066`. All thirteen passing fixtures completed Morgan’s rescue dialogue and reloaded with journal stage 4. The starter loadout block preserved journal stage 3. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json)

## Test outcomes on the passing candidate

| Test | Case | Result | Observation | Verified reload | Elapsed | Fixture seed | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [Clean](../test-reports/clean.md) | `clean` | Pass | Completed the fight and selected both of Morgan’s rescue-instruction choices. | Journal 4 at `(2768, 3403, 2)` | 72.005 s | `49612120810862` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L53) |
| [Clean](../test-reports/clean.md) | `clean` | Pass | Completed the fight and selected both of Morgan’s rescue-instruction choices. | Journal 4 at `(2768, 3403, 2)` | 83.15 s | `172495907868239` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L205) |
| [A01](../test-reports/A01.md) | `a01-spare-mordred` | Pass | An attack was acknowledged with no damage and the next was rejected. Later attacks led to Morgan’s instructions. | Journal 4 at `(2770, 3403, 2)` | 76.721 s | `265355528806598` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L260) |
| [C01](../test-reports/C01.md) | `c01-spare-mordred` | Pass | Ate food and healed from 12 to 24 Hitpoints before the fight, then received Morgan’s instructions. | Journal 4 at `(2769, 3403, 2)` | 88.14 s | `188110778191670` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L379) |
| [C01](../test-reports/C01.md) | `starter-combat-block` | Expected block | A starter account with 10 Hitpoints and no food hit the explicit loadout block before any attack. | Journal 3 at `(2769, 3403, 2)` | 17.106 s | `196925799791867` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L1094) |
| [D01](../test-reports/D01.md) | `declined-morgan-retry` | Pass | The first offer ended with “Ok then.” The controller stepped back, fought again, and received the instructions on the second offer. | Journal 4 at `(2769, 3403, 2)` | 127.952 s | `137611480922013` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L455) |
| [D01](../test-reports/D01.md) | `d01-spare-mordred` | Pass | State was delayed during Morgan’s offer. The controller selected the intended rescue-instruction dialogue after it resumed. | Journal 4 at `(2768, 3403, 2)` | 61.463 s | `196861932170213` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L1290) |
| [I02](../test-reports/I02.md) | `i02-spare-mordred` | Pass | Equipped the carried steel mace, item 1424, before completing the fight and dialogue. | Journal 4 at `(2768, 3403, 2)` | 63.076 s | `256873227822929` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L929) |
| [N01](../test-reports/N01.md) | `n01-spare-mordred` | Pass | The first attack was rejected. Retrying led to a completed fight and Morgan’s instructions. | Journal 4 at `(2769, 3403, 2)` | 101.319 s | `243250563179813` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L999) |
| [N02](../test-reports/N02.md) | `n02-spare-mordred` | Pass | The first attack was acknowledged with no damage. Retrying led to a completed fight and Morgan’s instructions. | Journal 4 at `(2769, 3403, 2)` | 85.266 s | `167663246392965` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L108) |
| [Q01](../test-reports/Q01.md) | `q01-spare-mordred` | Pass | Stopped on the first recorded journal 4 handoff after Morgan’s instructions. The handoff was at tick 145. | Journal 4 at `(2769, 3403, 2)` | 68.149 s | `196954831460748` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L859) |
| [R01](../test-reports/R01.md) | `r01-spare-mordred` | Pass | The journal advanced before the acknowledgment. The controller verified the handoff with one Morgan offer. | Journal 4 at `(2769, 3403, 2)` | 60.356 s | `31564957829218` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L779) |
| [R02](../test-reports/R02.md) | `r02-spare-mordred` | Pass | State froze before the fight and during Morgan’s offer. Both resumed and the instructions were completed. | Journal 4 at `(2769, 3402, 2)` | 72.624 s | `34263754864293` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L541) |
| [T01](../test-reports/T01.md) | `t01-spare-mordred` | Pass | Mordred was temporarily hidden. The controller resumed after the target became visible and completed Morgan’s dialogue. | Journal 4 at `(2769, 3403, 2)` | 79.891 s | `148480935010278` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L664) |

## Earlier campaigns

| Earlier candidate | Campaign seed | Passes | Expected blocks | Failures | Fresh passes | Finding |
| --- | --- | --- | --- | --- | --- | --- |
| `d13f12c` | `154451329727138` | 11 | 1 | 2 | 0 | Declined-offer retry stalled and the `N01` fight exceeded the action budget. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json) |

## Earlier case outcomes

| Test | Case | Result | Observation | Verified reload | Elapsed | Candidate · fixture seed | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [D01](../test-reports/D01.md) | `declined-morgan-retry` | Failed | Unexpected controller exit 1. Controller reported “waitForCondition timed out”. | — | — | `d13f12c` · `105494880073629` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L1421) |
| [N01](../test-reports/N01.md) | `n01-spare-mordred` | Failed | Unexpected controller exit 1. Controller reported “Sir Mordred: the fight exceeded its action budget”. | — | — | `d13f12c` · `221348560748768` | [Run record](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L1427) |

## Failure analysis and follow-up

- The first campaign stalled after the player declined Morgan’s offer in `D01`. The `N01` fight exceeded its action budget. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json) · [Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#sir-mordred-fight-evidence)
- The controller now steps back to reacquire Mordred after a declined offer and allows a longer bounded fight. The revised campaign verified the second Morgan offer in `D01` and the completed fight in `N01`. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json) · [Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#sir-mordred-fight-evidence)

A dash in the reload or elapsed column indicates [information not in sources].
