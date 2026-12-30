"""Package the five-way comparison and verify the native logs offline."""

import json
import sys
from collections import Counter
from functools import partial
from itertools import groupby, pairwise
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from leg2.report import digest, read, records
from leg5 import report as previous
from leg6.benchmark import CASES, MODELS

OUT = HERE / "results"
store = partial(previous.store, out=OUT)
unpack = partial(previous.unpack, out=OUT)
metrics = previous.metrics


def sensitivity(orders, idx):
    pairs = Counter()
    examples = []
    n = 0
    for row in orders:
        if len(row) <= idx or row[idx] is None:
            continue
        n += 1
        a, b = previous.action(row[8]), previous.action(row[idx])
        if a != b:
            pairs[a[0] + " to " + b[0]] += 1
            if len(examples) < 6:
                examples.append([row[0], row[3:6], a, b])
    return {
        "decisions": n,
        "changes": sum(pairs.values()),
        "pairs": pairs,
        "examples": examples,
    }


def longest_open(orders):
    groups = groupby(orders, lambda r: r[8]["kind"] == "open")
    run = max((list(rows) for opening, rows in groups if opening), key=len, default=[])
    if not run:
        return None
    return {
        "first": run[0][0],
        "last": run[-1][0],
        "orders": len(run),
        "visible": sum(r[6] for r in run),
        "targets": Counter(f"{r[8]['x']},{r[8]['z']}" for r in run),
        "positionChanges": sum(a[1:3] != b[1:3] for a, b in pairwise(run)),
        "spatial": sensitivity(run, 15),
        "lastPositions": [r[:3] for r in run[-6:]],
    }


def detail(row, ledger, orders):
    return {
        **previous.detail(row, ledger, orders),
        "longestOpen": longest_open(orders),
        "spatial": sensitivity(orders, 15),
        "quantity": sensitivity(orders, 16),
        "foodRequests": dict(
            Counter(
                str(o[8]["amount"])
                for o in orders
                if o[8]["kind"] == "withdraw" and o[8]["id"] == 385
            )
        ),
    }


def package_training(work):
    OUT.mkdir(exist_ok=True)
    (OUT / "spatial.json").write_bytes((work / "final.json").read_bytes())
    timeline = {}
    leaders = {}
    for key in ["initial", *[f"g{i}" for i in range(3, 37, 3)], "winner"]:
        snapshot = read(work / (key + ".json"))
        leaders[key] = snapshot.pop("m")
        timeline[key] = snapshot
    store("leaders.json.gz", leaders)
    store("finalists.json.gz", read(work / "finalists.json"))
    store("timeline.json", timeline)
    store("stalls.json", read(work / "stalls.json"))
    store("analysis.json.gz", read(work / "analysis.json"))


def package(work):
    package_training(work)
    logs, orders, summary = {}, {}, {}
    rows = []
    for entry in MODELS:
        for seed, _, _ in CASES:
            key = f"{entry}-{seed}"
            d = work / key
            ledger = logs[key] = records(d)
            row = read(d / "checked.json")
            if entry != "script":
                orders[key] = [
                    json.loads(s) for s in (d / "orders.jsonl").read_text().splitlines()
                ]
            row.update(detail(row, ledger, orders.get(key, [])))
            rows.append(row)
        summary[entry] = metrics([r for r in rows if r["entry"] == entry])
    store("scores.json", {"summary": summary, "rows": rows})
    store("balances.json.gz", logs)
    store("orders.json.gz", orders)


def verify():
    data = read(OUT / "scores.json")
    logs = unpack("balances.json.gz")
    orders = unpack("orders.json.gz")
    leaders = unpack("leaders.json.gz")
    prior = read(MODELS["history"])
    assert leaders["initial"] == dict(**prior, spatial=[0] * 10, quantity=[0] * 80)
    assert leaders["winner"] == read(OUT / "spatial.json")
    assert len(leaders) == len(read(OUT / "timeline.json")) == 14
    assert len(data["rows"]) == len(logs) == 15 and len(orders) == 12
    assert leaders["winner"] == unpack("finalists.json.gz")[0]["m"]
    used = previous.used_seeds()
    used.update(s for s, _, _ in previous.CASES)
    used.update(range(654109000, 654109128))
    used.update(range(944860000, 944860064))
    used.update([752325018, 912891221])
    used.update(
        814091128 + g * 100093 + j * 883
        for g in [*range(36), 100]
        for j in range(48 if g == 100 else 8)
    )
    assert used.isdisjoint(s for s, _, _ in CASES)
    assert len({s for s, _, _ in CASES}) == 3
    for entry, path in MODELS.items():
        rows = [r for r in data["rows"] if r["entry"] == entry]
        assert [(r["seed"], r["food"], r["budget"]) for r in rows] == CASES
        for row in rows:
            key = f"{entry}-{row['seed']}"
            ledger = logs[key]
            assert row["modelHash"] == (digest(path) if path else None)
            assert row["mode"] == ("frozen" if path else "script")
            assert row["start"]["coins"] == 0 and row["start"]["hp"] == 99
            assert row["ticks"] >= row["budget"] + 48
            assert row["heldGP"] + row["bankGP"] == row["savedGP"]
            assert row["deaths"] == row["settled"]["life"] - row["start"]["life"]
            assert all(
                row[k] == v for k, v in detail(row, ledger, orders.get(key, [])).items()
            )
            if path:
                assert row["updates"] == read(path)["updates"]
                assert row["actions"] == Counter(o[8]["kind"] for o in orders[key])
                assert all(
                    len(o)
                    == {"interface": 13, "pending": 11, "history": 15, "spatial": 17}[
                        entry
                    ]
                    for o in orders[key]
                )
        assert metrics(rows) == data["summary"][entry]
        print(entry, metrics(rows))


if __name__ == "__main__":
    if len(sys.argv) > 1:
        package(Path(sys.argv[1]))
    verify()
