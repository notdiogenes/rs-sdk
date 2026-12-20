# 2026-12-19 · Handoff resumption and scope verification

Candidate: [ce9c593596adcbff46dbb67ece9546afcc2c27a3](https://github.com/notdiogenes/rs-sdk/commit/ce9c593596adcbff46dbb67ece9546afcc2c27a3). Python 3.12.16, Bun 1.3.14, server tree `32e4f643fdaef028f95bf59df76c269b1d880cd6`.

The 13 retained stage and pair receipts all passed `impact.py --verify` on this checkout. This is input/receipt verification, not new gameplay. Existing fresh credit remains 148/170. No controller, fixture or runtime changes were made.

| Cohort | Committed receipt | Verified current scope |
|---|---|---|
| load | [load-89651308732138.json](load-89651308732138.json) | `d37143b23b852250b1f85421587fcd71d7cd0e3b444d6ae8410209e1ce49d835` |
| steel | [steel-240655127797725.json](steel-240655127797725.json) | `01f7bb0e2ff107952793ffa9e6dec05202dabff17a7bffd05e073ee1bdc77361` |
| cast | [cast-269869165673087.json](cast-269869165673087.json) | `ae72b27565ca668a8eabe36b3b7091aa816f60c5fd25a633aef9da4a001b572f` |
| deposit | [deposit-185058209789247.json](deposit-185058209789247.json) | `ac07d52347f7c45762bf884b80cd2f89d1038fe387d7f4657cd4e412385bfc5c` |
| finish | [finish-266101103130891.json](finish-266101103130891.json) | `bd4ae33ef1039973d5c1e5ef11796343f523f461fa938bf98529dea3cf8de99a` |
| load--steel | [load--steel-3613532290027-fresh-b147e7e.json](load--steel-3613532290027-fresh-b147e7e.json) | `00e41124dc90d4829b03d1e0246548de0a4ea98411518e3aacc5205820201f81` |
| load--cast | [load--cast-155660298641382-fresh-b147e7e.json](load--cast-155660298641382-fresh-b147e7e.json) | `7bbf90bc2f6c4d733c882734c36a8e917e1ed0f7afd5fe13519390bc107d0ebf` |
| steel--steel | [steel--steel-112222125825929.json](steel--steel-112222125825929.json) | `deb602f87a381cf76a1287fa6ae27836ef6e0e56e6682790dae8d5c89c9b32cd` |
| steel--cast | [steel--cast-38726716483553.json](steel--cast-38726716483553.json) | `9263fee76586d6bf6acdea08cca70b19333f29280d44e2c90818f76581de6743` |
| steel--deposit | [steel--deposit-188450739975542.json](steel--deposit-188450739975542.json) | `b23707e97c49d8a4bccd066149045de2f0ad5ecf8a07349e5a8b5de6497ce160` |
| cast--cast | [cast--cast-38884057862515.json](cast--cast-38884057862515.json) | `07fdfe850016a93bf915eea1d3da7e8f7d8e88db264beb46615bd4745ac0414e` |
| cast--deposit | [cast--deposit-219296379133534.json](cast--deposit-219296379133534.json) | `33be7b13b6a6e412a09cf4de8907a43131872ade807eec5a87ff59a4fc768da8` |
| deposit--finish | [deposit--finish-34084599758304.json](deposit--finish-34084599758304.json) | `5dcfad2e9cdc28a9e33d6e650578cca8448ae4a16a213930c59a0aeb55f31df7` |

Reproduce the successful scope check from the repository root with root frozen dependencies installed and the pinned Bun on PATH:

```sh
p=control/bench/projects/falador-steel-cannonballs
e="$p/evidence"
python3 control/bench/script-project/impact.py "$p/suite.json" --engine "$PWD" \
  --cohort load --cohort steel --cohort cast --cohort deposit --cohort finish --cohort load--steel --cohort load--cast --cohort steel--steel --cohort steel--cast --cohort steel--deposit --cohort cast--cast --cohort cast--deposit --cohort deposit--finish \
  --verify \
  "$e/load-89651308732138.json" \
  "$e/steel-240655127797725.json" \
  "$e/cast-269869165673087.json" \
  "$e/deposit-185058209789247.json" \
  "$e/finish-266101103130891.json" \
  "$e/load--steel-3613532290027-fresh-b147e7e.json" \
  "$e/load--cast-155660298641382-fresh-b147e7e.json" \
  "$e/steel--steel-112222125825929.json" \
  "$e/steel--cast-38726716483553.json" \
  "$e/steel--deposit-188450739975542.json" \
  "$e/cast--cast-38884057862515.json" \
  "$e/cast--deposit-219296379133534.json" \
  "$e/deposit--finish-34084599758304.json"
```

Focused `bun test control/tasks/falador-steel*.test.ts`: 24 passed, 0 failed. Project Python discovery: 22 passed. Shared runner Python discovery: 40 run, 38 passed, 2 skipped. The skips are not gameplay evidence.

## Unfinished campaign recovery

The new workspace began without a repository checkout, prior campaign output, or running bench processes. No old campaign was stopped, and no replacement gameplay campaign was launched. The original campaign seeds from #209 reproduced the following ten-case plans via `main.py plan --seed`; these are plan-only, not receipts.

| load--finish 96745505620419 fixture | Seed |
|---|---|
| clutter-27 | 153339214840985 |
| transition-h01 | 127276536259416 |
| close-death | 92498656251092 |
| clean | 184861168003883 |
| stale-close | 142420984090016 |
| close-accepted | 39069814658631 |
| transition-h02 | 165658896246466 |
| transition-fresh | 246018161167532 |
| close-rejected | 78868683168949 |
| clutter-28 | 259300194154669 |

| deposit--load 87925919537753 fixture | Seed |
|---|---|
| death-between-steps | 86633848871928 |
| navigation-upstairs | 241295163182669 |
| transition-h02 | 228836659260045 |
| transition-fresh | 197582676723076 |
| action-retry-load | 52319965344501 |
| clean | 246879302982751 |
| full-inventory-across-bank | 102660502000756 |
| action-stale-load | 152778026754271 |
| transition-h01 | 275319231565313 |
| navigation-blocked-walk | 5356173828111 |

Root, webclient and gateway frozen dependency installs succeeded. The engine frozen dependency install failed with `ENOSPC`/ `NoSpaceLeft` while extracting packages, including Prisma; 11 MB free after the failed install. A prior npm-based Bun install had also failed for space; the pinned Bun binary was obtained directly and verified. Engine packing and local gameplay were not attempted with the incomplete install. The two pre-existing campaigns cannot be confirmed completed or recovered from this workspace.

Next: recover prior campaign directories and processes if available. Otherwise use a sufficiently provisioned clean checkout, complete the four frozen installs and pack the engine with `BUILD_VERIFY=false bun run build`. Use a new output directory and fresh unseeded pair runs with the two matching parent receipts as shown in #209. A seed-only replay has zero fresh credit. Qualify both pending pairs, reverify all 15 stage/pair receipts, then execute the two required end-to-end cases. Do not rerun the existing 13 qualified cohorts unless their scope changes.
