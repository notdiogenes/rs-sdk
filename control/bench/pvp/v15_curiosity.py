"""Joint training with count-based exploration and diverse transition goals."""

import argparse
import gzip
import hashlib
import json
import tempfile
from collections import Counter
from pathlib import Path

import v15_hierarchy as parent
from v15_novelty import CURIOSITY

base = parent.base
prev = parent.prev
SOURCE = parent.OUT / "model.json"
FIRST = 4_186_000_000
SPAN = parent.SPAN
STEPS = parent.STEPS
BONUS = parent.BONUS

ARMS = ("control", "curiosity")


def output(arm):
    return parent.OUT.with_name(
        "v15-curiosity" if arm == "curiosity" else "v15-curiosity-control"
    )


def initialize():
    bank = parent.initialize()
    bank["step0"] = json.loads(SOURCE.read_bytes())["step8"]
    return bank


def layout(step):
    # Replay of the original level-22 block confirmed an invalid Deathmatch exit.
    # Use the next block with the same kit parity for both arms.
    return [
        (
            c,
            s - parent.FIRST + FIRST + (8 if step == 2 and c == "deathmatch22" else 0),
            n,
        )
        for c, s, n in parent.layout(step)
    ]


def design(*args):
    games, nets = parent.design(*args)
    for g in games:
        if "archive" in g:
            g["mixed"]["explore"] ^= 0x7D91257B
    return games, nets


def simulate(folder, step, bank):
    return prev.v.q.bt.batch(
        folder, "curiosity", layout(step), lambda *args: design(*args, bank, step), 2
    )


def baseline():
    return json.loads((parent.OUT / "training.json").read_bytes())["goals"]


def update(step, bank, goals, path, games, learn):
    rows = prev.pop.collect(path, games, [prev.stream(0, 0, i) for i in range(8)])
    for row, g in zip(rows, games, strict=True):
        row["kit"] = g["kit"]
    weights, stats, goals = learn(bank[f"step{step - 1}"], rows, goals)
    stats["opponents"] = Counter(r["rival"] for r in rows)
    base.h.base.strip(rows)
    with gzip.open(path) as f:
        for row, g, raw in zip(rows, games, map(json.loads, f), strict=True):
            if "archive" in g:
                row.update(
                    archive=g["archive"],
                    origin=g["origin"],
                    stream=g["mixed"]["explore"],
                )
            if g["mixed"]["verifyEscape"]:
                sample = raw["sample"]
                row.update(
                    window="".join(map(str, sample["logoutTrace"])),
                    clearSeats=sample.get("clearSeats", []),
                    proof=sample.get("logoutProof"),
                )
    return weights, stats, rows, goals


def train(folder, arm):
    dest = output(arm)
    goals = baseline()
    learn = parent.learn
    if arm == "curiosity":
        from v15_novelty import discover, learn

        goals = discover(goals)
    bank = initialize()
    stages = []
    records = []
    folder.mkdir(exist_ok=True, parents=True)
    for step in range(1, STEPS + 1):
        with tempfile.TemporaryDirectory(dir=folder) as tmp:
            weights, stats, rows, goals = update(
                step, bank, goals, *simulate(Path(tmp), step, bank), learn
            )
        bank[f"step{step}"] = weights
        stages.append(stats)
        records.extend(dict(r, step=step) for r in rows)
        print(step, stats, flush=True)
        checkpoints = {k: w for k, w in bank.items() if k.startswith("step")}
        dest.mkdir(parents=True, exist_ok=True)
        payload = gzip.compress(
            json.dumps(records, separators=(",", ":")).encode(), mtime=0
        )
        model = base.h.prior.encode(checkpoints)
        report = {
            "stages": stages,
            "arm": arm,
            "curiosity": CURIOSITY if arm == "curiosity" else 0,
            "goals": goals,
            "span": SPAN,
            "bonus": BONUS,
            "starts": len(records),
            "source": hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
            "model": hashlib.sha256(model).hexdigest(),
            "sha256": hashlib.sha256(payload).hexdigest(),
        }
        for file, data in [
            ("starts.json.gz", payload),
            ("training.json", base.h.prior.encode(report)),
            ("model.json", model),
        ]:
            tmp = dest / (file + ".tmp")
            tmp.write_bytes(data)
            tmp.replace(dest / file)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("arm", choices=ARMS)
    args = parser.parse_args()
    train(args.folder.resolve(), args.arm)
