"""Project manifests, issue rendering, and deterministic fixture plans."""

import itertools
import json
from pathlib import Path
import random
import re
import shlex
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[3]
ID = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
HANDOFF = "## Agent handoff — start here"
HANDOFF_FIELDS = ("Baseline", "Working branch", "Last verified", "Next assignment", "Acceptance criteria",
                  "Remaining work", "Local replay", "Required checks", "Update rule")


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
    validate_fallbacks(spec)
    if 'dependencyScopes' in spec:
        policy = spec['dependencyScopes']
        require(isinstance(policy, dict) and set(policy) <= {'stopEnv', 'stages', 'groups', 'always'}
                and isinstance(policy.get('stopEnv'), str)
                and re.fullmatch(r'[A-Z][A-Z0-9_]*', policy['stopEnv']), 'Invalid dependency scope policy')
        scoped = policy.get('stages')
        groups = policy.get('groups', {})
        require(isinstance(scoped, dict) and scoped and set(scoped) <= set(ids)
                and isinstance(groups, dict) and all(slug(g) for g in groups), 'Unknown dependency scope')
        for files in [*scoped.values(), *groups.values()]:
            require(isinstance(files, list) and all(name in helpers for name in files)
                    and len(files) == len(set(files)), 'Undeclared or duplicate adapter dependency')
        always = policy.get('always', [])
        require(isinstance(always, list) and all(text(n) and '#' in n for n in always),
                'Invalid shared dependency')


def cohort_layout(spec):
    steps = spec["checkpoints"]
    cohorts = {step["id"]: ([step["id"]], step["entry"]) for step in steps}
    for step in steps:
        for successor in step["next"]:
            cohorts[f"{step['id']}--{successor}"] = ([step["id"], successor], step["entry"])
    cohorts["end-to-end"] = (["completion"], steps[0]["entry"])
    return cohorts


def validate_fallbacks(spec):
    if spec.get("version") == 2:
        require("itemFallbacks" in spec, "Version 2 suites require itemFallbacks")
    rows = spec.get("itemFallbacks", [])
    require(isinstance(rows, list), "itemFallbacks must be a list")
    cohorts = cohort_layout(spec)
    cases = set()
    items = set()
    for row in rows:
        require(isinstance(row, dict), "Expected an item fallback object")
        key = row.get("cohort")
        require(text(key) and key in cohorts, f"Unknown item fallback cohort {key}")
        require(type(row.get("itemId")) is int and row["itemId"] >= 0, f"{key} needs a nonnegative itemId")
        require(type(row.get("count")) is int and row["count"] > 0, f"{key} needs a positive count")
        for field in ("item", "resolver", "limits", "handoff"):
            require(text(row.get(field)), f"{key} item fallback needs {field}")
        item = (key, row["itemId"])
        require(item not in items, f"{key} repeats item {row['itemId']}")
        items.add(item)
        sources = row.get("sources")
        require(isinstance(sources, list) and sources, f"{key} needs ranked sources for {row['item']}")
        ids = set()
        for source in sources:
            require(isinstance(source, dict), f"{key} needs a source object")
            name = source.get("id")
            require(slug(name) and name not in ids, f"{key} invalid or duplicate source ID {name}")
            ids.add(name)
            for field in ("requires", "fault"):
                require(text(source.get(field)), f"{key}/{name} needs {field}")
            case = source.get("case")
            require(slug(case) and case != "clean" and (key, case) not in cases,
                    f"{key}/{name} needs a unique I02 case ID")
            cases.add((key, case))


def fallback_sources(spec, key):
    for row in spec.get("itemFallbacks", []):
        if row["cohort"] == key:
            for source in row["sources"]:
                yield row, source


def bootstrap(spec, projects):
    validate_spec(spec)
    scenarios = scenario_ids()
    manifest = dict(spec, version=2, itemFallbacks=spec.get("itemFallbacks", []), cohorts={})
    for key, (steps, _) in cohort_layout(spec).items():
        cohort = manifest["cohorts"][key] = {
            "steps": steps,
            "coverage": dict.fromkeys(scenarios, None),
            "cases": [dict(id="clean", outcome="pass", fixture=None, scenarios=[],
                           checks=[f"handoff-{index}" for index in range(1, len(steps) + 1)],
                           reloadChecks=["saved-checkpoint"])],
        }
        for _, source in fallback_sources(manifest, key):
            cohort["coverage"]["I02"] = "apply"
            cohort["cases"].append(dict(
                id=source["case"], outcome="pass", fixture=None, scenarios=["I02"],
                checks=[f"source-{source['id']}", "required-items"], reloadChecks=["saved-checkpoint"],
            ))
    project = projects / spec["slug"]
    require(not project.exists(), f"Project already exists at {project}")
    projects.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=projects) as scratch:
        staging = Path(scratch) / spec["slug"]
        staging.mkdir()
        write(staging / "suite.json", manifest)
        suite_path = project / "suite.json"
        (staging / "ISSUE.md").write_text(issue_body(manifest, suite_path))
        (staging / "adapter.py").write_text((Path(__file__).parent / "adapter.py.in").read_text())
        (staging / "README.md").write_text(
            f"# {spec['title']}\n\n{spec['goal']}\n\n"
            "## Agent handoff — start here\n\n"
            "Link the tracking issue, working branch and published commit here before handoff. "
            "Resume from the live issue’s first section. Update it in place after every assignment and merge. "
            "Keep the original evidence below it.\n\n"
            f"From the repository root, list the project checkpoints with "
            f"`python3 control/bench/script-project/main.py list {suite_argument(suite_path)}`.\n\n"
            "- [Contract, fixture inputs, and coverage](suite.json)\n"
            "- [Initial issue draft](ISSUE.md) · [Mandatory handoff](../../../../docs/agents/script-project.md#mandatory-agent-handoff)\n"
            "- [Declare checkpoint inputs and verify retained results](../../../../docs/agents/scoped-validation.md)\n"
            "- [Adapter, fault cases, and receipt contract](../../../../docs/agents/script-project.md)\n"
            "- Link each stage postmortem under `stage-reports/` from its row in the tracking issue.\n"
            "- Publish one Markdown report per executed test under `test-reports/` and link it in the tracking issue.\n"
        )
        staging.rename(project)
    return project


def cell(value):
    return value.replace("|", "&#124;").replace("\n", "<br>")


def fallback_rows(spec):
    rows = []
    for item in spec.get("itemFallbacks", []):
        for rank, source in enumerate(item["sources"], 1):
            fields = [
                f"`{item['cohort']}`", f"{item['item']} (`{item['itemId']}`) × {item['count']}",
                f"{item['resolver']} · {item['limits']}", f"{rank}. `{source['id']}`",
                source["requires"], source["fault"], f"`{source['case']}`", item["handoff"], "🟡 Pending",
            ]
            rows.append("| " + " | ".join(map(cell, fields)) + " |")
    return "\n".join(rows) or "| Pending item review | — | — | — | — | — | — | — | 🟡 Pending |"


def suite_argument(path):
    path = Path(path).resolve()
    return shlex.quote(str(path.relative_to(ROOT) if path.is_relative_to(ROOT) else path))


def validate_handoff(body):
    """Check the live issue's opening section without running untrusted commands."""
    body = body.strip().replace("\r\n", "\n")
    require(body.startswith(HANDOFF + "\n"), f"Start the issue with {HANDOFF}")
    require(body.splitlines().count(HANDOFF) == 1, "Keep one agent handoff at the top of the issue")
    header = body.partition("\n## ")[0]
    pattern = r"(?m)^\*\*(" + "|".join(HANDOFF_FIELDS) + r")\*\*"
    parts = re.split(pattern, header)
    require(parts[1::2] == list(HANDOFF_FIELDS),
            "Include these handoff fields once in order: " + ", ".join(HANDOFF_FIELDS))
    fields = dict(zip(parts[1::2], parts[2::2]))
    for name, content in fields.items():
        require(content.strip() and not re.search(r"\b(?:TODO|TBD|FIXME)\b", content, re.I),
                f"Complete the handoff field {name}")
    require(re.search(r"\b[0-9a-f]{40}\b", fields["Baseline"], re.I), "Baseline needs the full commit SHA")
    blocks = re.findall(r"(?ms)^```(?:sh|bash|shell)\s*\n(.*?)^```[ \t]*$", fields["Local replay"])
    require(any(line.strip() and not line.lstrip().startswith("#") for block in blocks for line in block.splitlines()),
            "Local replay needs a fenced shell command")
    require(not re.search(r"<(?:cohort|seed|slug|path|branch)>|/path/to/", fields["Local replay"]),
            "Replace example arguments with a runnable local replay")
    for key, terms in (("Required checks", ("audit", "no scheduled timeout", "death", "catastrophic loss",
                                           "without relaunch", "I02", "higher-priority sources unavailable")),
                       ("Update rule", ("assignment", "merge", "preserve"))):
        value = " ".join(fields[key].lower().split())
        for term in terms:
            require(term.lower() in value, f"{key} must include {term}")


def issue_body(spec, suite_path=None):
    validate_spec(spec)
    catalog = {step["id"]: step for step in spec["checkpoints"]}
    base = suite_argument(suite_path or ROOT / f"control/bench/projects/{spec['slug']}/suite.json")
    command = "python3 control/bench/script-project/main.py"
    first = spec["checkpoints"][0]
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
            passes = "0"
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
    return f"""{HANDOFF}

**Baseline** TODO Link the canonical branch and the full published commit containing this project.

**Working branch** TODO Name the branch to resume or create, its base and any open PR.

**Last verified** TODO Record the tested revision, results, evidence and blockers. At kickoff, distinguish scaffolding from gameplay.

**Next assignment** Observe `{first['id']}` in local gameplay, then write its checkpoint and fault cases. Declare `dependencyScopes` and wire the cases to the adapter for `{spec['script']}`.

**Acceptance criteria** Verify the clean control and every applicable case and planned variant in a fresh campaign on matching checkpoint inputs. Record expected blocks separately.

- **Entry** {first['entry']}
- **Effect** {first['effect']}
- **Resume** {first['resume']}

**Remaining work** First resolve the item dependencies and ordered I02 cases below. Verify the individual checkpoints, then eligible pairs, end-to-end completion and safe rerun. Track release verification separately.

**Local replay** From the repository root with Python 3, confirm the manifest lists `{first['id']}`. This inspection works before gameplay fixtures are wired. Record the tested gameplay command and seed once ready.

```sh
{command} list {base}
```

**Required checks** Keep structured audit logs from the first checkpoint. Use no scheduled timeout. Prove same-run death and catastrophic loss recovery without relaunch. Isolate every I02 source with higher-priority sources unavailable.

**Update rule** Refresh this section in place after every assignment and merge, including blocked or interrupted work. Preserve prior evidence below.

## Script goal

{spec['goal']}

Use the normal entry point at `{spec['script']}`.

## Context and sources

{source_links}

Replace this note with links pinned to the published suite, its development branch, and its local setup guide.

## Checkpoint test tasks

Use [observed gameplay](https://github.com/notdiogenes/rs-sdk/blob/main/docs/agents/script-project.md#write-checkpoint-test-tasks-from-gameplay) to write the tasks below. Link each task to its fixture and scenario IDs in `suite.json`. Include the legal starting state, the exact trigger or fault order, the expected game effect and recovery, and what to prove after reload. Turn new failures into named cases. Give any timing-sensitive repeat an observable purpose.

| Checkpoint or pair | Gameplay evidence | Fixture and trigger | Required effect, recovery and reload proof | Status and receipt |
| --- | --- | --- | --- | --- |
| | | | | 🟡 Pending |

## Item fallback specifications

List every required item, replacement and dependency, including fees, tools and ingredients. Give each usable source a row in priority order. Link the game evidence for eligibility, exclusions and single-source limits. Mark each shared helper **reuse**, **extend** or **new** and link its implementation and regression tests. [Fallback workflow](https://github.com/notdiogenes/rs-sdk/blob/main/docs/agents/script-project.md#specify-and-test-item-fallbacks) · [Requirement planner](https://github.com/notdiogenes/rs-sdk/blob/main/control/requirements.ts) · [Shared supplies](https://github.com/notdiogenes/rs-sdk/blob/main/control/tasks/supply-requirements.ts)

| Cohort | Item, ID × count | Shared resolver and limits | Rank and source ID | Prerequisites and proof | Forced condition | I02 case | Required handoff | Status and receipt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
{fallback_rows(spec)}

If no items are required, replace the pending row with a sourced explanation.

## Readiness

| Gate | Status | Evidence |
| --- | --- | --- |
| Local verification | 🟡 Pending | — |
| Release verification | 🟡 Pending | — |

**Status** · 🟢 Passed the applicable gate · 🟡 Pending, ready, running, or waiting · 🔴 Failed, reset, or blocked

Use [scoped validation](https://github.com/notdiogenes/rs-sdk/blob/main/docs/agents/scoped-validation.md) for every checkpoint. Compare the last passing inputs with the checkout. Keep unchanged results and show the previous count and first changed input on any row needing a rerun. Preserve failures and replays separately. Run a pair with `--qualified LEFT RIGHT` only after both individual results match their own current inputs. Verify both handoffs in one invocation.

{tables}

Link the run JSON in **Evidence** and the Markdown postmortem in **Stage report** on the same row. Use `stage-reports/<cohort-id>.md` for the report. For each test, explain the sourced runtime condition it represents, how the fixture creates it, the expected recovery, and the exact observed outcome. Describe earlier failures, the recorded cause, and what the retest verified.

## Coverage and replay

Use the applicability matrix in `suite.json` to track each shared scenario. Link known failures to durable fixture seeds and record the first missing effect. Start with one selected cohort and keep failures, expected blocks, and interruptions visible.

After wiring the first cohort and packing the engine in this checkout, record the actual seed and receipt directory. Use a fresh output path for each run.

```sh
{command} plan {base} {first['id']} --seed 123
{command} run {base} {first['id']} ../{spec['slug']}-bench --seed 123 --engine .
```

## Test reports

Link one Markdown report per executed test under `test-reports/`, including the clean control. Add results from later checkpoints and pairs to the same report for that test. Link the run JSON for each result.

| Test | Report |
| --- | --- |
| Clean control | 🟡 Pending |
| I02 · Item acquisition and replacement | 🟡 Pending · Link each source receipt in the table above |

## Evidence and readiness

- [ ] Validate the updated handoff with `check-handoff` and verify its local commands on the named checkout.
- [ ] Verify structured audit logs from entry through recovery, handoffs and terminal outcomes.
- [ ] Specify every feasible source and its dependencies per item. Reuse shared requirements, add missing sources globally with regression tests and link the changes here.
- [ ] Pass an `I02` case per source with earlier routes unavailable. Force depleted, missing and short stock, contention and single-source restock where applicable. Verify the exact remaining quantity and the next handoff in the same run. Link receipts for each row.
- [ ] Prove any no-source block separately. A temporary shortage, a stocked success or an expected block cannot satisfy a fallback case.
- [ ] Verify death and catastrophic loss recovery in one invocation, including repeated deaths, replacement supplies and the next handoff. Exiting on death fails this check.
- [ ] Verify there is no scheduled timeout in the script or gameplay harness. Confirm a delayed effect still advances the run.
- [ ] Declare stage dependencies, check actual SDK calls and record the inputs responsible for each reset. Verify both parents before a pair.
- [ ] Record the candidate commit, script and helper checksums, engine revision, and receipt links. Update the stage report and the reports for the tests that ran.
- [ ] Verify the clean control and every applicable case and planned variant for each required checkpoint and pair. Record expected blocks separately.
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


def plan(spec, key, seed, *, legacy=False):
    validate_spec(spec)
    expected = cohort_layout(spec)
    require(spec.get("version") in (1, 2) and isinstance(spec.get("cohorts"), dict), "Invalid suite manifest")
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
    sources = {source["case"]: (item, source) for item, source in fallback_sources(spec, key)}
    # Historical v1 suites predate the item inventory. Keep their receipts replayable.
    if "I02" in applicable and "itemFallbacks" in spec:
        require(sources, f"{key} needs itemFallbacks for I02")
    if sources:
        require("I02" in applicable, f"{key} must apply I02 for its item fallbacks")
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
        if name in sources:
            item, source = sources[name]
            require(case["outcome"] == "pass" and "I02" in scenarios,
                    f"{key}/{name} needs a passing I02 case for {source['id']}")
            require({f"source-{source['id']}", "required-items"}.issubset(case["checks"]),
                    f"{key}/{name} needs source and required-items checks")
            case = dict(case, supplyTarget={"id": item["itemId"], "count": item["count"], "source": source["id"]})
        for dimensions in variant_matrix(case, rng):
            rows.append(dict(case, values=dimensions))
    require(applicable == covered, f"{key} is missing cases for {', '.join(sorted(applicable - covered))}")
    missing = sources.keys() - ids
    require(not missing, f"{key} missing I02 cases: {', '.join(sorted(missing))}")
    require(any(row["outcome"] == "pass" and not row["scenarios"] for row in rows),
            f"{key} needs a clean control")
    if legacy and key != "end-to-end":
        # Reconstruct the original seeds when inspecting or replaying an archived ten-pass campaign.
        passing = [row for row in rows if row["outcome"] == "pass"]
        while len(passing) < 10:
            replay = rng.choice(passing)
            rows.append(replay)
            passing.append(replay)
    rng.shuffle(rows)
    seeds = rng.sample(range(1, 2**48), len(rows))
    return [dict(row, seed=row_seed, steps=cohort["steps"]) for row, row_seed in zip(rows, seeds)]
