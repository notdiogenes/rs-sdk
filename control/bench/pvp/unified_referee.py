"""Held-out browser qualification for one frozen unified v14 checkpoint."""

import argparse
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np

import adaptive_browser_referee as shared
from browser_qualifier import DUEL, ESCAPE, ROOT, WILD, digest, read

MODEL = ROOT / "unified/model.json"
OUT = ROOT / "unified-referee"
START = 4_249_000_000
DESIGN = {
    ESCAPE: [("escape30", START, 128), ("escape22", START + 2000, 128)],
    WILD: [("deathmatch30", START + 1000, 128), ("deathmatch22", START + 3000, 128)],
    DUEL: [("duel", START + 128, 128), ("duel", START + 2128, 128)],
}
SCHEDULE_SHA256 = "b6904cdc593c9a340577eff2c92e3f0c5d8efe8e89e326a9334ae309724b954f"
DEVELOPMENT = range(4_215_000_000, 4_230_000_000)


def audit(used):
    if digest(DESIGN) != SCHEDULE_SHA256 or len(used) != len(set(used)):
        raise ValueError("Changed holdout schedule or duplicated development seeds")
    previous = read(shared.MODEL.with_name("training.json"))["seeds"]
    shared.audit(
        used,
        start=START,
        design=DESIGN,
        development=DEVELOPMENT,
        extra=shared.HOLDOUT.union(previous),
    )


def development_seeds(folder):
    seen = set()
    for file in sorted(folder.glob("*.json.gz")):
        with gzip.open(file) as src:
            data = json.load(src)
        seeds = {r["seed"] for r in data}
        if not seeds or seen.intersection(seeds):
            raise ValueError("Empty or overlapping development stages")
        seen.update(seeds)
    return seen


def validation_winner(folder, validation):
    """Recompute the development screen from paired starts before opening the holdout."""
    scores = validation["scores"]
    with gzip.open(folder / "validation.json.gz") as src:
        rows = json.load(src)
    panels = ("escape", "wild", "duel")
    controls = ("reversal", "incumbent")
    rewards = {}
    for arm in (*controls, *scores):
        values = {}
        for panel in panels:
            group = [r for r in rows if r["panel"] == panel and r["arm"] == arm]
            if panel == "escape":
                values[panel] = sum((r["alive"] + r["away"]) / 2 for r in group) / len(
                    group
                )
            else:
                values[panel] = sum(r["win"] for r in group) / len(group)
        rewards[arm] = values
    for arm, info in scores.items():
        values = rewards[arm]
        allowed = values["escape"] > rewards["reversal"]["escape"] and all(
            values[p] - rewards[c][p] >= -0.05
            for p in ("wild", "duel")
            for c in controls
        )
        if info["eligible"] != allowed or info["value"] != sum(values.values()) / 3:
            raise ValueError("Wrong development eligibility or selection score")
    eligible = [key for key in scores if scores[key]["eligible"]]
    return max(eligible or scores, key=lambda k: scores[k]["value"])


def frozen():
    _, reference = shared.frozen()
    candidate = read(MODEL)
    training = read(MODEL.with_name("training.json"))
    sha = hashlib.sha256(MODEL.read_bytes()).hexdigest()
    weights = np.asarray(candidate["weights"])
    winner = validation_winner(MODEL.parent, training["validation"])
    if (
        training["selected"] != winner
        or candidate["selected"] != winner
        or training["validation"]["models"][winner]["weights"] != candidate["weights"]
        or candidate["baseSHA256"] != reference["v13"]
        or training["sha256"] != sha
        or candidate["schema"] != "unified-v1"
        or weights.shape != (230,)
        or not np.isfinite(weights).all()
    ):
        raise ValueError("Wrong frozen unified checkpoint")
    seen = development_seeds(MODEL.parent)
    if (
        not seen
        or sorted(seen) != sorted(training["seeds"])
        or seen.intersection(STUDY.holdout)
    ):
        raise ValueError("Wrong development ledger or overlap with qualification")
    return {"v14": candidate, "reversal": None}, dict(reference, v14=sha)


def duel_inputs(start):
    return [
        dict(f, unified=True, safety=50) for f in shared.base.duel_starts(start, 32)
    ]


def movement(frames):
    """Count reversals across two tiles without counting stationary ticks."""
    path = []
    for tick in frames:
        position = tuple(tick[:2])
        if not path or position != path[-1]:
            path.append(position)
    loops = sum(path[i : i + 2] * 3 == path[i : i + 6] for i in range(len(path) - 5))
    return {"alternations": loops, "positionChanges": len(path) - 1}


STUDY = shared.Study(DESIGN, frozen, duel_inputs, OUT, movement)


def run(scratch, packets):
    evidence = shared.base.packet_evidence(packets.read_text())
    shared.simulate(scratch.resolve(), STUDY)
    rows, kits = shared.collect(scratch.resolve(), STUDY)
    if any(
        r["policySafety"] != 50
        for r in rows
        if r["panel"] == DUEL and r["arm"] == "v14"
    ):
        raise ValueError("Duel preference mismatch")
    results = shared.artifacts(rows, kits, evidence, STUDY)
    OUT.mkdir(exist_ok=True)
    for file, data in results.items():
        (OUT / file).write_bytes(data)


def verify():
    report = shared.verify(STUDY)
    training = read(MODEL.with_name("training.json"))
    key = training["selected"]
    eligible = training["validation"]["scores"][key]["eligible"]
    return {
        **report,
        "developmentEligible": eligible,
        "promotable": eligible and report["passed"],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path)
    parser.add_argument("--packets", type=Path)
    args = parser.parse_args()
    audit(read(MODEL.with_name("training.json"))["seeds"])
    if args.run:
        if not args.packets:
            parser.error("A fresh client test log is required with --run")
        run(args.run, args.packets)
    print(json.dumps(verify(), indent=2))
