"""Paired transfer probe after training. No policy updates or model selection."""

import argparse
import gzip
import hashlib
import json
from pathlib import Path

import v15_sustain as s
from v15_sustain import h


def probe(folder, output):
    model = (s.OUT / "model.json").read_bytes()
    bank = json.loads(model)
    training = json.loads((s.OUT / "training.json").read_bytes())
    step = len(training["stages"])
    arms = {key: bank[key]["weights"] for key in ("step0", f"step{step}")}
    summary = {}
    records = []
    for radius in (15, 31):
        # Match the opening RNG across depth bands, including equipment.
        first = s.FIRST + 8_000_000
        design = h.base.q.bt.blocks(first, 24, ("escape30", "escape22"))
        src, games = h.base.q.bt.batch(
            folder / str(radius),
            "transfer",
            design,
            lambda *args, radius=radius: h.design(*args, arms, step + 1, radius),
            1,
        )
        rows = h.base.strip(h.base.wild_results(src, games))
        if set(training["seeds"]).intersection(r["seed"] for r in rows):
            raise ValueError("Training seed in probe")
        with gzip.open(src) as stream:
            for row, raw in zip(rows, map(json.loads, stream), strict=True):
                row["outcome"] = raw["outcome"]
                row["ticks"] = raw["ticks"]
        pairs = {}
        for r in rows:
            key = tuple(
                r[k] for k in ("venue", "cell", "seed", "side", "depth", "rival")
            )
            pairs.setdefault(key, {})[r["arm"]] = r["away"]
        if (
            len(rows) != 384
            or len(pairs) != 192
            or any(p.keys() != arms.keys() for p in pairs.values())
        ):
            raise ValueError("Unpaired depth probe")
        summary[radius] = {
            "away": {k: sum(p[k] for p in pairs.values()) for k in arms},
            "both": sum(all(p.values()) for p in pairs.values()),
            "openings": len(pairs),
            "byVenueAndRival": {
                venue + "/" + rival: {
                    arm: sum(
                        r["away"]
                        for r in rows
                        if (r["venue"], r["rival"], r["arm"]) == (venue, rival, arm)
                    )
                    for arm in arms
                }
                for venue in ("arena", "browser")
                for rival in h.base.OPPONENTS
            },
        }
        records.extend(rows)
    output.mkdir(exist_ok=True, parents=True)
    raw = gzip.compress(json.dumps(records, separators=(",", ":")).encode(), mtime=0)
    (output / "depth.json.gz").write_bytes(raw)
    report = {
        "bands": summary,
        "modelSha256": hashlib.sha256(model).hexdigest(),
        "sha256": hashlib.sha256(raw).hexdigest(),
    }
    (output / "depth.json").write_bytes(h.prior.encode(report))
    print(summary)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--output", type=Path, default=s.OUT)
    args = parser.parse_args()
    probe(args.folder.resolve(), args.output)
