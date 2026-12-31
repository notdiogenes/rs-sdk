"""Continue v16.4 on short-start pursuit. Preserve the incumbent in every round."""

from unittest.mock import patch
import json, sys
import numpy as np
import v164_continue as train
from v164_continue import b, read
from v164_train import assess

OUT = b.OUT / "refinement"
BASE = b.parity.read(train.OUT / "model.json")["hunter"]
ROUNDS = 5


def schedule(i):
    return [b.base.schedule(3781000000 + i * 10000, 12, 22)[3]]


DEV = b.prev.prev.pursuit(3782000000, 24, 22) + b.prev.prev.pursuit(3782010000, 16, 30)


def population(i, leader):
    rng = np.random.default_rng(3780000000 + i)
    pool = [BASE]
    if leader != BASE:
        pool.append(leader)
    while len(pool) < 7:
        source = leader if len(pool) % 3 else BASE
        scale = rng.choice([0.35, 0.7, 1.35])
        step = rng.normal(size=(6, 16)) * scale
        if len(pool) % 2:
            step *= rng.random((6, 1)) < 0.5
        w = (np.array(source["w"]) + step.ravel()).round(7).tolist()
        candidate = dict(source, w=w)
        if candidate not in pool:
            pool.append(candidate)
    return pool


def rank(blocks, pool, rows):
    stats = assess(blocks, pool, rows)
    for x in stats:
        x["fitness"] = x["ko"] - 2 * x["timeout"]
    return sorted(stats, key=lambda x: (-x["fitness"], -x["ko"], x["index"]))


parent = train.stage


def guard(root, model):
    engine = parent(root, model)
    for src in (root / b.parity.LOCK, root / b.parity.LOCK.parent / "prior"):
        b.bench.edit(
            src / "window.ts",
            [("if (v.dead ||", "if (Math.min(v.x,X)<3062 || v.dead ||")],
        )
    return engine


def fit(sim, resume=False):
    history = []
    finalists = []
    leader = BASE
    for i in range(1, ROUNDS + 2):
        dev = i > ROUNDS
        pool = [BASE, *finalists] if dev else population(i, leader)
        blocks = DEV if dev else schedule(i)
        path = OUT / f"round-{i}.json.gz"
        if sim and (dev or not resume):
            with patch.object(train, "stage", guard if dev else parent):
                b.parity.save(path, train.collect(blocks, pool))
        rows = read(path)
        ordered = rank(blocks, pool, rows)
        print(i, [(x["index"], x["ko"], x["timeout"]) for x in ordered], flush=True)
        history.append(dict(blocks=blocks, ranked=ordered))
        if not dev:
            leader = pool[ordered[0]["index"]]
            finalists.append(
                next(
                    pool[x["index"]]
                    for x in ordered
                    if x["index"] and pool[x["index"]] not in finalists
                )
            )
    base = next(x for x in ordered if x["index"] == 0)
    selected = next(
        x for x in ordered if x["ko"] >= base["ko"] and x["timeout"] <= base["timeout"]
    )
    model = dict(
        hunter=pool[selected["index"]], selected=selected, parent=b.parity.digest(BASE)
    )
    for key, data in (("training", history), ("model", model)):
        dest = OUT / (key + ".json")
        content = json.dumps(data, indent=2, allow_nan=False) + "\n"
        if sim:
            dest.write_text(content)
        elif dest.read_text() != content:
            raise ValueError("Selection replay failed")
    return model


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["train"]):
        raise SystemExit("train or no args to replay")
    fit(bool(sys.argv[1:]))
