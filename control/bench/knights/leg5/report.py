"""Package and verify native balances, sampled actions and food-adjusted economics."""

import gzip
import json
import sys
from collections import Counter
from itertools import groupby, pairwise
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent)]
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
from leg5.benchmark import CASES, MODELS
from referee import CASES as PILOT
from referee import score

OUT = HERE / "results"
PRICE = 390


def store(name, data, out=OUT):
    if name.endswith(".gz"):
        (out / name).write_bytes(
            gzip.compress(json.dumps(data, separators=(",", ":")).encode(), mtime=0)
        )
    else:
        (out / name).write_text(json.dumps(data, indent=2) + "\n")


def unpack(name, out=OUT):
    return json.loads(gzip.decompress((out / name).read_bytes()))


def metrics(rows):
    summary = totals(rows)
    units = sum(row["sharks"] + (99 - row["settled"]["hp"]) / 20 for row in rows)
    return dict(
        **summary,
        worstGap=max(r["longestNoGain"] for r in rows),
        endurancePasses=sum(
            bool(r["restockedReturns"]) and not r["deaths"] and r["longestNoGain"] < 600
            for r in rows
        ),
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


def gaps(ledger, budget):
    high = last = idle = longest = 0
    for tick, held, bank, *_ in ledger:
        if tick > budget:
            break
        if held + bank > high:
            longest = max(longest, tick - last)
            idle += max(0, tick - last - 120)
            high, last = held + bank, tick
    return {
        "longestNoGain": max(longest, budget - last),
        "excessNoGain": idle + max(0, budget - last - 120),
    }


def longest_walk(orders):
    if not orders:
        return None
    groups = groupby(orders, lambda e: e[8]["kind"] == "walk")
    run = max(
        (list(items) for walking, items in groups if walking), key=len, default=[]
    )
    return {
        "orders": len(run),
        "start": run[0][0] if run else None,
        "targets": sorted({f"{o[8]['x']},{o[8]['z']}" for o in run}),
    }


def trips(ledger):
    visit = None
    for prev, cur in pairwise(ledger):
        if cur[5] and not prev[5]:
            visit = prev
        if visit and not cur[5]:
            yield {
                "tick": cur[0],
                "banked": cur[2] - visit[2],
                "sharksTaken": visit[4] - cur[4],
                "foodAtExit": cur[3],
            }
            visit = None


def detail(row, ledger, orders):
    return dict(
        **score(ledger, row),
        longestWalk=longest_walk(orders),
        exits=list(trips(ledger)),
        **gaps(ledger, row["budget"]),
        history=paired(orders, 13),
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
    (OUT / "history.json").write_bytes((work / "final.json").read_bytes())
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


def used_seeds():
    used = {
        101041910 + g * 100093 + j * 883
        for g in [*range(36), 100]
        for j in range(48 if g == 100 else 8)
    }
    used.update(
        521091266 + g * 100093 + j * 883
        for g in [*range(36), 100]
        for j in range(48 if g == 100 else 8)
    )
    used.update([683197225, 683197221])
    used.update(range(761250000, 761250128))
    used.update(752320000 + band * 1000 + j for band in [5, 1] for j in range(48))
    used.update(
        r["seed"] for r in read(MODELS["interface"].parent / "scores.json")["rows"]
    )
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
    for arm, stages in read((HERE.parent / "leg2/results") / "scores.json")[
        "training"
    ].items():
        used.update(simulation_seeds(stages, arm == "collective"))
        used.update(r["seed"] for r in stages["native"]["blocks"])
        used.add(stages["next"]["development"]["seed"])
    used.update(r["seed"] for r in read(HERE.parent / "pilot/scores.json")["training"])
    return used


def verify():
    data = read(OUT / "scores.json")
    logs = unpack("balances.json.gz")
    orders = unpack("orders.json.gz")
    leaders = unpack("leaders.json.gz")
    prior = read(MODELS["interface"])
    assert leaders["initial"] == dict(**prior, history=[0] * 96)
    assert leaders["winner"] == read(OUT / "history.json")
    assert len(leaders) == len(read(OUT / "timeline.json")) == 14
    assert len(data["rows"]) == len(logs) == 12 and len(orders) == 9
    used = used_seeds()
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
                    len(o) == {"interface": 13, "pending": 11, "history": 15}[entry]
                    for o in orders[key]
                )
        assert metrics(rows) == data["summary"][entry]
        print(entry, metrics(rows))


if __name__ == "__main__":
    if len(sys.argv) > 1:
        package(Path(sys.argv[1]))
    verify()
