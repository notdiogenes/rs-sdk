"""Outcome-only continuation of Sequence Combat at fixed temperature."""

import argparse
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np

import v15_four as base
from v15_joint import arm_summary, project

OUTPUT = base.q.ROOT / "v15-retention"
TEMP = 0.15
FIRST = 4_250_000_000
N = 24
STEPS = 4
RATE = 0.035
SOURCE = base.OUT / "model.json"


def initial():
    weights = json.loads(SOURCE.read_text())["inference"]["weights"]
    if weights != base.pack(base.BASE, TEMP):
        raise ValueError("Sequence mismatch")
    return weights


def design(cell, first, n, weights, step):
    games, nets = base.design(cell, first, n, {"actor": weights}, "curriculum", step, 0)
    for g in games:
        mixed = g["mixed"]
        if cell.startswith("escape"):
            offset = g["seed"] - first
            if (offset // 3 + step) % 2:
                mixed.pop("curriculumDepth")
            else:
                mixed["curriculumDepth"] = int(
                    np.random.default_rng(g["seed"]).integers(2**step)
                )
    return games, nets


def collect(folder, step, weights, jobs):
    first = FIRST + step * 10000
    src, games = base.q.bt.batch(
        folder / str(step),
        "retention",
        base.q.bt.blocks(first, N, base.CELLS),
        lambda *a: design(*a, weights, step),
        jobs,
    )
    rows = base.wild_results(src, games)
    if len(rows) != 16 * N or any(
        len(r["audit"].get("trace", [])) != r["audit"]["steps"] for r in rows
    ):
        raise ValueError("Missing training decisions")
    return rows


def gradient(rows, actor):
    # The sampler adds Gumbel noise scaled by TEMP. Scale the recorded
    # choice scores and the reconstructed latent scores identically.
    # The common derivative factor 1/T cancels in each normalized block.
    examples, _ = base.lessons(rows, False)

    def scaled():
        for trace, advantage in examples:
            if not advantage or not trace:
                continue
            adjusted = []
            for entry in trace:
                z = entry.copy()
                for index in (*range(59, 66), *range(66, len(z), 5)):
                    z[index] /= TEMP
                adjusted.append(z)
            yield adjusted, advantage

    return base.gradient(scaled(), actor / TEMP)


def update(rows, weights):
    if weights[-1] != TEMP:
        raise ValueError("Changed temperature")
    actor = np.array(weights[290:-1]).reshape(15, base.W)
    objectives = [
        [r for r in rows if r["cell"].startswith(mode)]
        for mode in ("escape", "deathmatch")
    ]
    grad, info = project(*(gradient(group, actor) for group in objectives), True)
    if not np.isfinite(grad).all():
        raise ValueError("Nonfinite gradient")
    updated = (actor + RATE * grad).round(7)
    info["updateNorm"] = float(np.linalg.norm(updated - actor))
    info["escape"], info["deathmatch"] = map(arm_summary, objectives)
    return base.pack(updated, TEMP), info


def encode(data):
    return (json.dumps(data, indent=2, allow_nan=False) + "\n").encode()


def train(folder, output, jobs):
    weights = initial()
    models = {"step0": {"weights": weights}}
    stages, records = [], []
    for step in range(1, STEPS + 1):
        rows = collect(folder, step, weights, jobs)
        weights, info = update(rows, weights)
        models[f"step{step}"] = {"weights": weights}
        records.extend(base.strip(base.tag(rows, "retention", step)))
        stages.append(info)
        print("updated", step, info, flush=True)
    output.mkdir(exist_ok=True, parents=True)
    model = encode(models)
    blob = gzip.compress(json.dumps(records, separators=(",", ":")).encode(), mtime=0)
    training = {
        "seeds": sorted({r["seed"] for r in records}),
        "starts": len(records),
        "sha256": hashlib.sha256(blob).hexdigest(),
        "modelSha256": hashlib.sha256(model).hexdigest(),
        "sourceSha256": hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
        "stages": stages,
        "temperature": TEMP,
        "rate": RATE,
    }
    (output / "starts.json.gz").write_bytes(blob)
    (output / "training.json").write_bytes(encode(training))
    (output / "model.json").write_bytes(model)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folder", type=Path)
    p.add_argument("--jobs", type=int, default=3)
    p.add_argument("--output", type=Path, default=OUTPUT)
    args = p.parse_args()
    train(args.folder.resolve(), args.output, args.jobs)
