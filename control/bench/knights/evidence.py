"""Export aggregate evidence from private worlds, or recheck committed receipts."""

import json
import sys
from hashlib import sha256
from math import isfinite
from pathlib import Path

from referee import CASES, ENTRIES, pool, score
from train import ARMS

OUT = Path(__file__).parent / "pilot"


def cutoff(records, budget):
    # Common world time across all four entries, before any extra checkpoint ticks.
    return next(r[1:3] for r in reversed(records) if r[0] <= budget)


def package(train, ref):
    OUT.mkdir(exist_ok=True)
    report = json.loads((ref / "scores.json").read_text())
    report["training"] = []
    sources = {}
    for arm in ARMS:
        (OUT / f"{arm}.json").write_bytes((train / arm / "final.json").read_bytes())
        for path in sorted((train / arm).glob("*/result.json")):
            d = path.parent
            row = json.loads(path.read_text())
            report["training"].append(dict(entry=arm, block=d.name, **row))
            sources[f"{arm}-{d.name}"] = d
    for row in report["rows"]:
        name = f"{row['entry']}-{row['seed']}"
        sources[name] = ref / name
        ledger = [
            json.loads(s)
            for s in (sources[name] / "ledger.jsonl").read_text().splitlines()
        ]
        row["cutoffHeldGP"], row["cutoffBankGP"] = cutoff(ledger, row["budget"])
    with (OUT / "balances.jsonl").open("w") as stream:
        for name, d in sources.items():
            for line in (d / "ledger.jsonl").read_text().splitlines():
                stream.write(
                    json.dumps([name, *json.loads(line)], separators=(",", ":")) + "\n"
                )
    (OUT / "scores.json").write_text(json.dumps(report, indent=2) + "\n")


def verify():
    report = json.loads((OUT / "scores.json").read_text())
    records = {}
    for line in (OUT / "balances.jsonl").read_text().splitlines():
        name, *data = json.loads(line)
        records.setdefault(name, []).append(data)
    seen = set()
    for row in report["training"]:
        seen.add(row["seed"])
        score(records[f"{row['entry']}-{row['block']}"], row)
    assert seen.isdisjoint(s for s, _, _ in CASES)
    assert len(report["rows"]) == len(CASES) * len(ENTRIES)
    for entry in ENTRIES:
        rows = [r for r in report["rows"] if r["entry"] == entry]
        assert [(r["seed"], r["food"], r["budget"]) for r in rows] == CASES
        if entry in ARMS:
            raw = (OUT / f"{entry}.json").read_bytes()
            params = json.loads(raw)
            assert len(params["weights"]) == 200 and all(
                map(isfinite, params["weights"])
            )
            assert params["updates"] == sum(
                sum(r["actions"].values())
                for r in report["training"]
                if r["entry"] == entry
            )
            assert all(
                r["modelHash"] == sha256(raw).hexdigest()
                and r["updates"] == params["updates"]
                for r in rows
            )
        for row in rows:
            assert (
                row["ticks"]
                == row["settled"]["tick"] - row["start"]["tick"]
                >= row["budget"] + 48
            )
            assert row["bankGP"] + row["heldGP"] == row["savedGP"]
            ledger = records[f"{entry}-{row['seed']}"]
            assert cutoff(ledger, row["budget"]) == [
                row["cutoffHeldGP"],
                row["cutoffBankGP"],
            ]
            facts = score(ledger, row)
            assert all(row[k] == v for k, v in facts.items())
        assert report["summary"][entry] == pool(rows)
    print(
        "Verified training, frozen model hashes, disjoint seeds, balances, cycles and pooled rates."
    )


if __name__ == "__main__":
    if len(sys.argv) > 1:
        package(Path(sys.argv[1]), Path(sys.argv[2]))
    verify()
