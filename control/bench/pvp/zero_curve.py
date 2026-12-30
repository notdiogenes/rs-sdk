"""Estimate the change in gains across two equal increments of self-play."""

import argparse
import json
from pathlib import Path

import zero_stage_referee as ref


def contrast(early, late, mode):
    """Difference of the two paired improvements on independent seed blocks."""
    if {r["seed"] for r in early}.intersection(r["seed"] for r in late):
        raise ValueError("Expected disjoint Referee panels")
    deltas = []
    for sign, rows, first, last in [(-1, early, "after", "scaled"), (1, late, "scaled", "long")]:

        def group(name, rows=rows):
            return {
                (r["seed"], r["side"], r["arm"][-1]): r
                for r in rows
                if r["arm"].startswith(name) and r["cell"].startswith(mode)
            }

        a, b = group(first), group(last)
        if a.keys() != b.keys() or len(a) != 1280:
            raise ValueError("Unpaired curve records")
        # The interval routine averages eight equally weighted strata.
        # Double the signed contribution so its mean is late gain minus early gain.
        for key, r in a.items():
            s = b[key]
            deltas.append(
                {
                    "cell": f"{sign}/{r['cell']}/{r['block']}",
                    "seed": r["seed"],
                    "winPP": sign * 200 * (s["win"] - r["win"]),
                    "score": sign * 2 * (s["utility"] - r["utility"]) / 5,
                }
            )
    return {
        k: {
            "lateMinusEarly": round(sum(r[k] for r in deltas) / len(deltas), 5),
            "interval": ref.ice.interval(deltas, lambda r, k=k: r[k]),
        }
        for k in ("winPP", "score")
    }


def report(base):
    m = ref.read(base / "training.json")
    steps = [m[k] for k in ("originalSelfPlay", "scaledSelfPlay", "longSelfPlay")]
    if steps[2] - steps[1] != steps[1] - steps[0] or steps[1] <= steps[0]:
        raise ValueError("Need equal increments")
    panels = []
    for name, stages in [("scale", ["after", "scaled"]), ("long", ["scaled", "long"])]:
        folder = base / "referee" / name
        summary = ref.read(folder / "study.json")
        rows = ref.common.read(folder)
        models, weights = ref.freeze(base, stages)
        if (
            summary["weights"] != weights
            or summary["stages"] != stages
            or ref.ref.digest(ref.common.csv_bytes(rows)) != summary["startsSHA256"]
        ):
            raise ValueError("Changed Referee evidence")
        ref.check(rows, summary["blocks"], models)
        panels.append(rows)
    return {"selfPlay": steps, **{mode: contrast(*panels, mode) for mode in ("escape", "deathmatch")}}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--models", type=Path, default=ref.BASE)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    data = report(args.models)
    path = args.models / "curve.json"
    if args.write:
        with path.open("x") as out:
            out.write(json.dumps(data, indent=2) + "\n")
    elif ref.read(path) != data:
        raise ValueError("Curve results changed")
    print(data)
