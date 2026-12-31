"""Independent frozen evaluation of the hierarchy, its initializer and flat parent."""

import argparse
import json
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

import v15_replay_referee as replay
from browser_qualifier import ROOT, bt, read, starts
from v15_logout_analysis import analyze

prior = replay.prior
prev = replay.prev
SOURCE = ROOT / "v15-hierarchy"
OUT = ROOT / "v15-hierarchy-referee"
FIRST = 4_294_660_000
DESIGN = {
    p: [(c, s - replay.FIRST + FIRST, n) for c, s, n in blocks]
    for p, blocks in replay.DESIGN.items()
}
# A level-22 browser Deathmatch ended in a boundary exit. Replace the
# entire matched seed across both kits, venues, seats and all checkpoints.
REPLACEMENTS = {FIRST + 3014: FIRST + 3016}
assert DESIGN["standard"][-1] == ("deathmatch22", FIRST + 3000, 16)
DESIGN["standard"][-1:] = [
    ("deathmatch22", FIRST + 3000, 14),
    ("deathmatch22", FIRST + 3015, 2),
]
MONITOR = bt.blocks(FIRST + 128, 8, ("deathmatch30", "deathmatch22"))
unpack = replay.unpack


def monitor(folder):
    v14, parents, _ = replay.audit()
    parent = parents["contrast"]["step8"]
    folder.mkdir(parents=True, exist_ok=True)
    for ck in ("parent", *prior.CHECKPOINTS):
        path = SOURCE / "model.json"
        while not path.exists() or (ck not in (bank := read(path)) and ck != "parent"):
            time.sleep(2)
        models = {
            "v14": v14,
            "step0": bank["step0"],
            "step8": parent if ck == "parent" else bank[ck],
        }
        with ThreadPoolExecutor(max_workers=2) as pool:
            rows = [
                r
                for b in pool.map(
                    lambda v, m=models, c=ck: prior.monitor_side(
                        folder, m, v, c, MONITOR
                    ),
                    prev.VENUES,
                )
                for r in b
            ]
        (folder / f"{ck}.gz").write_bytes(prior.compressed(rows))
        print(ck, len(rows), sum(r["win"] for r in rows), flush=True)


def check_seeds(fresh):
    held = set(starts(DESIGN))
    monitor = set(starts({"retention": MONITOR}))
    combined = held | monitor | fresh
    previous = {
        r["seed"]
        for root in (*replay.SOURCES.values(), prev.SOURCE, prior.SOURCE)
        for r in unpack(root / "starts.json.gz")
    }
    previous.update(starts(prior.DESIGN))
    previous.update(starts({"monitor": prior.MONITOR}))
    previous.update(starts(replay.DESIGN))
    previous.update(starts({"monitor": replay.MONITOR}))
    if (
        len(held) != 128
        or len(monitor) != 16
        or len(combined) != 256
        or combined & previous
    ):
        raise ValueError("Incomplete or overlapping seeds")
    if set(REPLACEMENTS) & combined:
        raise ValueError("Quarantined seed")
    prev.check_seeds(combined | set(REPLACEMENTS))
    return held


def audit():
    v14, parents, _ = replay.audit()
    parent = parents["contrast"]["step8"]
    report = read(SOURCE / "training.json")
    bank = read(SOURCE / "model.json")
    rows = unpack(SOURCE / "starts.json.gz")
    if (
        prev.old.sha((SOURCE / "starts.json.gz").read_bytes()) != report["sha256"]
        or prev.old.sha((SOURCE / "model.json").read_bytes()) != report["model"]
        or prev.old.sha((replay.SOURCES["contrast"] / "model.json").read_bytes())
        != report["source"]
        or set(bank) != set(prior.CHECKPOINTS)
        or bank["step0"] != parent[:-1] + [24, parent[-1]]
        or any(
            len(w) != 1812
            or w[:290] != parent[:290]
            or w[-2:] != [24, 0.45]
            or not np.isfinite(w).all()
            for w in bank.values()
        )
        or len(rows) != 4096
        or report["starts"] != 4096
    ):
        raise ValueError("Training provenance changed")
    archive = {
        (label, r["step"], replay.opening(r), r["branch"]): r
        for label, root in (("logout", prior.SOURCE), ("matched", prev.SOURCE))
        for r in unpack(root / "starts.json.gz")
        if r["depth"] is None
    }
    fresh = replay.audit_training(rows, archive, 0xA52FB981 ^ 0x31415926)
    check_seeds(fresh)
    return {"v14": v14, "parent": parent, **bank}, rows, report


def qualify(folder):
    models, _, _ = audit()
    folder.mkdir(exist_ok=True, parents=True)

    def play(task):
        part = replay.evaluate(folder, models, task, DESIGN, "parent")
        dest = folder / ("-".join(task) + ".json.gz")
        dest.write_bytes(prior.compressed(part))

    with ThreadPoolExecutor(max_workers=2) as pool:
        list(pool.map(play, prev.tasks()))


def alignment(rows, report):
    """Compare goal matches to shuffled labels within opening and segment index."""
    out = []
    goals = report["goals"]
    for step in range(1, 9):
        batch = [r for r in rows if r["step"] == step]
        observed = np.zeros((3, 3), dtype=int)
        matches = expected = count = 0
        for first in range(0, len(batch), 8):
            siblings = batch[first : first + 8]
            positions = {}
            for r in siblings:
                segments = r.get("segments", [])
                if len(segments) != max(0, (r["audit"]["steps"] - 1) // 24):
                    raise ValueError("Missing transitions")
                for k, (goal, label, change) in enumerate(segments):
                    z = np.clip(np.array(change) / goals["scale"], -4, 4)
                    dist = ((z - goals["centers"]) ** 2).sum(axis=1)
                    if dist[label] > min(dist) + 0.001:
                        raise ValueError("Incorrect assigned cluster")
                    observed[goal, label] += 1
                    positions.setdefault(k, []).append((goal, label))
            for pairs in positions.values():
                if len({g for g, _ in pairs}) < 2:
                    continue
                count += len(pairs)
                matches += sum(g == z for g, z in pairs)
                expected += sum(g == z for g, _ in pairs for _, z in pairs) / len(pairs)
        if observed.tolist() != report["stages"][step - 1]["transitions"]:
            raise ValueError("Bad transition counts")
        out.append(
            {
                "update": step,
                "total": int(observed.sum()),
                "matched": int(observed.trace()),
                "comparable": count,
                "hits": matches,
                "expected": expected,
                "excess": (matches - expected) / count if count else None,
            }
        )
    return out


def retention(monitor, models):
    standard = prior.retention(
        [r for r in monitor if r["arm"] != "parent"], models, MONITOR
    )
    with_parent = [
        dict(r, arm="step0") if r["arm"] == "parent" else r
        for r in monitor
        if r["arm"] != "step0"
    ]
    parent = prior.retention(with_parent, dict(models, step0=models["parent"]), MONITOR)
    parent["parent"] = parent.pop("step0")
    return {"vsInitialHierarchy": standard, "vsParent": parent}


def publish(folder):
    models, training, report = audit()
    monitor = [
        r
        for ck in ("parent", *prior.CHECKPOINTS)
        for r in unpack(folder / "track" / (ck + ".gz"))
    ]
    rows = [
        r
        for task in prev.tasks()
        for r in unpack(folder / "ref" / ("-".join(task) + ".json.gz"))
    ]
    rows.sort(
        key=lambda r: (
            r["trial"],
            r["kit"],
            r["venue"],
            r["seed"],
            r["side"],
            r["role"],
            r.get("depth", 0),
            r["arm"],
        )
    )
    if sum(r["seed"] == FIRST + 3016 for r in rows) != 32 or any(
        r["seed"] in REPLACEMENTS for r in rows
    ):
        raise ValueError("Invalid replacement group")
    if len(rows) != 7168:
        raise ValueError("Missing results")
    parent = replay.subset(rows, "parent", "step8")
    initial = replay.subset(rows, "step0", "step8")
    baseline = replay.subset(rows, "parent", "step0")
    prev.validate(initial, DESIGN)
    prev.validate(baseline, DESIGN)
    panels = prev.summary(parent, DESIGN)
    results = {
        "starts": len(rows),
        "excluded": {
            "seed": FIRST + 3014,
            "replacement": FIRST + 3016,
            "starts": 32,
            "arm": "step0",
            "venue": "browser",
            "kit": "varied",
            "side": 0,
            "result": "exit",
            "ticks": 530,
            "final": [3141, 3520, 3141, 3519],
        },
        "seeds": len(set(starts(DESIGN))),
        "trials": Counter(r["trial"] for r in rows),
        "model": report["model"],
        "sha256": prev.old.sha(prior.compressed(rows)),
        "vsParent": prev.pooled(parent),
        "vsInitialHierarchy": prev.pooled(initial),
        "timingOnly": prev.pooled(baseline),
        "panels": panels,
        "training": replay.coverage(training),
        "alignment": alignment(training, report),
    }
    tracking = dict(
        model=report["model"],
        sha256=prev.old.sha(prior.compressed(monitor)),
        seeds=16,
        starts=len(monitor),
        **retention(monitor, models),
    )
    contrasts = analyze(training, parent)
    OUT.mkdir(exist_ok=True)
    for name, data in (("monitor", monitor), ("starts", rows)):
        (OUT / (name + ".json.gz")).write_bytes(prior.compressed(data))
    for name, data in (
        ("qualification", results),
        ("retention", tracking),
        ("contrasts", contrasts),
    ):
        (OUT / (name + ".json")).write_text(
            json.dumps(data, indent=2, allow_nan=False) + "\n"
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--monitor", action="store_true")
    args = parser.parse_args()
    folder = args.folder.resolve()
    if args.monitor:
        monitor(folder / "track")
    else:
        qualify(folder / "ref")
        publish(folder)
