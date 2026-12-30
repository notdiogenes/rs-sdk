"""Build portable receipts and recompute all Referee scores from saved ledgers."""

import gzip
import json
import sys
from hashlib import sha256
from itertools import pairwise
from math import isfinite
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent)]
from evaluate import ENTRIES, NEW
from evidence import cutoff
from referee import CASES, pool, score
from train import ARMS

OUT = HERE / "results"


def replenished(records):
    entry = None
    high = 0
    pending = False
    returns = []
    for prev, cur in pairwise(records):
        tick, held, bank, _, stock, opened = cur
        if opened and not prev[5]:
            entry = (high, prev[4])
        if entry and not opened:
            peak, initial = entry
            if bank > peak:
                pending = stock < initial
            entry = None
        high = max(high, bank)
        if held + bank < sum(prev[1:3]):
            pending = False
        if pending and not opened and held + bank > sum(prev[1:3]):
            returns.append(tick)
            pending = False
    return returns


def totals(rows):
    return dict(
        **pool(rows),
        cutoffGP=sum(r["cutoffHeldGP"] + r["cutoffBankGP"] for r in rows),
        cutoffBankGP=sum(r["cutoffBankGP"] for r in rows),
        replenished=sum(len(r["restockedReturns"]) for r in rows),
        runsReplenished=sum(bool(r["restockedReturns"]) for r in rows),
    )


def read(file):
    return json.loads(file.read_bytes())


def digest(file):
    return sha256(file.read_bytes()).hexdigest()


def records(d):
    return [json.loads(line) for line in (d / "ledger.jsonl").read_text().splitlines()]


def training_block(file):
    r = read(file)
    ledger = records(file.parent)
    assert ledger[0][1:5] == [r["startingGP"], 0, r["food"], 1000]
    assert ledger[-1][1:3] == [r["heldGP"], r["bankGP"]]
    r["netGP"] = r["savedGP"] - r["startingGP"]
    r["peakAboveStart"] = max(0, max(v[2] for v in ledger) - r["startingGP"])
    return r


def package(work):
    OUT.mkdir(exist_ok=True)
    logs = {}
    orders = {}
    training = {}
    for arm in ARMS:
        stages = {}
        for phase in ("next", "long", "native", "endure", "scarce"):
            folder = work / phase / arm
            path = folder / (
                "start.json" if phase in ("next", "long") else "final.json"
            )
            stage = {"sha256": digest(path)}
            if phase == "native":
                stage["blocks"] = [
                    training_block(f) for f in sorted(folder.glob("*/result.json"))
                ]
            else:
                data = read(folder / "search.json")
                first = data["finalists"][0]
                assert read(path) == first["model"]
                stage.update(
                    seed=data["seed"],
                    rounds=len(data["history"]),
                    winner={k: v for k, v in first.items() if k != "model"},
                )
            if phase == "next":
                screen = folder / "screen"
                r = read(screen / "result.json")
                stage["development"] = dict(**r, **score(records(screen), r))
            stages[phase] = stage
        training[arm] = stages
        (OUT / f"{arm}.json").write_bytes(
            (work / "scarce" / arm / "final.json").read_bytes()
        )
    rows = []
    summary = {}
    for arm in ENTRIES:
        for seed, _, budget in NEW:
            key = f"{arm}-{seed}"
            d = work / "ref2" / key
            ledger = logs[key] = records(d)
            row = read(d / "checked.json")
            if arm in ARMS:
                orders[key] = [
                    json.loads(line)
                    for line in (d / "orders.jsonl").read_text().splitlines()
                ]
            row["cutoffHeldGP"], row["cutoffBankGP"] = cutoff(ledger, budget)
            row["restockedReturns"] = replenished(ledger)
            rows.append(row)
        summary[arm] = totals([r for r in rows if r["entry"] == arm])
    (OUT / "scores.json").write_text(
        json.dumps({"summary": summary, "rows": rows, "training": training}, indent=2)
        + "\n"
    )
    (OUT / "orders.json.gz").write_bytes(
        gzip.compress(json.dumps(orders, separators=(",", ":")).encode(), mtime=0)
    )
    (OUT / "balances.json.gz").write_bytes(
        gzip.compress(json.dumps(logs, separators=(",", ":")).encode(), mtime=0)
    )


def simulation_seeds(stages, collective):
    for phase in ("next", "long"):
        seed = stages[phase]["seed"]
        for gen in range(stages[phase]["rounds"]):
            for j in range(8):
                yield (
                    seed
                    + gen * 193697
                    + (j // 4 % 2 if collective else 0) * 17000000
                    + j * 38171
                )
        for j in range(32):
            yield (
                seed
                + 410000000
                + (j // 4 % 2 if collective else 0) * 17000000
                + j * 38171
            )
    for phase in ("endure", "scarce"):
        seed = stages[phase]["seed"]
        for gen in [*range(stages[phase]["rounds"]), 100]:
            for j in range(30 if gen == 100 else 6):
                yield (
                    seed
                    + gen * 91857
                    + j * 73381
                    + (j % 2 if collective else 0) * 11000000
                )


def verify():
    from collections import Counter

    report = read(OUT / "scores.json")
    orders = json.loads(gzip.decompress((OUT / "orders.json.gz").read_bytes()))
    logs = json.loads(gzip.decompress((OUT / "balances.json.gz").read_bytes()))
    assert len(report["rows"]) == len(NEW) * len(ENTRIES) == len(logs)
    used = {s for s, _, _ in CASES}
    used.update(
        row["seed"] for row in read(HERE.parent / "pilot" / "scores.json")["training"]
    )
    assert len({c[0] for c in NEW}) == len(NEW)
    for arm in ENTRIES:
        rows = [r for r in report["rows"] if r["entry"] == arm]
        assert [(r["seed"], r["food"], r["budget"]) for r in rows] == NEW
        model_hash = None
        if arm in ARMS:
            checkpoint = OUT / f"{arm}.json"
            model_hash = digest(checkpoint)
            m = read(checkpoint)
            stages = report["training"][arm]
            assert len(m["extra"]) == 116 and all(map(isfinite, m["extra"]))
            assert (
                m["weights"] == read(HERE.parent / "pilot" / f"{arm}.json")["weights"]
            )
            assert model_hash == stages["scarce"]["sha256"]
            used.update(simulation_seeds(stages, arm == "collective"))
            used.add(stages["next"]["development"]["seed"])
            for block in stages["native"]["blocks"]:
                used.add(block["seed"])
                assert block["start"]["coins"] == block["startingGP"]
                assert block["start"]["hp"] == block["startingHP"]
                assert block["mode"] == "train"
                assert block["netGP"] == block["savedGP"] - block["startingGP"]
            assert stages["native"]["blocks"][-1]["updates"] == m["updates"]
            assert all(r["updates"] == m["updates"] for r in rows)
        for r in rows:
            assert r["mode"] == ("script" if arm == "script" else "frozen")
            assert r["modelHash"] == model_hash
            if arm in ARMS:
                actions = orders[f"{arm}-{r['seed']}"]
                assert Counter(a[-1]["kind"] for a in actions) == r["actions"]
                assert all(a[7] in (1, 2, 4, 8, 16) for a in actions)
            ledger = logs[f"{arm}-{r['seed']}"]
            assert r["savedGP"] == r["heldGP"] + r["bankGP"]
            assert r["ticks"] >= r["budget"] + 48
            assert r["restockedReturns"] == replenished(ledger)
            assert [r["cutoffHeldGP"], r["cutoffBankGP"]] == cutoff(ledger, r["budget"])
            assert all(r[k] == v for k, v in score(ledger, r).items())
        assert totals(rows) == report["summary"][arm]
        print(arm, totals(rows))
    assert used.isdisjoint(s for s, _, _ in NEW)


if __name__ == "__main__":
    if len(sys.argv) > 1:
        package(Path(sys.argv[1]))
    verify()
