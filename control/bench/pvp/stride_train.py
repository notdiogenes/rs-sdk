"""Fit one Stride residual by paired terminal returns. No scripted training actors."""

import gzip
import json
import tempfile
from collections import defaultdict
from pathlib import Path

import numpy as np

import browser_qualifier as q
import v15_sequence_referee as fixtures
from tide_study import score

OUT = q.ROOT / "stride"
SOURCE = q.ROOT / "unified/model.json"
PARENT = q.read(SOURCE)
BASE = PARENT["weights"]


def build(pool, panels, sweep, cell, first, count, safety_value=50):
    games = []
    nets = {}
    for panel in panels:
        if panel == "browser":
            fs, network = q.schedule(
                {"v14": PARENT, "reversal": None}, cell, first, count
            )
        else:
            fs, network = fixtures.schedule(
                {"v14": BASE}, "arena", "v14", cell, first, count, arms=("v14",)
            )
        nets.update(network)
        for g in fs:
            if g["candidate"] != "v14":
                continue
            m = g["mixed"]
            if panel == "arena":
                m.update(
                    hunter=False,
                    rivalWeights=BASE,
                    rivalContactRoutes=True,
                    rivalBackbone=m["backbone"],
                    rival=m["policy"],
                )
            safety = (
                (0, 25, 50, 75, 100)[(g["seed"] + g["side"] * 2) % 5]
                if sweep
                else safety_value
            )
            for arm, w in pool.items():
                name = f"{panel}-{arm}"
                nets[name] = network["v14"]
                agents = list(g["agents"])
                agents[g["side"]] = name
                games.append(
                    dict(
                        g,
                        candidate=name,
                        agents=agents,
                        safety=safety,
                        mixed=dict(
                            m, weights=w, safety=safety, contactRoutes=len(w) == 230
                        ),
                    )
                )
    return games, nets


def play(
    pool,
    start,
    n,
    panels=("arena", "hunter", "browser"),
    sweep=True,
    jobs=3,
    design=None,
    safety_value=50,
):
    blocks = design or [("escape30", start, n), ("escape22", start + 2000, n)]
    with tempfile.TemporaryDirectory() as tmp:
        path, games = q.bt.batch(
            Path(tmp),
            "stride",
            blocks,
            lambda *args: build(pool, panels, sweep, *args, safety_value=safety_value),
            jobs,
        )
        with gzip.open(path) as src:
            for g, r in zip(games, map(json.loads, src), strict=True):
                c = r["sample"]["full"]
                panel, arm = g["candidate"].split("-", 1)
                if (
                    (r["seed"], r["side"], r["arm"])
                    != (g["seed"], g["side"], g["candidate"])
                    or c["targetErrors"]
                    or c.get("unconfirmed")
                ):
                    raise ValueError("Bad fixture")
                win, alive, away, utility = score(r, True, g["safety"])
                timeout = int(r["outcome"] == "timeout")
                yield dict(
                    arm=arm,
                    panel=panel,
                    seed=g["seed"],
                    side=g["side"],
                    safety=g["safety"],
                    win=win,
                    alive=alive,
                    away=away,
                    utility=utility,
                    timeout=timeout,
                    ticks=r["ticks"],
                    digest=c.get("actionDigest"),
                    reward=0.5 * (win + utility + 0.5 * away) - 2 * timeout,
                )


def vector(x):
    w = BASE.copy()
    w[228] = x[16] / 12
    return w + x[:16].tolist()


def generate(rng, center=None, n=24, std=1):
    noise = rng.normal(size=(n, 17))
    noise[:, 16] = rng.uniform(0, 24, n)
    noise[:, :16] *= 4
    if center is None:
        return noise
    noise[:, 16] -= 12
    result = center + std * noise
    result[:, 16] = np.clip(result[:, 16], 0, 24)
    result[0] = center
    return result


def summary(rows):
    by = defaultdict(list)
    for r in rows:
        by[r["arm"]].append(r)
    return {
        k: {
            p: round(
                float(
                    np.mean([r["reward"] for r in g if p == r["panel"] or p == "all"])
                ),
                5,
            )
            for p in ("arena", "hunter", "browser", "all")
        }
        for k, g in by.items()
    }


def train():
    rng = np.random.default_rng(235)
    pool = {}
    records = []
    OUT.mkdir(exist_ok=True)
    for gen in range(5):
        if not gen:
            x = generate(rng)
        else:
            elite = sorted(pool, key=lambda k: scores[k]["all"], reverse=True)[:4]
            x = np.vstack([generate(rng, pool[k], 6, 0.75**gen) for k in elite])
        pool = {f"g{gen}i{i}": w for i, w in enumerate(x)}
        rows = list(
            play(
                {k: vector(v) for k, v in pool.items()},
                4165100000 + gen * 10000,
                3,
                jobs=4,
            )
        )
        scores = summary(rows)
        print(gen, sorted(scores.items(), key=lambda kv: -kv[1]["all"])[:6], flush=True)
        records.append(
            dict(
                params={k: v.tolist() for k, v in pool.items()},
                scores=scores,
                rows=rows,
            )
        )
        (OUT / "search.json.gz").write_bytes(
            gzip.compress(json.dumps(records).encode(), mtime=0)
        )


if __name__ == "__main__":
    train()
