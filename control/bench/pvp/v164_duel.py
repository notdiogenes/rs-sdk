"""Search for a Duel specialist using win-only feedback across opponents."""

import json, sys
from unittest.mock import patch
import numpy as np
import v164_paired as paired
from v164_paired import BASE, POOL, b, prior, observer, read, learn, stage, context

OUT = b.OUT / "duel"


def initial(i):
    pool = list(POOL)
    rng = np.random.default_rng(3920010000 + i)
    for k in range(7):
        w = np.array(POOL[1 + k % 4]["cf"]["w"])
        scale = np.std(w)
        delta = rng.normal(size=165) * scale * rng.choice([0.5, 2.0, 6.0])
        delta[:15] *= 3
        pool.append(dict(BASE, cf=dict(w=(w + delta).round(8).tolist())))
    return pool


def simulate(i, pool, n, opp, run):
    start = 3921000000 + i * 10000
    blocks = [("duel", "duel", start, n)]
    dest = OUT / f"round-{i}.json.gz"
    if run:
        with patch.object(b, "stage", stage), patch.object(
            b, "matches", lambda *_: [(b.CANDIDATE, opp)]
        ), patch.object(
            b.prior,
            "outfits",
            lambda seed, _: prior.outfits(seed, False) if i < 4 else variant(seed),
        ):
            b.parity.save(dest, b.run(blocks, pool, False)[0])
    rows = read(dest)
    if any(r["rival"] != opp or r["unconfirmed"] for r in rows):
        raise ValueError("Unexpected opponent or action")
    with patch.object(prior, "RIVAL", opp):
        ranking = prior.rank(blocks, pool, rows)
    print(i, opp, [(m["index"], m["wins"], m["timeout"]) for m in ranking], flush=True)
    return rows, ranking


def screen(i, run):
    return simulate(i, initial(i), 16, b.RIVALS[i % 2], run)


def variant(seed):
    label, x, y = prior.outfits(seed, False)
    if seed % 8 < 6:
        replace = {810: 807, 811: 808}
        if seed % 8 >= 4:
            replace.update({1305: 1303, 4151: 1289})
        for k in (x, y):
            k["pack"] = [[replace.get(id, id), n] for id, n in k["pack"]]
    return label, x, y


def candidates():
    pool = list(POOL)
    for i in range(4):
        _, ranked = screen(i, False)
        pool.append(
            initial(i)[next(r["index"] for r in ranked if r["index"] >= len(POOL))]
        )
    return pool


def shortlist(i, run):
    return simulate(i, candidates(), 32, b.RIVALS[i % 2], run)


SOURCE = b.parity.read(paired.OUT / "model.json")


def fit(write):
    pool = candidates()
    groups = []
    for i in range(4, 8):
        rows, _ = shortlist(i, False)
        with patch.object(paired, "POOL", pool):
            groups.append(list(paired.observations(rows)))
    # Compare feature sets and shrinkage by out-of-batch results.
    choices = []
    for features in [
        (0, 2, 3, 4, 5),
        (0, 1, 2, 3, 4, 5),
        (0, 1, 2, 3, 5),
        (0, 2, 3, 5),
    ]:
        for margin in [1.96, 1.25, 0.75]:
            with patch.multiple(paired, POOL=pool, FEATURES=features):
                folds = []
                for i, test in enumerate(groups):
                    data = sum(groups[:i] + groups[i + 1 :], [])
                    tree = paired.compile_tree(paired.estimate(data, margin))
                    folds.append(paired.validate(tree, test))
                summary = {k: sum(r[k] for r in folds) for k in folds[0]}
                choices.append(dict(features=list(features), margin=margin, **summary))
    best = max(choices, key=lambda r: (-max(r["extraTimeouts"], 0), r["wins"]))
    with patch.multiple(paired, POOL=pool, FEATURES=best["features"]):
        results = paired.estimate(sum(groups, []), best["margin"])
        special = paired.compile_tree(results)
    tree = dict(split=[0, 0, SOURCE["tree"], special])
    cf = dict(heads=[None] + [m["cf"] for m in pool[1:]], tree=tree)
    child = dict(BASE, cf=cf)
    manifest = dict(
        parent=b.parity.digest(BASE),
        source=SOURCE["policy"],
        policy=b.parity.digest(child),
        **cf,
        duel=results,
        validation=choices,
        selected=best,
    )
    print(
        "selected",
        best,
        "groups",
        [(r["context"], r["selected"]) for r in results if r["selected"]],
        flush=True,
    )
    dest = OUT / "model.json"
    if write:
        dest.write_text(json.dumps(manifest, indent=2, allow_nan=False) + "\n")
    elif b.parity.read(dest) != manifest:
        raise ValueError("Duel replay failed")
    return child


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["train"], ["report"]):
        raise SystemExit("train, report or no arguments for replay")
    if args == ["train"]:
        for i in range(4):
            screen(i, True)
        for i in range(4, 8):
            shortlist(i, True)
    fit(bool(args))
