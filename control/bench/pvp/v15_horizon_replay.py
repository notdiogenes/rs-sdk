"""Measure primary-choice probabilities on the recorded successful demonstrations."""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np

import v15_horizon as h


def measure(rows, models):
    sources = {key: h.actor(w) for key, w in h.teachers().items()}
    results = {}
    for mode in ("escape", "deathmatch"):
        examples = []
        for row in h.closed(rows, mode):
            if row["reward"] != 1 or not row["audit"].get("trace"):
                continue
            records = np.array([z[:66] for z in row["audit"]["trace"]])
            x = records[:, 3:59]
            y = records[:, 0].astype(int)
            raw = records[:, 59:66]
            legal = raw > -999
            offsets = raw - x @ sources[row["arm"]][:7].T
            values = {}
            for label in ["step0", "replay1", "replay2", "replay3", "replay4"]:
                w = h.actor(models[label]["weights"])
                logits = np.where(legal, (offsets + x @ w[:7].T) / h.TEMP, -np.inf)
                p = h.base.probs(logits)[np.arange(len(y)), y]
                values[label] = float(p.mean())
            examples.append(values)
        results[mode] = {
            "starts": len(examples),
            "meanProbability": {
                k: float(np.mean([v[k] for v in examples])) for k in examples[0]
            },
        }
    return results


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--output", type=Path, default=h.OUT)
    args = parser.parse_args()
    demos = h.collect(args.folder.resolve(), "replay", 0, h.teachers())
    model = (h.OUT / "model.json").read_bytes()
    report = measure(demos, json.loads(model))
    report["modelSha256"] = hashlib.sha256(model).hexdigest()
    args.output.mkdir(exist_ok=True, parents=True)
    (args.output / "replay.json").write_bytes(h.prior.encode(report))
    print(report)
