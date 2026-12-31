"""Unsupervised transition goals and a slower manager for one v15 policy."""

import argparse
import gzip
import hashlib
import json
import tempfile
from collections import Counter
from pathlib import Path

import numpy as np

import v15_replay as replay

prev = replay.prev
base = replay.base
SOURCE = replay.output("contrast") / "model.json"
OUT = SOURCE.parent.with_name("v15-hierarchy")
FIRST = 4_189_000_000
SPAN = 24
STEPS = 8
BONUS = 0.25


def initialize():
    bank = replay.initialize()
    parent = json.loads(SOURCE.read_bytes())["step8"]
    bank["step0"] = parent[:-1] + [SPAN, parent[-1]]
    return bank


def layout(step):
    return [(c, s - replay.FIRST + FIRST, n) for c, s, n in replay.layout(step)]


def design(*args):
    games, nets = replay.design(*args, "contrast")
    for g in games:
        if "archive" in g:
            g["mixed"]["explore"] ^= 0x31415926
    return games, nets


def simulate(folder, step, bank):
    return prev.v.q.bt.batch(
        folder, "hierarchy", layout(step), lambda *args: design(*args, bank, step), 2
    )


# State changes only. Omit commands, latent choices, arena identity and timers.
FEATURES = (
    "hp",
    "foeHp",
    "distance",
    "caught",
    "prayer",
    "food",
    "x",
    "z",
    "relativeX",
    "relativeZ",
)


def segments(trace):
    x = np.asarray([t[3:83] for t in trace[::SPAN]], dtype=float).reshape(-1, 80)
    modes = x[:, 56::8].argmax(axis=1)
    x[:, 56:64] = x[:, 56:].reshape(-1, 3, 8).sum(axis=1)
    x[:, 64:] = 0
    x[:, 44:48] = 0
    obs = x[:, [2, 3, 4, 6, 8, 9, 51, 52, 58, 59]]
    return x, modes, np.diff(obs, axis=0)


def discover(changes):
    scale = np.maximum(changes.std(axis=0), 1e-5)
    z = np.clip(changes / scale, -4, 4)
    rng = np.random.default_rng(235)
    centers = z[rng.choice(len(z), 3, replace=False)].copy()
    for _ in range(40):
        labels = np.argmin(((z[:, None] - centers) ** 2).sum(axis=2), axis=1)
        if len(set(labels)) != 3:
            raise ValueError("Empty transition cluster")
        updated = np.stack([z[labels == i].mean(axis=0) for i in range(3)])
        if np.allclose(updated, centers):
            break
        centers = updated
    return {
        "features": FEATURES,
        "scale": scale.tolist(),
        "centers": centers.tolist(),
        "counts": np.bincount(labels).tolist(),
    }


def learn(weights, rows, goals):
    w = np.asarray(weights[290:-2]).reshape(19, 80)
    data = [segments(r["audit"].get("trace", [])) for r in rows]
    if goals is None:
        goals = discover(np.concatenate([d for _, _, d in data]))
    manager = np.zeros_like(w[16:])
    worker = []
    matrix = np.zeros((3, 3), dtype=int)
    for r, (x, modes, d), adv in zip(rows, data, prev.advantages(rows), strict=True):
        a = r["audit"]
        credit = np.full(a["steps"], adv, dtype=float)
        worker.append(credit)
        if not len(x):
            continue
        if not np.array_equal(np.bincount(modes, minlength=3), a["modes"]):
            raise ValueError("Manager trace mismatch")
        # The manager only receives the eight-branch terminal advantage.
        delta = -base.h.base.probs(x @ w[16:].T / base.TEMP)
        delta[np.arange(len(x)), modes] += 1
        manager += adv * delta.T @ x / len(x)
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
            credit[j * SPAN : (j + 1) * SPAN] += BONUS * score
            r["segments"].append([int(goal), int(target), d[j].round(6).tolist()])
    g = np.zeros_like(w)
    g[:16] = base.h.gradient(rows, w[:16], worker, temperature=base.TEMP)
    g[16:] = manager / max(np.linalg.norm(manager), 1e-10)
    if not np.isfinite(g).all():
        raise ValueError("Invalid gradient")
    updated = base.h.base.pack(w + base.h.prior.RATE * g, base.TEMP)
    stats = {
        "outcomes": Counter(r["ending"] for r in rows),
        "transitions": matrix.tolist(),
    }
    return updated[:-1] + [SPAN, updated[-1]], stats, goals


def update(step, bank, goals, path, games):
    rows = prev.pop.collect(path, games, [prev.stream(0, 0, i) for i in range(8)])
    for row, g in zip(rows, games, strict=True):
        row["kit"] = g["kit"]
    weights, stats, goals = learn(bank[f"step{step - 1}"], rows, goals)
    stats["opponents"] = Counter(r["rival"] for r in rows)
    base.h.base.strip(rows)
    with gzip.open(path) as f:
        for row, g, raw in zip(rows, games, map(json.loads, f), strict=True):
            if "archive" in g:
                row.update(
                    archive=g["archive"],
                    origin=g["origin"],
                    stream=g["mixed"]["explore"],
                )
            if g["mixed"]["verifyEscape"]:
                sample = raw["sample"]
                row.update(
                    window="".join(map(str, sample["logoutTrace"])),
                    clearSeats=sample.get("clearSeats", []),
                    proof=sample.get("logoutProof"),
                )
    return weights, stats, rows, goals


def train(folder):
    dest = OUT
    goals = None
    bank = initialize()
    stages = []
    records = []
    folder.mkdir(exist_ok=True, parents=True)
    for step in range(1, STEPS + 1):
        with tempfile.TemporaryDirectory(dir=folder) as tmp:
            weights, stats, rows, goals = update(
                step, bank, goals, *simulate(Path(tmp), step, bank)
            )
        bank[f"step{step}"] = weights
        stages.append(stats)
        records.extend(dict(r, step=step) for r in rows)
        print(step, stats, flush=True)
        checkpoints = {k: w for k, w in bank.items() if k.startswith("step")}
        dest.mkdir(parents=True, exist_ok=True)
        payload = gzip.compress(
            json.dumps(records, separators=(",", ":")).encode(), mtime=0
        )
        model = base.h.prior.encode(checkpoints)
        report = {
            "stages": stages,
            "goals": goals,
            "span": SPAN,
            "bonus": BONUS,
            "starts": len(records),
            "source": hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
            "model": hashlib.sha256(model).hexdigest(),
            "sha256": hashlib.sha256(payload).hexdigest(),
        }
        for file, data in [
            ("starts.json.gz", payload),
            ("training.json", base.h.prior.encode(report)),
            ("model.json", model),
        ]:
            tmp = dest / (file + ".tmp")
            tmp.write_bytes(data)
            tmp.replace(dest / file)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    args = parser.parse_args()
    train(args.folder.resolve())
