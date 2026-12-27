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
HANDOFF_FIELDS = ("Next assignment", "Goal", "Baseline", "Working branch", "Acceptance criteria",
                  "Local replay", "Required checks", "Update rule")
LEGACY_HANDOFF_FIELDS = ("Baseline", "Working branch", "Last verified", "Next assignment",
                         "Acceptance criteria", "Remaining work", "Local replay", "Required checks", "Update rule")
ISSUE_SECTIONS = ("Stage and pair status", "Open test tasks and fallback gaps", "Release status",
                  "Evidence and history")
STATUS_HEADER = "| Checkpoint or pair | Status | Required handoff or blocker | Verified / planned | Report |"
STATUSES = ("🟡 Planned", "🟡 Ready", "🟡 Running", "🟢 Qualified", "🔴 Failed",
            "🔴 Blocked", "🟡 Needs recheck")



def require(condition, message):
    if not condition:
        raise ValueError(message)


def diagnostic_status(passed, targets, observed):
    """Missing exploratory evidence never overrides the case contract or release gate."""
    targets = set(targets)
    gaps = sorted(targets.difference(observed))
    return dict(correctness="PASS" if passed else "FAIL",
                status="FAIL" if not passed else "COVERAGE GAP" if gaps else "PASS",
                coverageTargets=sorted(targets), coverageGaps=gaps)


def load(path):
    return json.loads(path.read_text())


def load_suite(path):
    spec = load(path)
    # A sidecar lets a running project narrow an inherited inventory while keeping its original fixtures.
    policy_path = path.with_suffix(".sources.json")
    if not policy_path.exists():
        return spec
    validate_spec(spec)
    policies = load(policy_path)
    require(isinstance(policies, dict) and policies, "Expected source policies keyed by cohort")
    for key, choices in policies.items():
        items = {str(row["itemId"]): row for row in spec.get("itemFallbacks", []) if row["cohort"] == key}
        require(items and isinstance(choices, dict) and choices and choices.keys() <= items.keys(),
                f"{key} has unknown or missing item source policies")
        deferred_cases = set()
        for item_id, choice in choices.items():
            row = items[item_id]
            require("sourceCoverage" not in row and isinstance(choice, dict),
                    f"{key}/{item_id} already has a source policy or the policy is invalid")
            representatives = choice.get("representatives")
            reason = choice.get("candidateReason")
            require(isinstance(representatives, dict) and text(reason)
                    and representatives.keys() <= {source["id"] for source in row["sources"]},
                    f"{key}/{item_id} needs known representatives and a reason for deferred candidates")
            row["sourceCoverage"] = "behavior"
            for source in row["sources"]:
                if source["id"] in representatives:
                    source["behavior"] = representatives[source["id"]]
                else:
                    deferred_cases.add(source.pop("case"))
                    source["candidateReason"] = reason
        cohort = spec["cohorts"][key]
        for case in cohort["cases"]:
            if case["id"] in deferred_cases:
                require(case["scenarios"] == ["I02"], f"{key}/{case['id']} also covers another scenario")
        cohort["cases"] = [case for case in cohort["cases"] if case["id"] not in deferred_cases]
    validate_spec(spec)
    return spec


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
        policy = row.get("sourceCoverage")
        require(policy in (None, "behavior"), f"{key}/{row['itemId']} has unknown source coverage")
        behaviors = set()
        ids = set()
        for source in sources:
            require(isinstance(source, dict), f"{key} needs a source object")
            name = source.get("id")
            require(slug(name) and name not in ids, f"{key} invalid or duplicate source ID {name}")
            ids.add(name)
            require(text(source.get("requires")), f"{key}/{name} needs requires")
            if "pickupEvidence" in source:
                require(policy == "behavior" and text(source["pickupEvidence"]),
                        f"{key}/{name} needs a pickup-only evidence reference")
            if policy == "behavior":
                if "case" not in source:
                    require(text(source.get("candidateReason")), f"{key}/{name} needs a candidate reason")
                    continue
                behavior = source.get("behavior")
                require(slug(behavior) and behavior not in behaviors,
                        f"{key}/{name} needs one representative per distinct behavior")
                behaviors.add(behavior)
                require("candidateReason" not in source, f"{key}/{name} cannot be both candidate and representative")
            require(text(source.get("fault")), f"{key}/{name} needs fault")
            case = source.get("case")
            require(slug(case) and case != "clean" and (key, case) not in cases,
                    f"{key}/{name} needs a unique I02 case ID")
            cases.add((key, case))


def fallback_sources(spec, key):
    for row in spec.get("itemFallbacks", []):
        if row["cohort"] == key:
            for source in row["sources"]:
                if "case" in source:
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
            "Develop one wired case with `--lockstep --case clean`. Quests default to lockstep. "
            "For final qualification run the full cohort with `--realtime` and no case or seed filters. "
            "[Clock selection and qualification](../../../../docs/agents/lockstep.md#choose-the-clock)\n\n"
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
    routes = {}
    for item in spec.get("itemFallbacks", []):
        for rank, source in enumerate(item["sources"], 1):
            key = (item["itemId"], source["id"], item["resolver"], source["requires"])
            route = routes.setdefault(key, (item["item"], []))
            qualification = ""
            if item.get("sourceCoverage") == "behavior":
                if "case" in source:
                    qualification = f" · representative `{source['case']}`"
                else:
                    qualification = " · candidate"
            route[1].append(f"`{item['cohort']}` ({rank}){qualification}")
    rows = []
    for (item_id, source_id, resolver, eligibility), (name, uses) in routes.items():
        fields = [f"{name} (`{item_id}`)", f"`{source_id}`", f"{resolver} · {eligibility}", ", ".join(uses)]
        rows.append("| " + " | ".join(map(cell, fields)) + " |")
    return "\n".join(rows)


def suite_argument(path):
    path = Path(path).resolve()
    return shlex.quote(str(path.relative_to(ROOT) if path.is_relative_to(ROOT) else path))


def validate_handoff(body, spec=None):
    """Check the live issue's opening section without running untrusted commands."""
    body = body.strip().replace("\r\n", "\n")
    require(body.startswith(HANDOFF + "\n"), f"Start the issue with {HANDOFF}")
    require(body.splitlines().count(HANDOFF) == 1, "Keep one agent handoff at the top of the issue")
    header = body.partition("\n## ")[0]
    modern = bool(re.search(r"(?m)^\*\*Goal\*\*", header)) or "## Stage and pair status" in body
    labels = HANDOFF_FIELDS if modern else LEGACY_HANDOFF_FIELDS
    pattern = r"(?m)^\*\*(" + "|".join(labels) + r")\*\*"
    parts = re.split(pattern, header)
    require(parts[1::2] == list(labels),
            "Include these handoff fields once in order: " + ", ".join(labels))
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

    if modern:
        require(len(blocks) == 1, "Give one current replay command block")
        scratch = r"/workspace/scratch/|(?:\.\./[\w-]+\.[A-Za-z0-9]{8}/)|(?<![\w/])/tmp/[\w.-]+"
        require(not re.search(scratch, blocks[0]), "Use a fresh-checkout replay without hard-coded scratch paths")
        sections = re.findall(r"(?m)^## (.+)$", body)
        require([name for name in sections if name in ISSUE_SECTIONS] == list(ISSUE_SECTIONS),
                "Keep one of each issue section in template order")
        current = body.split("## Stage and pair status\n", 1)[1].split("\n## ", 1)[0]
        require(current.splitlines().count(STATUS_HEADER) == 1, "Use one current status table")
        stamp = re.search(r"(?m)^\*\*As of\*\* (.+)$", current)
        require(stamp and re.match(r"\d{4}-\d{2}-\d{2}\b", stamp[1]), "Date the current status snapshot")
        lines = current.split(STATUS_HEADER, 1)[1].splitlines()[2:]
        rows = []
        for line in lines:
            if line.startswith("|"):
                cells = [part.strip() for part in line.strip("|").split("|")]
                require(len(cells) == 5 and cells[0] and cells[1] in STATUSES,
                        "Use the template columns and named checkpoint statuses")
                rows.append(cells[0].strip("`").casefold())
        require(rows and len(rows) == len(set(rows)), "Use one status row per checkpoint or pair")
        if spec is not None:
            expected = set(cohort_layout(spec)) - {"end-to-end"}
            missing = ", ".join(sorted(expected - set(rows)))
            extra = ", ".join(sorted(set(rows) - expected))
            require(not (missing or extra),
                    f"Status rows must match the suite. Missing: {missing or 'none'}. Extra: {extra or 'none'}.")


def cohort_status_rows(spec):
    steps = {step["id"]: step for step in spec["checkpoints"]}
    rows = {}
    for key, (sequence, _) in cohort_layout(spec).items():
        if key == "end-to-end":
            continue
        effect = steps[sequence[-1]]["effect"]
        if len(sequence) == 2:
            effect = "Verify both handoffs. " + effect
        rows[key] = f"| `{key}` | 🟡 Planned | {cell(effect)} | — | — |"
    return rows


def issue_body(spec, suite_path=None):
    validate_spec(spec)
    template = ROOT / ".github/ISSUE_TEMPLATE/script-project.md"
    body = template.read_text().split("\n---\n", 1)[1].lstrip()
    first = spec["checkpoints"][0]
    base = suite_argument(suite_path or ROOT / f"control/bench/projects/{spec['slug']}/suite.json")
    rows = cohort_status_rows(spec)
    checkpoints = len(spec["checkpoints"])
    pairs = len(rows) - checkpoints
    body = body.replace("TODO Give the total declared checkpoints and adjacent pairs.",
                        f"{checkpoints} checkpoints · {pairs} adjacent pairs.")
    body = body.replace("| Current stage | 🟡 Planned | Replace with all checkpoint and pair rows from the suite | — | — |",
                        "\n".join(rows.values()))
    routes = fallback_rows(spec)
    if routes:
        body = body.replace("| Item review pending | — | — | — |", routes)
    sources = "\n".join(f"- {source}" for source in spec["sources"])
    suite_label = shlex.split(base)[0]
    body = body.replace("- Published project and suite TODO", f"- Suite manifest at `{suite_label}`\n{sources}")
    fields = {
        "Next assignment": (f"Seed a disposable local account at `{first['id']}` and observe its handoff. "
                            f"Write its cases and wire them to the adapter for `{spec['script']}`. "
                            "Run the clean case locally with `--lockstep --case clean`."),
        "Goal": spec["goal"],
        "Acceptance criteria": (f"Entry: {first['entry']}\n\n"
                                f"Effect: {first['effect']}\n\n"
                                f"Resume: {first['resume']}\n\n"
                                "For final qualification verify the clean control and all applicable planned cases " +
                                ("on matching inputs in a fresh complete quest campaign with "
                                 "`--lockstep --qualify-lockstep`; verify real-time-sensitive behavior at 400 ms."
                                 if spec["kind"] == "quest" else
                                 "on matching inputs in a fresh 400 ms campaign with `--realtime`.")),
        "Local replay": (f"Use Python 3 from the repository root to inspect `{first['id']}`. "
                         "Record the runnable seed and gameplay command after its cases are wired."),
    }
    for label, content in fields.items():
        body = re.sub(rf"(?m)^\*\*{label}\*\* .*$", lambda _: f"**{label}** {content}", body, count=1)
    return body.replace("# TODO Replace with a working local command.",
                        f"python3 control/bench/script-project/main.py list {base}")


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


def plan(spec, key, seed, *, legacy=False, only=None):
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
    require(only is not None or not unresolved, f"{key} has unresolved applicability: {', '.join(unresolved)}")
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
    if only is not None:
        require(not legacy, "A development case cannot use an archived plan")
        cases = [c for c in cases if isinstance(c, dict) and c.get("id") == only]
        require(len(cases) == 1, f"Missing or duplicate development case {only}")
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
            if item.get("sourceCoverage") == "behavior":
                require(not case.get("diagnostic"), f"{key}/{name} needs a normal controller route")
            require(case["outcome"] == "pass" and "I02" in scenarios,
                    f"{key}/{name} needs a passing I02 case for {source['id']}")
            require({f"source-{source['id']}", "required-items"}.issubset(case["checks"]),
                    f"{key}/{name} needs source and required-items checks")
            case = dict(case, supplyTarget={"id": item["itemId"], "count": item["count"], "source": source["id"]})
        for dimensions in variant_matrix(case, rng):
            rows.append(dict(case, values=dimensions))
    if only is None:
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
