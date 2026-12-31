"""Independent held-out evaluation of the long equipment comparisons."""

import json, sys
from unittest.mock import patch
import numpy as np
import v164_long as train
from v164_long import OUT, BASE, b, observer, prior, read
from v164_equipment import seeds, judge, outfits

MATCH = observer.fields(3850000000, 16)
FROZEN = b.prev.prev.pursuit(3850030000, 8, 22) + b.prev.prev.pursuit(3850040000, 8, 30)
DIRECT = observer.fields(3851000000, 8)
DESIGN = MATCH + FROZEN + DIRECT
FOLDER = OUT / "referee"


def kits(cases, held):
    return {judge.identity(k) for s in cases if s % 8 < 6 for k in outfits(s, held)[1:]}


def partition():
    old = seeds(sum([prior.schedule(i) for i in range(1, prior.ROUNDS + 1)], prior.DEV))
    new = seeds(sum([train.schedule(i) for i in range(1, train.ROUNDS + 1)], train.DEV))
    test = seeds(DESIGN)
    earlier = seeds(observer.DESIGN)
    if (
        test & (old | new | earlier)
        or new & (old | earlier)
        or len(test) != sum(d[3] for d in DESIGN)
    ):
        raise ValueError("Overlapping seeds")
    evaluation = kits(test, True)
    if evaluation & kits(new | old, False):
        raise ValueError("Training kit in held set")
    return dict(
        kits=len(evaluation), previousTestKits=len(evaluation & kits(earlier, True))
    )


def check():
    info = partition()
    parent, _ = observer.check()
    checkpoint = b.parity.read(OUT / "model.json")
    history = b.parity.read(OUT / "training.json")
    child = dict(BASE, gear=checkpoint["weights"])
    if len(history) != train.ROUNDS + 1:
        raise ValueError("Missing round")
    leader = next(m for m in history[-1]["ranked"] if m["index"])
    if (
        parent[0] != BASE
        or checkpoint["parent"] != b.parity.digest(BASE)
        or b.parity.digest(child) != leader["policy"]
        or checkpoint["policy"] != leader["policy"]
        or len(child["gear"]) != 92
        or not np.isfinite(child["gear"]).all()
    ):
        raise ValueError("Invalid finalist")
    if train.fit(False) != child:
        raise ValueError("Selection mismatch")
    return [BASE, child], info


def context():
    return patch.multiple(
        observer,
        MATCH=MATCH,
        FROZEN=FROZEN,
        DIRECT=DIRECT,
        DESIGN=DESIGN,
        FOLDER=FOLDER,
        stage=train.stage,
    )


def run():
    pool, _ = check()
    FOLDER.mkdir(exist_ok=True)
    with context():
        for i in range(0, len(DESIGN), 2):
            observer.evaluate(DESIGN[i : i + 2], pool)


def report():
    _, info = check()
    groups = {}
    files = [
        OUT / "model.json",
        OUT / "training.json",
        *OUT.glob("round-*.json.gz"),
        prior.PREV / "model.json",
        prior.OUT / "model.json",
        prior.OUT / "choice.ts.in",
        *[
            b.ROOT / (name + ".py")
            for name in (
                "v164_equipment",
                "v164_equipment_referee",
                "v164_long",
                "v164_long_referee",
                "v164_recheck",
                "v164_bench",
                "v164_referee",
                "v161_bench",
            )
        ],
    ]
    fights = 0
    with context():
        for block in DESIGN:
            path = observer.path(block)
            files.append(path)
            rows = read(path)
            observer.validate(block, rows)
            fights += len(rows)
            for r in rows:
                v = r["panel"]
                if block in DIRECT:
                    r = dict(r, trial=int(r["arm"] == b.CANDIDATE), rival="direct")
                    names = ["direct", "direct/" + v]
                elif block in FROZEN:
                    role = r["cell"][:-2]
                    names = [role, v + "/" + role]
                else:
                    names = ["combat", v, r["loadout"], "opponent/" + r["rival"]]
                    if r["loadout"] == "competing":
                        names.append("competing/" + v)
                for name in names:
                    groups.setdefault(name, []).append(r)
    stats = {name: observer.compare(rows) for name, rows in groups.items()}
    checks = observer.gate(stats)
    return dict(
        blocks=list(map(list, DESIGN)),
        seeds=len(seeds(DESIGN)),
        **info,
        fights=fights,
        comparison=stats,
        checks=checks,
        passed=all(checks.values()),
        hashes={
            str(f.relative_to(b.parity.REPO)): b.parity.sha(f) for f in sorted(files)
        }
    )


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["run"], ["report"]):
        raise SystemExit("run, report or no arguments for replay")
    if sys.argv[1:] == ["run"]:
        run()
    result = report()
    dest = FOLDER / "comparison.json"
    if sys.argv[1:]:
        dest.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")
    elif b.parity.read(dest) != result:
        raise ValueError("Evaluation replay failed")
    print(result["checks"], result["passed"])
