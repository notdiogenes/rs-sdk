"""Additional inventory training using both historical opponents in each field."""

import json, sys
from unittest.mock import patch
import v164_risk as risk
from v164_risk import (
    robust,
    b,
    BASE,
    paired,
    observer,
    prior,
    read,
    stage,
    duel,
    intent,
    variant,
)
from v164_paired import POOL, learn

OUT = b.OUT / "transfer"


def blocks(i):
    start = 3960000000 + 10000 * i
    cell = "deathmatch22" if i < 2 else "deathmatch30"
    return [
        (v, cell, start + n * 1000, 48) for n, v in enumerate(["arena", "wilderness"])
    ]


def batch(i, run):
    opp = b.RIVALS[i % 2]
    dest = OUT / f"round-{i}.json.gz"
    if run:
        with patch.multiple(learn, RIVAL=opp, stage=stage):
            b.parity.save(dest, learn.sim(blocks(i), POOL))
    rows = read(dest)
    with patch.object(prior, "RIVAL", opp):
        ranking = prior.rank(blocks(i), POOL, rows)
    print(i, opp, [(r["index"], r["wins"], r["timeout"]) for r in ranking])
    return list(paired.observations(rows))


def fit(write, run=False):
    parent = robust.fit(False)
    groups = [
        [d for d in paired.observations(g) if d[1] and not d[1][0]]
        for g in paired.dataset()
    ]
    groups += [batch(i, run) for i in range(4)]
    choices = []
    for mask in range(16):
        features = tuple(
            sorted([0, 2] + [j for n, j in enumerate((1, 3, 4, 5)) if mask & (1 << n)])
        )
        with patch.object(paired, "FEATURES", features):
            folds = []
            for i, g in enumerate(groups):
                tree = paired.compile_tree(
                    risk.estimate(sum(groups[:i] + groups[i + 1 :], []))
                )
                folds.append(paired.validate(tree, g))
            summary = {k: sum(r[k] for r in folds) for k in folds[0]}
            choices.append(dict(features=list(features), **summary))
    best = max(choices, key=lambda r: (-max(0, r["extraTimeouts"]), r["wins"]))
    with patch.object(paired, "FEATURES", best["features"]):
        rows = risk.estimate(sum(groups, []))
        field = paired.compile_tree(rows)
    policy = parent["cf"]
    cf = dict(policy, tree=dict(split=[0, 0, field, policy["tree"]["split"][3]]))
    child = dict(BASE, cf=cf)
    manifest = dict(
        parent=b.parity.digest(BASE),
        source=b.parity.digest(parent),
        policy=b.parity.digest(child),
        **cf,
        field=rows,
        validation=choices,
        summary=best,
    )
    dest = OUT / "model.json"
    if write:
        OUT.mkdir(exist_ok=True)
        dest.write_text(json.dumps(manifest, indent=2, allow_nan=False) + "\n")
    elif b.parity.read(dest) != manifest:
        raise ValueError("Replay mismatch")
    print(best)
    return child


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["train"], ["report"]):
        raise SystemExit("train, report or no arguments for replay")
    fit(bool(args), args == ["train"])
