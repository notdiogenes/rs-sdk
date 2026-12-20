# Falador steel and cannonballs · local qualification

2026-12-19 · Candidate [45273a815e8dcb0064fc2ff1298f19c4997ff365](https://github.com/notdiogenes/rs-sdk/commit/45273a815e8dcb0064fc2ff1298f19c4997ff365). Bun 1.3.14, Python 3.12.16, server tree `32e4f643fdaef028f95bf59df76c269b1d880cd6`. All four frozen installs and engine pack succeeded. No controller, fixture, dependency or engine source was changed.

| Gate | Qualified cases | Evidence |
|---|---:|---|
| Retained five stages and eight pairs | 148 | [Prior verification](handoff-resumption-ce9c593.md) |
| Deposit → Load | 10 | [Fresh receipt](deposit--load-144056428129278.json) · [report](../stage-reports/deposit--load.md) |
| Load → Finish | 10 | [Fresh receipt](load--finish-135344698008548.json) · [report](../stage-reports/load--finish.md) |
| End-to-end and completed-account reruns | 2 | [Fresh receipt](end-to-end-24120881706292.json) · [report](../stage-reports/end-to-end.md) |
| Total | 170/170 | [All fifteen stage and pair scope identities](release-scope-45273a8.json) |

All three fresh campaigns had zero failed, blocked or incomplete cases. The repeated close-death fixture reached load at tick 11 on life 1 and finish at tick 474 on life 3; on reload, one steel bar remained banked. The deposit-to-load native death fixture reached deposit at tick 39 and load at tick 284 on life 2; the reloaded account held one iron and two coal, with one steel bar banked.

## End-to-end checks

- Steel: load 20 → steel 57 → deposit 87 → finish 89; one steel bar banked, empty inventory, one target confirmation, one target confirmation on completed-account rerun. Saved reload matched.
- Cannonballs: load 22 → cast 63 → deposit 95 → load 102 → steel 138 → cast 149 → deposit 183 → finish 185. Eight cannonballs banked for target seven; 28 bronze pickaxes and one mould protected, empty inventory. Reload and completed-account rerun matched the bank stock and one confirmation per invocation.
- Both reruns asserted no output conversion or bank transfers. The full-file checksum manifest, plan regenerated from the campaign seed, expected live checks and required reload checks verified against the candidate.

Local stage/pair and end-to-end qualification is complete. No integration merge or deployment was performed by this assignment.

## Retained scope verification

From repository root, use pinned Bun and Python and previously qualified receipt files:

```sh
p=control/bench/projects/falador-steel-cannonballs
e="$p/evidence"
python3 control/bench/script-project/impact.py "$p/suite.json" --engine "$PWD" --verify \
  "$e/load-89651308732138.json" "$e/steel-240655127797725.json" "$e/cast-269869165673087.json" \
  "$e/deposit-185058209789247.json" "$e/finish-266101103130891.json" \
  "$e/load--steel-3613532290027-fresh-b147e7e.json" "$e/load--cast-155660298641382-fresh-b147e7e.json" \
  "$e/load--finish-135344698008548.json" "$e/steel--steel-112222125825929.json" "$e/steel--cast-38726716483553.json" \
  "$e/steel--deposit-188450739975542.json" "$e/cast--cast-38884057862515.json" "$e/cast--deposit-219296379133534.json" \
  "$e/deposit--load-144056428129278.json" "$e/deposit--finish-34084599758304.json"
```

End-to-end is a distinct full-file gate. Inspect the preserved [result](end-to-end-24120881706292.json) separately; it is not included in the fifteen scoped receipts.
