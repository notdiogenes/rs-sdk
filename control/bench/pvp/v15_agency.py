"""Train a single role-free combat policy with paired terminal credit."""

import argparse
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np

import v15_horizon as h
import v15_train as v

OUT = v.q.ROOT / "v15-agency"
SOURCE = v.q.ROOT / "v15-roles/model.json"
FIRST = 4_204_000_000
STEPS, N = 8, 8
TEMP = 0.45
VENUES = ("arena", "browser")


def initial():
    return json.loads(SOURCE.read_bytes())["step8"][:-1] + [0.0] * 240 + [TEMP]


def design(cell, first, n, weights, rival):
    games, nets = [], {}
    for i, venue in enumerate(VENUES):
        chunk, net = v.build(cell, first, n, {"learner": weights}, venue)
        nets.update(net)
        for g in chunk:
            m = g["mixed"]
            seed = g["seed"]
            stream = (4 * seed + 2 * i + g["side"]) & 0xFFFFFFFF
            g["encounter"]["recordResources"] = True
            g["rival"] = "snapshot"
            m.pop("rivalWeights")
            m.update(
                development=True,
                opponent="v15",
                rivalV15=rival,
                rivalExplore=stream ^ 0x55555555,
            )
            if m["verifyEscape"]:
                m["autonomous"] = True
                idx = seed - first
                if idx % 2 == 0:
                    lo = (4, 16, 64, 128)[idx // 2 % 4]
                    m["curriculumDepth"] = int(
                        np.random.default_rng(seed).integers(lo, min(lo * 2, 170))
                    )
            for mask in (0, 0xAAAAAAAA):
                games.append(dict(g, mixed=dict(m, explore=stream ^ mask)))
    return games, nets


def simulate(folder, step, weights, rival, n=N):
    return v.q.bt.batch(
        folder / str(step),
        "agency",
        v.q.bt.blocks(FIRST + step * 10000, n, v.CELLS),
        lambda *args: design(*args, weights, rival),
        2,
    )


def outcome(raw, wild):
    us, them = raw["dead"][:: 1 - 2 * raw["side"]]
    kind = raw["outcome"]
    sample = raw["sample"]
    first, last = sample["frames"][0], sample["frames"][-1]
    supplies = [min(1, max(0, last[k] / first[k])) for k in (17, 20) if first[k] > 0]
    saved = sum(supplies) / max(1, len(supplies))
    if (kind == "ko") != bool(us or them):
        raise ValueError("Inconsistent KO")
    if kind == "ko":
        end = "double" if us and them else "death" if us else "win"
    elif kind == "timeout":
        end = "timeout"
    elif wild and kind in ("logout", "exit"):
        if kind == "logout":
            seats = sample["clearSeats"]
            if seats not in ([0], [1], [0, 1]) or sample["logoutProof"] != {
                "accepted": True,
                "combatLocked": True,
                "clearTicks": 11,
                "seat": seats[0],
            }:
                raise ValueError("Bad proof")
            ours, theirs = raw["side"] in seats, 1 - raw["side"] in seats
        else:
            ours, theirs = last[1] < 3520, last[3] < 3520
        if not (ours or theirs):
            raise ValueError("No exit")
        end = "mutual" if ours and theirs else "escape" if ours else "opponentEscape"
    else:
        raise ValueError("Unexpected terminal")
    value = {
        "win": 1,
        "death": -1,
        "double": -0.5,
        "timeout": -0.2,
        "escape": 0.35,
        "mutual": 0.2,
        "opponentEscape": 0.1,
    }[end]
    return end, saved, value + (0.05 * saved if value > 0 else 0)


def collect(path, games):
    rows = []
    with gzip.open(path) as stream:
        for g, r in zip(games, map(json.loads, stream), strict=True):
            m = g["mixed"]
            a = r["sample"]["full"]
            if (
                (r["seed"], r["side"], r["arm"], r["rival"])
                != (g["seed"], g["side"], g["candidate"], g["rival"])
                or a["targetErrors"]
                or a.get("unconfirmed")
            ):
                raise ValueError("Invalid game")
            end, saved, reward = outcome(r, m["verifyEscape"])
            audit = a["v15"]
            trace = audit.get("trace", [])
            # Hierarchical actors have 19 heads, a 290-value base and two scalars.
            size = len(m.get("v15", []))
            width = (size - 292) // 19 if size > 1812 else 80
            logits = 3 + width
            if any(t[logits + t[0]] <= -999 or sum(t[59:76:8]) != 1 for t in trace):
                raise ValueError("Bad action or context")
            rows.append(
                {
                    "seed": r["seed"],
                    "side": r["side"],
                    "venue": "browser" if "fleet" in m else "arena",
                    "cell": m["backbone"].split("-")[0],
                    "depth": m.get("curriculumDepth"),
                    "ending": end,
                    "saved": saved,
                    "reward": reward,
                    "audit": audit,
                    "castChoices": sum(max(t[logits + 3 : logits + 5]) > -999 for t in trace),
                    "casts": sum(t[0] in (3, 4) for t in trace),
                }
            )
    return rows


def update(weights, rows):
    credit = []
    for a, b in zip(rows[::2], rows[1::2], strict=True):
        if any(a[k] != b[k] for k in ("seed", "side", "cell", "venue", "depth")):
            raise ValueError("Mismatched pair")
        gap = a["reward"] - b["reward"]
        credit.extend([gap, -gap])
    return apply_credit(weights, rows, credit)


def apply_credit(weights, rows, credit):
    """Shared normalized update for externally validated trajectory advantages."""
    w = np.array(weights[290:-1]).reshape(19, 80)
    g = np.zeros_like(w)
    g[:16] = h.gradient(rows, w[:16], credit, temperature=TEMP)
    for row, adv in zip(rows, credit, strict=True):
        trace = row["audit"].get("trace", [])[::6]
        if not trace or not adv:
            continue
        x = np.array([t[3:83] for t in trace])
        selected = x[:, 56::8].copy()
        x[:, 44:48] = 0
        x[:, 56:64] = x[:, 56:].reshape(-1, 3, 8).sum(axis=1)
        x[:, 64:] = 0
        delta = selected - h.base.probs(x @ w[16:].T / TEMP)
        g[16:] += adv * delta.T @ x / len(trace)
    g[16:] /= max(np.linalg.norm(g[16:]), 1e-10)
    if not np.isfinite(g).all():
        raise ValueError("Nonfinite gradient")
    stats = {
        k: sum(r["ending"] == k for r in rows)
        for k in (
            "win",
            "death",
            "double",
            "escape",
            "mutual",
            "opponentEscape",
            "timeout",
        )
    }
    stats.update(
        casts=sum(r["casts"] for r in rows),
        available=sum(r["castChoices"] for r in rows),
        different=sum(
            a["ending"] != b["ending"] for a, b in zip(rows[::2], rows[1::2])
        ),
    )
    return h.base.pack(w + h.prior.RATE * g, TEMP), stats


def train(folder, output):
    weights = initial()
    bank = {"step0": weights}
    records = []
    stages = []
    for step in range(1, STEPS + 1):
        lag = max(0, step - 2)
        noise = round(0.90 - 0.09 * (step - 1), 2)
        rival = bank[f"step{lag}"][:-1] + [noise]
        rows = collect(*simulate(folder, step, weights, rival))
        if len(rows) != 32 * N:
            raise ValueError("Incomplete update")
        weights, stats = update(weights, rows)
        bank[f"step{step}"] = weights
        stages.append(dict(stats, snapshot=lag, temperature=noise))
        for row in rows:
            row["step"] = step
        records.extend(h.base.strip(rows))
        print(step, stats, flush=True)
        output.mkdir(parents=True, exist_ok=True)
        payload = gzip.compress(
            json.dumps(records, separators=(",", ":")).encode(), mtime=0
        )
        model = h.prior.encode(bank)
        report = {
            "stages": stages,
            "starts": len(records),
            "source": hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
            "model": hashlib.sha256(model).hexdigest(),
            "sha256": hashlib.sha256(payload).hexdigest(),
        }
        for file, data in [
            ("starts.json.gz", payload),
            ("training.json", h.prior.encode(report)),
            ("model.json", model),
        ]:
            tmp = output / (file + ".tmp")
            tmp.write_bytes(data)
            tmp.replace(output / file)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--output", type=Path, default=OUT)
    args = parser.parse_args()
    train(args.folder.resolve(), args.output)
