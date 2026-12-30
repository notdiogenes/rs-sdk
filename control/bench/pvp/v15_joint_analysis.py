"""Recheck trajectory forks and compare the first six choices on discordant pairs."""

import argparse
import gzip
import json
from collections import Counter, defaultdict
from pathlib import Path

import v15_joint as joint

LABELS = ("wait", "melee", "ranged", "directMagic", "hold", "eat", "walk")


def analyze(folder):
    contrasts = []
    for stage in range(1, 5):
        with gzip.open(folder / "branches" / f"{stage}.json.gz") as src:
            spec, rows = json.load(src)
        if spec[:2] != ["branches", stage]:
            raise ValueError("Unexpected trace")
        # Recheck the entire prefix including the incoming observation.
        _, stats = joint.prev.lessons(rows, True)
        pairs = defaultdict(list)
        for r in rows:
            if r["cell"].startswith("escape"):
                pairs[tuple(r[k] for k in ("venue", "seed", "side", "rival"))].append(r)
        for (venue, seed, side, rival), pair in pairs.items():
            a, b = sorted(pair, key=lambda r: -r["away"])
            if a["away"] == b["away"]:
                continue
            at = joint.prev.fork_at(seed)
            tr = [r["audit"]["trace"][at:] for r in (a, b)]
            horizon = min(6, len(tr[0]), len(tr[1]))
            if horizon < 1:
                raise ValueError("No decision at fork")
            contrasts.append(
                {
                    "stage": stage,
                    "seed": seed,
                    "venue": venue,
                    "side": side,
                    "rival": rival,
                    "depth": a["depth"],
                    "fork": at,
                    "steps": horizon,
                    "away": [LABELS[z[0]] for z in tr[0][:horizon]],
                    "other": [LABELS[z[0]] for z in tr[1][:horizon]],
                    "otherReward": b["reward"],
                }
            )
        if not stats["branched"]:
            raise ValueError("No forks")
    totals = {
        key: dict(Counter(a for row in contrasts for a in row[key]))
        for key in ["away", "other"]
    }
    return {
        "pairs": len(contrasts),
        "standard": sum(c["depth"] is None for c in contrasts),
        "counts": totals,
        "examples": contrasts,
    }


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folder", type=Path)
    p.add_argument("--output", type=Path, default=joint.ROOT / "branches.json")
    args = p.parse_args()
    data = analyze(args.folder)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(data, indent=2) + "\n")
    print({k: v for k, v in data.items() if k != "examples"})
