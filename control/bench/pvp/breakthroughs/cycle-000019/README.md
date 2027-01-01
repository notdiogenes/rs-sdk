# Cycle 19 · Research checkpoint

[Original qualification](original-summary.json) passed 6/6. [Independent confirmation](confirmation.json) passed 4/6. Both matched-combat and Duel lower bounds crossed zero on fresh seeds. Keep the deployed version unchanged. [Gate implementation](../../v164_equipment_referee.py)

Each run used 7,808 fights and 704 seeds. Each cell shows patched v16.5 wins → candidate wins. The paired intervals are in percentage points. The matched total includes the three venues. Direct fights are a separate panel. [Original](original-summary.json) · [Confirmation](confirmation.json)

| Panel | Starts per model | Original wins | Fresh wins | Fresh change | Fresh 97.5% interval |
|---|---:|---:|---:|---:|---:|
| Matched combat | 2,880 | 1,474 → 1,532 | 1,514 → 1,547 | +1.15 | −0.28 to +2.64 |
| Duel | 960 | 517 → 542 | 533 → 538 | +0.52 | −0.73 to +1.98 |
| Arena | 960 | 493 → 513 | 496 → 514 | +1.88 | −0.63 to +4.58 |
| Wilderness | 960 | 464 → 477 | 485 → 495 | +1.04 | −2.29 to +4.38 |
| Direct | 768 | 375 → 397 | 368 → 399 | +4.04 | +0.39 to +7.81 |

The [model](model.json) was reconstructed by replaying the saved generation and validation selections. Its canonical SHA-256 matches the portal candidate `96e9af809fd70fe440d5c1c081e927a99f0455607f3874747d65aef570974ab9`. The [original summary](original-summary.json) records selected fields from the authenticated export and the checksum of the complete original bundle. The portal retains that bundle. [Reproduction tests](../../test_confirm_breakthrough.py)

[Fresh inputs](inputs.json) cover seeds 4131500000–4131500703. The [confirmation](confirmation.json) includes the 64 batch checksums, opponent roster, per-kit results and timeouts. Raw simulator batches stay outside Git. The independent evaluation used the [existing lineup](../../training_lineup.py) and [expanded Referee](../../rs_pvp_referee.py). Both matched arms recorded zero timeouts. No policy update follows a failed confirmation.
