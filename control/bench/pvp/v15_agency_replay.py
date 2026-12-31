"""Rescore the old legal menus at fixed observations without changing the combat log."""

import argparse
import gzip
import json
from pathlib import Path

import numpy as np

from browser_qualifier import ROOT


def replay(folder):
    menus = []
    actual = 0
    captures = 0
    for step in range(1, 9):
        p = folder / str(step) / str(4207000000 + step * 10000)
        games = json.loads(gzip.decompress(p.with_suffix(".json.gz").read_bytes()))[
            "games"
        ]
        with gzip.open(p.with_suffix(".gz")) as stream:
            for g, line in zip(games, stream, strict=True):
                if (
                    "fleet" in g["mixed"]
                    or not g["mixed"].get("pursuing")
                    or g["rival"] != "v14"
                ):
                    continue
                r = json.loads(line)
                if (g["seed"], g["side"], g["rival"]) != (
                    r["seed"],
                    r["side"],
                    r["rival"],
                ):
                    raise ValueError("Mismatched replay")
                captures += int(r["dead"][1 - r["side"]] and not r["dead"][r["side"]])
                for t in r["sample"]["full"]["v15"]["trace"]:
                    if max(t[86:88]) > -999:
                        actual += int(t[0] in (3, 4))
                        menus.append(t[83:90])
    if (len(menus), actual, captures) != (3558, 1, 0):
        raise ValueError("Unexpected legacy trace")
    out = {
        "legal": len(menus),
        "selected": actual,
        "knockouts": captures,
        "expected": {},
    }
    scores = np.array(menus)
    for temp in (0.15, 0.3, 0.45, 0.6):
        p = np.exp((scores - scores.max(axis=1, keepdims=True)) / temp)
        out["expected"][str(temp)] = float(
            (p[:, 3:5].sum(axis=1) / p.sum(axis=1)).sum()
        )
    return out


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    data = replay(parser.parse_args().folder)
    (ROOT / "v15-agency/exploration.json").write_text(json.dumps(data, indent=2) + "\n")
