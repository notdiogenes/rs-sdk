"""Check protection on consecutive incoming rolls when the opponent changes style."""

import argparse
import gzip
import itertools
import json
from pathlib import Path

import zero_prayer_referee as ref
from zero_followup import z


def extract(folder):
    # One string per start, in Referee order. S = spell, M = melee.
    # Uppercase means protected at roll time. Misses count.
    for b, design in enumerate(ref.DESIGN):
        with gzip.open(folder / str(b) / f"{design[0][1]}.gz") as stream:
            for row in map(json.loads, stream):
                attacks = []
                last = -1
                for roll in row["rolls"]:
                    if roll["side"] == row["side"]:
                        continue
                    if roll["tick"] <= last:
                        raise ValueError("Ambiguous attack order")
                    last = roll["tick"]
                    style = {"melee": "m", "barrage": "s"}[roll["style"]]
                    attacks.append(style.upper() if roll["protected"] else style)
                yield [row["seed"], row["arm"], row["side"], "".join(attacks)]


def changes(seq):
    # First roll has no preceding style. Do not infer switches between fights.
    for a, b in itertools.pairwise(seq):
        if a.lower() != b.lower():
            yield b.lower(), int(b.isupper()), int(b.isupper() and a.isupper())


def tables(rows, ledger):
    grouped = {}
    for row, (seed, arm, seat, seq) in zip(rows, ledger, strict=True):
        if (
            (seed, arm, seat) != (row["seed"], row["arm"], row["side"])
            or set(seq) - set("sSmM")
            or (seq.lower().count("s"), seq.count("S"), seq.lower().count("m"), seq.count("M"))
            != (row["oppCasts"], row["oppProtected"], row["oppMelee"], row["oppSheltered"])
        ):
            raise ValueError("Incoming attack sequence disagrees with Referee")
        stage = arm if arm == "mirror" else arm[:-1]
        for letter, protected, both in changes(seq):
            key = (row["cell"][:-2], stage, "magic" if letter == "s" else "melee")
            counts = grouped.setdefault(key, [0, 0, 0])
            counts[0] += 1
            counts[1] += protected
            counts[2] += both
    return [
        {
            "mode": mode,
            "stage": stage,
            "secondStyle": style,
            "transitions": n,
            "secondProtected": p,
            "secondPct": round(100 * p / n, 4),
            "bothProtected": both,
            "bothPct": round(100 * both / n, 4),
        }
        for (mode, stage, style), (n, p, both) in sorted(grouped.items())
    ]


def report(base, folder=None):
    rows = ref.common.read(base / "referee")
    ledger = base / "incoming.json.gz"
    scores = base / "switches.csv"
    records = list(extract(folder)) if folder else z.read(ledger)
    results = tables(rows, records)
    if folder:
        if ledger.exists() and z.read(ledger) != records:
            raise ValueError("Incoming attack order changed")
        if not ledger.exists():
            z.save(ledger, records)
    ref.ix.write_or_check(scores, ref.common.csv_bytes(results), bool(folder and not scores.exists()))
    print(len(records), "starts checked")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--models", type=Path, default=ref.BASE)
    parser.add_argument("--run", type=Path, help="Read a completed prayer Referee scratch directory")
    args = parser.parse_args()
    report(args.models, args.run)
