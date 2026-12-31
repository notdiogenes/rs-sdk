"""On-policy updates with terminal results as the only rewards."""

import gzip
import json
import sys
import numpy as np
from v161_bench import OUT, V16, SIZE, base, parity, run

ROUNDS = 6


def schedule(i):
    return base.schedule(3681000000 + 10000 * i, 12, 22 if i % 2 else 30)


def objective(r):
    if r["violations"] or r["timeout"] or r["errors"]:
        return 0.0
    return float(r["score"])


def read(p):
    with gzip.open(p) as f:
        return json.load(f)


def update(policy, rows):
    # Log probability derivatives from the sampled motion decisions and the
    # masked v16 attack distribution. Keep both seats out of their own baseline.
    w = np.array(policy["attack"]).reshape(5, -1)
    move = np.zeros(SIZE)
    attack = np.zeros_like(w)
    groups = {}
    for r in rows:
        if r["arm"] != "v16.1" or r["rival"] != "v16.1" or not r["collect"]:
            raise ValueError("Unexpected actor")
        if (
            len(r["grad"]) != (SIZE if r["windows"] else 0)
            or not 0 <= r["changes"] <= r["windows"]
        ):
            raise ValueError("Bad motion trace")
        groups.setdefault(r["panel"] + "/" + r["cell"], []).append(r)
    report = {}
    for name, group in groups.items():
        report[name] = dict(
            starts=len(group),
            score=np.mean(list(map(objective, group))),
            **{
                k: sum(r[k] for r in group)
                for k in (
                    "windows",
                    "changes",
                    "walks",
                    "moved",
                    "win",
                    "away",
                    "timeout",
                    "violations",
                )
            },
        )
        for r in group:
            baseline = np.mean([objective(a) for a in group if a["seed"] != r["seed"]])
            advantage = objective(r) - baseline
            if r["grad"]:
                move += advantage * np.array(r["grad"])
            state = r["stream"]
            for s in r["samples"]:
                state = (1664525 * state + 1013904223) & 0xFFFFFFFF
                scores = w @ s["x"]
                scores[(s["mask"] & (1 << np.arange(5))) == 0] = -np.inf
                p = np.exp(scores - np.max(scores))
                if (
                    np.searchsorted(np.cumsum(p), state / 2**32 * p.sum(), side="right")
                    != s["action"]
                ):
                    raise ValueError("Action replay mismatch")
                attack += advantage * np.outer(
                    np.eye(5)[s["action"]] - p / p.sum(), s["x"]
                )

    def step(k, g, rate):
        norm = np.linalg.norm(g)
        if not np.isfinite(norm) or not norm:
            raise ValueError("Invalid gradient")
        return (np.array(policy[k]) + rate * g.ravel() / norm).tolist()

    return (
        dict(attack=step("attack", attack, 0.16), motion=step("motion", move, 0.42)),
        report,
    )


def train(replay):
    OUT.mkdir(exist_ok=True)
    policy = dict(attack=V16, motion=[0.0] * SIZE)
    history = []
    for i in range(1, ROUNDS + 1):
        blocks = schedule(i)
        p = OUT / f"round-{i}.json.gz"
        if not replay:
            rows = sum(run(blocks, policy, True), [])
            # Save the sufficient statistics for the movement gradient.
            for r in rows:
                r["grad"] = [round(g, 7) for g in r["grad"]]
            parity.save(p, rows)
        rows = read(p)
        expected = {
            (v, c, seed, seat)
            for v, c, start, n in blocks
            for seed in range(start, start + n)
            for seat in (0, 1)
        }
        expected.update(
            (v, "pursuit" + c[-2:], s, i)
            for v, c, s, i in list(expected)
            if c.startswith("escape")
        )
        if (
            len(rows) != len(expected)
            or {(r["panel"], r["cell"], r["seed"], r["side"]) for r in rows} != expected
        ):
            raise ValueError("Incomplete training schedule")
        policy, stats = update(policy, rows)
        history.append(dict(blocks=blocks, stats=stats, **policy))
        print(
            i,
            {
                k: sum(r[k] for r in rows)
                for k in ("windows", "changes", "win", "timeout", "violations")
            },
            sum(len(r["samples"]) for r in rows),
            flush=True,
        )
    p = OUT / "training.json"
    payload = json.dumps(history, indent=2, allow_nan=False) + "\n"
    if replay:
        if payload != p.read_text():
            raise ValueError("Training replay mismatch")
    else:
        p.write_text(payload)


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["train"]):
        raise SystemExit("train or no arguments to verify")
    train(not sys.argv[1:])
