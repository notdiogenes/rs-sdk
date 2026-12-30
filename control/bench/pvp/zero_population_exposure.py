"""Summarize recorded attacks after training, separately from opponent selection."""

import argparse
import csv
import io
from pathlib import Path

import zero_population as p


def percent(num, den):
    return f"{100 * num / den:.2f}" if den else ""


def summarize(batches, arm, through):
    cells = {}
    for batch in batches:
        for j, row in enumerate(batch["rows"]):
            t = row["training"]
            source = batch["sources"][j // 8] if "sources" in batch else t["opponent"]
            mode = batch.get("mode") or p.z.CELLS[(j // 2) % 4][:-2]
            for key in ("all", source):
                cells.setdefault((mode, key), []).append(row)
    for (mode, source), rows in sorted(cells.items()):
        counts = p.old.prior.totals(rows)
        magic, melee = counts["magic"], counts["melee"]
        yield {
            "arm": arm,
            "through": through,
            "mode": mode,
            "source": source,
            "starts": len(rows),
            "ticks": sum(r["ticks"] for r in rows),
            "timeouts": sum(r["training"]["timeout"] for r in rows),
            **counts,
            "magicSharePct": percent(magic, magic + melee),
            "magicProtectedPct": percent(counts["guardedMagic"], magic),
            "meleeProtectedPct": percent(counts["guardedMelee"], melee),
        }


def report(base):
    return compare([("historical", p.old.BASE), ("population", base)])


def compare(arms):
    rows = []
    width = p.EPOCH // p.BATCH
    for arm, source in arms:
        records = [p.z.read(source / f"extensions-{i}.json.gz") for i in range(p.N)]
        for offset in range(0, (p.END - p.START) // p.BATCH, width):
            chunks = [b for r in records for b in r[offset : offset + width]]
            through = p.START + p.BATCH * (offset + width)
            rows.extend(summarize(chunks, arm, through))
    stream = io.StringIO()
    writer = csv.DictWriter(stream, fieldnames=list(rows[0]), lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    return stream.getvalue()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--write", type=Path, help="Create the CSV alongside these verified population models."
    )
    args = parser.parse_args()
    base = args.write or p.BASE
    p.old.verify()
    p.verify(base)
    content = report(base)
    dest = base / "exposure.csv"
    if args.write:
        dest.write_text(content)
    if content != dest.read_text():
        raise ValueError("Training exposure table changed")
    print("Verified", dest)
