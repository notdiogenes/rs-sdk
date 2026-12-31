"""Select by paired terminal scores and verify preference transmission."""

import gzip
import hashlib
import json
from collections import defaultdict

import numpy as np

from stride_refine import interpolate, recombine
from stride_select import save
from stride_train import OUT, PARENT, play


def read(name):
    return json.load(gzip.open(OUT / (name + ".json.gz")))


def candidates():
    weights = {**recombine(), **interpolate()}
    keys = {
        r["arm"]
        for name in ("rescreen", "blends")
        for r in read(name)
        if r["away"] and not r["side"]
    }
    return {k: w for k, w in weights.items() if k in keys}


def shortlist():
    pool = candidates()
    groups = defaultdict(list)
    for r in read("comparison") + read("refinement"):
        groups[r["arm"]].append(r)

    def rank(k):
        g = groups[k]
        return np.mean([r["utility"] + r["reward"] for r in g])

    best = {}
    for k in sorted(pool, key=rank, reverse=True):
        if any(r["timeout"] for r in groups[k]):
            continue
        best.setdefault(k.split("h")[0], k)
    return {k: pool[k] for k in best.values()}


def sweep():
    pool = shortlist()
    print(pool.keys(), flush=True)
    rows = []
    for p in (50, 0, 100):
        panels = ("arena", "hunter", "browser") if p == 50 else ("browser",)
        rows.extend(play(pool, 4166100000, 16, panels, False, 4, safety_value=p))
    save("sweep", rows)


def metrics(rows, k):
    g = [r for r in rows if r["arm"] == k]
    paired = defaultdict(dict)
    for r in g:
        if r["panel"] == "browser":
            paired[r["seed"], r["side"]][r["safety"]] = r
    change = sum(p[0]["digest"] != p[100]["digest"] for p in paired.values())
    benefit = sum(
        p[100]["alive"] - p[0]["alive"] + p[0]["away"] - p[100]["away"]
        for p in paired.values()
    )
    return dict(
        changed=change,
        aligned=benefit,
        timeout=sum(r["timeout"] for r in g),
        utility=float(np.mean([r["utility"] for r in g])),
        score=float(np.mean([r["reward"] + r["utility"] for r in g])),
    )


def freeze(pool, rows):
    scores = {k: metrics(rows, k) for k in pool}
    for k, v in scores.items():
        print(k, v)

    def rank(k):
        s = scores[k]
        return (-s["timeout"], s["aligned"] >= 0, s["score"])

    winner = max((k for k in pool if scores[k]["changed"]), key=rank)
    model = dict(PARENT, weights=pool[winner], selected=winner, schema="stride-v1")
    data = json.dumps(model, separators=(",", ":")).encode()
    (OUT / "model.json").write_bytes(data)
    seeds = set()
    files = {}
    for f in sorted(OUT.glob("*.json.gz")):
        items = json.load(gzip.open(f))
        if f.stem == "search.json":
            items = [r for g in items for r in g["rows"]]
        seeds.update(r["seed"] for r in items)
        files[f.name] = dict(
            starts=len(items), sha256=hashlib.sha256(f.read_bytes()).hexdigest()
        )
    receipt = dict(
        selected=winner,
        sha256=hashlib.sha256(data).hexdigest(),
        seeds=sorted(seeds),
        scores=scores,
        files=files,
    )
    (OUT / "training.json").write_text(json.dumps(receipt, indent=2) + "\n")
    print(winner, receipt["sha256"])


def smaller():
    return {
        k: w for k, w in candidates().items() if k.endswith("h10") or k.endswith("h12")
    }


def check_short():
    rows = []
    for s in (50, 0, 100):
        rows.extend(
            play(smaller(), 4166100000, 16, ("browser",), False, 3, safety_value=s)
        )
    save("short", rows)
    print({k: metrics(rows, k) for k in smaller()}, flush=True)


def arena_short():
    rows = list(play(smaller(), 4166100000, 16, ("arena", "hunter"), False, 4))
    save("arena_short", rows)


def select():
    pool = {**shortlist(), **smaller()}
    rows = read("sweep") + read("short") + read("arena_short")
    for k in pool:
        if sum(r["arm"] == k for r in rows) != 320:
            raise ValueError("Incomplete safety/venue matrix")
    freeze(pool, rows)
