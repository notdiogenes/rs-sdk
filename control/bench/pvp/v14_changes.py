"""Explain aggregate changes with paired win flips and recorded spell counts."""

import gzip
import json
from collections import defaultdict
from itertools import product

from full_referee import common
from v14_referee import CONTEXTS, MODES, OUT


def changes(rows):
    pairs = defaultdict(dict)
    for row in rows:
        key = (row["panel"], row["cell"], row["seed"], row["side"], row["rival"])
        if row["arm"] in pairs[key]:
            raise ValueError("Duplicate arm")
        pairs[key][row["arm"]] = row
    for panel, mode in product(CONTEXTS, MODES):
        group = [p for (ctx, cell, *_), p in pairs.items() if panel == ctx and cell[:-2] == mode]
        if len(group) != 256:
            raise ValueError("Missing starts")
        for base in ("v13", "reversal"):
            yield {
                "panel": panel,
                "mode": mode,
                "baseline": base,
                "gained": sum(p["v14"]["win"] > p[base]["win"] for p in group),
                "lost": sum(p["v14"]["win"] < p[base]["win"] for p in group),
                "spellCountChanged": sum(
                    any(p["v14"][k] != p[base][k] for k in ("entangle", "barrage", "blitz")) for p in group
                ),
            }


if __name__ == "__main__":
    with gzip.open(OUT / "starts.jsonl.gz") as src:
        (OUT.parent / "changes.csv").write_bytes(common.csv_bytes(list(changes(map(json.loads, src)))))
