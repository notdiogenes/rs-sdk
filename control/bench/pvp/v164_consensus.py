"""Require the pooled winner to clear the paired margin against every training rival."""

import json, sys
from unittest.mock import patch
import v164_transfer as transfer
from v164_transfer import (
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
    robust,
    risk,
    blocks,
)

OUT = b.OUT / "consensus"


def estimate(groups):
    rows = risk.estimate([x for _, g in groups for x in g])
    by_rival = {}
    for opp in [prior.RIVAL, *b.RIVALS]:
        data = [d for r, g in groups if r == opp for d in g]
        by_rival[opp] = {tuple(r["context"]): r for r in paired.estimate(data)}
    output = []
    for r in rows:
        j = r["selected"]
        if not j:
            continue
        support = {
            opp: scores.get(tuple(r["context"])) for opp, scores in by_rival.items()
        }
        keep = all(
            s and s["delta"][j] > 1.96 * s["noise"][j] and s["extraTimeouts"][j] <= 0
            for s in support.values()
        )
        output.append(dict(r, pooled=j, selected=j if keep else 0, support=support))
    return output


def fit(write):
    parent = transfer.fit(False)
    features = b.parity.read(transfer.OUT / "model.json")["summary"]["features"]
    groups = [
        (prior.RIVAL, [d for d in paired.observations(g) if d[1] and not d[1][0]])
        for g in paired.dataset()
    ]
    groups += [(b.RIVALS[i % 2], transfer.batch(i, False)) for i in range(4)]
    with patch.object(paired, "FEATURES", features):
        rows = estimate(groups)
        tree = paired.compile_tree(rows)
        folds = []
        for i, (_, g) in enumerate(groups):
            held = paired.compile_tree(estimate(groups[:i] + groups[i + 1 :]))
            folds.append(paired.validate(held, g))
    summary = {k: sum(r[k] for r in folds) for k in folds[0]}
    policy = parent["cf"]
    cf = dict(policy, tree=dict(split=[0, 0, tree, policy["tree"]["split"][3]]))
    child = dict(BASE, cf=cf)
    manifest = dict(
        parent=b.parity.digest(BASE),
        source=b.parity.digest(parent),
        policy=b.parity.digest(child),
        **cf,
        field=rows,
        features=features,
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
