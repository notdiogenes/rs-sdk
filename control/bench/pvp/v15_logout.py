"""Clear Window. Continue Matched Combat with post-update server traces."""

import argparse
import gzip
import hashlib
import json
import tempfile
from pathlib import Path

import v15_matched as previous

base = previous.base
SOURCE = previous.OUT / "model.json"
OUT = previous.OUT.with_name("v15-logout")
FIRST = 4_195_000_000
STEPS = 8


def initialize():
    bank = previous.initialize()
    bank["step0"] = json.loads(SOURCE.read_bytes())["step8"]
    return bank


def layout(step):
    return [
        (cell, first - previous.FIRST + FIRST, n)
        for cell, first, n in previous.layout(step)
    ]


def design(*args):
    games, nets = previous.design(*args)
    for g in games:
        if g["mixed"]["verifyEscape"]:
            g["mixed"]["logoutAudit"] = True
    return games, nets


def simulate(folder, step, bank):
    return previous.v.q.bt.batch(
        folder, "logout", layout(step), lambda *args: design(*args, bank, step), 2
    )


def update(step, bank, path, games):
    weights, stats, rows = previous.update(step, bank, path, games)
    with gzip.open(path) as f:
        for row, g, raw in zip(rows, games, map(json.loads, f), strict=True):
            if g["mixed"]["verifyEscape"]:
                sample = raw["sample"]
                row.update(
                    window="".join(map(str, sample["logoutTrace"])),
                    clearSeats=sample.get("clearSeats", []),
                    proof=sample.get("logoutProof"),
                )
    return weights, stats, rows


def train(folder, output):
    bank = initialize()
    stages = []
    records = []
    folder.mkdir(exist_ok=True, parents=True)
    for step in range(1, STEPS + 1):
        with tempfile.TemporaryDirectory(dir=folder) as tmp:
            weights, stats, rows = update(step, bank, *simulate(Path(tmp), step, bank))
        bank[f"step{step}"] = weights
        stages.append(stats)
        records.extend(dict(r, step=step) for r in rows)
        print(step, stats, flush=True)
        checkpoints = {k: w for k, w in bank.items() if k.startswith("step")}
        output.mkdir(parents=True, exist_ok=True)
        payload = gzip.compress(
            json.dumps(records, separators=(",", ":")).encode(), mtime=0
        )
        model = base.h.prior.encode(checkpoints)
        report = {
            "stages": stages,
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
            tmp = output / (file + ".tmp")
            tmp.write_bytes(data)
            tmp.replace(output / file)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--output", type=Path, default=OUT)
    args = parser.parse_args()
    train(args.folder.resolve(), args.output)
