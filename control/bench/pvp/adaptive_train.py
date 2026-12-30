"""Outcome-only joint search through the local browser dispatcher and engine."""

import argparse
import gzip
import hashlib
import json
import os
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

import browser_qualifier as q
from tide_study import schedule, score

OUT = q.ROOT / "adaptive"
BASE = q.read(q.ROOT / "tide/model.json")
SEED = 4000000000
PREF = (0, 25, 50, 75, 100)
N = 8
GEN = 4


def wild(root, start, n, pool, jobs):
    design = [
        (f"{panel}{lvl}", start + offset + i * n // 2, n // 2)
        for panel, offset in [("escape", 0), ("deathmatch", 1000)]
        for i, lvl in enumerate((22, 30))
    ]

    def build(cell, first, count):
        games, nets = schedule(cell, first, count, pool, "browser", ("reversal",))
        for g in games:
            m = g["mixed"]
            m.pop("session")
            m["fleet"] = q.SUPPORT[cell[:-2]]
            m["defender"], m["attacker"] = q.pair(g["seed"])
            g["safety"] = m["safety"] = (
                PREF[(g["seed"] + 2 * g["side"]) % 5]
                if cell.startswith("escape")
                else 50
            )
        return games, nets

    path, games = q.bt.batch(root / "wild", "adapt", design, build, jobs)
    with gzip.open(path) as f:
        for g, r in zip(games, map(json.loads, f), strict=True):
            c = r["sample"]["full"]
            assert (r["seed"], r["side"], r["arm"]) == (
                g["seed"],
                g["side"],
                g["candidate"],
            )
            if (
                c["skull"]
                or c["unconfirmed"]
                or c["targetErrors"]
                or 0 <= c["first"] < c["contact"]
                or c["policySafety"] != g["safety"]
            ):
                raise ValueError("Invalid dispatcher")
            esc = g["mixed"]["verifyEscape"]
            win, alive, away, reward = score(r, esc, g["safety"])
            yield {
                "panel": "escape" if esc else "wild",
                "seed": g["seed"],
                "side": g["side"],
                "arm": r["arm"],
                "safety": g["safety"],
                "reward": reward,
                "timeout": int(r["outcome"] == "timeout"),
                "win": win,
                "alive": alive,
                "away": away,
                "ticks": r["ticks"],
                "actions": c["actionDigest"],
            }


def duel(root, start, n, pool):
    spec = []
    for g in q.duel_starts(start, n):
        if g["arm"] == "v14":
            for k, m in pool.items():
                spec.append(dict(g, adaptive=True, weights=m["weights"], name=k))
    src = root / f"{start}.json"
    dst = root / f"{start}.jsonl"
    src.write_text(json.dumps(spec))
    with (root / f"{start}.log").open("w") as f:
        subprocess.run(
            ["bun", "test/sim/browser-qualification.sim.ts", str(src), str(dst)],
            cwd=q.ENGINE,
            env=dict(os.environ, NODE_ENV="test"),
            stdout=f,
            stderr=f,
            check=True,
        )
    with dst.open() as f:
        for g, r in zip(spec, map(json.loads, f), strict=True):
            assert (r["seed"], r["side"], r["arm"]) == (g["seed"], g["side"], "v14")
            if r["unconfirmed"] or r["targetErrors"]:
                raise ValueError("Invalid duel")
            yield {
                "panel": "duel",
                "seed": r["seed"],
                "side": r["side"],
                "arm": g["name"],
                "safety": 50,
                "win": r["win"],
                "reward": r["win"],
                "timeout": r["timeout"],
                "ticks": r["ticks"],
            }


def panel(root, stage, start, n, pool, jobs):
    dest = root / stage
    dest.mkdir(parents=True)
    print("Starting", stage, start, n, len(pool), flush=True)
    with ThreadPoolExecutor(3) as ex:
        futures = [
            ex.submit(
                lambda i: list(duel(dest, start + 2000 + i * n // 2, n // 2, pool)), i
            )
            for i in range(2)
        ]
        rows = list(wild(dest, start, n, pool, jobs))
        for future in futures:
            rows += future.result()
    assert len(rows) == len(pool) * 6 * n
    summary = {}
    for name in pool:
        group = [r for r in rows if r["arm"] == name]
        reward = {
            p: sum(r["reward"] for r in group if r["panel"] == p) / (2 * n)
            for p in ("escape", "wild", "duel")
        }
        timeouts = sum(r["timeout"] for r in group)
        value = (
            sum(reward.values()) / 3
            - timeouts / (2 * n)
            - (int(timeouts > 0) if stage in ("refine", "validation") else 0)
        )
        summary[name] = dict(**reward, timeouts=timeouts, value=value)
    print(stage, len(rows), summary, flush=True)
    (OUT / f"{stage}.json.gz").write_bytes(
        gzip.compress(json.dumps(rows, separators=(",", ":")).encode(), mtime=0)
    )
    return {
        "stage": stage,
        "models": pool,
        "scores": summary,
        "fights": len(rows),
        "seeds": sorted({r["seed"] for r in rows}),
    }


def train(root, jobs):
    rng = np.random.default_rng(852901)
    mean = np.array(BASE["weights"] + [0.0] * 56)
    sd = np.repeat([0.09, 0.14, 0.65], [59, 108, 56])
    stages = []
    finalists = {}
    for gen in range(GEN):
        delta = rng.normal(size=(N // 2, len(mean))) * sd
        pool = {
            f"g{gen}p{i}": {"weights": (mean + d).tolist()}
            for i, d in enumerate(np.vstack((delta, -delta)))
        }
        stage = panel(root, f"g{gen}", SEED + gen * 10000, 16, pool, jobs)
        ranks = sorted(pool, key=lambda a: -stage["scores"][a]["value"])
        elites = np.array([pool[a]["weights"] for a in ranks[:3]])
        mean = mean * 0.25 + 0.75 * elites.mean(axis=0)
        sd = 0.65 * sd + 0.35 * elites.std(axis=0)
        finalists[ranks[0]] = pool[ranks[0]]
        stages.append(stage)
        (root / "progress.json").write_text(json.dumps(stages))
    finalists["mean"] = {"weights": mean.tolist()}
    stages.append(panel(root, "screen", SEED + 100000, 48, finalists, jobs))
    refine(root, jobs, stages)


def refine(root, jobs, stages):
    # All initial finalists had timeouts. Reopen exploration, pairing each
    # perturbation with its opposite horizon coefficients. No action labels.
    rng = np.random.default_rng(729837)
    screen = stages[-1]
    elite = sorted(screen["models"], key=lambda a: -screen["scores"][a]["value"])[:4]
    pool = {}
    for i, a in enumerate(elite):
        w = np.array(screen["models"][a]["weights"])
        w += rng.normal(size=len(w)) * np.repeat([0.06, 0.07, 0.24], [59, 108, 56])
        for sign in (-1, 1):
            v = w.copy()
            v[-8:] *= sign
            pool[f"r{i}_{sign}"] = {"weights": v.tolist()}
    test = panel(root, "refine", SEED + 200000, 32, pool, jobs)
    stages.append(test)
    candidates = sorted(
        pool, key=lambda a: (test["scores"][a]["timeouts"], -test["scores"][a]["value"])
    )[:3]
    finalists = {k: pool[k] for k in candidates}
    finalists["barycenter"] = {
        "weights": np.mean([pool[k]["weights"] for k in candidates], axis=0).tolist()
    }
    val = panel(root, "validation", SEED + 300000, 64, finalists, jobs)
    stages.append(val)
    name = max(finalists, key=lambda a: val["scores"][a]["value"])
    checkpoint = {
        "schema": "adaptive-v1",
        "baseSHA256": BASE["baseSHA256"],
        "selected": name,
        "weights": finalists[name]["weights"],
    }
    payload = (json.dumps(checkpoint, indent=2) + "\n").encode()
    (OUT / "model.json").write_bytes(payload)
    record = {
        "sha256": hashlib.sha256(payload).hexdigest(),
        "seeds": sorted({s for st in stages for s in st["seeds"]}),
        "stages": stages,
    }
    (OUT / "training.json").write_text(json.dumps(record, indent=2) + "\n")
    print("Frozen", name, record["sha256"], flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("scratch", type=Path)
    parser.add_argument("--jobs", type=int, default=2)
    args = parser.parse_args()
    train(args.scratch.resolve(), args.jobs)
