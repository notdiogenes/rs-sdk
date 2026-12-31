"""Held-out comparison with patched v16.5, under the unchanged six checks."""

from unittest.mock import patch
import json, sys
import context_referee as ref
import context_confirm as earlier
from context_referee import observer, b, seeds, read
import sequence_train as training

MATCH = observer.fields(4100000000, 48)
DIRECT = observer.fields(4101000000, 16)
FROZEN = b.prev.prev.pursuit(4100030000, 8, 22) + b.prev.prev.pursuit(4100040000, 8, 30)
DESIGN = MATCH + FROZEN + DIRECT
OUT = training.OUT
FOLDER = OUT / "referee"


def panel():
    train = sum(training.TRAIN, [])
    runs = train + training.VALID + DESIGN
    past = (
        ref.TRAIN
        + ref.VALID
        + ref.DESIGN
        + earlier.training.TRAIN
        + earlier.training.VALID
        + earlier.DESIGN
    )
    if len(seeds(runs)) != sum(z[3] for z in runs) or seeds(runs) & seeds(past):
        raise ValueError("Reused seeds")
    return patch.multiple(
        ref,
        TRAIN=train,
        VALID=training.VALID,
        MATCH=MATCH,
        DIRECT=DIRECT,
        FROZEN=FROZEN,
        DESIGN=DESIGN,
        FOLDER=FOLDER,
        OUT=OUT,
        select=training.select,
        stage=training.stage,
    )


def run(index):
    with panel():
        ref.run(index)


def report():
    with panel():
        result = ref.report()
        with ref.context():
            groups = {}
            for block in DESIGN:
                for r in read(observer.path(block)):
                    if training.branch(r) or any(
                        e[1] == "prefix" for e in r.get("seq", [])
                    ):
                        raise ValueError("Exploration in Referee")
                    if block in FROZEN:
                        continue
                    if block in DIRECT:
                        name = "direct"
                        arm = r["arm"] == b.CANDIDATE
                    else:
                        name = "combat"
                        arm = bool(r["trial"])
                    if not arm and r.get("seq"):
                        raise ValueError("Sequence leakage")
                    label = "challenger" if arm else "incumbent"
                    for k in (name, name + "/" + block[0]):
                        groups.setdefault(k + "/" + label, []).append(r)
                    if (
                        block in MATCH
                        and r["loadout"] == "competing"
                        and r["seed"] % 4 < 2
                    ):
                        groups.setdefault("maul/" + label, []).append(r)
    result["execution"] = {k: training.execution(rows) for k, rows in groups.items()}
    extra = [
        b.ROOT / "sequence_referee.py",
        b.ROOT / "sequence_train.py",
        b.parity.REPO / b.parity.LOCK / "sequence-weapons.ts",
    ]
    result["hashes"].update(
        {str(f.relative_to(b.parity.REPO)): b.parity.sha(f) for f in extra}
    )
    return result


if __name__ == "__main__":
    args = sys.argv[1:]
    if args == ["run"]:
        run(0)
        run(1)
    elif args not in ([], ["report"]):
        raise SystemExit("run, report or verify")
    result = report()
    f = FOLDER / "comparison.json"
    if args:
        f.write_text(json.dumps(result, indent=2) + "\n")
    elif result != b.parity.read(f):
        raise ValueError("Referee mismatch")
    print(result["checks"])
