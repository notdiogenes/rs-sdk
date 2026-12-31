"""Repeat the unchanged gate on an independent panel for the follow-up."""

from unittest.mock import patch
import sys, json
import context_referee as ref
import context_followup as training
from context_referee import observer, b, seeds, OUT

MATCH = observer.fields(4080000000, 48)
DIRECT = observer.fields(4081000000, 16)
FROZEN = b.prev.prev.pursuit(4080030000, 8, 22) + b.prev.prev.pursuit(4080040000, 8, 30)
DESIGN = MATCH + DIRECT + FROZEN
FOLDER = training.LATER / "referee"


def panel():
    runs = training.TRAIN + training.VALID + DESIGN
    if len(seeds(runs)) != sum(z[3] for z in runs) or seeds(runs) & seeds(
        ref.TRAIN + ref.VALID + ref.DESIGN
    ):
        raise ValueError("Reused seeds")
    return patch.multiple(
        ref,
        TRAIN=ref.TRAIN + training.TRAIN,
        VALID=training.VALID,
        MATCH=MATCH,
        DIRECT=DIRECT,
        FROZEN=FROZEN,
        DESIGN=DESIGN,
        FOLDER=FOLDER,
        select=training.select,
    )


def run(index):
    with panel():
        ref.run(index)


def report():
    with panel():
        result = ref.report()
    extra = [
        *training.LATER.glob("*.json.gz"),
        training.LATER / "training.json",
        b.ROOT / "context_followup.py",
        b.ROOT / "context_confirm.py",
    ]
    result["hashes"].update(
        {str(f.relative_to(b.parity.REPO)): b.parity.sha(f) for f in sorted(extra)}
    )
    return result


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["run"], ["report"]):
        raise SystemExit("run, report or verify")
    if args == ["run"]:
        run(0)
        run(1)
    result = report()
    path = FOLDER / "comparison.json"
    if args:
        path.write_text(json.dumps(result, indent=2) + "\n")
    elif result != b.parity.read(path):
        raise ValueError("Referee mismatch")
    print(result["checks"])
