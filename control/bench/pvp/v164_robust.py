"""Require support across independent training gear distributions."""

import json, sys
from unittest.mock import patch
import v164_intent as intent
from v164_intent import (
    b,
    BASE,
    duel,
    paired,
    prior,
    observer,
    read,
    stage,
    context,
    SOURCE,
)

OUT = b.OUT / "robust"


def variant(seed):
    label, x, y = prior.outfits(seed, False)
    if seed % 8 in (4, 5):
        for k in (x, y):
            for item in k["pack"]:
                if item[0] in (1305, 4151) and seed // 20000 % 2:
                    item[0] = 1215
    return label, x, y


def batch(i, run):
    pool = intent.candidates()[:5]
    with patch.multiple(duel, OUT=OUT, stage=stage, variant=variant):
        return duel.simulate(200 + i, pool, 48, b.RIVALS[i % 2], run)


FEATURES = (0, 2, 3, 5)


def data(run):
    domains = []
    for i in range(4):
        old = read(intent.OUT / f"round-{104+i}.json.gz")
        new, _ = batch(i, run)
        domains.append(
            [
                list(paired.observations([r for r in rows if r["trial"] < 5]))
                for rows in [old, new]
            ]
        )
    return domains


def estimate(groups):
    # Each candidate must clear the uncertainty margin on each equipment distribution.
    regions = [paired.estimate(sum(g, [])) for g in zip(*groups)]
    common = set.intersection(
        *[{tuple(r["context"]) for r in region} for region in regions]
    )
    output = []
    for key in sorted(common):
        records = [
            next(r for r in region if tuple(r["context"]) == key) for region in regions
        ]

        def merit(i):
            if any(r["extraTimeouts"][i] > 0 for r in records):
                return -1
            return min(
                (r["delta"][i] - 1.96 * r["noise"][i]) / r["seeds"] for r in records
            )

        selected = max(range(5), key=merit)
        output.append(dict(context=list(key), selected=selected, domains=records))
    return output


def fit(write, run=False):
    pool = intent.candidates()[:5]
    with patch.multiple(paired, POOL=pool, FEATURES=FEATURES):
        groups = data(run)
        results = estimate(groups)
        folds = []
        for i, held in enumerate(groups):
            t = paired.compile_tree(estimate(groups[:i] + groups[i + 1 :]))
            folds.append(paired.validate(t, sum(held, [])))
        tree = paired.compile_tree(results)

    def offset(t):
        if "id" in t:
            return dict(id=t["id"] + len(SOURCE["heads"]) - 1 if t["id"] else 0)
        k, x, l, r = t["split"]
        return dict(split=[k, x, offset(l), offset(r)])

    cf = dict(
        heads=SOURCE["heads"] + [m["cf"] for m in pool[1:]],
        tree=dict(split=[0, 0, SOURCE["tree"], offset(tree)]),
    )
    child = dict(BASE, cf=cf)
    summary = {k: sum(r[k] for r in folds) for k in folds[0]}
    model = dict(
        parent=b.parity.digest(BASE),
        source=SOURCE["policy"],
        policy=b.parity.digest(child),
        **cf,
        duel=results,
        features=list(FEATURES),
        validation=folds,
        summary=summary,
    )
    print(summary, [(r["context"], r["selected"]) for r in results])
    dest = OUT / "model.json"
    if write:
        dest.write_text(json.dumps(model, indent=2, allow_nan=False) + "\n")
    elif b.parity.read(dest) != model:
        raise ValueError("Replay mismatch")
    return child


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["train"], ["report"]):
        raise SystemExit("train, report or no arguments for replay")
    fit(bool(args), args == ["train"])
