"""Score frozen models and the unmodified controller in separate disposable worlds."""

import itertools
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path

from train import ARMS
from world import run

# Chosen before the first training result. No checkpoint selection on these.
CASES = [(504002475, 8, 2100), (130812177, 8, 2100), (633102550, 3, 1300)]
ENTRIES = ["script", *ARMS]


def score(records, row):
    assert records[0][1:5] == [0, 0, row["food"], 1000]
    assert records[-1][1:3] == [row["heldGP"], row["bankGP"]]
    assert sum(records[-1][3:5]) == 1000 + row["food"] - row["sharks"]
    high = 0
    pending = None
    returns = []
    deposits = withdrawals = visits = 0
    for prev, cur in itertools.pairwise(records):
        t, held, bank, _food, stock, open_bank = cur
        assert t > prev[0]
        if open_bank and not prev[5]:
            visits += 1
        if stock < prev[4]:
            withdrawals += 1
        if bank > high:
            high = bank
            deposits += 1
            pending = t
        if pending is not None and held + bank > prev[1] + prev[2] and not open_bank:
            returns.append(t - pending)
            pending = None
    return {
        "visits": visits,
        "withdrawals": withdrawals,
        "newDeposits": deposits,
        "completed": len(returns),
        "returnGaps": returns,
    }


def pool(rows):
    totals = {
        k: sum(row[k] for row in rows)
        for k in (
            "ticks",
            "savedGP",
            "heldGP",
            "bankGP",
            "xp",
            "sharks",
            "wins",
            "stuns",
            "deaths",
            "visits",
            "withdrawals",
            "newDeposits",
            "completed",
            "late",
        )
    }
    for key in ("savedGP", "bankGP", "sharks", "xp"):
        totals[key + "PerHour"] = round(totals[key] * 9000 / totals["ticks"], 2)
    totals["runsWithReturn"] = sum(r["completed"] > 0 for r in rows)
    return totals


def assess(d, entry, case, model):
    seed, food, budget = case
    mode = "script" if entry == "script" else "frozen"
    before = model.read_bytes() if model else b""
    run(d, seed, budget, mode, model, food)
    row = json.loads((d / "result.json").read_text())
    assert (row["seed"], row["food"], row["budget"], row["mode"]) == (
        seed,
        food,
        budget,
        mode,
    )
    if model:
        assert (
            model.read_bytes() == before
            and row["updates"] == json.loads(before)["updates"]
        )
        assert sum(row["actions"].values()) > 0 and not (d / "model.json").exists()
    ledger = [json.loads(s) for s in (d / "ledger.jsonl").read_text().splitlines()]
    return dict(
        entry=entry,
        modelHash=sha256(before).hexdigest() if model else None,
        **row,
        **score(ledger, row),
    )


def benchmark(train, out, workers=2):
    out.mkdir(exist_ok=False, parents=True)
    seeds = {json.loads(p.read_text())["seed"] for p in train.glob("*/*/result.json")}
    assert not seeds.intersection(c[0] for c in CASES)
    assert all((train / e / "final.json").exists() for e in ARMS)

    def play(pair):
        entry, case = pair
        path = None if entry == "script" else train / entry / "final.json"
        return assess(out / f"{entry}-{case[0]}", entry, case, path)

    with ThreadPoolExecutor(workers) as pool_executor:
        rows = list(
            pool_executor.map(play, [(entry, c) for c in CASES for entry in ENTRIES])
        )
    summary = {e: pool([r for r in rows if r["entry"] == e]) for e in ENTRIES}
    (out / "scores.json").write_text(
        json.dumps({"summary": summary, "rows": rows}, indent=2) + "\n"
    )
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    benchmark(
        Path(sys.argv[1]),
        Path(sys.argv[2]),
        int(sys.argv[3]) if len(sys.argv) > 3 else 2,
    )
