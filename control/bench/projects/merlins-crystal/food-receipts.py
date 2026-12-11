"""Publish completed I02 results, including failed attempts, without raw game logs or account data."""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re
import sys


def select(row, fields):
    return {key: row[key] for key in fields.split() if key in row}


def reason(value):
    # Controller exceptions may include absolute paths, local account names or connection details.
    text = re.sub(r"\x1b\[[0-9;]*m", "", value.splitlines()[0] if value else "")
    text = re.sub(r"(?i)(?:[a-z]+://|/[^ /]+/|\bfood[0-9a-f]{6}\b|\bsp[0-9a-f]{16}\b)\S*", "[local]", text)
    return re.sub(r"(?i)\b(?:password|authorization|bearer|token|secret|bot_username)\b.*", "[redacted]", text)[:400]


def quantities(items):
    totals = Counter()
    for item in items:
        totals[item["id"]] += item.get("count", 1)
    return dict(totals)


def snapshot(state):
    output = select(state, "tick journal questPoints")
    if isinstance(output.get("journal"), list):
        output.pop("journal")  # auditState includes unrelated quests. Keep the explicit journalStage.
    if state.get("player"):
        output["player"] = select(state["player"], "worldX worldZ level x z plane hp maxHp lifeId")
    if "inventory" in state:
        output["inventory"] = quantities(state["inventory"])
    if "equipment" in state:
        output["equipment"] = [select(i, "id slot") for i in state["equipment"]]
    return output


def event(e):
    name = e["name"]
    data = select(e, "name goal target source itemId requested acquired remaining outcome before after path "
                     "stock price rowPresent quantity coins coinsSpent tick step journalStage raw cooked burnt burned "
                     "consumed x z tile id slot approach interruptions failed incidental stallPresent interrupted "
                     "cleared planned carried previousLifeId lifeId observedLifeId isDead lastDeathTick "
                     "boss minimumFood food health maximumHealth")
    if e.get("reason"):
        data["reason"] = reason(e["reason"])
    for field in ("before", "after"):
        if isinstance(e.get(field), dict):
            data[field] = snapshot(e[field])
    if e.get("state"):
        data["tick"] = e["state"]["tick"]
        if name in ("merlins-crystal-stage-selected", "merlins-crystal-death-observed", "merlins-crystal-respawned"):
            data["state"] = snapshot(e["state"])
    if "lostItems" in e:
        data["lostItems"] = quantities(e["lostItems"])
    if e.get("resultState"):
        data["resultTick"] = e["resultState"]["tick"]
    if "evidence" in e:
        data.update(select(e["evidence"], "loadout crateId option"))
        data["state"] = snapshot(e["evidence"]["state"])
    if "spot" in e:
        data["spot"] = select(e["spot"], "at stand")
    return data


def failure_detail(path):
    """Retain a controller failure message only when the harness also recorded a failure."""
    prefix = "[rs-activity-audit] "
    if path.exists():
        with path.open(errors="replace") as stream:
            for line in stream:
                if not line.startswith(prefix) or not line.endswith("\n"):
                    continue
                e = json.loads(line[len(prefix):])
                if e.get("kind") == "failure" and e.get("name") in ("merlins-crystal-controller", "script-finish", "connect"):
                    if e.get("message"):
                        return reason(e["message"])


def compact(result, path):
    plan = result["fixture"]
    seed = plan["seed"]
    run = select(plan, "case source")
    run.update(select(result, "outcome candidate tickMs version bun liteBackend startedAt finishedAt "
                              "plannedStop exit saveSha256 checkpointSaveSha256"))
    run["fixture"] = {**select(plan, "steps unavailable deaths burn stock"), **select(seed, "position varps skills"),
                      "inventory": quantities(seed["inventory"]), "bank": quantities(seed["bank"]),
                      "equipment": [select(i, "id slot") for i in seed["equipment"]]}
    for field in ("initial", "final", "reloaded"):
        if field in result:
            run[field] = snapshot(result[field])
    if result["outcome"] != "pass":
        run["error"] = reason(result.get("error") or "No recorded failure details")
        detail = failure_detail(path.parent / "task.log")
        if detail:
            run["controllerError"] = detail
    run["engineEvents"] = [select(e, "event tick stage attempt shop id count slot original") for e in result["engineEvents"]]
    # Keep source order and reasons, including attempts interrupted before any outcome.
    run["events"] = [event(e) for e in result["events"] if e["name"] != "food-acquisition"]
    return run


def export(directories):
    paths = set()
    for folder in directories:
        if not folder.is_dir():
            raise ValueError(f"Expected a run or campaign directory: {folder}")
        paths.update(path.resolve() for path in folder.rglob("result.json"))
    checksum_sets, runs = {}, []
    for path in sorted(paths):
        try:
            result = json.loads(path.read_text())
        except json.JSONDecodeError:
            print(f"Skipping incomplete {path}", file=sys.stderr)
            continue
        if not result.get("finishedAt") or result.get("outcome") not in ("pass", "fail"):
            continue
        if "seed" not in result.get("fixture", {}) or not result.get("fixture", {}).get("source"):
            continue
        checksums = result["checksums"]
        key = sha256(json.dumps(checksums, sort_keys=True).encode()).hexdigest()
        checksum_sets[key] = checksums
        runs.append({**compact(result, path), "checksumSet": key})
    runs.sort(key=lambda row: (row["startedAt"], row["case"]))
    return {"checksumSets": checksum_sets, "runs": runs}


def render(report):
    # Keep one audit event per line so links into long runs can target the exact observation.
    def dump(value):
        return json.dumps(value, ensure_ascii=False)
    records = []
    for run in report["runs"]:
        fields = [f'      "{k}": {dump(v)}' for k, v in run.items() if k != "events"]
        events = ",\n".join("        " + dump(e) for e in run["events"])
        fields.append('      "events": [\n' + events + '\n      ]')
        records.append("    {\n" + ",\n".join(fields) + "\n    }")
    sets = json.dumps(report["checksumSets"], indent=2).replace("\n", "\n  ")
    return '{\n  "checksumSets": ' + sets + ',\n  "runs": [\n' + ",\n".join(records) + '\n  ]\n}\n'


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directories", nargs="+", type=Path)
    parser.add_argument("-o", "--output", type=Path, help="Write the merged report here instead of stdout.")
    args = parser.parse_args()
    data = export(args.directories)
    if not data["runs"]:
        parser.error("No completed food receipts")
    output = render(data)
    if args.output:
        args.output.write_text(output)
    else:
        sys.stdout.write(output)
    print(dict(Counter(r["outcome"] for r in data["runs"])), file=sys.stderr)
