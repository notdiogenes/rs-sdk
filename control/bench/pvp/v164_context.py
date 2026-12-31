"""Outcome-trained choice between frozen equipment policies using local opening inventory."""

import json, sys
from unittest.mock import patch
import numpy as np
import v164_counter as learn
from v164_counter import b, BASE, RIVAL, prior, observer, read

OUT = b.OUT / "context"
FIXTURE = learn.stage


def stage(root, model):
    engine = FIXTURE(root, model)
    for src in (root / b.parity.LOCK, root / b.parity.LOCK.parent / "prior"):
        b.bench.edit(
            src / "options.ts",
            [
                (
                    "const { policy, metrics: m } = cfg;",
                    "const {metrics:m}=cfg;let policy=cfg.policy;",
                ),
                (
                    "const a = o.primary,",
                    """if(!m.stock){
           const all=[...v.worn,...v.pack.filter(r=>r[2]>0).map(r=>r[1])].filter(id=>id>0);
           const kinds=all.filter(id=>equipment[id]?.[0]===3).map(weaponStyle);
           m.stock=[+!!config.duel,+!!v.ancient,v.worn.filter(id=>id>0).length,kinds.filter(k=>k==='melee').length,kinds.filter(k=>k==='ranged').length,kinds.filter(k=>k==='magic').length,v.food.length];
           if(policy.tree){
             let node=policy.tree;
             while(node.split)node=node.split[2+ +(m.stock[node.split[0]]>node.split[1])];
             m.expert=node.id;
             policy=policy.heads[node.id];
           }
         }
         if(!policy)return o;
         const a = o.primary,""",
                ),
            ],
        )
    return engine


def experts():
    pool, history = learn.screening(False)
    return [dict(BASE, cf={})] + [pool[i] for i in (5, 7, 1, 6)]


def blocks(i):
    s = 3880000000 + i * 10000
    return [
        ("duel", "duel", s, 16),
        ("arena", "deathmatch22" if i % 2 else "deathmatch30", s + 1000, 8),
        ("wilderness", "deathmatch30" if i % 2 else "deathmatch22", s + 2000, 8),
    ]


def batch(i, pool, run):
    file = OUT / f"batch-{i}.json.gz"
    schedule = blocks(i)
    if run:
        with patch.object(learn, "stage", stage):
            b.parity.save(file, learn.sim(schedule, pool))
    rows = read(file)
    ranked = prior.rank(schedule, pool, rows)
    print("round", i, [(m["index"], m["wins"]) for m in ranked], flush=True)
    return rows


def stream(j):
    pool = experts()
    for i in range(j, 8, 2):
        batch(i, pool, True)


def paired(rows, width):
    groups = {}
    for r in rows:
        key = r["panel"], r["seed"], r["side"]
        stock = tuple(r["stock"])
        group = groups.setdefault(key, (stock, {}))
        if group[0] != stock or r["trial"] in group[1]:
            raise ValueError("Opening mismatch")
        group[1][r["trial"]] = prior.ref.score(r)
    X = np.asarray([x for x, y in groups.values()])
    Y = np.asarray([[y[i] for i in range(width)] for x, y in groups.values()])
    return X, Y


def tree(X, Y, depth, cost):
    scores = Y.sum(0)
    best = scores.max()
    node = dict(id=int(scores.argmax()))
    if depth:
        for k, col in enumerate(X.T):
            for value in np.unique(col)[:-1]:
                mask = col <= value
                if min(mask.sum(), (~mask).sum()) < 16:
                    continue
                a, left = tree(X[mask], Y[mask], depth - 1, cost)
                bval, right = tree(X[~mask], Y[~mask], depth - 1, cost)
                if a + bval - cost > best:
                    best = a + bval - cost
                    node = dict(split=[k, int(value), left, right])
    return best, node


def select(row, node):
    while "split" in node:
        k, v, left, right = node["split"]
        node = left if row[k] <= v else right
    return node["id"]


def estimate(groups):
    x, y = map(np.concatenate, zip(*groups))
    summary = []
    for depth, cost in [(0, 0), (1, 0), (2, 2), (3, 3), (3, 1)]:
        wins = 0
        for i, (test, labels) in enumerate(groups):
            sub = groups[:i] + groups[i + 1 :]
            X, Y = map(np.concatenate, zip(*sub))
            _, model = tree(X, Y, depth, cost)
            wins += sum(int(r[select(z, model)]) for z, r in zip(test, labels))
        summary.append(dict(depth=depth, cost=cost, wins=wins))
    best = max(summary, key=lambda r: r["wins"])
    _, model = tree(x, y, best["depth"], best["cost"])
    return dict(validation=summary, starts=len(x), wins=y.sum(0).tolist(), tree=model)


def fit(write):
    pool = experts()
    groups = [paired(batch(i, pool, False), len(pool)) for i in range(8)]
    info = estimate(groups)
    print(info, flush=True)
    heads = [None] + [p["cf"] for p in pool[1:]]
    child = dict(BASE, cf=dict(heads=heads, tree=info["tree"]))
    manifest = dict(
        parent=b.parity.digest(BASE),
        policy=b.parity.digest(child),
        heads=heads,
        experts=[b.parity.digest(p) for p in [BASE] + pool[1:]],
        **info,
    )
    path = OUT / "model.json"
    if write:
        path.write_text(json.dumps(manifest, indent=2, allow_nan=False) + "\n")
    elif b.parity.read(path) != manifest:
        raise ValueError("Replay mismatch")
    return child


if __name__ == "__main__":
    args = sys.argv[1:]
    if args not in ([], ["train"], ["report"]):
        raise SystemExit("train, report or no arguments for replay")
    if args == ["train"]:
        for j in range(2):
            stream(j)
    fit(bool(args))
