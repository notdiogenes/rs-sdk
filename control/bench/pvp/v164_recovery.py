"""Learn the duration of a blocked attack sequence from game outcomes."""

from unittest.mock import patch
import json, sys, shutil
import v164_refine as first
from v164_refine import BASE, OUT, b, train, read, rank

parent = train.stage


def stage(root, model):
    engine = parent(root, model)
    for src in (root / b.parity.LOCK, root / b.parity.LOCK.parent / "prior"):
        shutil.copyfile(OUT / "recovery.ts.in", src / "recovery.ts")
        b.bench.edit(
            src / "window.ts",
            [
                (
                    "import { supplies }",
                    "import { recovery } from './recovery.js';\nimport { supplies }",
                ),
                ("let lastX:", "const route = recovery(config,policy); let lastX:"),
                (
                    "lastZ = Z;",
                    "lastZ = Z; if(policy.wait && Math.min(v.x,X)<3062)return draft; const alt=route(v,draft,rooted); if(alt)return alt;",
                ),
            ],
        )
    b.bench.edit(
        root / b.parity.LOCK / "mixed-fixture.ts",
        [
            ("samples:[],decisions:", "samples:[],routes:0,decisions:"),
            (
                "{w:search.w,count:",
                "{wait:search.wait,stats:watch.metrics,w:search.w,count:",
            ),
        ],
    )
    return engine


def simulate(blocks, pool):
    with patch.object(train, "stage", stage):
        return train.collect(blocks, pool)


SEARCH = [b.base.schedule(3783000000 + i * 10000, 16, 22)[3] for i in range(2)]
DEV = b.prev.prev.pursuit(3784000000, 32, 22) + b.prev.prev.pursuit(3784010000, 16, 30)


def batch(label, blocks, pool, sim):
    path = OUT / (label + ".json.gz")
    if sim:
        b.parity.save(path, simulate(blocks, pool))
    rows = read(path)
    stats = rank(blocks, pool, rows)
    for x in stats:
        x["routes"] = sum(r["routes"] for r in rows if r["trial"] == x["index"])
    print(
        label,
        [(x["index"], x["ko"], x["timeout"], x["routes"]) for x in stats],
        flush=True,
    )
    return dict(blocks=blocks, ranked=stats)


def fit(sim, resume=False):
    pool = [BASE] + [dict(BASE, wait=w) for w in [2, 5, 10, 20, 40]]
    search = batch("wait-search", SEARCH, pool, sim and not resume)
    challenger = first.fit(False)["hunter"]
    candidates = [BASE] + [pool[x["index"]] for x in search["ranked"] if x["index"]][:2]
    if challenger != BASE:
        candidates.append(dict(challenger, wait=candidates[1]["wait"]))
    development = batch("wait-dev", DEV, candidates, sim)
    control = next(x for x in development["ranked"] if not x["index"])
    selected = next(
        x
        for x in development["ranked"]
        if x["ko"] >= control["ko"] and x["timeout"] <= control["timeout"]
    )
    model = dict(
        parent=b.parity.digest(BASE),
        hunter=candidates[selected["index"]],
        selected=selected,
    )
    for name, obj in [
        ("selection", dict(search=search, development=development)),
        ("checkpoint", model),
    ]:
        dest = OUT / (name + ".json")
        content = json.dumps(obj, indent=2, allow_nan=False) + "\n"
        if sim:
            dest.write_text(content)
        elif dest.read_text() != content:
            raise ValueError("Replay failed")
    return model


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["train"]):
        raise SystemExit("train or no args to replay")
    fit(bool(sys.argv[1:]))
