"""Estimate timeout exposure across alternative policies within a context."""

import json, sys
import v164_robust as robust
from v164_robust import (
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

OUT = b.OUT / "risk"


def estimate(data):
    results = paired.estimate(data)
    for row in results:
        row["exposed"] = any(t > 0 for t in row["extraTimeouts"])
        if row["exposed"]:
            row["selected"] = 0
    return results


def fit(write):
    parent = robust.fit(False)
    groups = [
        [d for d in paired.observations(g) if d[1] and not d[1][0]]
        for g in paired.dataset()
    ]
    folds = []
    for i, g in enumerate(groups):
        tree = paired.compile_tree(estimate(sum(groups[:i] + groups[i + 1 :], [])))
        folds.append(paired.validate(tree, g))
    rows = estimate(sum(groups, []))
    field = paired.compile_tree(rows)
    policy = parent["cf"]
    cf = dict(policy, tree=dict(split=[0, 0, field, policy["tree"]["split"][3]]))
    child = dict(BASE, cf=cf)
    summary = {k: sum(r[k] for r in folds) for k in folds[0]}
    manifest = dict(
        parent=b.parity.digest(BASE),
        source=b.parity.digest(parent),
        policy=b.parity.digest(child),
        **cf,
        field=rows,
        validation=folds,
        summary=summary
    )
    dest = OUT / "model.json"
    if write:
        OUT.mkdir(exist_ok=True)
        dest.write_text(json.dumps(manifest, indent=2, allow_nan=False) + "\n")
    elif b.parity.read(dest) != manifest:
        raise ValueError("Replay mismatch")
    print(summary)
    return child


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["train"]):
        raise SystemExit("train or no arguments for replay")
    fit(bool(args))
