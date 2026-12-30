"""Local sequence policy gradient. No action labels, damage bonuses or prescribed routes."""

import argparse
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np

from v15_sequence_duel import STAFF
from v15_sequence_duel import run as duel
from v15_train import CELLS, build, q, score

ROOT = q.ROOT / "v15-sequence"
ORIG = q.ROOT / "v15/model.json"
START = 4_292_000_000
OLD = q.read(ORIG)["weights"]
assert (
    hashlib.sha256(ORIG.read_bytes()).hexdigest()
    == "cc73d3256368e9582917a152133e31c725d1a41d5821a34d463ddc727706bfef"
)
WIDTH = 48


def init():
    # Temper the pretrained primary logits for exploration. Keep auxiliary heads.
    prior = np.array(OLD)
    actor = np.random.default_rng(1550).normal(0, 0.045, (15, WIDTH))
    actor[:7, :20] = prior[:140].reshape(7, 20) * 0.12
    actor[11:, 0] = prior[284:288] * 0.12
    prior[280:284] *= 0.12
    return prior, actor


def pack(prior, actor):
    return np.concatenate([prior, actor.ravel()]).round(7).tolist()


def schedule(cell, first, n, arms, explore):
    games = []
    networks = {}
    escape = cell.startswith("escape")
    label = "hunter" if escape else "v14"
    venues = ("arena", "browser")
    queues = []
    for venue in venues:
        chunk, nets = build(cell, first, n, arms, venue, (label,))
        networks.update(nets)
        index = {seed: [] for seed in range(first, first + n)}
        for g in chunk:
            index[g["seed"]].append(g)
        queues.append(index)
    for j in range(n):
        for v, venue in enumerate(venues):
            rival = ("v14", "v15")[(j + v + first // 10000) % 2]
            for g in queues[v][first + j]:
                m = g["mixed"]
                g["rival"] = rival
                if rival == "v15":
                    m.pop("rivalWeights")
                    m.update(opponent="v15", rivalV15=OLD)
                if venue == "browser" and j % 8 == ((first // 10000) % 8):
                    m.update(defender=STAFF, attacker=STAFF)
                if explore:
                    m.update(
                        development=True,
                        explore=(g["seed"] * 4 + 2 * v + g["side"]) & 0xFFFFFFFF,
                    )
            games.extend(queues[v][first + j])
    return games, networks


def episodes(folder, stage, arms, n, jobs, explore=True):
    first = START + stage * 10000
    path, games = q.bt.batch(
        folder,
        "sequence",
        q.bt.blocks(first, n, CELLS),
        lambda *a: schedule(*a, arms, explore),
        jobs,
    )
    with gzip.open(path) as src:
        for g, r in zip(games, map(json.loads, src), strict=True):
            if (g["seed"], g["side"], g["candidate"], g["rival"]) != (
                r["seed"],
                r["side"],
                r["arm"],
                r["rival"],
            ):
                raise ValueError("unpaired")
            m = g["mixed"]
            a = r["sample"]["full"]
            if a["targetErrors"] or a.get("unconfirmed"):
                raise ValueError("dispatch")
            win, alive, away, reward = score(r, m["verifyEscape"], 50)
            yield {
                "seed": r["seed"],
                "side": r["side"],
                "rival": r["rival"],
                "arm": r["arm"],
                "cell": m["backbone"].split("-")[0],
                "venue": "browser" if "fleet" in m else "arena",
                "reward": reward,
                "win": win,
                "alive": alive,
                "away": away,
                "timeout": int(r["outcome"] == "timeout"),
                "audit": a["v15"],
            }
    if stage % 2 == 0 or not explore:
        rival = "v14" if stage % 4 == 2 else "v15"
        for r in duel(folder / "duel", first + 5000, 8, arms, False, rival, explore):
            yield {
                "seed": r["seed"],
                "side": r["side"],
                "rival": r["rival"],
                "arm": r["arm"],
                "cell": "duel",
                "venue": "duel",
                "reward": r["win"],
                "win": r["win"],
                "alive": int(not r["dead"] and not r["timeout"]),
                "away": 0,
                "timeout": r["timeout"],
                "audit": r["v15"],
            }


def collect(folder, stage, arms, n, jobs, explore=True):
    folder.mkdir(parents=True, exist_ok=True)
    archive = folder / "rollout.json.gz"
    spec = {"stage": stage, "n": n, "arms": arms, "explore": explore}
    if archive.exists():
        with gzip.open(archive) as f:
            data = json.load(f)
        if data["spec"] != spec:
            raise ValueError("Changed training input")
        return data["rows"]
    rows = list(episodes(folder, stage, arms, n, jobs, explore))
    archive.write_bytes(
        gzip.compress(
            json.dumps({"spec": spec, "rows": rows}, separators=(",", ":")).encode(),
            compresslevel=1,
            mtime=0,
        )
    )
    return rows


def probs(logits):
    x = np.exp(logits - np.max(logits, axis=1, keepdims=True))
    return x / x.sum(axis=1, keepdims=True)


def advantages(reward, values, lam=0.97):
    # Terminal-only, undiscounted TD(lambda). Traces stop at fight boundaries.
    deltas = np.diff(np.append(values, reward))
    tail = 0.0
    for i in range(len(deltas) - 1, -1, -1):
        tail = deltas[i] = deltas[i] + lam * tail
    return deltas


def categorical(x, labels, old, shift, adv):
    p = probs(old + shift)
    idx = np.arange(len(labels)), labels
    ratio = p[idx] / np.maximum(1e-15, probs(old)[idx])
    clipped = ((adv > 0) & (ratio > 1.20)) | ((adv < 0) & (ratio < 0.80))
    grad = -p.copy()
    grad[idx] += 1
    grad *= np.where(clipped, 0, adv * ratio)[:, None]
    log = np.log(np.maximum(p, 1e-15))
    grad -= 0.008 * p * (log - (p * log).sum(axis=1, keepdims=True))
    return grad.T @ x / len(x)


def update(rows, w, critic):
    traces = []
    advs = []
    rewards = []
    for r in rows:
        tr = r["audit"].pop("trace", [])
        if len(tr) != r["audit"]["steps"]:
            raise ValueError("Incomplete trace")
        if not tr:
            continue
        states = np.asarray([z[3:51] for z in tr])
        advs.extend(advantages(r["reward"], states @ critic))
        rewards.extend([r["reward"]] * len(tr))
        traces.extend(tr)
    raw = np.asarray([z[:58] for z in traces])
    x = raw[:, 3:51]
    y = raw[:, 0].astype(int)
    plans = raw[:, 1] >= 0
    xp = x[plans].copy()
    xp[:, 44:] = 0
    yp = raw[plans, 1].astype(int)
    moves = np.where(raw[:, 2] >= 0)[0]
    directions = np.zeros((len(moves), 24, 4))
    prior_move = np.full((len(moves), 24), -1000.0)
    for i, k in enumerate(moves):
        a = np.asarray(traces[k][58:]).reshape(-1, 5)
        prior_move[i, : len(a)] = a[:, 0]
        directions[i, : len(a)] = a[:, 1:]
    advantage = np.asarray(advs)
    advantage = (advantage - advantage.mean()) / max(0.05, advantage.std())
    baseline = np.linalg.solve(x.T @ x + 10 * np.eye(WIDTH), x.T @ np.asarray(rewards))
    # Full-batch clipped policy updates. Plans receive credit from their first
    # observation through later ticks, including actions after the plan ends.
    shifted = w.copy()
    for _ in range(5):
        delta = shifted - w
        grad = np.zeros_like(w)
        grad[:7] = categorical(x, y, raw[:, 51:58], x @ delta[:7].T, advantage)
        grad[7:11] = categorical(
            xp, yp, xp @ w[7:11].T, xp @ delta[7:11].T, advantage[plans]
        )
        if len(moves):
            xm = x[moves]
            change = np.einsum("nk,njk->nj", xm @ delta[11:].T, directions)
            p = probs(prior_move + change)
            idx = np.arange(len(moves)), raw[moves, 2].astype(int)
            ratio = p[idx] / np.maximum(1e-15, probs(prior_move)[idx])
            a = advantage[moves]
            a = np.where(
                ((a > 0) & (ratio > 1.2)) | ((a < 0) & (ratio < 0.8)), 0, a * ratio
            )
            g = directions[idx] - np.einsum("nj,njk->nk", p, directions)
            grad[11:] = (a[:, None] * g).T @ xm / len(xm)
        for lo, hi in [(0, 7), (7, 11), (11, 15)]:
            block = grad[lo:hi]
            shifted[lo:hi] += 0.085 * block / max(0.012, np.linalg.norm(block))
    info = {
        "steps": len(x),
        "plans": len(xp),
        "counts": np.bincount(y, minlength=7).tolist(),
        "planCounts": np.bincount(yp, minlength=4).tolist(),
        "updateNorm": float(np.linalg.norm(shifted - w)),
        "valueRMSE": float(np.mean((x @ critic - np.asarray(rewards)) ** 2) ** 0.5),
    }
    return shifted.round(7), baseline, info


def summary(rows):
    groups = {}
    for mode in ["escape", "deathmatch", "duel"]:
        for venue in ["arena", "browser", "duel"]:
            group = [
                r for r in rows if r["cell"].startswith(mode) and r["venue"] == venue
            ]
            if group:
                groups[venue + "-" + mode] = float(
                    np.mean([r["reward"] for r in group])
                )
    return {
        "starts": len(rows),
        "scores": groups,
        "fitness": float(np.mean(list(groups.values()))),
        "timeouts": sum(r["timeout"] for r in rows),
        "snare": sum(r["audit"]["selectedSnare"] for r in rows),
        "adjacent": sum(r["audit"]["selectedAdjacentSnare"] for r in rows),
    }


def train(folder, jobs):
    prior, w = init()
    critic = np.zeros(WIDTH)
    saved = {}
    records = []
    stages = []

    def record(stage, rows, stats):
        seeds = {r["seed"] for r in rows}
        if any(r["seed"] in seeds for r in records):
            raise ValueError("Overlap")
        for r in rows:
            r["stage"] = stage
        records.extend(rows)
        stages.append(stats)
        print("stage", stage, stats, flush=True)

    for stage in range(1, 7):
        arms = {"sequence": pack(prior, w)}
        rows = collect(folder / str(stage), stage, arms, 24, jobs)
        w, critic, stats = update(rows, w, critic)
        stats.update(summary(rows))
        stats["weights"] = q.digest(pack(prior, w))
        record(stage, rows, stats)
        if stage % 2 == 0:
            saved[f"step{stage}"] = pack(prior, w)
    rows = collect(folder / "validation", 7, saved, 12, jobs, False)
    metrics = {arm: summary([r for r in rows if r["arm"] == arm]) for arm in saved}
    winner = max(saved, key=lambda k: metrics[k]["fitness"])
    record(7, rows, metrics)
    ROOT.mkdir(exist_ok=True)
    model = {"schema": "v15-sequence-v1", "weights": saved[winner]}
    (ROOT / "model.json").write_text(json.dumps(model, indent=2) + "\n")
    ledger = {
        "stages": stages,
        "starts": len(records),
        "seeds": sorted({r["seed"] for r in records}),
        "candidates": saved,
        "winner": winner,
        "sha256": hashlib.sha256((ROOT / "model.json").read_bytes()).hexdigest(),
    }
    (ROOT / "training.json").write_text(json.dumps(ledger, indent=2) + "\n")
    (ROOT / "starts.json.gz").write_bytes(
        gzip.compress(json.dumps(records, separators=(",", ":")).encode(), mtime=0)
    )
    print(winner, ledger["starts"], ledger["sha256"])


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folder", type=Path)
    p.add_argument("--jobs", type=int, default=2)
    args = p.parse_args()
    train(args.folder, args.jobs)
