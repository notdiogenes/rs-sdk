"""Cross-fit terminal value on observable prefixes, grouped by seed."""

import numpy as np

from v15_sequence_train import advantages


def features(trace):
    x = np.array([t[3:83] for t in trace], dtype=float).reshape(-1, 80)
    x[:, 44:48] = 0  # remove current plan
    x[:, 56:64] = x[:, 56:].reshape(-1, 3, 8).sum(axis=1)
    return x[:, :64]


def credit(rows):
    x = [features(r["audit"].get("trace", [])) for r in rows]
    seeds = np.unique([r["seed"] for r in rows])
    folds = {
        s: i % 2 for i, s in enumerate(np.random.default_rng(235).permutation(seeds))
    }
    group = [folds[r["seed"]] for r in rows]
    if len(set(group)) != 2:
        raise ValueError("Need two seed folds")
    fits = []
    for held in range(2):
        gram = np.eye(64)
        rhs = np.zeros(64)
        for f, a, r in zip(group, x, rows, strict=True):
            if len(a) and f != held:
                gram += a.T @ a / len(a)
                rhs += a.mean(axis=0) * r["reward"]
        fits.append(np.linalg.solve(gram, rhs))
    out, errors = [], []
    for f, a, r in zip(group, x, rows, strict=True):
        v = a @ fits[f]
        out.append(advantages(r["reward"], v))
        if len(a):
            errors.append(np.mean((r["reward"] - v) ** 2))
    return out, float(np.mean(errors))
