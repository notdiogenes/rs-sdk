"""One policy, matched loadouts, eight-way contrasts on terminal returns."""

import argparse
import gzip
import hashlib
import json
import tempfile
from collections import Counter
from pathlib import Path

import v15_population as pop
from v15_midpoint_referee import stream

base = pop.base
v = pop.v
SOURCE = pop.OUT / "model.json"
OUT = v.q.ROOT / "v15-matched"
FIRST = 4_198_000_000
STEPS = 8
BRANCHES = 8


def initialize():
    bank = pop.initialize()
    bank["step0"] = json.loads(SOURCE.read_bytes())["step8"]
    return bank


def layout(step):
    return [
        (c, FIRST + step * 10000 + i * 1000 + 4 * int(c.endswith("22")), 4)
        for i, c in enumerate(v.CELLS)
    ]


def condition(seed, step, wild):
    idx = seed % 8
    varied = (idx + (step - 1) // 2) % 2 == 1
    kit = "varied" if varied else "fixed"
    # Each step reserves one fixed and one varied seed at standard depth.
    slot = (idx // 2 + step - 1) % 4
    if not wild or slot == 3:
        return kit, None
    return kit, (24, 32, 40)[slot] if varied else (8, 14, 20)[slot]


def design(cell, first, n, bank, step):
    games = []
    source, nets = pop.design(cell, first, n, bank, step, depths=(None,), masks=(0,))
    for g in source:
        m = g["mixed"]
        seed, seat = g["seed"], g["side"]
        kit, depth = condition(seed, step, m["verifyEscape"])
        if kit == "fixed":
            m["defender"] = v.old.anchor("v14")
            m["attacker"] = v.old.anchor("v14")
        else:
            m["defender"], m["attacker"] = v.q.pair(seed)
        if depth is not None:
            m["curriculumDepth"] = depth
        if "rivalExplore" in m:
            m["rivalExplore"] = stream(seed, seat, 0) ^ 0x55555555
        for branch in range(BRANCHES):
            games.append(dict(g, mixed=dict(m, explore=stream(seed, seat, branch))))
    return games, nets


def simulate(folder, step, bank):
    return v.q.bt.batch(
        folder, "matched", layout(step), lambda *args: design(*args, bank, step), 2
    )


def advantages(rows):
    credit = []
    for i in range(0, len(rows), BRANCHES):
        group = rows[i : i + BRANCHES]
        if [r["branch"] for r in group] != list(range(BRANCHES)) or any(
            len({r[k] for r in group}) != 1
            for k in ("seed", "side", "venue", "cell", "depth", "kit", "rival")
        ):
            raise ValueError("Incomplete or mixed opening")
        total = sum(r["reward"] for r in group)
        credit.extend((BRANCHES * r["reward"] - total) / (BRANCHES - 1) for r in group)
    return credit


def update(step, bank, path, games):
    masks = [stream(0, 0, i) for i in range(BRANCHES)]
    rows = pop.collect(path, games, masks)
    for row in rows:
        row["kit"], d = condition(row["seed"], step, row["cell"].startswith("escape"))
        if row["depth"] != d:
            raise ValueError("Unexpected depth")
    counts = Counter(r["rival"] for r in rows)
    if counts != {name: 64 for name in pop.roster(step)}:
        raise ValueError("Unbalanced opponents")
    weights, stats = base.apply_credit(bank[f"step{step - 1}"], rows, advantages(rows))
    stats.pop("different")
    stats["contrasts"] = sum(
        "escape" in endings and bool({"death", "double"} & endings)
        for endings in (
            {r["ending"] for r in rows[i : i + BRANCHES]}
            for i in range(0, len(rows), BRANCHES)
        )
    )
    return weights, dict(stats, opponents=counts), base.h.base.strip(rows)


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
