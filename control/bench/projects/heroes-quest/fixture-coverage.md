# Heroes’ Quest fixture inventory

Run the [inventory](fixture_coverage.py) from the repository root to check which [suite](suite.json) cases can construct a starting save. The command uses the [campaign planner](../../script-project/suite.py) and calls [seed_config](adapter.py) for every planned variant. It launches no worlds and awards no gameplay or qualification credit.

```sh
project=control/bench/projects/heroes-quest
python3 -B "$project/fixture_coverage.py" --help
python3 -B "$project/fixture_coverage.py"
python3 -B "$project/item_fallbacks.py"
python3 -B "$project/fixture_coverage.py" --seed 193 --json > ../heroes-fixture-coverage.json
python3 -B -m unittest discover -s "$project" -p test_fixture_coverage.py
```

The default campaign seed is 193. The summary separates individual stages, adjacent pairs and end-to-end setups. `declared` counts case definitions and `planned` counts variants after expansion. `seeded` counts configurations returned by the adapter. `fullySeeded` counts cohorts with a configuration for every variant.

| Field | Meaning |
| --- | --- |
| `missingSources` | An I02 source has an explicit placeholder and the adapter rejects it as pending. |
| `pendingTests` | A named scenario probe awaits its fixture and the adapter rejects it as pending. |
| `errors` | A plan failed, a supported seed failed, an unexpected exception occurred or a placeholder produced a save. |

Use `--json` to inspect each cohort’s `pending` and `errors` lists. Each seed entry includes the case ID, fixture seed, scenarios, reason and any supply target. Unexpected failures also print to standard error and return a nonzero exit code. Expected pending cases alone permit a zero exit code. Review the [gameplay checks](checks.md) separately.

## Compare setup and source counts

Use [the source index](item-fallbacks.md#source-index) for counts of ordered I02 cases. One item can have several sources and appear in several cohorts. The [planner](../../script-project/suite.py) also expands gang and other dimensions and includes non-supply scenarios, so a cohort’s planned count measures all fixture variants. [The table generator](item_fallbacks.py) checks for drift by default. After changing the manifest, preserve any retired evidence in the history section, run `python3 -B control/bench/projects/heroes-quest/item_fallbacks.py --write` and review the diff.

See [local replay](README.md#local-replay) for fresh stage runs and [ice-kit checks](README.md#ice-kit-checks) for one diagnostic. A pair requires current results for both individual stages even when a fixture seed selects a single case.
