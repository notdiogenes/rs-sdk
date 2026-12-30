"""Package and verify native balances, sampled actions and food-adjusted economics."""

import gzip
import json
import sys
from collections import Counter
from itertools import pairwise
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent)]
from benchmark import CASES, MODELS
from evidence import cutoff
from leg2.report import (
    NEW,
    digest,
    read,
    records,
    replenished,
    simulation_seeds,
    totals,
)
from referee import CASES as PILOT
from referee import score

OUT = HERE / "results"
PRICE = 390


def store(name, data):
    if name.endswith(".gz"):
        (OUT / name).write_bytes(
            gzip.compress(json.dumps(data, separators=(",", ":")).encode(), mtime=0)
        )
    else:
        (OUT / name).write_text(json.dumps(data, indent=2) + "\n")


def unpack(name):
    return json.loads(gzip.decompress((OUT / name).read_bytes()))


def metrics(rows):
    summary = totals(rows)
    units = sum(row["sharks"] + (99 - row["settled"]["hp"]) / 20 for row in rows)
    return dict(
        **summary,
        foodUnits=round(units, 3),
        netPerHour=round(
            (summary["savedGP"] - PRICE * units) * 9000 / summary["ticks"], 2
        ),
        sharkCostOnlyPerHour=round(
            (summary["savedGP"] - PRICE * summary["sharks"]) * 9000 / summary["ticks"],
            2,
        ),
    )


def action(a):
    return [
        a["kind"],
        a.get("id"),
        a.get("amount"),
        a.get("x"),
        a.get("z"),
        a.get("op"),
    ]


def paired(orders, idx):
    decisions = Counter()
    changes = []
    for row in orders:
        if len(row) <= idx or not row[idx]:
            continue
        actual = action(row[8])
        masked = action(row[idx + 1])
        key = "inBank" if row[6] else "outside"
        decisions[key] += 1
        if actual != masked:
            decisions[key + "Changed"] += 1
            changes.append([row[0], actual, masked])
    return {"counts": decisions, "examples": changes[:8]}


def detail(row, ledger, orders):
    return dict(
        **score(ledger, row),
        restockedReturns=replenished(ledger),
        cutoffHeldGP=cutoff(ledger, row["budget"])[0],
        cutoffBankGP=cutoff(ledger, row["budget"])[1],
        withdrawalsByTick=[
            [q[0], p[4] - q[4]] for p, q in pairwise(ledger) if p[4] > q[4]
        ],
        depositsByTick=[
            [q[0], q[2] - p[2]] for p, q in pairwise(ledger) if q[2] > p[2]
        ],
        inventory=paired(orders, 9),
        interface=paired(orders, 11),
        afterClose=sum(
            a[8]["kind"] in ("deposit", "withdraw") and b[8]["kind"] == "close"
            for b, a in pairwise(orders)
        ),
    )


def package(work):
    OUT.mkdir(exist_ok=True)
    logs, orders, summary = {}, {}, {}
    rows = []
    (OUT / "interface.json").write_bytes((work / "final.json").read_bytes())
    timeline = {}
    leaders = {}
    for key in ["initial", *[f"g{i}" for i in range(3, 37, 3)], "winner"]:
        snapshot = read(work / (key + ".json"))
        leaders[key] = snapshot.pop("m")
        timeline[key] = snapshot
    store("leaders.json.gz", leaders)
    store("timeline.json", timeline)
    store("analysis.json.gz", read(work / "analysis.json"))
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
    prior = read(MODELS["pending"])
    assert leaders["initial"] == dict(**prior, ui=[0] * 32)
    assert leaders["winner"] == read(OUT / "interface.json")
    assert len(leaders) == len(read(OUT / "timeline.json")) == 14
    assert len(data["rows"]) == len(logs) == 12 and len(orders) == 9
    used = {
        101041910 + g * 100093 + j * 883
        for g in [*range(36), 100]
        for j in range(48 if g == 100 else 8)
    }
    used.add(327642211)
    used.update(range(446720000, 446720048))
    used.update(
        72491610 + g * 117679 + 3217 * j
        for g in [*range(36), 100]
        for j in range(48 if g == 100 else 8)
    )
    used.update(range(101201, 101206))
    used.update(range(1389756021, 1389756085))
    used.update(s for s, _, _ in NEW + PILOT)
    used.update(
        r["seed"] for r in read(MODELS["pending"].parent / "scores.json")["rows"]
    )
    for arm, stages in read(MODELS["independent"].parent / "scores.json")[
        "training"
    ].items():
        used.update(simulation_seeds(stages, arm == "collective"))
        used.update(r["seed"] for r in stages["native"]["blocks"])
        used.add(stages["next"]["development"]["seed"])
    used.update(r["seed"] for r in read(HERE.parent / "pilot/scores.json")["training"])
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
                    len(o) == {"interface": 13, "pending": 11, "independent": 9}[entry]
                    for o in orders[key]
                )
        assert metrics(rows) == data["summary"][entry]
        print(entry, metrics(rows))


if __name__ == "__main__":
    if len(sys.argv) > 1:
        package(Path(sys.argv[1]))
    verify()
