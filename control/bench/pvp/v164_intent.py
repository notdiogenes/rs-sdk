"""Broaden the legal Duel action distribution and train from terminal wins."""

import json, sys
from unittest.mock import patch
import numpy as np
import v164_duel as duel
from v164_duel import BASE, POOL, b, prior, observer, read, learn, context, paired

OUT = b.OUT / "intent"
STAGE = duel.stage


def stage(root, model):
    engine = STAGE(root, model)
    for src in (root / b.parity.LOCK, root / b.parity.LOCK.parent / "prior"):
        b.bench.edit(
            src / "options.ts",
            [
                (
                    '!a ||\n      !("attack" in a || "cast" in a) ||',
                    '(a && !("attack" in a || "cast" in a || "walk" in a)) ||',
                ),
                (
                    "x.spell.component === a.component",
                    "x.spell.component === a?.component",
                ),
                ('if ("cast" in a && !spell)', 'if (a && "cast" in a && !spell)'),
                (
                    "if (gap === 1)\n      for",
                    "if (gap === 1 || (config.duel && policy.intent && !v.rules.noMovement))\n      for",
                ),
                (
                    "if (id === held && !v.rules.noSpecial",
                    "if (gap === 1 && id === held && !v.rules.noSpecial",
                ),
                (
                    "const choices = [row(draft, spell, orig, true, o)];",
                    """const passive=!a || "walk" in a;
    if(passive && !policy.intent)return o;
    const choices=[row(draft,spell,orig,true,o)];
    if(passive){choices[0].id=-2; choices[0].x=choices[0].x.map((x,i)=>+(i===0));}""",
                ),
                (
                    "const features = (c) => state.flatMap",
                    """if(config.duel && policy.intent)state.push(+passive,+(a && "walk" in a || false),gap/9);
    const features = (c) => state.flatMap""",
                ),
            ],
        )
    return engine


def agents(i):
    rng = np.random.default_rng(3940000000 + i)
    pool = [POOL[0]]
    for j in range(1, 10):
        w = np.array(POOL[1 + (j + i) % 4]["cf"]["w"])
        w = w / max(np.std(w), 1.0e-8)
        v = np.r_[w, np.zeros(45)]
        if j > 4:
            v += rng.normal(0, rng.choice([1.0, 4.0]), 210)
            v[:15] += rng.normal(0, 6, 15)
        pool.append(dict(BASE, cf=dict(intent=True, w=v.round(7).tolist())))
    return pool


def play(i, pool, n, run):
    with patch.multiple(duel, OUT=OUT, stage=stage):
        return duel.simulate(i + 100, pool, n, b.RIVALS[i % 2], run)


def screen(i, run):
    return play(i, agents(i), 16, run)


def candidates():
    pool = [POOL[0]] + agents(0)[1:5]
    for i in range(4):
        _, ranked = screen(i, False)
        pool.append(agents(i)[next(r["index"] for r in ranked if r["index"] >= 5)])
    return pool


def shortlist(i, run):
    return play(i, candidates(), 32, run)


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
        (0,),
        (0, 1),
        (0, 2),
        (0, 2, 5),
        (0, 1, 2, 5),
        (0, 1, 2, 4, 5),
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

    def offset(t):
        if "id" in t:
            return {"id": t["id"] + 4 if t["id"] else 0}
        a, b1, l, r = t["split"]
        return dict(split=[a, b1, offset(l), offset(r)])

    special = offset(special)
    tree = dict(split=[0, 0, SOURCE["tree"], special])
    cf = dict(heads=SOURCE["heads"] + [m["cf"] for m in pool[1:]], tree=tree)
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
