"""Shared v9 controls and original per-level Escape release gates for frozen Red and Blue."""

import argparse
import gzip
import json
from pathlib import Path

import timed_close as close
import timed_v12 as legacy
import zero_replay as study
from timed_v12 import bt, common, ix, trial
from zero_replay import z

BASE = z.BASE.parent / "zero-escape/history"
CELLS = ("escape30", "escape22")
PANELS = {
    "field": bt.blocks(3_781_000_000, 32, CELLS),
    "direct": bt.blocks(3_782_000_000, 128, CELLS),
    "south": bt.blocks(3_783_000_000, 16, CELLS),
}
CANDIDATES = ("red", "blue")


def actors():
    models = {name: z.read(study.BASE / f"{name}.json") for name in CANDIDATES}
    frozen = z.read(study.BASE / "referee/study.json")["actors"]
    for name, net in {**models, "timed": z.TIMED}.items():
        if z.digest(net) != frozen[name] or net["deathmatch"] != z.TIMED["deathmatch"]:
            raise ValueError("Controller differs from the frozen finalist")
    return models


def schedule(panel, cell, first, count, models):
    plans = {name: net["escape"] for name, net in models.items()}
    games, nets = ix.schedule(panel, cell, first, count, {"v9": ix.V9, **plans})
    for g in games:
        g["encounter"]["recordResources"] = True
        if g["candidate"] != "v9":
            kits = list(g["gear"])
            kits[g["side"]] = dict(kits[g["side"]], spare=legacy.STAFF)
            g["gear"] = kits
    for name, net in models.items():
        reference, weights = legacy.schedule(panel, cell, first, count, candidate=net)
        subset = [g for g in games if g["candidate"] in ("v9", name)]
        for game, ref in zip(subset, reference, strict=True):
            normalized = dict(
                game,
                candidate="timed" if game["candidate"] == name else "v9",
                agents=["timed" if k == name else k for k in game["agents"]],
            )
            if normalized != ref or nets[name] != weights["timed"]:
                raise ValueError("Unexpected Escape release fixture")
    return games, nets


def audit():
    import zero_replay_referee as replay

    legacy.audit([close.FIT, close.VALID, *close.PANELS.values(), *PANELS.values()])
    ids = {seed for d in PANELS.values() for seed in study.seed_groups(d)}
    if len(ids) != 352 or ids & replay.seeds(replay.DESIGN):
        raise ValueError("Historical seed conflict")
    replay.check_development(ids, study.BASE)
    replay.prior.check_development(ids, replay.prior.BASE)
    return ids


def play(folder, jobs):
    audit()
    models = actors()
    for panel, design in PANELS.items():
        path, games = bt.batch(
            folder / panel, panel, design, lambda *a, p=panel: schedule(p, *a, models), jobs
        )
        print(panel, len(games), path, flush=True)


def split(folder, panel):
    """Use the legacy reader unchanged. Its candidate column is always named timed."""
    file = f"{PANELS[panel][0][1]}.gz"
    for name in CANDIDATES:
        (folder / name / panel).mkdir(parents=True, exist_ok=True)
    with (
        gzip.open(folder / panel / file) as source,
        gzip.open(folder / "red" / panel / file, "wb", compresslevel=1) as red,
        gzip.open(folder / "blue" / panel / file, "wb", compresslevel=1) as blue,
    ):
        for line in source:
            record = json.loads(line)
            arm = record["arm"]
            if arm == "v9":
                red.write(line)
                blue.write(line)
            else:
                record["arm"] = "timed"
                {"red": red, "blue": blue}[arm].write(
                    json.dumps(record, separators=(",", ":")).encode() + b"\n"
                )


def gates(scores, rows):
    # Escape subset of interceptor_v10.qualify. Deathmatch is outside this decision.
    table = {(r["panel"], r["cell"], r["arm"]): r for r in scores if r["rival"] == "all"}
    checks = {}
    for cell in CELLS:
        field = table["field", cell, "timed"]
        baseline = table["field", cell, "v9"]
        direct = table["direct", cell, "timed"]
        checks[cell] = {
            "target": field["dps"] > ix.go.TARGET,
            "score": field["score"] >= baseline["score"] - 0.02,
            "majority": 2 * direct["wins"] > direct["starts"],
            "runners": table["south", cell, "timed"]["rivalExits"] < table["south", cell, "v9"]["rivalExits"],
            "noTimeout": all(r["result"] != "timeout" for r in rows if r["cell"] == cell),
        }
    return {"cells": checks, "passed": all(all(c.values()) for c in checks.values())}


def read_panel(base, folder, name, panel, model):
    dest = base / name
    options = {"candidate": model, "panels": PANELS}
    filename = panel + ".csv.gz"
    if folder:
        rows = legacy.extract(folder / name, panel, **options)
    else:
        rows = common.read(dest, filename)
    legacy.check(rows, panel, **options)
    if folder:
        dest.mkdir(exist_ok=True, parents=True)
        ix.write_or_check(dest / filename, gzip.compress(common.csv_bytes(rows), mtime=0), True)
    return rows


def report(base=BASE, folder=None):
    models = actors()
    all_rows = {k: [] for k in CANDIDATES}
    summary = {
        "actors": {k: z.digest(v) for k, v in models.items()},
        "targetDps": ix.go.TARGET,
        "seeds": len(audit()),
    }
    summary["panels"] = {}
    unique = []
    for panel in PANELS:
        if folder:
            split(folder, panel)
        control = None
        for name, net in models.items():
            part = read_panel(base, folder, name, panel, net)
            all_rows[name].extend(part)
            reference = [r for r in part if r["arm"] == "v9"]
            if control is None:
                control = reference
                unique.extend(reference)
            elif reference != control:
                raise ValueError("Different v9 control")
            unique.extend(r for r in part if r["arm"] == "timed")
        summary["panels"][panel] = {"startsPerPolicy": len(control), "sharedV9": z.digest(control)}
        print(panel, 3 * len(control), "verified", flush=True)
    summary.update(
        starts=len(unique),
        ticks=sum(r["ticks"] for r in unique),
        timeouts=sum(r["result"] == "timeout" for r in unique),
        ancientRolls=sum(r["ancientRolls"] for r in unique),
    )
    decisions = {}
    for name, rows in all_rows.items():
        results = {"scores": [], "differences": [], "paired": []}
        for panel in PANELS:
            part = [r for r in rows if r["panel"] == panel]
            tables = trial.tables(part, {"timed": models[name]}, groups_for=legacy.groups)
            for key, table in tables.items():
                results[key].extend(table)
        for key, table in results.items():
            ix.write_or_check(base / name / f"{key}.csv", common.csv_bytes(table), bool(folder))
        decisions[name] = gates(results["scores"], rows)
    summary["decisions"] = decisions
    ix.write_or_check(
        base / "qualification.json", (json.dumps(summary, indent=2) + "\n").encode(), bool(folder)
    )
    print(decisions, flush=True)
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--run", type=Path)
    source.add_argument("--score", type=Path)
    parser.add_argument("--output", type=Path, default=BASE)
    parser.add_argument("--jobs", type=int, choices=range(1, 6), default=2)
    args = parser.parse_args()
    folder = args.run or args.score
    if folder and (args.output / "qualification.json").exists():
        parser.error("Choose a fresh --output for new results")
    if args.run:
        play(args.run, args.jobs)
    report(args.output, folder)
