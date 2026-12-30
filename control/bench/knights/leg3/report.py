"""Package public numeric receipts, or validate a stored run without launching worlds."""

import gzip
import json
import sys
from collections import Counter
from itertools import pairwise
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent)]
from benchmark import CASES, ENTRIES, OLD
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


def compact(name, data):
    (OUT / name).write_bytes(
        gzip.compress(json.dumps(data, separators=(",", ":")).encode(), mtime=0)
    )


def unpack(name):
    return json.loads(gzip.decompress((OUT / name).read_bytes()))


def store(name, data):
    (OUT / name).write_text(json.dumps(data, indent=2) + "\n")


def behavior(ledger, orders):
    withdrawals = [(q[0], p[4] - q[4]) for p, q in pairwise(ledger) if q[4] < p[4]]
    redeposits = [(q[0], q[4] - p[4]) for p, q in pairwise(ledger) if q[4] > p[4]]
    transfers = [(q[0], q[2] - p[2]) for p, q in pairwise(ledger) if q[2] > p[2]]
    comparisons = Counter()
    switches = []
    for order in orders:
        if len(order) != 11 or order[9] is None:
            continue
        tick, *_ = order
        actual, _features, hidden = order[8:]

        def action(a):
            return (a["kind"], a.get("id"), a.get("amount"))

        key = "bank" if order[6] else "outside"
        comparisons[key] += 1
        if action(actual) != action(hidden):
            comparisons[key + "Changed"] += 1
            switches.append([tick, action(actual), action(hidden)])
    return {
        "sharkWithdrawals": withdrawals,
        "sharkDeposits": redeposits,
        "coinDeposits": transfers,
        "comparisons": comparisons,
        "examples": switches[:10],
    }


def package(work):
    OUT.mkdir(exist_ok=True)
    logs, orders, summary = {}, {}, {}
    rows = []
    (OUT / "pending.json").write_bytes((work / "final.json").read_bytes())
    assert read(work / "winner.json")["model"] == read(OUT / "pending.json")
    store("timeline.json", read(work / "timeline.json"))
    compact(
        "leaders.json.gz",
        {
            r["key"]: read(work / (r["key"] + ".json"))["model"]
            for r in read(work / "timeline.json")
        },
    )
    store("replay.json", read(work / "replay.json"))
    store("market.json", read(work / "market.json"))
    store("visits.json", read(work / "visits.json"))
    compact("stress.json.gz", read(work / "stress.json"))
    for entry in ENTRIES:
        for seed, _, budget in CASES:
            key = f"{entry}-{seed}"
            d = work / key
            ledger = logs[key] = records(d)
            row = read(d / "checked.json")
            row["cutoffHeldGP"], row["cutoffBankGP"] = cutoff(ledger, budget)
            row["restockedReturns"] = replenished(ledger)
            if entry != "script":
                orders[key] = [
                    json.loads(s) for s in (d / "orders.jsonl").read_text().splitlines()
                ]
            row.update(behavior(ledger, orders.get(key, [])))
            rows.append(row)
        summary[entry] = totals([r for r in rows if r["entry"] == entry])
    store("scores.json", {"summary": summary, "rows": rows})
    compact("balances.json.gz", logs)
    compact("orders.json.gz", orders)


def verify():
    data = read(OUT / "scores.json")
    logs = unpack("balances.json.gz")
    orders = unpack("orders.json.gz")
    leaders = unpack("leaders.json.gz")
    prior = read(OLD)
    assert leaders["initial"] == dict(**prior, memory=[0] * 80)
    assert leaders["winner"] == read(OUT / "pending.json")
    assert len(leaders) == 14
    assert len(data["rows"]) == len(logs) == 9 and len(orders) == 6
    used = {
        72491610 + g * 117679 + 3217 * j
        for g in [*range(36), 100]
        for j in range(48 if g == 100 else 8)
    }
    used.update(range(101201, 101206))
    used.update(range(1389756021, 1389756085))
    used.update(s for s, _, _ in NEW + PILOT)
    for arm, stages in read(OLD.parent / "scores.json")["training"].items():
        used.update(simulation_seeds(stages, arm == "collective"))
        used.update(r["seed"] for r in stages["native"]["blocks"])
        used.add(stages["next"]["development"]["seed"])
    used.update(r["seed"] for r in read(HERE.parent / "pilot/scores.json")["training"])
    assert used.isdisjoint(s for s, _, _ in CASES)
    for entry in ENTRIES:
        rows = [r for r in data["rows"] if r["entry"] == entry]
        assert [(r["seed"], r["food"], r["budget"]) for r in rows] == CASES
        path = {"independent": OLD, "pending": OUT / "pending.json", "script": None}[
            entry
        ]
        for row in rows:
            key = f"{entry}-{row['seed']}"
            ledger = logs[key]
            assert row["modelHash"] == (digest(path) if path else None)
            assert row["mode"] == ("frozen" if path else "script")
            assert row["start"]["coins"] == 0 and row["start"]["hp"] == 99
            assert row["ticks"] >= row["budget"] + 48
            assert row["heldGP"] + row["bankGP"] == row["savedGP"]
            assert all(row[k] == v for k, v in score(ledger, row).items())
            assert row["restockedReturns"] == replenished(ledger)
            assert cutoff(ledger, row["budget"]) == [
                row["cutoffHeldGP"],
                row["cutoffBankGP"],
            ]
            if path:
                assert row["updates"] == prior["updates"]
                assert row["actions"] == Counter(o[8]["kind"] for o in orders[key])
            assert all(
                row[k] == v
                for k, v in json.loads(
                    json.dumps(behavior(ledger, orders.get(key, [])))
                ).items()
            )
        assert totals(rows) == data["summary"][entry]
        print(entry, totals(rows))
    assert len(unpack("stress.json.gz")) == 576
    decisions = read(OUT / "replay.json")["decisions"]
    assert len(decisions) == 60 and all(
        sum(row["counts"].values()) == 1000 for row in decisions
    )


if __name__ == "__main__":
    if len(sys.argv) > 1:
        package(Path(sys.argv[1]))
    verify()
