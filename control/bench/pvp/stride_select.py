"""Held-back development comparisons, separate from Referee seeds."""

import gzip
import json

import numpy as np

from stride_train import BASE, OUT, play, vector


def save(name, rows):
    (OUT / (name + ".json.gz")).write_bytes(
        gzip.compress(json.dumps(rows).encode(), mtime=0)
    )


def replay(pool):
    # Historical failure paired across candidates; kept separate from qualification.
    return list(
        play(
            {"parent": BASE, **pool},
            0,
            1,
            ("browser",),
            False,
            2,
            [("escape22", 4173002108, 1)],
        )
    )


def search():
    return json.loads(gzip.decompress((OUT / "search.json.gz").read_bytes()))


def screen(records):
    pool = {k: vector(np.array(v)) for g in records for k, v in g["params"].items()}
    rows = replay(pool)
    save("regression", rows)
    parent = next(r for r in rows if r["arm"] == "parent" and not r["side"])
    if (parent["timeout"], parent["digest"]) != (1, 1260743387):
        raise ValueError("Historical timeout did not reproduce")
    ok = {r["arm"] for r in rows if not r["side"] and r["away"]}
    return {k: v for k, v in pool.items() if k in ok}


def evaluate(pool, start, count=4):
    rows = list(play(pool, start, count, sweep=False, jobs=4))
    for k in pool:
        print(
            k,
            [
                (
                    p,
                    *(
                        sum(r[field] for r in rows if r["arm"] == k and r["panel"] == p)
                        for field in ("win", "away", "timeout")
                    ),
                )
                for p in ("arena", "hunter", "browser")
            ],
        )
    return rows


def cleared():
    rows = json.load(gzip.open(OUT / "regression.json.gz"))
    ok = {r["arm"] for r in rows if not r["side"] and r["away"]}
    return {
        k: vector(np.array(v))
        for g in search()
        for k, v in g["params"].items()
        if k in ok
    }


def validate():
    pool = cleared()
    print(len(pool), flush=True)
    rows = []
    for i in range(0, len(pool), 12):
        rows.extend(evaluate(dict(list(pool.items())[i : i + 12]), 4166000000, 6))
    save("validation", rows)
    return rows


def matched(pool, seed, count):
    rows = []
    for i, value in enumerate((50, 0, 100)):
        panels = ("arena", "hunter", "browser") if value == 50 else ("browser",)
        part = list(play(pool, seed, count, panels, False, 4, safety_value=value))
        rows.extend(part)
        for k in pool:
            print(
                k,
                value,
                [
                    (
                        p,
                        *(
                            sum(r[f] for r in part if r["arm"] == k and r["panel"] == p)
                            for f in ("win", "away", "timeout")
                        ),
                    )
                    for p in panels
                ],
                flush=True,
            )
    save("matched", rows)
    return rows
