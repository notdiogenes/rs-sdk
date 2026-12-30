"""Describe recorded Escape trajectories after training. Never used for updates."""

import argparse
import gzip
import json
from collections import defaultdict
from pathlib import Path

import v15_parallel as p
from v15_sustain_analysis import metrics, summary


def analyze(folder, source):
    training = json.loads((source / "training.json").read_text())
    rows = json.loads(gzip.decompress((source / "starts.json.gz").read_bytes()))
    groups = defaultdict(list)
    for step, stage in enumerate(training["stages"], 1):
        path = folder / str(step) / f"{p.s.FIRST + step * 10000}.gz"
        with gzip.open(path) as f:
            selected = (r for r in rows if r["stage"] == step)
            for row, raw in zip(selected, map(json.loads, f), strict=True):
                if not row["cell"].startswith("escape"):
                    continue
                sample = metrics(row, raw)
                band = stage["radii"][row["venue"]] or "standard"
                groups[f"batch/{step}/{row['venue']}"].append(sample)
                for opponent in ("all", row["rival"]):
                    groups[f"{band}/{row['venue']}/{opponent}"].append(sample)
    return {k: summary(v) for k, v in groups.items()}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--source", type=Path, default=p.OUT)
    parser.add_argument("--output", type=Path, default=p.OUT / "movement.json")
    args = parser.parse_args()
    result = analyze(args.folder, args.source)
    args.output.write_bytes(p.h.prior.encode(result))
    for key, value in result.items():
        if key.endswith("/all"):
            print(key, value)
