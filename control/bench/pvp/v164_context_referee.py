"""Fresh-seed confirmation of the inventory policy on a larger panel."""

import json, sys
from unittest.mock import patch
import v164_context as train
import v164_counter_referee as first
from v164_context import BASE, b, observer, prior, read, OUT, learn
from v164_equipment import seeds

MATCH = observer.fields(3890000000, 48)
DIRECT = observer.fields(3891000000, 16)
FROZEN = b.prev.prev.pursuit(3890030000, 8, 22) + b.prev.prev.pursuit(3890040000, 8, 30)
DESIGN = MATCH + FROZEN + DIRECT
FOLDER = OUT / "referee"


def check():
    test = seeds(DESIGN)
    sessions = seeds(sum([train.blocks(i) for i in range(8)], []))
    with patch.object(first, "DESIGN", DESIGN):
        info = first.partition()
    if test & (seeds(first.DESIGN) | sessions) or sessions & seeds(first.DESIGN):
        raise ValueError("Overlapping seeds")
    if first.past.kits(test, True) & first.past.kits(sessions, False):
        raise ValueError("Repeated kit")
    earlier = seeds(first.DESIGN + first.past.DESIGN + observer.DESIGN)
    info["previousTestKits"] = len(
        first.past.kits(test, True) & first.past.kits(earlier, True)
    )
    child = train.fit(False)
    return [BASE, child], info


def context():
    return patch.multiple(
        observer,
        MATCH=MATCH,
        DIRECT=DIRECT,
        FROZEN=FROZEN,
        DESIGN=DESIGN,
        FOLDER=FOLDER,
        stage=train.stage,
    )


def run(index):
    pool, _ = check()
    FOLDER.mkdir(exist_ok=True)
    schedule = (
        [MATCH[:2], MATCH[2:4], FROZEN[:2], FROZEN[2:], DIRECT[:2], DIRECT[2:4]]
        if index == 0
        else [MATCH[4:], DIRECT[4:]]
    )
    with context():
        for blocks in schedule:
            observer.evaluate(blocks, pool)


def report():
    # Use the common match validation, seat pairing, scoring and gate.
    pool, info = check()
    with patch.multiple(
        first,
        check=lambda: (pool, info),
        context=context,
        DESIGN=DESIGN,
        MATCH=MATCH,
        FROZEN=FROZEN,
        DIRECT=DIRECT,
    ):
        result = first.report()
    files = [
        *OUT.glob("batch*.json.gz"),
        OUT / "model.json",
        b.ROOT / "v164_context.py",
        b.ROOT / "v164_context_referee.py",
    ]
    result["hashes"].update(
        {str(f.relative_to(b.parity.REPO)): b.parity.sha(f) for f in sorted(files)}
    )
    return result


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["run"], ["report"]):
        raise SystemExit("run, report or no arguments for replay")
    if args == ["run"]:
        for i in range(2):
            run(i)
    result = report()
    dest = FOLDER / "comparison.json"
    if args:
        dest.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")
    elif result != b.parity.read(dest):
        raise ValueError("Replay mismatch")
    print(result["checks"], result["passed"])
