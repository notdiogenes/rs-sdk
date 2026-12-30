"""Verify native scores and keep the previously observed seed outside the comparison."""

import json
import sys
from collections import Counter
from functools import partial
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from leg2.report import digest, read, records
from leg5 import report as history
from leg6 import report as previous
from leg7.benchmark import CASES, MODELS, REPLAY

OUT = HERE / "results"
store = partial(history.store, out=OUT)
unpack = partial(history.unpack, out=OUT)
metrics = history.metrics


def clock_error(orders, ledger):
    if not orders or len(orders[0]) < 20:
        return None
    high = i = 0
    last = orders[0][0]
    errors = []
    for o in orders:
        t = o[0]
        while i < len(ledger) and ledger[i][0] <= t:
            tick, held, bank, *_ = ledger[i]
            if held + bank > high:
                last = tick
                high = held + bank
            i += 1
        errors.append(abs(t - last - o[17]))
    return {
        "decisions": len(errors),
        "exact": errors.count(0),
        "withinTwo": sum(d <= 2 for d in errors),
        "maximum": max(errors),
    }


def detail(row, ledger, orders):
    return {
        **previous.detail(row, ledger, orders),
        "destinations": previous.sensitivity(orders, 18),
        "clock": previous.sensitivity(orders, 19),
        "elapsedError": clock_error(orders, ledger),
    }


def package_training(work):
    OUT.mkdir(exist_ok=True)
    (OUT / "progress.json").write_bytes((work / "final.json").read_bytes())
    timeline = {}
    leaders = {}
    for key in ["initial", *[f"g{i}" for i in range(3, 37, 3)], "winner"]:
        snapshot = read(work / (key + ".json"))
        leaders[key] = snapshot.pop("m")
        timeline[key] = snapshot
    store("leaders.json.gz", leaders)
    store("finalists.json.gz", read(work / "finalists.json"))
    store("timeline.json", timeline)
    store("probe.json", read(work / "probe.json"))
    store("stalls.json", read(work / "stalls.json"))
    store("reach.json", read(work / "reach.json"))
    store("analysis.json.gz", read(work / "analysis.json"))


def package(work, corrected=None):
    package_training(work)
    logs, orders, summary = {}, {}, {}
    rows = []

    def process(entry, seed, original=False):
        key = f"{entry}-{seed}"
        d = (
            corrected if corrected and entry == "progress" and not original else work
        ) / key
        if original:
            key = "original-" + str(seed)
        ledger = logs[key] = records(d)
        row = read(d / "checked.json")
        if entry != "script":
            orders[key] = [
                json.loads(line)
                for line in (d / "orders.jsonl").read_text().splitlines()
            ]
        row.update(detail(row, ledger, orders.get(key, [])))
        return row

    for entry in MODELS:
        group = [process(entry, seed) for seed, _, _ in CASES]
        summary[entry] = metrics(group)
        rows.extend(group)
    replay = process("progress", REPLAY[0])
    data = {"summary": summary, "rows": rows, "replay": replay}
    if corrected:
        old = [process("progress", s, True) for s, _, _ in CASES]
        data["original"] = {
            "summary": metrics(old),
            "rows": old,
            "replay": process("progress", REPLAY[0], True),
        }
    store("scores.json", data)
    store("balances.json.gz", logs)
    baselines = {
        k: orders.pop(k)
        for k in list(orders)
        if not k.startswith(("original-", "progress-"))
    }
    store("baseline-orders.json.gz", baselines)
    store("orders.json.gz", orders)


def verify():
    data = read(OUT / "scores.json")
    logs = unpack("balances.json.gz")
    orders = unpack("orders.json.gz") | unpack("baseline-orders.json.gz")
    leaders = unpack("leaders.json.gz")
    prior = read(MODELS["spatial"])
    assert leaders["initial"] == dict(
        **prior, clock=[0] * 24, booth=[0] * 10, target=[0] * 10
    )
    assert (
        leaders["winner"]
        == read(OUT / "progress.json")
        == unpack("finalists.json.gz")[0]["m"]
    )
    assert len(leaders) == len(read(OUT / "timeline.json")) == 14
    extra_count = 4 if "original" in data else 0
    assert (
        len(data["rows"]) == 18
        and len(logs) == 19 + extra_count
        and len(orders) == 16 + extra_count
    )
    assert REPLAY in previous.CASES
    used = history.used_seeds()
    used.update(s for s, _, _ in history.CASES + previous.CASES)
    used.update([824112790, 1009423181, 1009423199])
    used.update(range(1095600000, 1095600064))
    used.update(
        1088302205 + g * 100093 + j * 883
        for g in [*range(36), 100]
        for j in range(48 if g == 100 else 8)
    )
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
        extra = []
        if entry == "progress":
            replay = data["replay"]
            assert (
                replay["entry"] == entry
                and (replay["seed"], replay["food"], replay["budget"]) == REPLAY
            )
            extra = [replay]
            if "original" in data:
                original = data["original"]
                assert metrics(original["rows"]) == original["summary"]
                other = original["rows"] + [original["replay"]]
                assert all(r["entry"] == entry for r in other)
                assert [(r["seed"], r["food"], r["budget"]) for r in other] == CASES + [
                    REPLAY
                ]
                extra.extend(other)
        for i, row in enumerate(rows + extra):
            prefix = "original" if i >= len(CASES) + 1 else entry
            key = f"{prefix}-{row['seed']}"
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
                    == {
                        "interface": 13,
                        "pending": 11,
                        "history": 15,
                        "spatial": 17,
                        "progress": 20,
                    }[entry]
                    for o in orders[key]
                )
        assert metrics(rows) == data["summary"][entry]
        print(entry, metrics(rows))


if __name__ == "__main__":
    if len(sys.argv) > 1:
        package(*(Path(s) for s in sys.argv[1:]))
    verify()
