# Death Plateau backpack capacity

[Issue #228](https://github.com/notdiogenes/rs-sdk/issues/228) · [Main stage matrix](../stage-reports/README.md) · [Supplies and I01](stage-reports/supplies.md) · [Seeded results](evidence/summary.json)

The supplies supplement exercises one working-space request at Catherby. Its six seeded lockstep runs each verified the saved account. They include five successful handoffs and one expected refusal. The main quest and adjacent pairs retain their own qualification requirements. [Plan](suite.json) · [Checks](adapter.py) · [Qualification rules](../../../../../docs/agents/script-project.md#run-and-replay-a-campaign)

Replay one case per disposable world from the repository root. Choose `clean`, `full`, `one-short`, `exact`, `one-extra` or `protected`. [Plan](suite.json)

```sh
python3 -B control/bench/script-project/main.py run control/bench/projects/death-plateau/capacity/suite.json supplies "$(mktemp -d)/run" --engine . --lockstep --seed 228 --case full
```

## Denulth with a full backpack

[Report and rerun](stage-reports/report.md) · [I01 and Q01 proof](report/evidence/full-report/receipt.json) · [Inputs and checksums](report/evidence/full-report/summary.json)

The report fixture uses both outstanding documents and 26 other protected slots. It invokes the quest twice on the same account and verifies two actual saves. [Checks](report/adapter.py)

```sh
python3 -B control/bench/script-project/main.py run control/bench/projects/death-plateau/capacity/report/suite.json report "$(mktemp -d)/run" --engine . --lockstep --seed 228 --case full-report
```

The current fixtures carry Harold’s initial purse and settled wager at their respective checkpoints. The [historical receipts and seed differences](../test-reports/I01.md#current-seed-differences) identify the earlier isolated inventory tests. The commands above select today’s fixture definitions.
