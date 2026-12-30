"""One Lasting Intent policy with an outcome-gated distance curriculum."""

import argparse
import gzip
import hashlib
import json
from pathlib import Path

import v15_horizon as h

SOURCE = h.OUT / "model.json"
OUT = h.base.q.ROOT / "v15-sustain"
FIRST = 4_231_000_000
COUNT = 24
TARGET = 20


def initial():
    if (
        hashlib.sha256(SOURCE.read_bytes()).hexdigest()
        != "4955052fc5c284169895dc3221852c2ce093480763ad82be6b56e9b5ad5e5531"
    ):
        raise ValueError("Changed starting bank")
    return json.loads(SOURCE.read_text())["intent4"]["weights"]


def decision(radius, counts):
    if radius is None:
        return "full"
    if counts[-1] >= TARGET:
        return "advance"
    if (
        len(counts) >= 6
        and max(counts[-6:]) < TARGET
        and sum(counts[-3:]) <= sum(counts[-6:-3])
    ):
        return "stall"
    return "repeat"


def collect(folder, step, weights, radius, jobs):
    first = FIRST + 10000 * step
    schedule = h.base.q.bt.blocks(first, COUNT, h.base.CELLS)
    path, games = h.base.q.bt.batch(
        folder / str(step),
        "sustain",
        schedule,
        lambda *args: h.design(*args, {"actor": weights}, step, radius),
        jobs,
    )
    rows = h.base.wild_results(path, games)
    if len(rows) != 384 or any(
        len(r["audit"].get("trace", [])) != r["audit"]["steps"] for r in rows
    ):
        raise ValueError("Incomplete batch")
    return h.base.tag(rows, "sustain", step)


def save(folder, models, rows, stages):
    folder.mkdir(exist_ok=True, parents=True)
    blob = gzip.compress(json.dumps(rows, separators=(",", ":")).encode(), mtime=0)
    model = h.prior.encode(models)
    report = {
        "seeds": sorted({r["seed"] for r in rows}),
        "starts": len(rows),
        "sha256": hashlib.sha256(blob).hexdigest(),
        "modelSha256": hashlib.sha256(model).hexdigest(),
        "sourceSha256": hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
        "temperature": h.TEMP,
        "rate": h.prior.RATE,
        "stages": stages,
    }
    for key, data in (
        ("starts.json.gz", blob),
        ("training.json", h.prior.encode(report)),
        ("model.json", model),
    ):
        temp = folder / (key + ".tmp")
        temp.write_bytes(data)
        temp.replace(folder / key)


def breakdown(rows):
    stats = {}
    for venue in ("arena", "browser"):
        for mode in ("escape", "deathmatch"):
            group = [r for r in h.closed(rows, mode) if r["venue"] == venue]
            if len(group) != 96:
                raise ValueError("Unbalanced batch")
            stats[venue + "/" + mode] = {
                key: sum(r[key] for r in group)
                for key in ("win", "alive", "away", "timeout")
            }
    return stats


def train(folder, output, jobs, snapshots=None):
    weights = initial()
    models = {"step0": {"weights": weights}}
    stages, records, counts = [], [], []
    index = 0
    while True:
        step = len(stages) + 1
        radius = h.RADII[index]
        rows = collect(folder, step, weights, radius, jobs)
        weights, info = h.update("intent", weights, rows, [])
        counts.append(info["escape"]["away"])
        result = decision(radius, counts)
        info.update(radius=radius, decision=result, byMode=breakdown(rows))
        models[f"step{step}"] = {"weights": weights}
        stages.append(info)
        records.extend(h.base.strip(rows))
        if snapshots:
            save(snapshots / str(step), models, records, stages)
        print(
            "step",
            step,
            "radius",
            radius,
            "disengaged",
            counts[-1],
            result,
            info["byMode"],
            flush=True,
        )
        if result in ("stall", "full"):
            save(output, models, records, stages)
            return
        if result == "advance":
            index += 1
            counts = []


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folder", type=Path)
    p.add_argument("--output", type=Path, default=OUT)
    p.add_argument("--jobs", type=int, choices=(1, 2), default=2)
    p.add_argument("--snapshots", type=Path)
    args = p.parse_args()
    train(args.folder.resolve(), args.output, args.jobs, args.snapshots)
