"""One Lasting Intent model, two independent starting-distance schedules."""

import argparse
from pathlib import Path

import numpy as np

import v15_sustain as s
from v15_sustain import h

OUT = h.base.q.ROOT / "v15-parallel"
VENUES = ("arena", "browser")
TARGET = 10


def decision(radius, recent):
    if radius is None:
        return "full"
    if recent[-1] >= TARGET:
        return "advance"
    if len(recent) >= 6 and sum(recent[-3:]) <= sum(recent[-6:-3]):
        return "stall"
    return "repeat"


def design(cell, first, n, arms, step, radii):
    games, nets = h.design(cell, first, n, arms, step, None)
    if cell.startswith("escape"):
        for game in games:
            mixed = game["mixed"]
            radius = radii["browser" if "fleet" in mixed else "arena"]
            if radius is not None:
                low = 0 if radius == 1 else radius // 2 + 1
                mixed["curriculumDepth"] = int(
                    np.random.default_rng(game["seed"]).integers(low, radius + 1)
                )
    return games, nets


def collect(folder, step, weights, radii, jobs):
    first = s.FIRST + 10000 * step
    schedule = h.base.q.bt.blocks(first, s.COUNT, h.base.CELLS)
    path, games = h.base.q.bt.batch(
        folder / str(step),
        "parallel",
        schedule,
        lambda *args: design(*args, {"actor": weights}, step, radii),
        jobs,
    )
    rows = h.base.wild_results(path, games)
    if len(rows) != 384 or any(
        len(r["audit"].get("trace", [])) != r["audit"]["steps"] for r in rows
    ):
        raise ValueError("Incomplete batch")
    return h.base.tag(rows, "parallel", step)


def train(folder, output, jobs, snapshots=None):
    weights = s.initial()
    models = {"step0": {"weights": weights}}
    records, stages = [], []
    index = dict.fromkeys(VENUES, 0)
    recent = {v: [] for v in VENUES}
    while True:
        step = len(stages) + 1
        radii = {v: h.RADII[index[v]] for v in VENUES}
        rows = collect(folder, step, weights, radii, jobs)
        weights, info = h.update("intent", weights, rows, [])
        totals = s.breakdown(rows)
        decisions = {}
        for v in VENUES:
            recent[v].append(totals[v + "/escape"]["away"])
            decisions[v] = decision(radii[v], recent[v])
            if decisions[v] == "advance":
                index[v] += 1
                recent[v].clear()
        result = "repeat"
        if set(decisions.values()) <= {"full", "stall"}:
            result = "stall" if "stall" in decisions.values() else "full"
        info.update(radii=radii, decisions=decisions, decision=result, byMode=totals)
        models[f"step{step}"] = {"weights": weights}
        stages.append(info)
        records.extend(h.base.strip(rows))
        if snapshots:
            s.save(snapshots / str(step), models, records, stages)
        print("step", step, radii, decisions, totals, result, flush=True)
        if result != "repeat":
            s.save(output, models, records, stages)
            return


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folder", type=Path)
    p.add_argument("--output", type=Path, default=OUT)
    p.add_argument("--jobs", type=int, choices=(1, 2), default=2)
    p.add_argument("--snapshots", type=Path)
    args = p.parse_args()
    train(args.folder.resolve(), args.output, args.jobs, args.snapshots)
