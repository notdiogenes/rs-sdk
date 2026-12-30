"""Describe recorded Escape trajectories after training. Never used for updates."""

import argparse
import gzip
import json
from collections import defaultdict
from pathlib import Path
from statistics import median

import v15_sustain as s


def metrics(row, raw):
    if any(row[k] != raw[k] for k in ("arm", "seed", "side", "rival")):
        raise ValueError("Wrong fight")
    frames = raw["sample"]["frames"]
    start = frames[0][1]
    if row["depth"] is not None and start - 3520 != row["depth"]:
        raise ValueError("Wrong depth")
    if row["audit"]["hash"] != raw["sample"]["full"]["v15"]["hash"]:
        raise ValueError("Wrong actions")
    gap = max(max(abs(x - a), abs(z - b)) for x, z, a, b, *_ in frames)
    progress = start - min(frame[1] for frame in frames)
    exit_ = raw["outcome"] == "exit" and frames[-1][1] < 3520
    logout = raw["outcome"] == "logout"
    if bool(row["away"]) != (exit_ or logout):
        raise ValueError("Escape score mismatch")
    return {
        "depth": start - 3520,
        "exit": int(exit_),
        "logout": int(logout),
        "maxGap": gap,
        "progress": progress,
        "walk": row["audit"]["counts"]["walk"],
        "win": row["win"],
        "timeout": row["timeout"],
    }


def summary(rows):
    return {
        "starts": len(rows),
        "medianProgress": median(r["progress"] for r in rows),
        "medianGap": median(r["maxGap"] for r in rows),
        "anyProgress": sum(r["progress"] > 0 for r in rows),
        "anyWalk": sum(r["walk"] > 0 for r in rows),
        "reached12": sum(r["maxGap"] >= 12 for r in rows),
        "maxExitDepth": max((r["depth"] for r in rows if r["exit"]), default=None),
        **{k: sum(r[k] for r in rows) for k in ("exit", "logout", "win", "timeout")},
    }


def analyze(folder, source):
    training = json.loads((source / "training.json").read_text())
    rows = json.loads(gzip.decompress((source / "starts.json.gz").read_bytes()))
    groups = defaultdict(list)
    for step, stage in enumerate(training["stages"], 1):
        path = folder / str(step) / f"{s.FIRST + step * 10000}.gz"
        with gzip.open(path) as f:
            selected = (r for r in rows if r["stage"] == step)
            for row, raw in zip(selected, map(json.loads, f), strict=True):
                if not row["cell"].startswith("escape"):
                    continue
                sample = metrics(row, raw)
                band = stage["radius"] or "standard"
                for opponent in ("all", row["rival"]):
                    groups[f"{band}/{row['venue']}/{opponent}"].append(sample)
    return {k: summary(v) for k, v in groups.items()}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--source", type=Path, default=s.OUT)
    parser.add_argument("--output", type=Path, default=s.OUT / "movement.json")
    args = parser.parse_args()
    result = analyze(args.folder, args.source)
    args.output.write_bytes(s.h.prior.encode(result))
    for key, value in result.items():
        if key.endswith("/all"):
            print(key, value)
