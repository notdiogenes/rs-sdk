"""Shared diagnostic seed selection. Predictions rank work, only verified outcomes cover it."""

from suite import diagnostic_status, plan, require


def choose_candidate(ranking, used_worlds, priorities):
    """Break ties by campaign seed. A row can contribute to several priorities."""
    eligible = (row for row in ranking if row["world"] not in used_worlds and row[priorities[0]] > 0)
    return max(eligible, key=lambda row: (*(row[k] for k in priorities), -row["seed"]), default=None)


def minimize(coverage):
    """One set per replay (including case and faults). Preserve the complete observed union."""
    universe = set().union(*coverage.values())
    # One representative per identical set. Prefer the first replay in run order.
    distinct = {}
    for key, labels in coverage.items():
        if labels:
            distinct.setdefault(frozenset(labels), key)
    # Dynamic programming over observed behavior subsets. Keep a shortest witness
    # for every reachable union, including when the largest-set-first choice loses.
    if len(universe) <= 16 or len(distinct) <= 16:
        best = {frozenset(): ()}
        for labels, key in distinct.items():
            for covered, witness in list(best.items()):
                combined = covered | labels
                if combined not in best or len(witness) + 1 < len(best[combined]):
                    best[combined] = witness + (key,)
        return list(best[frozenset(universe)]), "exact"
    selected = []
    missing = set(universe)
    while missing:
        labels = max(distinct, key=lambda s: len(s & missing))
        selected.append(distinct[labels])
        missing -= labels
    for key in selected.copy():
        if set().union(*(coverage[k] for k in selected if k != key)) == universe:
            selected.remove(key)
    return selected, "greedy"


def summarize(registry, trials, pinned=(), expected=None):
    """Keep mandatory baselines and all failures separately from the minimized passing pool."""
    require(trials, "No diagnostic trials")
    coverage = {}
    failed = []
    seen = set()
    for trial in trials:
        key = trial["id"]
        require(key not in seen, f"Duplicate replay ID: {key}")
        seen.add(key)
        if trial["outcome"] != "pass":
            failed.append(key)
            continue
        require(trial["gate"] == "simulation" and trial["freshGatePasses"] == 0, "Expected a diagnostic")
        evidence = trial["evidence"]
        require(evidence and all(evidence.values()) and evidence.keys() <= registry.keys(), "Invalid behavior evidence")
        coverage[key] = set(evidence)
    require(set(pinned) <= seen, "Missing pinned case")
    # Prefer an equivalent unperturbed witness to one requiring chaos.
    order = {t["id"]: len(t.get("faults", [])) for t in trials}
    selected, method = minimize({k: coverage[k] for k in sorted(coverage, key=order.get)})
    observed = set().union(*coverage.values())
    require(set().union(*(coverage[k] for k in selected)) == observed, "Incomplete cover")
    # Search targets the registry. Replay targets only the original retained
    # behaviors. A different passing case may now supply the same evidence.
    targets = registry.keys()
    missed = {}
    if expected is not None:
        require(expected.keys() == seen, "Missing or unexpected replay cases")
        targets = set().union(*expected.values())
        require(targets <= registry.keys(), "Unknown replay behavior")
        for key, labels in expected.items():
            lost = set(labels) - coverage.get(key, set())
            if lost:
                missed[key] = sorted(lost)
    return dict(method=method, observed=sorted(observed), uncovered=sorted(registry.keys() - observed),
                selected=selected, failures=failed, keep=list(dict.fromkeys([*pinned, *selected, *failed])),
                missedOnReplay=missed, **diagnostic_status(not failed, targets, observed))


def verify_diagnostic(receipt, summary, expected_case, faults):
    require(receipt["case"] == expected_case and receipt["faults"] == faults and receipt["mode"] == "lockstep",
            "Unexpected case, disturbances or clock")
    require(summary["unchanged"] and summary["gate"] == "simulation" and summary["verified"] == 1
            and summary["freshGatePasses"] == 0 and receipt["outcome"] == "pass"
            and receipt["simulation"]["confirmed"], "Incomplete or unverified simulation")
    require(receipt["saveSha256"] != receipt["checkpointSaveSha256"] and receipt["reloadChecks"]
            and all(s["exit"] == 0 for s in receipt["scriptExits"]), "Incomplete reload or failed script")


def explore(ranking, trials, priorities, budget, run):
    """Round-robin uncovered goals. Each trial spends one slot, including failures."""
    require(budget >= len(trials) and priorities, "Missing search budget or priorities")
    tested = {t["seed"] for t in trials}
    used = {row["world"] for row in ranking if row["seed"] in tested}
    while len(trials) < budget:
        before = len(trials)
        # Freeze the goals for a round so a batch can run in parallel.
        covered = {b for t in trials if t["outcome"] == "pass" for b in t["evidence"]}
        for goals, keys, faults in priorities:
            if goals <= covered:
                continue
            candidate = choose_candidate(ranking, used, keys)
            if candidate is None:
                continue
            used.add(candidate["world"])
            trials.append(run(candidate["seed"], faults))
            if len(trials) == budget:
                break
        if len(trials) == before:
            break


def screen_campaigns(manifest, cohort, case_id, count, rank):
    """Map singleton campaigns through the real planner, then score them without gameplay.

    A provider returns one dictionary per candidate with seed, world and numeric
    priority scores. The caller owns the domain model and its calibration data.
    """
    candidates = []
    for seed in range(1, count + 1):
        cases = plan(manifest, cohort, seed, only=case_id)
        require(len(cases) == 1, "Screen a single fixture variant at a time")
        candidates.append((seed, cases[0]["seed"]))
    ranking = rank(candidates)
    require(len(ranking) == count, "Incomplete screening results")
    for result, (seed, fixture) in zip(ranking, candidates):
        require(result["seed"] == seed and type(result["world"]) is int, "Mismatched screening result")
        result["fixture"] = fixture
    return ranking
