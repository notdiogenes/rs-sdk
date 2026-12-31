"""Count-based exploration in a partition of observed state transitions."""

import gzip
import json
from collections import Counter
from itertools import combinations, permutations

import numpy as np

import v15_hierarchy as parent
from v15_hierarchy import BONUS, FEATURES, SPAN, base, prev

CURIOSITY = 0.25
CELLS = 48


def distances(z, centers):
    return ((z[:, None] - centers) ** 2).sum(axis=2)


def partition(z):
    rng = np.random.default_rng(235)
    centers = [z[rng.integers(len(z))]]
    nearest = np.full(len(z), np.inf)
    for _ in range(1, CELLS):
        nearest = np.minimum(nearest, ((z - centers[-1]) ** 2).sum(axis=1))
        centers.append(z[rng.choice(len(z), p=nearest / nearest.sum())])
    centers = np.array(centers)
    for _ in range(20):
        labels = distances(z, centers).argmin(axis=1)
        for i in range(CELLS):
            points = z[labels == i]
            if len(points):
                centers[i] = points.mean(axis=0)
    counts = np.bincount(distances(z, centers).argmin(axis=1), minlength=CELLS)
    return centers, counts


def discover(old):
    rows = json.loads(gzip.decompress((parent.OUT / "starts.json.gz").read_bytes()))
    changes = np.array([d for r in rows for _, _, d in r.get("segments", [])])
    z = np.clip(changes / old["scale"], -4, 4)
    cells, counts = partition(z)
    # Maximize minimum separation among supported centroids. No feature
    # gets a preferred direction. Preserve old goal IDs by minimum cost.
    pair = distances(cells, cells)

    def spread(indices):
        return min(pair[i, j] for i, j in combinations(indices, 2))

    ids = np.flatnonzero(counts >= len(z) * 0.01)
    selected = max(combinations(ids, 3), key=spread)
    order = min(
        permutations(selected),
        key=lambda p: ((cells[list(p)] - old["centers"]) ** 2).sum(),
    )
    centers = cells[list(order)]
    labels = distances(z, centers).argmin(axis=1)
    return {
        "features": FEATURES,
        "scale": old["scale"],
        "centers": centers.tolist(),
        "counts": np.bincount(labels, minlength=3).tolist(),
        "cells": cells.tolist(),
        "selected": list(map(int, order)),
        "initial": counts.tolist(),
        "visits": counts.tolist(),
    }


def novelty(counts, ids):
    # Diminishing across batches and within one trajectory.
    seen = Counter()
    scores = []
    for i in ids:
        seen[i] += 1
        scores.append(np.sqrt(64 / ((64 + counts[i]) * seen[i])))
    return np.array(scores)


def learn(weights, rows, goals, temporal=False):
    w = np.asarray(weights[290:-2]).reshape(19, -1)
    data = [parent.segments(r["audit"].get("trace", [])) for r in rows]
    visits = np.array(goals["visits"])
    added = np.zeros_like(visits)
    bonuses = []
    manager = np.zeros_like(w[16:])
    worker = []
    matrix = np.zeros((3, 3), dtype=int)
    if temporal:
        import v15_temporal

        local, mse = v15_temporal.credit(rows)
    for r, (x, modes, d), adv in zip(rows, data, prev.advantages(rows), strict=True):
        a = r["audit"]
        credit = np.full(a["steps"], adv, dtype=float)
        if temporal:
            credit = 0.5 * (credit + local[len(worker)])
        worker.append(credit)
        if not len(x):
            continue
        if w.shape[1] > 80:
            extra = [t[83 : 3 + w.shape[1]] for t in a["trace"][::SPAN]]
            x = np.column_stack((x, extra))
        if not np.array_equal(np.bincount(modes, minlength=3), a["modes"]):
            raise ValueError("Manager trace mismatch")
        z = np.clip(d / goals["scale"], -4, 4)
        cells = distances(z, goals["cells"]).argmin(axis=1)
        bonus = CURIOSITY * novelty(visits, cells)
        bonuses.extend(bonus.tolist())
        added += np.bincount(cells, minlength=len(added))
        r["regions"] = cells.tolist()
        high = credit[::SPAN].copy()
        high[: len(bonus)] += bonus

        delta = -base.h.base.probs(x @ w[16:].T / base.TEMP)
        delta[np.arange(len(x)), modes] += 1
        manager += (high[:, None] * delta).T @ x / len(x)
        z = np.clip(d / goals["scale"], -4, 4)
        dist = ((z[:, None] - goals["centers"]) ** 2).sum(axis=2)
        reached = dist.argmin(axis=1)
        r["segments"] = []
        for j, target in enumerate(reached):
            goal = modes[j]
            matrix[goal, target] += 1
            # Relative progress toward the sampled goal. Unfinished spans
            # have no observed next state and receive only terminal credit.
            score = float(np.tanh((dist[j].mean() - dist[j, goal]) / len(FEATURES)))
            credit[j * SPAN : (j + 1) * SPAN] += BONUS * score + bonus[j]
            r["segments"].append([int(goal), int(target), d[j].round(6).tolist()])
    g = np.zeros_like(w)
    g[:16] = base.h.gradient(rows, w[:16], worker, temperature=base.TEMP)
    g[16:] = manager / max(np.linalg.norm(manager), 1e-10)
    if not np.isfinite(g).all():
        raise ValueError("Invalid gradient")
    updated = base.h.base.pack(w + base.h.prior.RATE * g, base.TEMP)
    goals["visits"] = (visits + added).tolist()
    stats = {
        "regions": added.tolist(),
        "meanBonus": float(np.mean(bonuses)),
        "outcomes": Counter(r["ending"] for r in rows),
        "transitions": matrix.tolist(),
    }
    if temporal:
        stats["crossFitMSE"] = mse
    return updated[:-1] + [SPAN, updated[-1]], stats, goals
