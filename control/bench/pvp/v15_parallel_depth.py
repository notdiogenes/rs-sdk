"""Matched post-training comparison at distances shorter than standard Escape."""

import argparse
import gzip
import hashlib
import json
from pathlib import Path

import v15_parallel as p

FIRST = 4_239_500_000
BANDS = (1, 3, 7, 15, 31, 63, 127)


def summarize(rows, arms):
    groups = {}
    seen = set()
    for row in rows:
        key = tuple(row[k] for k in ("venue", "cell", "seed", "side", "depth", "rival"))
        if (key, row["arm"]) in seen:
            raise ValueError("Duplicate start")
        seen.add((key, row["arm"]))
        groups.setdefault(key, set()).add(row["arm"])
    if len(groups) != 192 or any(g != set(arms) for g in groups.values()):
        raise ValueError("Unpaired starts")
    result = {}
    for v in p.VENUES:
        for name in arms:
            block = [r for r in rows if r["venue"] == v and r["arm"] == name]
            if len(block) != 96:
                raise ValueError("Wrong venue size")
            away = [r for r in block if r["away"]]
            result[v + "/" + name] = {
                "away": len(away),
                "exit": sum(r["outcome"] == "exit" for r in away),
                "logout": sum(r["outcome"] == "logout" for r in away),
                "vsV14": sum(r["rival"] == "v14" for r in away),
                "maxDepth": max((r["depth"] for r in away), default=None),
            }
    return result


def probe(folder, output):
    banks = {}
    used = set()
    for name, root in (("parallel", p.OUT), ("pooled", p.s.OUT)):
        training = json.loads((root / "training.json").read_bytes())
        used.update(training["seeds"])
        model = (root / "model.json").read_bytes()
        if hashlib.sha256(model).hexdigest() != training["modelSha256"]:
            raise ValueError("Wrong training bank")
        banks[name] = json.loads(model)
    step = min(map(len, banks.values())) - 1
    arms = {k: b[f"step{step}"]["weights"] for k, b in banks.items()}
    records = []
    bands = {}
    design = p.h.base.q.bt.blocks(FIRST, 24, ("escape30", "escape22"))
    for radius in BANDS:
        src, games = p.h.base.q.bt.batch(
            folder / str(radius),
            "transfer",
            design,
            lambda *args, radius=radius: p.h.design(*args, arms, step + 1, radius),
            1,
        )
        rows = p.h.base.strip(p.h.base.wild_results(src, games))
        if used.intersection(r["seed"] for r in rows):
            raise ValueError("Overlapping seeds")
        with gzip.open(src) as stream:
            for row, raw in zip(rows, map(json.loads, stream), strict=True):
                row.update(outcome=raw["outcome"], ticks=raw["ticks"], radius=radius)
        bands[radius] = summarize(rows, arms)
        print(radius, bands[radius], flush=True)
        records.extend(rows)
    output.mkdir(exist_ok=True, parents=True)
    raw = gzip.compress(json.dumps(records, separators=(",", ":")).encode(), mtime=0)
    report = {
        "step": step,
        "bands": bands,
        "starts": len(records),
        "sha256": hashlib.sha256(raw).hexdigest(),
    }
    (output / "depth.json.gz").write_bytes(raw)
    (output / "depth.json").write_bytes(p.h.prior.encode(report))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--output", type=Path, default=p.OUT)
    args = parser.parse_args()
    probe(args.folder.resolve(), args.output)
