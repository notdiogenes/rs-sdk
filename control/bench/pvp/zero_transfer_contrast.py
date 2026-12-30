"""Fit a one-decision intervention from matched terminal return differences."""

import gzip
import json
import random

import numpy as np

import project_zero as z
import team_study as bt
import zero_prayer as prior
import zero_referee as ref

DESIGN = bt.blocks(3_720_000_000, 128)


def fixture(cell, first, n):
    plan = z.TIMED[cell[:-2]]
    games, nets = bt.games_for(cell, first, n, {"timed": plan}, {"timed": {"rivalPolicy": plan}})
    nets["proposal"] = z.read(prior.BASE / "plain.json.gz")[0]
    out = []
    for g in games:
        g["gear"] = [dict(k, spare=4675) for k in g["gear"]]
        # One probe per quartile of the first 96 ticks, plus no intervention.
        rng = random.Random(g["seed"] * 2 + g["side"])
        for tick in [-1] + [j + rng.randrange(24) for j in range(0, 96, 24)]:
            out.append(dict(g, zero={"actor": cell + "-proposal", "contrast": {"at": tick}}))
    return out, nets


def simulate(root, jobs):
    path, games = bt.batch(root / "probes", "contrast", DESIGN, fixture, jobs)
    results = ref.collect(path, games, 0)
    data = []
    with gzip.open(path) as stream:
        for game, row, raw in zip(games, results, map(json.loads, stream), strict=True):
            data.append(
                {"row": row, "at": game["zero"]["contrast"]["at"], "audit": raw["sample"]["contrast"]}
            )
    z.save(root / "probes.json.gz", data)
    return data


def score(row):
    return row["utility"] / (5 if row["cell"].startswith("deathmatch") else 9)


def examples(data, design, rival):
    # Collapse each replay back to its exact no-op parent. Only changed
    # decisions supply a training target, including ties.
    expected = {(c, s + j, side) for c, s, n in design for j in range(n) for side in (0, 1)}
    x, y, seeds = [], [], []
    total = {"starts": len(data), "ticks": 0, "timeouts": 0}
    for j in range(0, len(data), 5):
        base, *cases = data[j : j + 5]
        r = base["row"]
        k = (r["cell"], r["seed"], r["side"])
        if k not in expected or base["at"] != -1 or base["audit"] != {"swapped": -1}:
            raise ValueError("Invalid replay parent")
        expected.remove(k)
        rng = random.Random(k[1] * 2 + k[2])
        for slot, case in enumerate(cases):
            row = case["row"]
            at = 24 * slot + rng.randrange(24)
            if (row["cell"], row["seed"], row["side"]) != k or case["at"] != at:
                raise ValueError("Mismatched replay")
            a = case["audit"]
            if a["swapped"] == -1:
                if r != row:
                    raise ValueError("Unchanged replay diverged")
                continue
            if (
                a["swapped"] != at
                or at >= min(row["ticks"], r["ticks"])
                or a["before"] == a["after"]
                or len(a["x"]) != 53
            ):
                raise ValueError("Invalid exchange")
            x.append(a["x"])
            y.append(score(row) - score(r))
            seeds.append(k[1])
    if expected or len(data) != 5 * sum(2 * n for _, _, n in design):
        raise ValueError("Incomplete contrast design")

    for record in data:
        row = record["row"]
        if (
            row["steps"] != row["ticks"]
            or row["rival"] != rival
            or row["arm"] != "timed"
            or row["utility"] != 5 * row["win"] + 4 * (not row["dead"] and row["cell"].startswith("escape"))
        ):
            raise ValueError("Wrong contrast fixture")
        total["ticks"] += row["ticks"]
        total["timeouts"] += int(row["result"] == "timeout")
    return np.asarray(x), np.asarray(y), np.asarray(seeds), total


def fit(data):
    X, delta, _, total = examples(data, DESIGN, "timed")
    # Shrink a noisy paired effect estimate, then require a positive score
    # in the upper 5% of development predictions. No test data enter this fit.
    w = np.linalg.solve(X.T @ X + 32 * np.eye(X.shape[1]), X.T @ delta)
    threshold = max(0.0, float(np.quantile(X @ w, 0.95)))
    w[0] -= threshold
    return {
        "weights": w.round(10).tolist(),
        "threshold": round(threshold, 10),
        "proposal": z.digest(z.read(prior.BASE / "plain.json.gz")[0]),
        "probeHash": z.digest(data),
        "changed": len(X),
        "better": int((delta > 0).sum()),
        "worse": int((delta < 0).sum()),
        "equal": int((delta == 0).sum()),
        **total,
    }


def verify(dest):
    gate = fit(z.read(dest / "probes.json.gz"))
    if gate != z.read(dest / "gate.json"):
        raise ValueError("Unreproducible intervention gate")
    return gate
