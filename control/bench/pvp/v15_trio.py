"""Joint training with count-based exploration and diverse transition goals."""

import argparse
import gzip
import hashlib
import json
import tempfile
from functools import partial
from pathlib import Path

import numpy as np

import v15_curiosity as curiosity
import v15_hierarchy as parent
from v15_novelty import CURIOSITY

base = parent.base
prev = parent.prev
SOURCE = curiosity.output("curiosity") / "model.json"
FIRST = 4_183_000_000
SPAN = parent.SPAN
STEPS = parent.STEPS
BONUS = parent.BONUS
EXTRA = {"capacity": 32, "observations": 16, "credit": 0}


def output(arm):
    return parent.OUT.with_name("v15-trio-" + arm)


def initialize(arm):
    bank = curiosity.initialize()
    w = json.loads(SOURCE.read_bytes())["step8"]
    rows = np.array(w[290:-2]).reshape(19, 80)
    expanded = np.pad(rows, ((0, 0), (0, EXTRA[arm])))
    bank["step0"] = w[:290] + expanded.ravel().tolist() + w[-2:]
    return bank


def layout(step):
    # Seeds 4183043004 and 4183053005 exited the Deathmatch boundary. Preserve kit parity.
    return [
        (
            c,
            s
            - parent.FIRST
            + FIRST
            + (8 if step in (4, 5) and c == "deathmatch22" else 0),
            n,
        )
        for c, s, n in parent.layout(step)
    ]


def design(*args):
    games, nets = curiosity.design(*args)
    for g in games:
        if "archive" in g:
            g["mixed"]["explore"] ^= 0x195AC71D
    return games, nets


def simulate(folder, step, bank):
    return prev.v.q.bt.batch(
        folder, "trio", layout(step), lambda *args: design(*args, bank, step), 2
    )


def train(folder, arm):
    from v15_novelty import learn

    dest = output(arm)
    goals = json.loads(SOURCE.with_name("training.json").read_bytes())["goals"]
    bank = initialize(arm)
    stages = []
    records = []
    folder.mkdir(exist_ok=True, parents=True)
    for step in range(1, STEPS + 1):
        with tempfile.TemporaryDirectory(dir=folder) as tmp:
            weights, stats, rows, goals = curiosity.update(
                step,
                bank,
                goals,
                *simulate(Path(tmp), step, bank),
                partial(learn, temporal=arm == "credit"),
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
            "curiosity": CURIOSITY,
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
    parser.add_argument("arm", choices=EXTRA)
    args = parser.parse_args()
    train(args.folder.resolve(), args.arm)
