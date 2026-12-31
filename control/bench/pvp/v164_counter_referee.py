"""Counterfactual equipment qualification, isolated from training data."""

from unittest.mock import patch
import json, sys
import numpy as np
import v164_counter as train
import v164_long_referee as past
from v164_counter import b, BASE, OUT, observer, prior, read
from v164_equipment import seeds, judge, outfits

MATCH = observer.fields(3870000000, 16)
FROZEN = b.prev.prev.pursuit(3870030000, 8, 22) + b.prev.prev.pursuit(3870040000, 8, 30)
DIRECT = observer.fields(3871000000, 8)
DESIGN = MATCH + FROZEN + DIRECT
FOLDER = OUT / "referee"


def partition():
    test = seeds(DESIGN)
    past_test = seeds(observer.DESIGN + past.DESIGN)
    used = set()
    train_ids = set()
    for folder in (prior.OUT, past.OUT, OUT):
        for path in folder.glob("*.json.gz"):
            starts = {r["seed"] for r in read(path)}
            if starts & test:
                raise ValueError("Repeated evaluation seed")
            if folder == OUT:
                if starts & used:
                    raise ValueError("Training and selection seeds overlap")
                used.update(starts)
            if (
                folder == OUT
                and path.name.startswith("pair-")
                and int(path.name.split("-")[1].split(".")[0]) >= 8
            ):
                train_ids.update(
                    judge.identity(k)
                    for s in starts
                    for k in prior.competing(s, False)[1:]
                )
            else:
                train_ids.update(past.kits(starts, False))
    if test & past_test or len(test) != sum(d[3] for d in DESIGN):
        raise ValueError("Repeated seeds")
    evaluation = past.kits(test, True)
    if train_ids & evaluation:
        raise ValueError("Repeated randomized kit")
    return dict(
        kits=len(evaluation),
        previousTestKits=len(evaluation & past.kits(past_test, True)),
    )


def check():
    info = partition()
    checkpoint = b.parity.read(OUT / "model.json")
    child = train.replay(False)
    if (
        checkpoint["parent"] != b.parity.digest(BASE)
        or b.parity.digest(child) != checkpoint["policy"]
    ):
        raise ValueError("Unverified finalist")
    if (
        set(child["cf"]) != {"w"}
        or len(child["cf"]["w"]) != 165
        or not np.isfinite(child["cf"]["w"]).all()
    ):
        raise ValueError("Invalid counterfactual policy")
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
        *OUT.glob("*.json.gz"),
        OUT / "options.ts.in",
        prior.PREV / "model.json",
        prior.OUT / "model.json",
        prior.OUT / "choice.ts.in",
        *[
            b.ROOT / (name + ".py")
            for name in (
                "v164_equipment",
                "v164_equipment_referee",
                "v164_long",
                "v164_counter_referee",
                "v164_counter",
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
            if any(
                r.get("fork") or r["arm"] == "incumbent" and r["revised"] for r in rows
            ):
                raise ValueError("Intervention leaked")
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
