"""Second development split following the first qualification."""

import gzip
import hashlib
import json

import numpy as np

from stride_train import OUT as A
from stride_train import play

OUT = A.with_name("stride-b")
P = json.loads((A / "model.json").read_bytes())
CASES = [("escape22", 4173002108, 1), ("escape22", 4160002042, 1)]


def save(tag, rows):
    OUT.mkdir(exist_ok=True)
    (OUT / (tag + ".json.gz")).write_bytes(
        gzip.compress(json.dumps(rows).encode(), mtime=0)
    )


def generate():
    rng = np.random.default_rng(1515)
    pool = {}
    for i in range(80):
        v = P["weights"].copy()
        v[228] = rng.integers(8, 14) / 12
        # Vary time, continuity and history channels; preserve the base decisions.
        for j in (7, 8, 14):
            v[230 + j] += float(rng.uniform(-4, 16))
        pool["b" + str(i)] = v
    return pool


def replay(pool):
    rows = list(play(pool, 0, 0, ("browser",), False, 3, CASES))
    save("replays", rows)
    valid = {
        k: v
        for k, v in pool.items()
        if all(r["away"] for r in rows if r["arm"] == k and r["side"] == 0)
    }
    print("passed", list(valid), flush=True)
    return valid


def valid():
    rows = json.load(gzip.open(OUT / "replays.json.gz"))
    return {
        k: v
        for k, v in generate().items()
        if all(r["away"] for r in rows if r["arm"] == k and r["side"] == 0)
    }


def check():
    pool = valid()
    rows = []
    for s in (50, 0, 100):
        rows.extend(play(pool, 4166100000, 16, ("browser",), False, 2, safety_value=s))
    save("check", rows)
    from stride_freeze import metrics

    for k in pool:
        print(k, metrics(rows, k))
    rows = list(play(pool, 4167000000, 16, ("browser", "hunter", "arena"), False, 2))
    save("dev", rows)


def read(tag):
    return json.load(gzip.open(OUT / (tag + ".json.gz")))


def regression(issues):
    rows = []
    for safety, seeds in issues.items():
        blocks = [
            ("escape22" if seed >= 4160002000 else "escape30", seed, 1)
            for seed in seeds
        ]
        rows.extend(
            play(
                {"original": P["weights"], **valid()},
                0,
                0,
                ("browser",),
                False,
                1,
                blocks,
                safety_value=safety,
            )
        )
    save("regression", rows)
    for r in rows:
        if r["timeout"]:
            print(r["arm"], r["seed"], r["side"], r["safety"], flush=True)


def scaled():
    pool = {}
    for name, w in valid().items():
        for i, scale in enumerate((0.05, 0.1, 0.2, 0.35, 0.5, 0.75, -0.25, -0.5)):
            v = w.copy()
            for j in (1, 12, 13):
                v[230 + j] *= scale
            pool[name + "s" + str(i)] = v
    return pool


def calibrate():
    cases = {
        25: [4160002020],
        75: [4160000035, 4160000051],
        100: [4160000043, 4160000051],
        50: [4167002011],
    }
    pool = scaled()
    rows = []
    for s, seeds in cases.items():
        blocks = [
            ("escape22" if seed % 10000 >= 2000 else "escape30", seed, 1)
            for seed in seeds
        ]
        rows.extend(play(pool, 0, 0, ("browser",), False, 3, blocks, safety_value=s))
        pool = {
            k: v
            for k, v in pool.items()
            if not any(r["timeout"] for r in rows if r["arm"] == k)
        }
        print(s, list(pool), flush=True)
        if not pool:
            break
    save("calibration", rows)


def joint():
    rng = np.random.default_rng(230246)
    pool = {}
    bank = scaled()
    for i in range(64):
        name = rng.choice(sorted(bank))
        v = bank[name].copy()
        v[228] = float(rng.integers(9, 14) / 12)
        for j in (0, 7, 8, 14):
            v[230 + j] += float(rng.normal(scale=0.4 if j in (0, 7) else 2.5))
        pool[f"joint{i}"] = v
    return pool


def search():
    pool = joint()
    rows = []
    for s, blocks in [
        (50, CASES + [("escape22", 4167002011, 1)]),
        (75, [("escape30", 4160000035, 1), ("escape30", 4160000051, 1)]),
        (100, [("escape30", 4160000043, 1), ("escape30", 4160000051, 1)]),
        (25, [("escape22", 4160002020, 1)]),
    ]:
        rows.extend(play(pool, 0, 0, ("browser",), False, 4, blocks, safety_value=s))
        pool = advance(pool, rows)
        print(s, list(pool), flush=True)
        if not pool:
            break
    save("joint", rows)


def advance(pool, rows):
    return {
        k: v
        for k, v in pool.items()
        if all(
            not r["timeout"] and (r["seed"] != 4173002108 or r["side"] or r["away"])
            for r in rows
            if r["arm"] == k
        )
    }


def qualify_pool():
    return advance(joint(), read("joint"))


def assess():
    pool = qualify_pool()
    print(list(pool), flush=True)
    rows = []
    for s in (50, 0, 100):
        panels = ("arena", "hunter", "browser") if s == 50 else ("browser",)
        rows.extend(play(pool, 4167200000, 8, panels, False, 4, safety_value=s))
    save("selection", rows)


def freeze():
    from stride_freeze import metrics

    pool = qualify_pool()
    rows = read("selection")
    scores = {k: metrics(rows, k) for k in pool}

    def rank(k):
        s = scores[k]
        return (
            -s["timeout"],
            s["aligned"] >= 0,
            s["utility"],
            s["aligned"],
            s["changed"],
        )

    ranked = sorted((k for k in scores if scores[k]["changed"]), key=rank, reverse=True)
    winner = ranked[0]
    model = dict(P, weights=pool[winner], selected=winner)
    data = json.dumps(model, separators=(",", ":")).encode()
    files = {}
    seeds = set()
    for file in sorted(OUT.glob("*.json.gz")):
        starts = json.load(gzip.open(file))
        seeds.update(r["seed"] for r in starts)
        files[file.name] = dict(
            starts=len(starts), sha256=hashlib.sha256(file.read_bytes()).hexdigest()
        )
    receipt = dict(
        selected=winner,
        sha256=hashlib.sha256(data).hexdigest(),
        seeds=sorted(seeds),
        scores=scores,
        files=files,
        parent=hashlib.sha256((A / "model.json").read_bytes()).hexdigest(),
    )
    (OUT / "model.json").write_bytes(data)
    (OUT / "training.json").write_text(json.dumps(receipt, indent=2) + "\n")
    print(winner, receipt["sha256"], scores[winner])
