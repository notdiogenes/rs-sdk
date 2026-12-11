"""Export sanitized supply and exchange I02 receipts for the Merlin's Crystal issue."""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re
import sys

HERE = Path(__file__).resolve().parent
SCENARIOS = {"supply": "supply-runs.py", "exchange": "exchange-runs.py"}


def digest(value):
    return sha256(json.dumps(value, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def fields(data, keys):
    return {key: data[key] for key in keys.split() if key in data}


def clean(value):
    # Keep the diagnostic line. Exclude account tags, unstructured logs, addresses, paths and credentials.
    line = re.sub(r"\x1b\[[0-9;]*m", "", str(value).splitlines()[0] if value else "")
    line = re.sub(r"(?i)(?:[a-z]+://|/[^ /]+/|\b(?:supply|rival|food|candle|merlin|trade|exch)[0-9a-f]{6}\b|"
                  r"\bsp[0-9a-f]{16}\b|127\.0\.0\.1|localhost:)\S*", "[local]", line)
    return re.sub(r"(?i)\b(?:password|authorization|bearer|token|secret|bot_username)\b.*",
                  "[redacted]", line)[:350]


def quantities(items):
    if isinstance(items, dict):
        return {int(k): v for k, v in items.items()}
    totals = Counter()
    for item in items:
        totals[item["id"]] += item.get("count", 1)
    return dict(totals)


def state(snapshot):
    out = fields(snapshot, "tick tile life points questPoints")
    if isinstance(snapshot.get("journal"), str):
        out["journal"] = snapshot["journal"]
    if snapshot.get("player"):
        out["player"] = fields(snapshot["player"], "worldX worldZ x z level plane hp maxHp lifeId")
    if "inventory" in snapshot:
        out["inventory"] = quantities(snapshot["inventory"])
    if "equipment" in snapshot:
        worn = snapshot["equipment"]
        out["equipment"] = quantities(worn) if isinstance(worn, dict) else [fields(i, "id slot") for i in worn]
    return out


def event(e):
    row = fields(e, "name goal source itemId target requested acquired remaining outcome path "
                    "stock price rowPresent quantity coins coinsSpent tick step journalStage "
                    "x z id npc index tile intent page slot attempt success door entered accepted east boss minimumFood food "
                    "pointsBefore pointsAfter paidItem sourceItemId changed carried equipped")
    for key in ("reason", "message"):
        if e.get(key):
            row[key] = clean(e[key])
    for key in ("before", "after"):
        if key in e:
            row[key] = state(e[key]) if isinstance(e[key], dict) else e[key]
    if e.get("state"):
        row["tick"] = e["state"]["tick"]
        if e["name"] in ("merlins-crystal-stage-selected", "merlins-crystal-controller",
                         "merlins-crystal-sword-ready", "merlins-crystal-reward-observed"):
            row["state"] = state(e["state"])
    if e.get("resultState"):
        row["resultTick"] = e["resultState"]["tick"]
    for key in ("inventory", "resultInventory"):
        if isinstance(e.get(key), list):
            row[key] = quantities(e[key])
    if "evidence" in e:
        row.update(fields(e["evidence"], "loadout crateId option itemId sourceItemId npcId pointsBefore pointsAfter"))
        row["state"] = state(e["evidence"]["state"])
    return row


def error_details(folder):
    for log in ("task.log", "rerun.log"):
        path = folder / log
        if not path.exists():
            continue
        prefix = "[rs-activity-audit] "
        with path.open(errors="replace") as stream:
            for line in stream:
                if line.startswith(prefix) and line.endswith("\n"):
                    row = json.loads(line[len(prefix):])
                    if row.get("kind") == "failure" and row.get("name") in (
                            "merlins-crystal-controller", "script-finish", "connect") and row.get("message"):
                        return clean(row["message"])

def change(before, after):
    a, b = quantities(before), quantities(after)
    return {key: b.get(key, 0) - a.get(key, 0) for key in sorted(a.keys() | b.keys())
            if b.get(key, 0) != a.get(key, 0)}


def compact(data, path):
    plan = data.get("fixture", {})
    case = plan.get("case", data.get("case"))
    seed = plan.get("seed", data.get("seed"))
    if not re.fullmatch(r"[a-z0-9-]+", case):
        raise ValueError("Invalid case identifier")
    run = dict(runId=case + "-" + digest(data)[:12], case=case)
    run.update(fields(plan, "family source id"))
    run.update(fields(data, "outcome candidate tickMs version bun backend liteBackend startedAt finishedAt "
                             "plannedStop exit exits saveSha256 checkpointSaveSha256"))
    run["checksumSet"] = digest(data["checksums"])
    run["fixture"] = {**fields(plan, "steps unavailable stock rival drop"), **fields(seed, "position varps skills"),
                      "inventory": seed["inventory"], "bank": seed["bank"], "equipment": seed["equipment"]}
    for name in ("initial", "final", "reloaded", "rerun"):
        if name in data:
            run[name] = state(data[name])
    if "initial" in data and "final" in data:
        run["delta"] = {key: change(data["initial"][key], data["final"][key]) for key in ("inventory", "equipment")}
        if "points" in data["initial"]:
            run["delta"]["points"] = data["final"]["points"] - data["initial"]["points"]
    if data["outcome"] != "pass":
        run["error"] = clean(data.get("error") or "No recorded error")
        detail = error_details(path.parent)
        if detail:
            run["controllerError"] = detail
    if "rival" in data:
        run["rival"] = fields(data["rival"], "id x z tick")
    if "engineEvents" in data:
        run["engineEvents"] = [fields(e, "event tick stage components shop id count slot script original roll")
                               for e in data["engineEvents"]]
    run["steps"] = [e["step"] for e in data["events"] if e["name"] == "merlins-crystal-handoff"]
    run["events"] = [event(e) for e in data["events"] if e["name"] != "tool-acquisition"]
    return run


def export(directories):
    paths = set()
    for directory in directories:
        if not directory.is_dir():
            raise ValueError("Expected a run directory")
        for pattern in ("result.json", "*/result.json", "*/*/result.json"):
            paths.update(path.resolve() for path in directory.glob(pattern))
    reports = {key: {"checksumSets": {}, "runs": []} for key in SCENARIOS}
    known = set()
    for path in sorted(paths):
        try:
            data = json.loads(path.read_text())
        except json.JSONDecodeError:
            print("Skipping unfinished result.json", file=sys.stderr)
            continue
        if not isinstance(data, dict) or not data.get("finishedAt") or data.get("outcome") not in ("pass", "fail"):
            continue
        for kind, runner in SCENARIOS.items():
            files = data.get("checksums", {})
            if "control/bench/projects/merlins-crystal/" + runner not in files:
                continue
            if any(Path(name).is_absolute() or ".." in Path(name).parts or
                   not re.fullmatch(r"[0-9a-f]{64}", value) for name, value in files.items()):
                raise ValueError("Invalid checksum entry")
            run = compact(data, path)
            if run["runId"] not in known:
                known.add(run["runId"])
                reports[kind]["runs"].append(run)
                reports[kind]["checksumSets"][run["checksumSet"]] = files
    for report in reports.values():
        report["runs"].sort(key=lambda r: (r["startedAt"], r["runId"]))
    return reports


def render(report):
    # One event per line to facilitate direct links from I02.
    def dump(value):
        return json.dumps(value, ensure_ascii=False, separators=(",", ":"))

    runs = []
    for row in report["runs"]:
        metadata = [f'      "{k}": {dump(v)}' for k, v in row.items() if k != "events"]
        events = ",\n".join("        " + dump(e) for e in row["events"])
        metadata.append('      "events": [\n' + events + '\n      ]')
        runs.append("    {\n" + ",\n".join(metadata) + "\n    }")
    sets = json.dumps(report["checksumSets"], indent=2, sort_keys=True).replace("\n", "\n  ")
    return '{\n  "checksumSets": ' + sets + ',\n  "runs": [\n' + ",\n".join(runs) + '\n  ]\n}\n'


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directories", nargs="+", type=Path, help="One or more runs, campaign directories or parents.")
    parser.add_argument("-o", "--output", type=Path, default=HERE, help="Destination directory for both reports.")
    args = parser.parse_args()
    reports = export(args.directories)
    if not any(report["runs"] for report in reports.values()):
        parser.error("No complete supply or exchange receipts")
    args.output.mkdir(parents=True, exist_ok=True)
    for kind, report in reports.items():
        if report["runs"]:
            (args.output / (kind + "-receipts.json")).write_text(render(report))
            print(kind, dict(Counter(r["outcome"] for r in report["runs"])))
