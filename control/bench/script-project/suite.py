"""Project manifests, issue rendering, and deterministic fixture plans."""

import itertools
import json
from pathlib import Path
import random
import re
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[3]
ID = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
GATE = 10


def require(condition, message):
    if not condition:
        raise ValueError(message)


def load(path):
    return json.loads(path.read_text())


def write(path, data):
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")


def text(value):
    return isinstance(value, str) and bool(value.strip())


def slug(value):
    return isinstance(value, str) and bool(ID.fullmatch(value))


def repo_path(value):
    return text(value) and not Path(value).is_absolute() and ".." not in Path(value).parts


def scenario_ids():
    contract = ROOT / "docs/agents/fleet-desk-bench-suite.md"
    result = re.findall(r"^\| ([A-Z]\d\d) · ", contract.read_text(), re.MULTILINE)
    require(result and len(set(result)) == len(result), "Invalid scenario IDs in the bench contract")
    return result


def validate_spec(spec):
    require(isinstance(spec, dict), "Expected a project object")
    require(slug(spec.get("slug")), "Project slug must use lowercase words separated by hyphens")
    for field in ("title", "goal"):
        require(text(spec.get(field)), f"Supply a project {field}")
    require(spec.get("kind") in ("quest", "activity"), "Project kind must be quest or activity")
    require(repo_path(spec.get("script")), "Supply the normal script entry point as a repository path")
    sources = spec.get("sources")
    require(isinstance(sources, list) and sources and all(text(source) for source in sources),
            "List the sources for the script contract")
    files = spec.get("checksumFiles", [])
    require(isinstance(files, list) and all(repo_path(file) for file in files),
            "Checksum files must be repository-relative paths")
    helpers = spec.get("adapterFiles", [])
    require(isinstance(helpers, list) and all(repo_path(file) for file in helpers),
            "Adapter files must be relative to the project directory")
    checkpoints = spec.get("checkpoints")
    require(isinstance(checkpoints, list) and checkpoints, "Declare at least one checkpoint")
    ids = []
    for checkpoint in checkpoints:
        require(isinstance(checkpoint, dict), "Expected a checkpoint object")
        key = checkpoint.get("id")
        require(slug(key) and key != "end-to-end", "Invalid or reserved checkpoint ID")
        ids.append(key)
        for field in ("entry", "effect", "resume"):
            require(text(checkpoint.get(field)), f"{key} needs {field}")
        require(checkpoint.get("kind") in ("prep", "journal", "scene", "work", "setup", "finish"),
                f"{key} needs a checkpoint kind")
    require(len(set(ids)) == len(ids), "Checkpoint IDs must be unique")
    for checkpoint in checkpoints:
        successors = checkpoint.get("next")
        require(isinstance(successors, list) and all(slug(key) and key in ids for key in successors),
                f"{checkpoint['id']} has unknown successors")
        require(len(set(successors)) == len(successors), f"{checkpoint['id']} repeats a successor")


def cohort_layout(spec):
    steps = spec["checkpoints"]
    cohorts = {step["id"]: ([step["id"]], step["entry"]) for step in steps}
    for step in steps:
        for successor in step["next"]:
            cohorts[f"{step['id']}--{successor}"] = ([step["id"], successor], step["entry"])
    cohorts["end-to-end"] = (["completion"], steps[0]["entry"])
    return cohorts


def bootstrap(spec, projects):
    validate_spec(spec)
    scenarios = scenario_ids()
    manifest = dict(spec, version=1, cohorts={})
    for key, (steps, _) in cohort_layout(spec).items():
        manifest["cohorts"][key] = {
            "steps": steps,
            "coverage": dict.fromkeys(scenarios, None),
            "cases": [dict(id="clean", outcome="pass", fixture=None, scenarios=[],
                           checks=[f"handoff-{index}" for index in range(1, len(steps) + 1)],
                           reloadChecks=["saved-checkpoint"])],
        }
    project = projects / spec["slug"]
    require(not project.exists(), f"Project already exists at {project}")
    projects.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=projects) as scratch:
        staging = Path(scratch) / spec["slug"]
        staging.mkdir()
        write(staging / "suite.json", manifest)
        (staging / "ISSUE.md").write_text(issue_body(manifest))
        (staging / "adapter.py").write_text((Path(__file__).parent / "adapter.py.in").read_text())
        (staging / "README.md").write_text(
            f"# {spec['title']}\n\n{spec['goal']}\n\n"
            "## Handoff\n\n"
            "- Tracking issue and branch are pending publication.\n"
            "- [Contract, fixture inputs, and coverage](suite.json)\n"
            "- [Initial issue body and replay commands](ISSUE.md)\n"
            "- [Adapter, fault cases, and receipt contract](../../../../docs/agents/script-project.md)\n"
            "- Link each stage postmortem under `stage-reports/` from its row in the tracking issue.\n"
            "- Publish one Markdown report per executed test under `test-reports/` and link it in the tracking issue.\n"
        )
        staging.rename(project)
    return project


def cell(value):
    return value.replace("|", "&#124;").replace("\n", "<br>")


def issue_body(spec):
    validate_spec(spec)
    catalog = {step["id"]: step for step in spec["checkpoints"]}
    base = f"control/bench/projects/{spec['slug']}/suite.json"
    command = f"python3 control/bench/script-project/main.py"
    stage_heading = "Journal and scene stages" if spec["kind"] == "quest" else "Activity checkpoints"
    grouped_rows = {
        "Preparation and supply checkpoints": [],
        stage_heading: [],
        "Overlapping checkpoint pairs": [],
        "Completion and rerun": [],
    }
    for key, (steps, entry) in cohort_layout(spec).items():
        if key == "end-to-end":
            kind, effects, passes = "lifecycle", spec["goal"], "—"
        else:
            kind = catalog[key]["kind"] if key in catalog else "pair"
            effects = " → ".join(catalog[step]["effect"] for step in steps)
            passes = f"0/{GATE}"
        heading = {
            "prep": "Preparation and supply checkpoints",
            "pair": "Overlapping checkpoint pairs",
            "finish": "Completion and rerun",
            "lifecycle": "Completion and rerun",
        }.get(kind, stage_heading)
        grouped_rows[heading].append(
            f"| `{key}` | 🟡 Pending | {kind} | {cell(entry)} | {cell(effects)} | {passes} | 0 | 0 | — | — |"
        )
    table_header = (
        "| Cohort | Status | Kind | Seeded entry | Required observations in order | Fresh passes | Expected blocks | Failures | Evidence | Stage report |\n"
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |"
    )
    tables = "\n\n".join(
        f"### {heading}\n\n{table_header}\n" + "\n".join(rows) for heading, rows in grouped_rows.items() if rows
    )
    source_links = "\n".join(f"- {source}" for source in spec["sources"])
    return f"""## Script goal

{spec['goal']}

Use the normal entry point at `{spec['script']}`.

## Context and sources

{source_links}

Replace this note with links pinned to the published suite, its development branch, and its local setup guide.

## Readiness

| Gate | Status | Evidence |
| --- | --- | --- |
| Local verification | 🟡 Pending | — |
| Release verification | 🟡 Pending | — |

**Status** · 🟢 Passed the applicable gate · 🟡 Pending, ready, running, or waiting · 🔴 Failed, reset, or blocked

{tables}

Link the run JSON in **Evidence** and the Markdown postmortem in **Stage report** on the same row. Use `stage-reports/<cohort-id>.md` for the report. For each test, explain the sourced runtime condition it represents, how the fixture creates it, the expected recovery, and the exact observed outcome. Describe earlier failures, the recorded cause, and what the retest verified.

Run paired checkpoints after their individual cohorts pass on the same candidate. Record both handoffs under one controller invocation.

## Coverage and replay

Use the applicability matrix in `suite.json` to track each shared scenario. Link known failures to durable fixture seeds and record the first missing effect. Start with one selected cohort and keep failures, expected blocks, and interruptions visible.

```sh
{command} list {base}
{command} plan {base} <cohort> --seed <seed>
{command} run {base} <cohort> /tmp/{spec['slug']}-bench --engine /path/to/packed-engine
```

## Test reports

Link one Markdown report per executed test under `test-reports/`, including the clean control. Add results from later checkpoints and pairs to the same report for that test. Link the run JSON for each result.

| Test | Report |
| --- | --- |
| Clean control | 🟡 Pending |

## Evidence and readiness

- [ ] Verify death and catastrophic loss recovery in one invocation, including repeated deaths, replacement supplies and the next handoff. Exiting on death fails this check.
- [ ] Verify there is no scheduled timeout in the script or gameplay harness. Confirm a delayed effect still advances the run.
- [ ] Record the candidate commit, script and helper checksums, engine revision, and receipt links. Update the stage report and the reports for the tests that ran.
- [ ] Verify all required individual cohorts and adjacent pairs with ten fresh accounts on one candidate. Record expected blocks separately.
- [ ] Run the local `end-to-end` cohort and verify completion, clean stop or next work cycle, and safe rerun.
- [ ] Record local readiness and the user-directed Fleet Desk or production verification separately.
"""


def variant_matrix(case, rng):
    dimensions = case.get("dimensions", {})
    excluded = case.get("exclude", [])
    require(isinstance(dimensions, dict) and all(slug(name) and isinstance(values, list) and values
            and all(text(value) for value in values) and len(set(values)) == len(values)
            for name, values in dimensions.items()), "Dimensions need unique string values")
    require(isinstance(excluded, list) and all(isinstance(rule, dict) and rule and
            all(name in dimensions and value in dimensions[name] for name, value in rule.items())
            for rule in excluded), "Exclusions must name values from declared dimensions")
    names = sorted(dimensions)
    size = 1
    for name in names:
        size *= len(dimensions[name])
    require(size <= 8192, "Split this fixture into smaller sets of legal dimensions")
    legal = [values for values in itertools.product(*(dimensions[name] for name in names))
             if not any(all(values[names.index(name)] == value for name, value in rule.items())
                        for rule in excluded)]
    require(legal, "All fixture variants are excluded")
    rng.shuffle(legal)

    def obligations(values):
        labels = tuple(zip(names, values))
        return set(itertools.combinations(labels, min(2, len(labels))))

    options = [(values, obligations(values)) for values in legal]
    uncovered = set().union(*(pairs for _, pairs in options))
    selected = []
    while uncovered:
        values, pairs = max(options, key=lambda option: len(option[1] & uncovered))
        selected.append(values)
        uncovered -= pairs
    return [dict(zip(names, values)) for values in selected]


def nonempty_strings(values):
    return isinstance(values, list) and bool(values) and all(text(value) for value in values)


def plan(spec, key, seed):
    validate_spec(spec)
    expected = cohort_layout(spec)
    require(spec.get("version") == 1 and isinstance(spec.get("cohorts"), dict), "Invalid suite manifest")
    require(key in expected and key in spec["cohorts"], f"Unknown cohort {key}")
    cohort = spec["cohorts"][key]
    require(isinstance(cohort, dict), f"{key} is not a cohort definition")
    require(cohort.get("steps") == expected[key][0], f"{key} must retain its declared handoff order")
    required = set(scenario_ids())
    coverage = cohort.get("coverage")
    require(isinstance(coverage, dict) and set(coverage) == required, "Review all bench scenario IDs")
    unresolved = [name for name, status in coverage.items()
                  if status != "apply" and not (isinstance(status, dict) and text(status.get("inapplicable")))]
    require(not unresolved, f"{key} has unresolved applicability: {', '.join(unresolved)}")
    applicable = {name for name, status in coverage.items() if status == "apply"}
    cases = cohort.get("cases")
    require(isinstance(cases, list) and cases, f"{key} needs fixture cases")
    rng = random.Random(seed)
    rows = []
    ids = set()
    covered = set()
    for case in cases:
        require(isinstance(case, dict), f"{key} has an invalid fixture case")
        name = case.get("id")
        require(slug(name) and name not in ids, f"{key} has an invalid or duplicate fixture ID")
        ids.add(name)
        require(isinstance(case.get("fixture"), dict), f"{key}/{name} has no runnable fixture")
        require(case.get("outcome") in ("pass", "block"), f"{key}/{name} has an invalid outcome")
        if case["outcome"] == "block":
            require(text(case.get("reason")), f"{key}/{name} needs a specific block reason")
        scenarios = case.get("scenarios")
        require(isinstance(scenarios, list) and all(text(value) and value in applicable for value in scenarios),
                f"{key}/{name} lists scenarios outside its applicable coverage")
        covered.update(scenarios)
        for field in ("checks", "reloadChecks"):
            require(nonempty_strings(case.get(field)), f"{key}/{name} needs {field}")
        for dimensions in variant_matrix(case, rng):
            rows.append(dict(case, values=dimensions))
    require(applicable == covered, f"{key} is missing cases for {', '.join(sorted(applicable - covered))}")
    require(any(row["outcome"] == "pass" and not row["scenarios"] for row in rows),
            f"{key} needs a clean control")
    passing = [row for row in rows if row["outcome"] == "pass"]
    target = 1 if key == "end-to-end" else GATE
    while len(passing) < target:
        replay = rng.choice(passing)
        rows.append(replay)
        passing.append(replay)
    rng.shuffle(rows)
    seeds = rng.sample(range(1, 2**48), len(rows))
    return [dict(row, seed=row_seed, steps=cohort["steps"]) for row, row_seed in zip(rows, seeds)]
