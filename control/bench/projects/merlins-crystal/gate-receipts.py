#!/usr/bin/env python3
"""Condense Merlin's Crystal gate evidence without copying profiles, logs, chat, URLs or credentials."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import sys

MEALS = {329, 333, 361, 373, 379, 385, 1891, 1893, 1895, 2140, 2142}
PREFIX = "[rs-activity-audit] "
SUMMARY = ("gate", "verified", "expectedBlocks", "failures", "incomplete", "unchanged", "interrupted", "freshGatePasses")
METADATA = ("candidate", "engine", "cohort", "campaignSeed", "bun", "python", "liteBackend", "tickMs", "jobs")
CHECKS = ("candidateChecksums", "suiteChecksums")


def pick(obj, *keys):
    return {key: obj[key] for key in keys if key in obj and obj[key] is not None}


def safe_error(value):
    text = str(value or "").strip().split("\n", 1)[0][:300]
    if re.search(r"(?i)https?://|wss?://|auth|bearer|passwd|password|token|secret|cookie|bot\.env|credential|[A-Za-z0-9_-]{32}", text):
        return "Private diagnostic omitted"
    text = re.sub(r"(?<!\w)/\S+", "[path]", text)
    return re.sub(r"\bsp[0-9a-f]{9,16}\b", "[account]", text)


def load(path):
    return json.loads(path.read_text())


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def items(state, key="inventory"):
    result = Counter()
    for item in state.get(key, []):
        result[int(item["id"])] += int(item.get("count", 1))
    return result


def snapshot(state, full=False):
    if not state:
        return None
    p = state.get("player") or {}
    inv = items(state)
    out = pick(state, "tick", "questPoints")
    out.update(tile=[p.get("worldX", p.get("x")), p.get("worldZ", p.get("z")), p.get("level", p.get("plane"))],
               meals=sum(inv[i] for i in MEALS), bread=inv[2309])
    out.update(pick(p, "hp", "maxHp", "lifeId"))
    if "7368" in state.get("questJournal", {}):
        out["journal"] = state["questJournal"]["7368"]
    if full:
        out["inventory"] = dict(inv)
        out["equipment"] = {str(i["slot"]): i["id"] for i in state.get("equipment", [])}
    return out


def audit(directory):
    handoffs, sources, faults = [], [], []
    for file in ("prior-task.log", "task.log"):
        path = directory / file
        if not path.is_file():
            continue
        with path.open(errors="replace") as stream:
            for line in stream:
                if not line.startswith(PREFIX) or not line.endswith("\n"):
                    continue
                try:
                    e = json.loads(line[len(PREFIX):])
                except json.JSONDecodeError:
                    continue
                name = e.get("name", "")
                if name == "merlins-crystal-handoff":
                    ev = e.get("evidence", {})
                    entry = {**pick(e, "step", "tick", "journalStage"),
                             **pick(ev, "loadout", "npcId", "journal", "crateId", "option")}
                    state = snapshot(ev.get("state"))
                    if state:
                        entry.update(pick(state, "tile", "hp", "meals", "bread"))
                    handoffs.append(entry)
                elif name == "requirement-source-outcome":
                    entry = pick(e, "goal", "target", "source", "itemId", "before", "requested", "acquired",
                                 "after", "remaining", "coinsSpent", "outcome")
                    entry.update(tick=e.get("state", {}).get("tick"), resultTick=e.get("resultState", {}).get("tick"))
                    if e.get("reason"):
                        entry["reason"] = safe_error(e["reason"])
                    sources.append(entry)
                elif name.startswith("merlins-crystal-") and (name.endswith("-stimulus") or
                        "preparation-prior-" in name or name.endswith(("-retry", "-healed"))):
                    row = pick(e, "scenario", "effect", "phase", "fromTick", "toTick", "heldFrames", "attempt",
                               "carried", "foodId", "releaseTick", "tick")
                    row["name"] = name.removeprefix("merlins-crystal-")
                    for k in ("before", "after", "state", "received", "menu", "boarded"):
                        if isinstance(e.get(k), dict) and "tick" in e[k]:
                            row[k+"Tick"] = e[k]["tick"]
                    if e.get("reason"):
                        row["reason"] = safe_error(e["reason"])
                    faults.append(row)
    return handoffs, sources, faults


def trial(folder, index, case, plan):
    directory = folder / f"{index:03}-{case['id']}"
    path = directory / "receipt.json"
    row = dict(index=index, case=case["id"], seed=case["seed"], steps=case["steps"], scenarios=case["scenarios"])
    if case.get("fixture"):
        row["fixture"] = case["fixture"]
    if case.get("values"):
        row["values"] = case["values"]
    if not path.exists():
        row["outcome"] = "no-receipt"
        return row
    r = load(path)
    if any(plan[k] != r[k] for k in (*METADATA, *CHECKS)) or r["case"] != case:
        raise ValueError(f"{path} does not match the campaign plan")
    row.update(pick(r, "startedAt", "finishedAt", "outcome", "saveSha256", "checkpointSaveSha256"))
    if r.get("error"):
        row["error"] = safe_error(r["error"])
    if r.get("gameVersion"):
        row["revision"] = r["gameVersion"].get("revision")
    row["receiptSha256"] = digest(path)
    if (directory / "task.log").is_file():
        row["auditSha256"] = digest(directory / "task.log")
    row["exits"] = [{"script": Path(e["script"]).name, "exit": e.get("exit")} for e in r.get("scriptExits", [])]
    for key in ("initial", "final", "reloaded"):
        if r.get(key):
            row[key] = snapshot(r[key], full=key != "final")
    obs = r.get("observation", {})
    handoffs, sources, stimuli = audit(directory)
    expected = [(mark["step"], mark["tick"]) for mark in obs.get("handoffs", [])]
    actual = [(mark["step"], mark["tick"]) for mark in handoffs]
    if actual and any(e not in actual for e in expected):
        raise ValueError(f"{path} disagrees with the controller handoff log")
    row["handoffs"] = handoffs or [pick(mark, "step", "tick") for mark in obs.get("handoffs", [])]
    if expected != actual:
        row["verifiedHandoffs"] = [step for step, tick in expected]
    if sources:
        row["supplies"] = sources
    if stimuli:
        row["stimuli"] = stimuli
    if obs.get("plannedStops"):
        row["plannedStops"] = [pick(stop, "step", "exit", "tick") for stop in obs["plannedStops"].values()]
    if obs.get("faults"):
        row["verifiedFaults"] = sorted(obs["faults"])
    if obs.get("preparation"):
        prep = obs["preparation"]
        fields = pick(prep, "startingFreeSlots", "finalFreeSlots", "deposited", "loadout")
        if "worldAcquisition" in prep:
            acq = prep["worldAcquisition"]
            fields.update(pick(acq, "seededBankSlots", "seededBackpackSlots", "seededEquipmentSlots",
                               "seededCoins", "funded", "pickedUp"))
            fields["purchases"] = {k:pick(v, "source", "shop", "stock", "quantity", "acquired", "coinsSpent")
                                    for k,v in acq.get("purchases", {}).items()}
            fields["stock"] = {k:pick(v,"rowPresent","stock","price","coins") for k,v in acq.get("stock", {}).items()}
        row["preparation"] = fields
    reload = r.get("reloadChecks", {}).get("saved-checkpoint")
    if reload:
        row["savedCheckpoint"] = pick(reload, "journalStage", "componentBits", "questPoints", "liveTile",
                                      "reloadedTile", "preparedLoadout", "crateDestination", "grailStage")
    return row


def campaign(folder, mode, inputs):
    plan = load(folder / "plan.json")
    summary_path = folder / "summary.json"
    summary = load(summary_path) if summary_path.is_file() else {}
    if summary and any(plan[k] != summary[k] for k in (*METADATA, *CHECKS)):
        raise ValueError(f"{folder} summary and plan disagree")
    reported_mode = {"pass":"fresh", "replay":"replay"}.get(summary.get("gate"))
    if mode and reported_mode and mode != reported_mode:
        raise ValueError(f"{folder} run mode conflicts with runner summary")
    run = pick(plan, *METADATA)
    run.update(mode=reported_mode or mode or "unspecified", modeSource="summary" if reported_mode else
               "invocation" if mode else "unspecified", planned=len(plan["fixtures"]), planSha256=digest(folder/"plan.json"))
    for key in CHECKS:
        checks = plan[key]
        for path, sha in checks.items():
            if path.startswith("/") or ".." in Path(path).parts or not re.fullmatch(r"[\da-f]{64}", sha):
                raise ValueError(f"Invalid checksum entry in {folder}")
        sha = hashlib.sha256(json.dumps(checks, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
        inputs.setdefault(sha, checks)
        run[key+"Sha256"] = sha
    rows = [trial(folder, i, case, plan) for i,case in enumerate(plan["fixtures"],1)]
    counts = Counter(row["outcome"] for row in rows)
    run["counts"] = dict(counts)
    if summary:
        for key, status in (("verified","pass"),("expectedBlocks","block"),("failures","fail"),("incomplete","no-receipt")):
            if summary[key] != counts[status]:
                raise ValueError(f"{folder} summary does not match {status} receipt count")
        run["summary"] = pick(summary, *SUMMARY)
    else:
        run["summary"] = {"gate":"no-summary", "freshGatePasses":0}
    run["trials"] = rows
    return run


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("dirs", nargs="*", type=Path, help="Gate campaign output folders; mode inferred only from a pass/replay summary")
    cli.add_argument("--fresh", action="append", default=[], type=Path, help="Fresh campaign folder (repeatable)")
    cli.add_argument("--replay", action="append", default=[], type=Path, help="Explicitly seeded replay folder (repeatable)")
    cli.add_argument("-o", "--output", required=True, help="Output JSON path, or - for stdout")
    args = cli.parse_args()
    groups = {folder.resolve():None for folder in args.dirs}
    for mode in ("replay", "fresh"):
        for path in getattr(args, mode):
            folder = path.resolve()
            if groups.get(folder) not in (None,mode):
                cli.error("A campaign cannot be both fresh and replay")
            groups[folder] = mode
    if not groups:
        cli.error("Specify at least one campaign folder")
    inputs = {}
    runs = [campaign(folder, mode, inputs) for folder, mode in groups.items()]
    head = {"issue":184, "scope":"Local Merlin's Crystal stage and pair campaigns",
            "checksumEncoding":"SHA-256 over the sorted compact JSON path-to-SHA-256 map",
            "checksumMaps":inputs}
    lines = [json.dumps(head,indent=2)[:-2]+',', '  "campaigns": [']
    for i, run in enumerate(runs):
        rows = run.pop("trials")
        lines.append("    "+json.dumps(run,indent=2)[:-2].replace("\n","\n    ")+',')
        lines.append('      "trials": [')
        lines.append(",\n".join("        "+json.dumps(row,ensure_ascii=False,separators=(",",":")) for row in rows))
        lines += ['      ]', '    }'+(',' if i+1 < len(runs) else '')]
    lines += ['  ]','}']
    payload = "\n".join(lines)+"\n"
    json.loads(payload)
    if re.search(r'(?i)bot\.env|/workspace/|user(name)?":|password|token|secret|bearer|cookie|\bsp[0-9a-f]{9,16}\b|://', payload):
        raise ValueError("Unexpected private or path-like material in the receipt export")
    if args.output == "-":
        sys.stdout.write(payload)
    else:
        Path(args.output).write_text(payload)


if __name__ == "__main__":
    main()
