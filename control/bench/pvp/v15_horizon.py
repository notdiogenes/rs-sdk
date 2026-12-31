"""Four independent continuations of Sequence Combat, using terminal outcomes."""

import argparse
import gzip
import hashlib
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

import v15_four as base
import v15_retention as prior
from v15_joint import arm_summary, project
from v15_sequence_train import advantages

OUT = base.q.ROOT / "v15-horizon"
STUDIES = ("adaptive", "intent", "value", "replay")
FIRST = 4_230_000_000
TEMP = prior.TEMP
RADII = (1, 3, 7, 15, 31, 63, 127, None)


def start(name):
    weights = prior.initial()
    return weights[:-1] + [0.0] * 56 + [TEMP] if name == "intent" else weights


def teachers():
    bank = json.loads(prior.SOURCE.read_text())
    return {
        "sequenceDemo": prior.initial(),
        "expandingDemo": bank["curriculum"]["weights"][:-1] + [TEMP],
    }


def design(cell, first, n, arms, step, radius):
    games, nets = base.design(cell, first, n, arms, "curriculum", step, 0)
    for game in games:
        mixed = game["mixed"]
        mixed["development"] = True
        if radius is None:
            mixed.pop("curriculumDepth", None)
        elif cell.startswith("escape"):
            low = 0 if radius == 1 else radius // 2 + 1
            mixed["curriculumDepth"] = int(
                np.random.default_rng(game["seed"]).integers(low, radius + 1)
            )
    return games, nets


def collect(folder, name, step, arms, radius=None):
    first = FIRST + 10000 * step
    schedule = base.q.bt.blocks(first, 24, base.CELLS)
    path, games = base.q.bt.batch(
        folder / name / str(step),
        "horizon",
        schedule,
        lambda *args: design(*args, arms, step, radius),
        1,
    )
    rows = base.wild_results(path, games)
    if len(rows) != 384 * len(arms) or any(
        len(r["audit"].get("trace", [])) != r["audit"]["steps"] for r in rows
    ):
        raise ValueError("Incomplete batch")
    for row in rows:
        row.update(stage=step, study=name, phase="train" if step else "demo")
    print(name, step, len(rows), sum(r["away"] for r in rows), flush=True)
    return rows


def critic(rows):
    """Cross-fit a small value network. Both seats and venues stay in the same fold."""
    traces = [r["audit"].get("trace", []) for r in rows]
    lengths = np.array(list(map(len, traces)))
    indices = np.repeat(np.arange(len(rows)), lengths)
    x = np.array([z[3:59] for t in traces for z in t])
    # The value at a decision precedes the contemporaneous latent draw.
    x[:, 44:48] = 0
    y = np.array([r["reward"] for r in rows])[indices]
    fold = np.array([r["seed"] % 2 for r in rows])[indices]
    predicted = np.empty_like(y, dtype=float)
    for test in (0, 1):
        train = fold != test
        a, b = x[train], y[train]
        weight = 1 / lengths[indices[train]]
        weight /= weight.sum()
        rng = np.random.default_rng(701 + test)
        w = rng.normal(0, 0.18, (56, 32))
        v = rng.normal(0, 0.1, 32)
        for _ in range(35):
            h = np.tanh(a @ w)
            delta = (1 / (1 + np.exp(-(h @ v))) - b) * weight
            w -= 0.5 * a.T @ ((delta[:, None] * v) * (1 - h * h))
            v -= 0.5 * h.T @ delta
        predicted[~train] = 1 / (1 + np.exp(-(np.tanh(x[~train] @ w) @ v)))
    chunks = np.split(predicted, np.cumsum(lengths)[:-1])
    return [
        advantages(r["reward"], p) for r, p in zip(rows, chunks, strict=True)
    ], float(np.mean((predicted - y) ** 2))


def normalize(g):
    for block in (g[:7], g[7:11], g[11:15], g[15:]):
        block /= max(np.linalg.norm(block), 1e-10)
    return g


def gradient(rows, w, credit, source=None, temperature=TEMP):
    """Joint policy score for decisions, sampled plans, directions and renewals."""
    g = np.zeros_like(w)
    end = 3 + w.shape[1]
    for row, adv in zip(rows, credit, strict=True):
        trace = row["audit"].get("trace", [])
        if np.ndim(adv) and np.shape(adv) != (len(trace),):
            raise ValueError("Credit and trace lengths differ")
        if not trace or not np.any(adv):
            continue
        raw = np.array([z[: end + 7] for z in trace])
        x = raw[:, 3:end]
        scale = np.broadcast_to(adv, len(trace)) / len(trace)
        idx = np.arange(len(trace))
        y = raw[:, 0].astype(int)
        scores = raw[:, end : end + 7].copy()
        legal = scores > -999
        if not legal[idx, y].all():
            raise ValueError("Illegal trace")
        if source is not None:
            # Preserve the source's legal menu and item bonuses. Recompute
            # the student's log probabilities on the recorded observations.
            scores += x @ (w[:7] - source[row["arm"]][:7]).T
            scores[~legal] = -np.inf
        delta = -base.probs(scores / temperature)
        delta[idx, y] += 1
        g[:7] += (scale[:, None] * delta).T @ x
        plans = raw[:, 1] >= 0
        xp = x[plans].copy()
        xp[:, 44:48] = 0
        dp = -base.probs(xp @ w[7:11].T / temperature)
        dp[np.arange(len(xp)), raw[plans, 1].astype(int)] += 1
        g[7:11] += (scale[plans, None] * dp).T @ xp
        if len(w) == 16:
            k = np.arange(6, len(x), 6)
            xp = x[k].copy()
            xp[:, 44:48] = x[k - 1, 44:48]
            keep = raw[k, 1] == -2
            p = 1 / (1 + np.exp(-(xp @ w[15]) / temperature))
            g[15] += (scale[k] * (keep - p)) @ xp
        for k in np.flatnonzero(raw[:, 2] >= 0):
            options = np.array(trace[k][end + 7 :]).reshape(-1, 5)[:, 1:]
            probs = base.probs((options @ w[11:15] @ x[k])[None, :] / temperature)[0]
            g[11:15] += scale[k] * np.outer(
                options[int(raw[k, 2])] - probs @ options, x[k]
            )
    return normalize(g)


def actor(weights):
    return np.array(weights[290:-1]).reshape(-1, 56)


def closed(rows, mode):
    return [r for r in rows if r["cell"].startswith(mode)]


def advance(radius, rows):
    esc = closed(rows, "escape")
    if radius is not None and sum(r["away"] for r in esc) >= 0.1 * len(esc):
        return RADII[RADII.index(radius) + 1]
    return radius


def update(name, weights, rows, demos):
    w = actor(weights)
    stats = {}
    gradients = []
    for mode in ("escape", "deathmatch"):
        batch = closed(rows, mode)
        info = stats[mode] = arm_summary(batch)
        if name == "value":
            credit, info["outOfFoldMSE"] = critic(batch)
        else:
            # Same leave-one-out baseline as Sequence retention, paired
            # with the input order even if the schedule changes.
            totals = {}
            for r in batch:
                totals.setdefault((r["cell"], r["venue"]), []).append(r["reward"])
            credit = []
            for r in batch:
                group = totals[r["cell"], r["venue"]]
                credit.append(
                    (len(group) * r["reward"] - sum(group)) / (len(group) - 1)
                )
        grad = gradient(batch, w, credit)
        if name == "intent":
            labels = [t[1] for r in batch for t in r["audit"].get("trace", [])[6::6]]
            info.update(kept=labels.count(-2), boundaries=len(labels))
        if name == "replay":
            successful = [r for r in closed(demos, mode) if r["reward"] == 1]
            info["demonstrations"] = {
                k: sum(r["arm"] == k for r in successful) for k in teachers()
            }
            if not successful:
                raise ValueError("No successful demonstrations")
            distill = gradient(
                successful,
                w,
                [1.0] * len(successful),
                {k: actor(v) for k, v in teachers().items()},
            )
            grad = normalize(grad + distill)
        gradients.append(grad)
    grad, diagnostics = project(*gradients, True)
    if not np.isfinite(grad).all():
        raise ValueError("Nonfinite update")
    new = base.pack(w + prior.RATE * grad, TEMP)
    stats.update(diagnostics, updateNorm=float(np.linalg.norm(actor(new) - w)))
    return new, stats


def save(output, results):
    output.mkdir(parents=True, exist_ok=True)
    models = {"step0": {"weights": prior.initial()}}
    rows = []
    studies = {}
    for name, bank, records, stages in results:
        models.update(bank)
        rows.extend(records)
        studies[name] = stages
    model = prior.encode(models)
    blob = gzip.compress(json.dumps(rows, separators=(",", ":")).encode(), mtime=0)
    training = {
        "seeds": sorted({r["seed"] for r in rows}),
        "starts": len(rows),
        "sha256": hashlib.sha256(blob).hexdigest(),
        "modelSha256": hashlib.sha256(model).hexdigest(),
        "sourceSha256": hashlib.sha256(prior.SOURCE.read_bytes()).hexdigest(),
        "studies": studies,
        "temperature": TEMP,
        "rate": prior.RATE,
    }
    (output / "starts.json.gz").write_bytes(blob)
    (output / "training.json").write_bytes(prior.encode(training))
    (output / "model.json").write_bytes(model)


def train(folder, name):
    weights = start(name)
    radius = 1 if name == "adaptive" else None
    bank, records, stages = {}, [], []
    demos = collect(folder, name, 0, teachers()) if name == "replay" else []
    for step in range(1, 5):
        rows = collect(folder, name, step, {"actor": weights}, radius)
        weights, info = update(name, weights, rows, demos)
        info["radius"] = radius
        radius = advance(radius, rows)
        bank[name + str(step)] = {"weights": weights}
        records.extend(base.strip(rows))
        stages.append(info)
        print("updated", name, step, info, flush=True)
    result = name, bank, base.strip(demos) + records, stages
    save(folder.parent / "partial" / name, [result])
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--output", type=Path, default=OUT)
    parser.add_argument("--jobs", type=int, choices=range(1, 5), default=4)
    args = parser.parse_args()
    with ProcessPoolExecutor(args.jobs) as pool:
        tasks = [pool.submit(train, args.folder.resolve(), s) for s in STUDIES]
        save(args.output, [t.result() for t in tasks])
