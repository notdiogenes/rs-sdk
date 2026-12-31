"""Recombine fitted residuals and independently calibrate trajectory horizon."""

import numpy as np

from stride_select import BASE, cleared, evaluate, replay, save


def recombine():
    rng = np.random.default_rng(14015)
    pool = {}
    for name, w in cleared().items():
        for i in range(12):
            v = w.copy()
            v[228] = (8 + i % 4) / 12
            v[230 + 8] = float(rng.uniform(-6, 30))
            v[230 + 7] = float(rng.uniform(-2, 14))
            v[230 + 14] = float(rng.uniform(-3, 12))
            pool[f"{name}r{i}"] = v
    return pool


if __name__ == "__main__":
    pool = recombine()
    rows = replay(pool)
    save("rescreen", rows)
    cleared_again = {r["arm"] for r in rows if not r["side"] and r["away"]}
    print("recovered", len(cleared_again), flush=True)
    if cleared_again:
        save(
            "refinement",
            evaluate(
                {k: v for k, v in pool.items() if k in cleared_again}, 4166300000, 4
            ),
        )


def interpolate():
    pool = {}
    for k, w in cleared().items():
        for i, f in enumerate((0.25, 0.5, 0.75, 1)):
            for h in (8, 9, 10, 11, 12, 16, 24):
                v = BASE.copy() + [f * a for a in w[230:]]
                v[228] = h / 12
                pool[f"{k}b{i}h{h}"] = v
    return pool


def blend():
    pool = interpolate()
    rows = replay(pool)
    save("blends", rows)
    ok = {r["arm"] for r in rows if not r["side"] and r["away"]}
    print("blends", sorted(ok), flush=True)
    if ok:
        save(
            "comparison",
            evaluate({k: v for k, v in pool.items() if k in ok}, 4166400000, 6),
        )
