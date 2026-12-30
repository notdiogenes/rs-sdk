"""Rebuild development comparisons from saved starts, with seeds and seats paired."""

import csv
import gzip
import io
import json

from unified_train import FACTORS, OUT


def starts(stage):
    with gzip.open(OUT / f"{stage}.json.gz") as src:
        return json.load(src)


def contrast():
    rows = starts("contrast")
    index = {(r["panel"], r["seed"], r["side"], r["arm"]): r for r in rows}
    if len(index) != len(rows):
        raise ValueError("Repeated start")
    for panel in ("wild", "duel"):
        keys = [(p, s, i) for p, s, i, a in index if a == "incumbent" and p == panel]
        for arm in ("incumbent", "reversal", *FACTORS[:5]):
            for subset in ("all", "reversal_only", "incumbent_only"):
                group = []
                for key in keys:
                    r = index[*key, arm]
                    old = index[*key, "incumbent"]
                    ctrl = index[*key, "reversal"]
                    if not old["opening"] == ctrl["opening"] == r["opening"]:
                        raise ValueError("Unequal openings")
                    if subset == "reversal_only" and old["win"] >= ctrl["win"]:
                        continue
                    if subset == "incumbent_only" and old["win"] <= ctrl["win"]:
                        continue
                    group.append((old, r))
                record = {
                    "panel": panel,
                    "arm": arm,
                    "subset": subset,
                    "n": len(group),
                    "wins": sum(r["win"] for _, r in group),
                    "gained": sum(r["win"] > a["win"] for a, r in group),
                    "lost": sum(r["win"] < a["win"] for a, r in group),
                    "ticks": sum(r["ticks"] for _, r in group),
                }
                for j, k in enumerate(
                    ("attacks", "casts", "equips", "meals", "prayers", "walks")
                ):
                    record[k] = sum(r["actions"][j] for _, r in group)
                yield record


def table(rows):
    target = io.StringIO()
    writer = csv.DictWriter(target, fieldnames=rows[0], lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    return target.getvalue()


if __name__ == "__main__":
    (OUT / "contrast.csv").write_text(table(list(contrast())))
